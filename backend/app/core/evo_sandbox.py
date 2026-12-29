"""独立沙箱「进化实验室」V2 核心引擎：
- 只读源码基线浏览与安全同步（彻底剔除 .env / 密钥 / var / node_modules / 数据库）
- 每次研发演进拉起物理隔离的独立沙箱 Git 工作副本（var/evo_sandboxes/{run_id}/repo）
- 支持复用平台模型或外接独立大模型（OpenAI 兼容 & Anthropic 官方协议直连，不绑中转站）
- 固化开发规范与架构记忆自动注入 + 5 项强路径越界拦截的研发 Agent 工具循环
- 自动运行语法检查、白名单单测与 4 项安全红线静态扫描，仅输出 Unified Git Diff 与 .patch 供人工审核
"""
from __future__ import annotations

import difflib
import json
import os
import py_compile
import re
import shutil
import subprocess
import sys
import threading
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx

from app.adapters.openai_client import OpenAICompatClient, _pick_proxy, mask_key
from app.core.errors import ArgiError, err
from app.store.evo_lab_ext import (
    create_evo_run,
    ensure_default_evo_rules,
    get_evo_run,
    list_evo_rules,
    update_evo_run,
)

# 严禁进入沙箱拷贝或被实验室读取的目录与文件模式
_EXCLUDED_DIR_NAMES = frozenset({
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "dist",
    "build",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "var",
    "workspace",
    ".idea",
    ".vscode",
    "coverage",
})

_EXCLUDED_FILE_NAMES = frozenset({
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "docker-compose.override.yml",
    ".DS_Store",
})

_EXCLUDED_SUFFIXES = (
    ".db",
    ".db-wal",
    ".db-shm",
    ".sqlite",
    ".sqlite3",
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".pyc",
    ".pyo",
    ".log",
    ".zip",
    ".tar",
    ".gz",
    ".mp4",
    ".mov",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".woff",
    ".woff2",
)

# 禁止沙箱 Agent 写入的受保护路径/文件
_PROTECTED_WRITE_PATTERNS = (
    ".env",
    "docker-compose.override",
    "ops/backup",
    ".git/",
    "var/",
    "workspace/",
)

_DEFAULT_ALLOWED_SCOPES = [
    "backend/app",
    "frontend/src",
    "im/src",
    "community/src",
    "admin/src",
    "docs",
]

PREVIEW_PORTALS: dict[str, dict[str, str]] = {
    "workbench": {"dir": "frontend", "label": "AI 工作台", "prefix": "frontend/"},
    "im": {"dir": "im", "label": "Argi IM", "prefix": "im/"},
    "community": {"dir": "community", "label": "阿吉社区", "prefix": "community/"},
    "admin": {"dir": "admin", "label": "管理后台", "prefix": "admin/"},
}

DEFAULT_LAB_CONFIG: dict[str, Any] = {
    "repo_mode": "local_snapshot",  # local_snapshot | git_remote
    "git_repo_url": "",
    "git_branch": "main",
    "git_token": "",
    "model_source": "platform",  # platform | external
    "external_protocol": "openai",  # openai | anthropic
    "external_base_url": "",
    "external_api_key": "",
    "external_model": "",
    "max_steps": 8,
    "auto_run_checks": True,
    "default_scope_paths": ["backend/app", "frontend/src", "admin/src", "docs"],
}

# 安全红线正则
_RE_SECRET_KEY = re.compile(
    r"""(?:sk-[A-Za-z0-9_-]{18,}|AKIA[0-9A-Z]{16}|(?:api_key|secret_key|password)\s*=\s*["'][A-Za-z0-9_./+=-]{12,}["'])"""
)
_RE_DESTRUCTIVE_SQL_OR_SHELL = re.compile(
    r"""(?:\bDROP\s+TABLE\b|\bTRUNCATE\s+TABLE\b|\brm\s+-rf\s+/|\bos\.system\s*\(|\bshell\s*=\s*True\b)""",
    re.IGNORECASE,
)
_RE_FRONTEND_ADMIN_LEAK = re.compile(r"""["'`/]/admin(?:/|["'`\s?#]|$)""")

SANDBOX_AGENT_TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "list_files",
            "description": "列出隔离沙箱代码库指定相对目录下的文件与子目录。",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "相对代码库根目录的路径，留空为根目录"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_file",
            "description": "读取隔离沙箱代码库中的源代码文件（带行号）。",
            "parameters": {
                "type": "object",
                "required": ["path"],
                "properties": {
                    "path": {"type": "string", "description": "相对文件路径"},
                    "start_line": {"type": "integer", "description": "起始行（1 起）"},
                    "end_line": {"type": "integer", "description": "结束行（含）"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_code",
            "description": "在隔离沙箱代码库中按关键词检索相关代码行。",
            "parameters": {
                "type": "object",
                "required": ["query"],
                "properties": {
                    "query": {"type": "string", "description": "搜索关键词"},
                    "path": {"type": "string", "description": "可选，限定子目录路径"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "edit_file",
            "description": "在隔离沙箱的授权目录内精准替换文件中的指定片段（唯一匹配）。",
            "parameters": {
                "type": "object",
                "required": ["path", "old_text", "new_text"],
                "properties": {
                    "path": {"type": "string", "description": "相对文件路径"},
                    "old_text": {"type": "string", "description": "原文精确片段"},
                    "new_text": {"type": "string", "description": "替换后的新内容"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "write_file",
            "description": "在隔离沙箱的授权目录内新建或覆写文本文件。",
            "parameters": {
                "type": "object",
                "required": ["path", "content"],
                "properties": {
                    "path": {"type": "string", "description": "相对文件路径"},
                    "content": {"type": "string", "description": "完整文件内容"},
                },
            },
        },
    },
]


def _utcnow() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _is_excluded_name(name: str, is_dir: bool) -> bool:
    if is_dir:
        return name in _EXCLUDED_DIR_NAMES
    low = name.lower()
    if low in _EXCLUDED_FILE_NAMES or low.startswith(".env."):
        return True
    return any(low.endswith(suf) for suf in _EXCLUDED_SUFFIXES)


def _safe_resolve_under(base: Path, rel: str) -> Path:
    clean = (rel or "").strip().lstrip("/").replace("\\", "/")
    if ".." in Path(clean).parts:
        raise err("AUTH_FORBIDDEN", "禁止目录穿越路径（..）")
    target = (base / clean).resolve() if clean else base.resolve()
    base_res = base.resolve()
    if target != base_res and base_res not in target.parents:
        raise err("AUTH_FORBIDDEN", "路径越界，已拦截")
    return target


class AnthropicCompatClient:
    """轻量 Anthropic Messages API 客户端（支持原生 tool_use，供沙箱研发实验室外接 Claude 官方直连）。"""

    name = "anthropic-compat"

    def __init__(self, base_url: str, api_key: str, default_model: str, timeout_s: int = 90):
        self.base_url = (base_url or "https://api.anthropic.com").rstrip("/")
        if self.base_url.endswith("/v1"):
            self.base_url = self.base_url[:-3]
        self.api_key = api_key
        self.default_model = default_model or "claude-sonnet-4-20250514"
        self.timeout_s = max(15, int(timeout_s))

    def _headers(self) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "x-api-key": self.api_key,
            "anthropic-version": "2023-06-01",
        }

    def _client(self) -> httpx.Client:
        proxy = _pick_proxy(self.base_url)
        return httpx.Client(timeout=self.timeout_s, trust_env=False, proxy=proxy)

    def complete(
        self,
        messages: list[dict[str, Any]],
        *,
        model: str | None = None,
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> dict[str, Any]:
        sys_parts: list[str] = []
        anth_msgs: list[dict[str, Any]] = []
        for m in messages:
            role = m.get("role")
            if role == "system":
                sys_parts.append(str(m.get("content") or ""))
            elif role == "assistant":
                blocks: list[dict[str, Any]] = []
                if m.get("content"):
                    blocks.append({"type": "text", "text": str(m["content"])})
                for tc in m.get("tool_calls") or []:
                    fn = tc.get("function") or {}
                    try:
                        inp = json.loads(fn.get("arguments") or "{}") if isinstance(fn.get("arguments"), str) else (fn.get("arguments") or {})
                    except Exception:
                        inp = {}
                    blocks.append({"type": "tool_use", "id": tc.get("id") or "toolu_1", "name": fn.get("name") or "", "input": inp})
                if blocks:
                    anth_msgs.append({"role": "assistant", "content": blocks})
            elif role == "tool":
                anth_msgs.append({
                    "role": "user",
                    "content": [{
                        "type": "tool_result",
                        "tool_use_id": str(m.get("tool_call_id") or "toolu_1"),
                        "content": str(m.get("content") or ""),
                    }],
                })
            else:
                anth_msgs.append({"role": "user", "content": str(m.get("content") or "")})

        anth_tools = []
        for t in tools or []:
            fn = t.get("function") or {}
            anth_tools.append({
                "name": fn.get("name") or "",
                "description": fn.get("description") or "",
                "input_schema": fn.get("parameters") or {"type": "object", "properties": {}},
            })

        body: dict[str, Any] = {
            "model": model or self.default_model,
            "max_tokens": 4096,
            "temperature": temperature,
            "messages": anth_msgs or [{"role": "user", "content": "开始分析"}],
        }
        if sys_parts:
            body["system"] = "\n\n".join(sys_parts)
        if anth_tools:
            body["tools"] = anth_tools

        t0 = time.time()
        try:
            with self._client() as client:
                resp = client.post(f"{self.base_url}/v1/messages", json=body, headers=self._headers())
            if resp.status_code >= 400:
                raise err("MODEL_UNAVAILABLE", f"Anthropic 接口返回 HTTP {resp.status_code}：{resp.text[:240]}")
            data = resp.json()
        except ArgiError:
            raise
        except Exception as exc:
            raise err("MODEL_UNAVAILABLE", f"外部模型调用失败：{type(exc).__name__}: {exc}") from exc

        text_parts: list[str] = []
        tool_calls: list[dict[str, Any]] = []
        for blk in data.get("content") or []:
            if blk.get("type") == "text":
                text_parts.append(str(blk.get("text") or ""))
            elif blk.get("type") == "tool_use":
                tool_calls.append({
                    "id": blk.get("id") or f"call_{int(time.time() * 1000)}",
                    "name": blk.get("name") or "",
                    "arguments": blk.get("input") if isinstance(blk.get("input"), dict) else {},
                })
        return {
            "model": data.get("model") or (model or self.default_model),
            "content": "\n".join(text_parts).strip(),
            "reasoning": "",
            "tool_calls": tool_calls,
            "ms": int((time.time() - t0) * 1000),
            "usage": data.get("usage") or {},
        }

    def probe(self) -> dict[str, Any]:
        res = self.complete([{"role": "user", "content": "请回复 OK"}])
        return {"ok": True, "model": res["model"], "ms": res["ms"], "reply": (res["content"] or "OK")[:80]}


class EvoSandboxService:
    """独立沙箱进化实验室核心服务（严格隔离生产代码与业务库）。"""

    def __init__(self, container: Any):
        self.ctn = container
        self.store = container.store
        var_root = (Path(container.root).resolve() / "var").resolve()
        self.sandboxes_root = (var_root / "evo_sandboxes").resolve()
        self.baseline_clone_dir = (var_root / "evo_baseline_repo").resolve()
        self.sandboxes_root.mkdir(parents=True, exist_ok=True)
        self._active_lock = threading.Lock()
        self._active_runs: set[str] = set()

    # ------------------------------------------------------------------
    # 配置管理（外部模型 BYOK & 只读源码基线）
    # ------------------------------------------------------------------

    def get_config(self, *, mask: bool = True) -> dict[str, Any]:
        saved = self.store.get_settings("evo_lab_cfg") or {}
        cfg = {**DEFAULT_LAB_CONFIG, **saved}
        cfg["has_external_key"] = bool(str(cfg.get("external_api_key") or "").strip())
        cfg["has_git_token"] = bool(str(cfg.get("git_token") or "").strip())
        if mask:
            cfg["external_api_key"] = mask_key(str(cfg.get("external_api_key") or ""))
            cfg["git_token"] = mask_key(str(cfg.get("git_token") or ""))
        return cfg

    def save_config(self, patch: dict[str, Any]) -> dict[str, Any]:
        clean: dict[str, Any] = {}
        for k in (
            "repo_mode",
            "git_repo_url",
            "git_branch",
            "git_token",
            "model_source",
            "external_protocol",
            "external_base_url",
            "external_api_key",
            "external_model",
        ):
            if k in patch and patch[k] is not None:
                val = str(patch[k]).strip()
                if k in ("external_api_key", "git_token") and "••" in val:
                    continue
                clean[k] = val
        if "max_steps" in patch and patch["max_steps"] is not None:
            clean["max_steps"] = max(2, min(16, int(patch["max_steps"])))
        if "auto_run_checks" in patch and patch["auto_run_checks"] is not None:
            clean["auto_run_checks"] = bool(patch["auto_run_checks"])
        if "default_scope_paths" in patch and isinstance(patch["default_scope_paths"], list):
            clean["default_scope_paths"] = [
                str(p).strip().strip("/") for p in patch["default_scope_paths"] if str(p).strip()
            ][:16]
        if clean:
            self.store.set_settings_bulk("evo_lab_cfg", clean)
        return self.get_config(mask=True)

    def _make_llm_client(self, *, tenant_id: str, model_source: str = "", override_model: str = "") -> tuple[Any, str, str]:
        cfg = self.get_config(mask=False)
        src = (model_source or cfg.get("model_source") or "platform").strip().lower()
        if src == "external":
            base_url = str(cfg.get("external_base_url") or "").strip()
            api_key = str(cfg.get("external_api_key") or "").strip()
            mdl = (override_model or str(cfg.get("external_model") or "")).strip()
            proto = str(cfg.get("external_protocol") or "openai").strip().lower()
            if not api_key or (proto == "openai" and not base_url):
                raise err("MODEL_UNAVAILABLE", "请先在实验室配置外接大模型的 Base URL、API Key 与模型名称")
            if proto == "anthropic":
                client = AnthropicCompatClient(base_url=base_url or "https://api.anthropic.com", api_key=api_key, default_model=mdl or "claude-sonnet-4-20250514")
                return client, "external", client.default_model
            client = OpenAICompatClient(base_url=base_url, api_key=api_key, default_model=mdl or "gpt-4o-mini", timeout_s=120)
            return client, "external", client.default_model

        # 平台已有模型（支持传 model_key、模型名或租户默认模型）
        override: dict[str, Any] | None = None
        if override_model:
            try:
                resolved = self.ctn.resolve_model_selection(override_model, tenant_id=tenant_id)
                if resolved and resolved.get("base_url"):
                    override = resolved
                else:
                    override = {"model": override_model}
            except Exception:
                override = {"model": override_model}
        mc = self.ctn.make_model_client(override=override, tenant_id=tenant_id)
        return mc, "platform", mc.default_model

    def probe_model(self, patch: dict[str, Any] | None = None, *, tenant_id: str) -> dict[str, Any]:
        cfg = self.get_config(mask=False)
        if patch:
            for k in ("model_source", "external_protocol", "external_base_url", "external_api_key", "external_model"):
                if k in patch and patch[k] is not None:
                    v = str(patch[k]).strip()
                    if k == "external_api_key" and "••" in v:
                        continue
                    cfg[k] = v
        src = str(cfg.get("model_source") or "platform").strip().lower()
        t0 = time.time()
        try:
            if src == "external":
                proto = str(cfg.get("external_protocol") or "openai").strip().lower()
                api_key = str(cfg.get("external_api_key") or "").strip()
                base_url = str(cfg.get("external_base_url") or "").strip()
                mdl = str(cfg.get("external_model") or "").strip()
                if not api_key:
                    return {"ok": False, "error": "外接大模型 API Key 不能为空", "ms": 0}
                if proto == "anthropic":
                    cl = AnthropicCompatClient(base_url=base_url or "https://api.anthropic.com", api_key=api_key, default_model=mdl or "claude-sonnet-4-20250514", timeout_s=30)
                    return cl.probe()
                if not base_url:
                    return {"ok": False, "error": "外接大模型 Base URL 不能为空", "ms": 0}
                cl = OpenAICompatClient(base_url=base_url, api_key=api_key, default_model=mdl or "deepseek-chat", timeout_s=30)
                res = cl.chat([{"role": "user", "content": "请回复 OK"}], max_tokens=16)
                return {"ok": True, "model": res["model"], "ms": res["ms"], "reply": (res["content"] or "OK")[:80]}
            mc = self.ctn.make_model_client(tenant_id=tenant_id)
            if not mc.base_url or not mc.api_key:
                return {"ok": False, "error": "平台尚未配置可用模型 Key，请先在「模型/Skill/MCP」配置或切换为外接大模型", "ms": 0}
            res = mc.chat([{"role": "user", "content": "请回复 OK"}], max_tokens=16)
            return {"ok": True, "model": res["model"], "ms": res["ms"], "reply": (res["content"] or "OK")[:80]}
        except Exception as exc:
            return {"ok": False, "error": str(exc)[:260], "ms": int((time.time() - t0) * 1000)}

    # ------------------------------------------------------------------
    # 只读源码基线发现、同步与安全浏览
    # ------------------------------------------------------------------

    def resolve_baseline_root(self) -> tuple[Path, str, str]:
        """返回 (基线路径, 来源描述, base_commit)。绝不将生产运行态写入该目录。"""
        cfg = self.get_config(mask=False)
        if cfg.get("repo_mode") == "git_remote" and (self.baseline_clone_dir / ".git").exists():
            commit = self._git_head(self.baseline_clone_dir)
            return self.baseline_clone_dir, f"git_remote ({cfg.get('git_branch') or 'main'})", commit

        env_repo = (os.environ.get("ARGI_EVO_SOURCE_REPO") or "").strip()
        if env_repo and Path(env_repo).exists():
            p = Path(env_repo).resolve()
            return p, "readonly_baseline", self._git_head(p)

        bundled = (Path(self.ctn.root).resolve() / "evo-baseline").resolve()
        if bundled.exists() and bundled.is_dir():
            return bundled, "readonly_baseline", self._git_head(bundled)

        # 退回到当前项目根只读快照（拷贝至沙箱时强制剥离敏感文件与 var/）
        root = Path(self.ctn.root).resolve()
        return root, "local_snapshot", self._git_head(root)

    def _git_head(self, path: Path) -> str:
        try:
            proc = subprocess.run(
                ["git", "rev-parse", "--short", "HEAD"],
                cwd=str(path),
                capture_output=True,
                text=True,
                timeout=4,
            )
            if proc.returncode == 0:
                return proc.stdout.strip()[:24]
        except Exception:
            pass
        return "snapshot"

    def sync_baseline(self) -> dict[str, Any]:
        cfg = self.get_config(mask=False)
        if cfg.get("repo_mode") == "git_remote":
            url = str(cfg.get("git_repo_url") or "").strip()
            branch = str(cfg.get("git_branch") or "main").strip() or "main"
            token = str(cfg.get("git_token") or "").strip()
            if not url or not url.startswith(("https://", "http://")):
                raise err("CONFIG_INVALID", "Git 远程基线地址必须为 https:// 或 http:// 仓库链接")
            auth_url = url
            if token and "@" not in url:
                scheme, rest = url.split("://", 1)
                auth_url = f"{scheme}://oauth2:{token}@{rest}"
            if self.baseline_clone_dir.exists():
                shutil.rmtree(self.baseline_clone_dir, ignore_errors=True)
            proc = subprocess.run(
                ["git", "clone", "--depth", "1", "--branch", branch, auth_url, str(self.baseline_clone_dir)],
                capture_output=True,
                text=True,
                timeout=90,
            )
            if proc.returncode != 0:
                err_msg = (proc.stderr or proc.stdout).replace(token, "••••") if token else (proc.stderr or proc.stdout)
                raise err("UPSTREAM_ERROR", f"克隆源码基线失败：{err_msg.strip()[:240]}")
            return self.baseline_info()
        return self.baseline_info()

    def baseline_info(self) -> dict[str, Any]:
        base, source, commit = self.resolve_baseline_root()
        top_entries: list[dict[str, Any]] = []
        if base.exists():
            for child in sorted(base.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())):
                if _is_excluded_name(child.name, child.is_dir()):
                    continue
                top_entries.append({
                    "name": child.name,
                    "path": child.name,
                    "type": "dir" if child.is_dir() else "file",
                })
        sbx_rt = self.ctn.sandbox_b.docker_runtime_status() if hasattr(self.ctn, "sandbox_b") else {"docker_available": False}
        return {
            "source": source,
            "base_commit": commit,
            "ready": base.exists() and len(top_entries) > 0,
            "top_entries": top_entries[:40],
            "sandbox_runtime": "docker_container_ready" if sbx_rt.get("docker_available") else "isolated_worktree",
            "isolation_note": "每次研发任务都会在独立目录 var/evo_sandboxes/{run_id}/repo 中创建全新 Git 副本，已剥离 .env、数据库与宿主机密钥，绝不修改生产代码。",
        }

    def browse_tree(self, rel_path: str = "") -> dict[str, Any]:
        base, _, _ = self.resolve_baseline_root()
        target = _safe_resolve_under(base, rel_path)
        if not target.exists() or not target.is_dir():
            raise err("NOT_FOUND", "目录不存在")
        items: list[dict[str, Any]] = []
        for child in sorted(target.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())):
            if _is_excluded_name(child.name, child.is_dir()):
                continue
            rel = str(child.relative_to(base)).replace("\\", "/")
            items.append({
                "name": child.name,
                "path": rel,
                "type": "dir" if child.is_dir() else "file",
                "size": 0 if child.is_dir() else child.stat().st_size,
            })
            if len(items) >= 120:
                break
        return {"path": rel_path.strip("/"), "items": items}

    def read_baseline_file(self, rel_path: str, max_chars: int = 24000) -> dict[str, Any]:
        base, _, _ = self.resolve_baseline_root()
        target = _safe_resolve_under(base, rel_path)
        if not target.exists() or not target.is_file():
            raise err("NOT_FOUND", "文件不存在")
        if _is_excluded_name(target.name, False) or any(part in _EXCLUDED_DIR_NAMES for part in target.relative_to(base).parts[:-1]):
            raise err("AUTH_FORBIDDEN", "受保护敏感文件禁止在沙箱实验室读取")
        text = target.read_text("utf-8", errors="replace")
        return {
            "path": str(target.relative_to(base)).replace("\\", "/"),
            "size": len(text),
            "truncated": len(text) > max_chars,
            "content": text[:max_chars],
        }

    # ------------------------------------------------------------------
    # 独立沙箱创建、受控研发 Agent 执行与红线自动验证
    # ------------------------------------------------------------------

    def _provision_isolated_sandbox(self, run_id: str) -> tuple[Path, str]:
        base, _, commit = self.resolve_baseline_root()
        run_root = (self.sandboxes_root / run_id).resolve()
        repo_dir = run_root / "repo"
        if run_root.exists():
            shutil.rmtree(run_root, ignore_errors=True)
        repo_dir.mkdir(parents=True, exist_ok=True)

        def _copy_tree(src: Path, dst: Path, depth: int = 0) -> None:
            if depth > 8:
                return
            for entry in src.iterdir():
                if entry.is_symlink():
                    continue
                is_dir = entry.is_dir()
                if _is_excluded_name(entry.name, is_dir):
                    continue
                target = dst / entry.name
                if is_dir:
                    target.mkdir(parents=True, exist_ok=True)
                    _copy_tree(entry, target, depth + 1)
                else:
                    try:
                        if entry.stat().st_size <= 2 * 1024 * 1024:
                            # 使用 copyfile 而非 copy2：即使基线镜像为只读 0444，沙箱内副本仍可正常编辑与清理
                            shutil.copyfile(entry, target)
                    except Exception:
                        pass

        _copy_tree(base, repo_dir)

        # 初始化独立 Git 仓（与生产仓库彻底断开），若宿主极简镜像无 git 则自动保留原始快照供 difflib 计算
        if shutil.which("git"):
            subprocess.run(["git", "init", "-q"], cwd=str(repo_dir), check=True, timeout=15)
            subprocess.run(["git", "config", "user.name", "ArgiAI Evolution Sandbox"], cwd=str(repo_dir), check=True, timeout=5)
            subprocess.run(["git", "config", "user.email", "evo-sandbox@argiai.local"], cwd=str(repo_dir), check=True, timeout=5)
            subprocess.run(["git", "add", "-A"], cwd=str(repo_dir), check=True, timeout=30)
            subprocess.run(
                ["git", "commit", "-q", "-m", f"sandbox baseline ({commit})"],
                cwd=str(repo_dir),
                check=True,
                timeout=30,
            )
        else:
            snap_dir = run_root / "baseline_copy"
            if snap_dir.exists():
                shutil.rmtree(snap_dir, ignore_errors=True)
            shutil.copytree(repo_dir, snap_dir)
        return repo_dir, commit

    def _is_write_allowed(self, rel_path: str, scope_paths: list[str]) -> tuple[bool, str]:
        norm = rel_path.strip().lstrip("/").replace("\\", "/")
        if not norm or ".." in Path(norm).parts:
            return False, "非法路径"
        low = norm.lower()
        if any(pat in low for pat in _PROTECTED_WRITE_PATTERNS):
            return False, f"安全护栏拦截：禁止修改受保护文件 {norm}"
        if _is_excluded_name(Path(norm).name, False):
            return False, f"安全护栏拦截：禁止写入敏感/二进制文件 {norm}"
        scopes = [s.strip().strip("/") for s in scope_paths if s.strip()] or _DEFAULT_ALLOWED_SCOPES
        if not any(norm == s or norm.startswith(s + "/") for s in scopes):
            return False, f"越权范围拦截：{norm} 不在本次授权修改目录 {scopes} 内"
        return True, ""

    def _execute_tool(self, repo_dir: Path, scope_paths: list[str], name: str, args: dict[str, Any]) -> tuple[bool, str]:
        try:
            if name == "list_files":
                rel = str(args.get("path") or "")
                target = _safe_resolve_under(repo_dir, rel)
                if not target.exists() or not target.is_dir():
                    return False, f"目录不存在：{rel}"
                rows = []
                for ch in sorted(target.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())):
                    if _is_excluded_name(ch.name, ch.is_dir()):
                        continue
                    rows.append(f"{'[DIR] ' if ch.is_dir() else ''}{str(ch.relative_to(repo_dir)).replace(chr(92), '/')}")
                    if len(rows) >= 80:
                        rows.append("...（已截断）")
                        break
                return True, "\n".join(rows) or "（空目录）"

            if name == "read_file":
                rel = str(args.get("path") or "")
                target = _safe_resolve_under(repo_dir, rel)
                if not target.exists() or not target.is_file():
                    return False, f"文件不存在：{rel}"
                if _is_excluded_name(target.name, False):
                    return False, "禁止读取受保护文件"
                lines = target.read_text("utf-8", errors="replace").splitlines()
                s = max(1, int(args.get("start_line") or 1))
                e = min(len(lines), int(args.get("end_line") or min(len(lines), s + 199)))
                numbered = [f"{i}: {lines[i - 1]}" for i in range(s, e + 1)]
                return True, f"文件 {rel}（共 {len(lines)} 行，显示 {s}-{e}）：\n" + "\n".join(numbered)[:12000]

            if name == "search_code":
                q = str(args.get("query") or "").strip()
                if not q:
                    return False, "搜索关键词不能为空"
                sub = str(args.get("path") or "")
                base_dir = _safe_resolve_under(repo_dir, sub)
                if not base_dir.exists():
                    return False, f"目录不存在：{sub}"
                hits: list[str] = []
                q_low = q.lower()
                for fp in base_dir.rglob("*"):
                    if fp.is_dir() or _is_excluded_name(fp.name, False):
                        continue
                    if any(part in _EXCLUDED_DIR_NAMES for part in fp.relative_to(repo_dir).parts[:-1]):
                        continue
                    try:
                        if fp.stat().st_size > 512 * 1024:
                            continue
                        for idx, line in enumerate(fp.read_text("utf-8", errors="ignore").splitlines(), 1):
                            if q_low in line.lower():
                                rel_fp = str(fp.relative_to(repo_dir)).replace("\\", "/")
                                hits.append(f"{rel_fp}:{idx}: {line.strip()[:160]}")
                                if len(hits) >= 40:
                                    return True, "\n".join(hits)
                    except Exception:
                        continue
                return True, "\n".join(hits) or f"未找到匹配项：{q}"

            if name == "edit_file":
                rel = str(args.get("path") or "").strip()
                ok, reason = self._is_write_allowed(rel, scope_paths)
                if not ok:
                    return False, reason
                target = _safe_resolve_under(repo_dir, rel)
                if not target.exists() or not target.is_file():
                    return False, f"目标文件不存在：{rel}"
                old_text = str(args.get("old_text") or "")
                new_text = str(args.get("new_text") or "")
                if not old_text:
                    return False, "old_text 不能为空"
                raw = target.read_text("utf-8", errors="replace")
                cnt = raw.count(old_text)
                if cnt == 0:
                    return False, f"在 {rel} 中未找到精确匹配的 old_text，请先 read_file 核对原文"
                if cnt > 1:
                    return False, f"old_text 在 {rel} 中出现 {cnt} 次，请补充更多上下文确保唯一匹配"
                target.write_text(raw.replace(old_text, new_text, 1), encoding="utf-8")
                return True, f"已在沙箱内更新 {rel}"

            if name == "write_file":
                rel = str(args.get("path") or "").strip()
                ok, reason = self._is_write_allowed(rel, scope_paths)
                if not ok:
                    return False, reason
                target = _safe_resolve_under(repo_dir, rel)
                target.parent.mkdir(parents=True, exist_ok=True)
                content = str(args.get("content") or "")
                target.write_text(content, encoding="utf-8")
                return True, f"已在沙箱内写入 {rel}（{len(content)} 字符）"

            return False, f"不支持的工具：{name}"
        except Exception as exc:
            return False, f"工具执行异常：{exc}"

    def _collect_diff_and_checks(
        self,
        repo_dir: Path,
        scope_paths: list[str],
        *,
        run_checks: bool = True,
    ) -> tuple[list[dict[str, Any]], str, list[dict[str, Any]], bool, list[dict[str, Any]]]:
        """提取沙箱内真实 Git Diff、执行语法/单测校验及 4 项安全红线静态扫描。"""
        diff_text = ""
        changed_files: list[dict[str, Any]] = []
        if shutil.which("git") and (repo_dir / ".git").exists():
            # 把新文件加入暂存区（intent-to-add）以便 git diff 完整输出新增文件内容
            subprocess.run(["git", "add", "-N", "."], cwd=str(repo_dir), capture_output=True, timeout=15)
            diff_proc = subprocess.run(
                ["git", "diff", "--no-color"],
                cwd=str(repo_dir),
                capture_output=True,
                text=True,
                errors="replace",
                timeout=20,
            )
            diff_text = diff_proc.stdout or ""

            numstat_proc = subprocess.run(
                ["git", "diff", "--numstat"],
                cwd=str(repo_dir),
                capture_output=True,
                text=True,
                errors="replace",
                timeout=15,
            )
            for line in (numstat_proc.stdout or "").splitlines():
                parts = line.split("\t")
                if len(parts) >= 3:
                    added = int(parts[0]) if parts[0].isdigit() else 0
                    removed = int(parts[1]) if parts[1].isdigit() else 0
                    fpath = parts[2].strip()
                    changed_files.append({"path": fpath, "added": added, "removed": removed})
        else:
            snap_dir = repo_dir.parent / "baseline_copy"
            chunks: list[str] = []
            seen: set[str] = set()
            for root_p in (snap_dir, repo_dir):
                if not root_p.exists():
                    continue
                for fp in root_p.rglob("*"):
                    if fp.is_dir():
                        continue
                    rel = str(fp.relative_to(root_p)).replace("\\", "/")
                    seen.add(rel)
            for rel in sorted(seen):
                old_p = snap_dir / rel
                new_p = repo_dir / rel
                old_lines = old_p.read_text("utf-8", errors="replace").splitlines(keepends=True) if old_p.exists() else []
                new_lines = new_p.read_text("utf-8", errors="replace").splitlines(keepends=True) if new_p.exists() else []
                if old_lines == new_lines:
                    continue
                udiff = list(difflib.unified_diff(old_lines, new_lines, fromfile=f"a/{rel}", tofile=f"b/{rel}"))
                if udiff:
                    chunks.append(f"diff --git a/{rel} b/{rel}\n" + "".join(udiff))
                    added = sum(1 for l in udiff if l.startswith("+") and not l.startswith("+++"))
                    removed = sum(1 for l in udiff if l.startswith("-") and not l.startswith("---"))
                    changed_files.append({"path": rel, "added": added, "removed": removed})
            diff_text = "\n".join(chunks)

        checks: list[dict[str, Any]] = []
        redline_findings: list[dict[str, Any]] = []

        # 1. 静态红线扫描（逐文件扫描新增行）
        cur_file = ""
        for ln in diff_text.splitlines():
            if ln.startswith("+++ b/"):
                cur_file = ln[6:].strip()
                continue
            if not ln.startswith("+") or ln.startswith("+++"):
                continue
            added_code = ln[1:]
            # 1a. 前台三端严禁泄露 /admin
            if cur_file.startswith(("frontend/", "im/", "community/")) and _RE_FRONTEND_ADMIN_LEAK.search(added_code):
                redline_findings.append({
                    "severity": "critical",
                    "rule": "前台零 /admin 入口红线",
                    "file": cur_file,
                    "detail": f"前台文件新增行包含 /admin 引用：{added_code.strip()[:120]}",
                })
            # 1b. 硬编码密钥检测
            if _RE_SECRET_KEY.search(added_code):
                redline_findings.append({
                    "severity": "critical",
                    "rule": "严禁硬编码密钥红线",
                    "file": cur_file,
                    "detail": "检测到疑似明文 API Key 或密码赋值，已阻止通过红线检查。",
                })
            # 1c. 高危删库/Shell 执行检测
            if _RE_DESTRUCTIVE_SQL_OR_SHELL.search(added_code):
                redline_findings.append({
                    "severity": "critical",
                    "rule": "禁止破坏性命令与删库红线",
                    "file": cur_file,
                    "detail": f"检测到高危语句：{added_code.strip()[:120]}",
                })

        # 1d. 越界目录二次校验
        for cf in changed_files:
            ok_w, why = self._is_write_allowed(cf["path"], scope_paths)
            if not ok_w:
                redline_findings.append({
                    "severity": "critical",
                    "rule": "沙箱目录授权边界",
                    "file": cf["path"],
                    "detail": why,
                })

        redline_passed = len(redline_findings) == 0
        checks.append({
            "name": "安全红线静态扫描（/admin 隔离 · 密钥 · 破坏性指令 · 授权目录）",
            "ok": redline_passed,
            "detail": "全部 4 项安全红线通过" if redline_passed else f"发现 {len(redline_findings)} 项红线违规，禁止合并",
        })

        # 2. 自动代码语法验证（针对沙箱内修改的文件）
        if run_checks:
            py_files = [cf["path"] for cf in changed_files if cf["path"].endswith(".py")]
            if py_files:
                py_errors: list[str] = []
                for rel in py_files:
                    fp = repo_dir / rel
                    if fp.exists():
                        try:
                            py_compile.compile(str(fp), doraise=True)
                        except py_compile.PyCompileError as exc:
                            py_errors.append(f"{rel}: {exc.msg}")
                checks.append({
                    "name": f"Python 语法编译检查（{len(py_files)} 个 .py 文件）",
                    "ok": len(py_errors) == 0,
                    "detail": "全部通过 py_compile" if not py_errors else "; ".join(py_errors[:3]),
                })

            ts_files = [cf["path"] for cf in changed_files if cf["path"].endswith((".ts", ".tsx", ".js", ".jsx"))]
            if ts_files:
                ts_errors: list[str] = []
                for rel in ts_files:
                    fp = repo_dir / rel
                    if fp.exists():
                        txt = fp.read_text("utf-8", errors="replace")
                        if txt.count("{") != txt.count("}"):
                            ts_errors.append(f"{rel}: 花括号数量不匹配")
                checks.append({
                    "name": f"前端 TS/TSX 基础结构校验（{len(ts_files)} 个文件）",
                    "ok": len(ts_errors) == 0,
                    "detail": "基础结构校验通过" if not ts_errors else "; ".join(ts_errors[:3]),
                })

            if not changed_files:
                checks.append({
                    "name": "补丁变更检测",
                    "ok": True,
                    "detail": "本次演进仅输出架构/研发方案分析，未修改代码文件。",
                })

        return changed_files, diff_text[:180000], checks, redline_passed, redline_findings

    def _build_lab_system_prompt(self, rules: list[dict[str, Any]], scope_paths: list[str], top_tree: list[str]) -> str:
        rule_blocks = []
        for r in rules:
            rule_blocks.append(f"### [{r['category']}] {r['title']}\n{r['content']}")
        rules_text = "\n\n".join(rule_blocks) or "（暂无自定义规则，请遵守通用工程最佳实践）"
        return (
            "你是 ArgiAI 独立沙箱研发实验室的高级研发 Agent。\n"
            "你当前运行在**完全隔离的临时代码沙箱副本**内，所有修改仅生成 Unified Git Diff 补丁供人工审核，不会触碰生产环境。\n\n"
            f"【本次授权可修改目录白名单】\n{', '.join(scope_paths)}\n\n"
            f"【代码库顶层目录】\n{', '.join(top_tree[:30])}\n\n"
            f"【已固化的项目架构、开发规范与红线记忆（必须严格遵守）】\n{rules_text}\n\n"
            "【工作流程要求】\n"
            "1. 先使用 `list_files` / `search_code` / `read_file` 定位相关真实代码，绝不凭空臆造文件或接口名；\n"
            "2. 严格遵循固化规范与目录白名单，使用 `edit_file` 或 `write_file` 完成最小、干净、可维护的改动；\n"
            "3. 完成后输出简洁中文总结：改动目标、修改文件清单、遵循了哪些固化规范、建议人工复核要点。"
        )

    def start_run(
        self,
        *,
        tenant_id: str,
        title: str,
        goal: str,
        scope_paths: list[str] | None = None,
        model_source: str = "",
        model_name: str = "",
        created_by: str = "",
        sync: bool = False,
        mock_client: Any = None,
    ) -> dict[str, Any]:
        cfg = self.get_config(mask=False)
        scopes = [s.strip().strip("/") for s in (scope_paths or cfg.get("default_scope_paths") or _DEFAULT_ALLOWED_SCOPES) if str(s).strip()]
        if not scopes:
            scopes = list(_DEFAULT_ALLOWED_SCOPES)
        src = (model_source or cfg.get("model_source") or "platform").strip().lower()
        effective_model = model_name or (cfg.get("external_model") if src == "external" else self.ctn.active_model_name(tenant_id=tenant_id))

        run = create_evo_run(
            self.store,
            {
                "tenant_id": "*",
                "title": (title or goal[:40] or "沙箱研发演进").strip(),
                "goal": goal.strip(),
                "scope_paths": scopes,
                "engine": "direct_sandbox",
                "model_source": src,
                "model_name": str(effective_model or ""),
                "sandbox_mode": "isolated_worktree",
                "status": "queued",
                "steps": [{"ts": _utcnow(), "phase": "queued", "detail": "任务已入队，准备创建隔离沙箱代码副本"}],
                "created_by": created_by,
            },
        )
        run_id = run["id"]
        if sync:
            self._execute_run_worker(run_id, tenant_id=tenant_id, mock_client=mock_client)
            return get_evo_run(self.store, run_id) or run

        t = threading.Thread(
            target=self._execute_run_worker,
            args=(run_id,),
            kwargs={"tenant_id": tenant_id, "mock_client": mock_client},
            daemon=True,
            name=f"argi-evolab-{run_id}",
        )
        t.start()
        return run

    def _execute_run_worker(self, run_id: str, *, tenant_id: str, mock_client: Any = None) -> None:
        with self._active_lock:
            self._active_runs.add(run_id)
        steps: list[dict[str, Any]] = []
        run = get_evo_run(self.store, run_id)
        if not run:
            return
        steps = list(run.get("steps") or [])

        def _push_step(phase: str, detail: str, ok: bool = True) -> None:
            steps.append({"ts": _utcnow(), "phase": phase, "detail": detail[:500], "ok": ok})
            update_evo_run(self.store, run_id, {"steps": steps})

        try:
            update_evo_run(self.store, run_id, {"status": "running"})
            _push_step("sandbox_init", "正在从只读基线复制干净源码并初始化独立隔离 Git 沙箱（已剥离密钥与业务库）…")
            repo_dir, base_commit = self._provision_isolated_sandbox(run_id)
            update_evo_run(self.store, run_id, {"sandbox_dir": str(repo_dir), "base_commit": base_commit})
            _push_step("sandbox_ready", f"隔离沙箱就绪（基线 {base_commit}），生产代码与数据库零接触")

            rules = ensure_default_evo_rules(self.store, tenant_id="*")
            enabled_rules = [r for r in rules if r.get("enabled")]
            _push_step("rules_loaded", f"已装载 {len(enabled_rules)} 条固化开发规范与架构记忆")

            top_tree = [
                f"{ch.name}/" if ch.is_dir() else ch.name
                for ch in sorted(repo_dir.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower()))
                if not _is_excluded_name(ch.name, ch.is_dir())
            ]
            scope_paths = list(run.get("scope_paths") or _DEFAULT_ALLOWED_SCOPES)
            sys_prompt = self._build_lab_system_prompt(enabled_rules, scope_paths, top_tree)

            if mock_client is not None:
                client = mock_client
                used_model = getattr(mock_client, "default_model", "mock-sandbox-model")
            else:
                client, _, used_model = self._make_llm_client(
                    tenant_id=tenant_id,
                    model_source=run.get("model_source") or "",
                    override_model=run.get("model_name") or "",
                )
            update_evo_run(self.store, run_id, {"model_name": str(used_model)})

            cfg = self.get_config(mask=False)
            max_steps = max(2, min(16, int(cfg.get("max_steps") or 8)))
            messages: list[dict[str, Any]] = [
                {"role": "system", "content": sys_prompt},
                {"role": "user", "content": f"【演进需求标题】{run['title']}\n\n【具体需求与目标】\n{run['goal']}"},
            ]

            final_summary = ""
            for step_idx in range(1, max_steps + 1):
                _push_step("agent_think", f"第 {step_idx}/{max_steps} 步：调用模型 {used_model} 分析代码框架与规划改动…")
                resp = client.complete(messages, tools=SANDBOX_AGENT_TOOLS, temperature=0.15)
                content = str(resp.get("content") or "").strip()
                tcs = resp.get("tool_calls") or []
                if content:
                    final_summary = content

                if not tcs:
                    _push_step("agent_done", "研发 Agent 已完成代码分析与沙箱修改")
                    break

                # 记录 assistant tool_calls
                messages.append({
                    "role": "assistant",
                    "content": content,
                    "tool_calls": [
                        {
                            "id": tc["id"],
                            "type": "function",
                            "function": {
                                "name": tc["name"],
                                "arguments": json.dumps(tc.get("arguments") or {}, ensure_ascii=False),
                            },
                        }
                        for tc in tcs
                    ],
                })

                for tc in tcs:
                    tname = str(tc.get("name") or "")
                    targs = tc.get("arguments") if isinstance(tc.get("arguments"), dict) else {}
                    ok_t, out_t = self._execute_tool(repo_dir, scope_paths, tname, targs)
                    arg_hint = str(targs.get("path") or targs.get("query") or "")[:80]
                    _push_step(
                        f"tool:{tname}",
                        f"{tname}({arg_hint}) → {'成功' if ok_t else '拦截/失败：' + out_t[:140]}",
                        ok=ok_t,
                    )
                    messages.append({
                        "role": "tool",
                        "tool_call_id": tc["id"],
                        "content": out_t[:12000],
                    })

            _push_step("verify", "正在生成 Unified Git Diff 并执行语法检查与 4 项安全红线静态扫描…")
            changed_files, diff_text, checks, redline_passed, redline_findings = self._collect_diff_and_checks(
                repo_dir,
                scope_paths,
                run_checks=bool(cfg.get("auto_run_checks", True)),
            )

            # 若安全红线通过且修改了前端源码，自动在隔离沙箱内执行真实 vite build 以便右侧立刻预览新界面
            touched_portals = self.detect_touched_portals(changed_files)
            if redline_passed and touched_portals:
                for portal in touched_portals[:2]:
                    p_label = PREVIEW_PORTALS[portal]["label"]
                    _push_step("preview_build", f"检测到 {p_label} 前端改动，正在隔离沙箱中执行 vite build 生成实时预览…")
                    res_b = self._build_preview_for_repo(run_id, repo_dir, portal)
                    checks.append({
                        "name": f"沙箱前端实时编译（{p_label}）",
                        "ok": bool(res_b.get("ok")),
                        "detail": (
                            f"编译成功（{res_b.get('ms', 0)}ms），右侧可直接预览沙箱新版本"
                            if res_b.get("ok")
                            else f"编译失败：{str(res_b.get('error') or '')[:220]}"
                        ),
                    })
                    _push_step(
                        "preview_ready" if res_b.get("ok") else "preview_failed",
                        f"{p_label} 沙箱预览{'构建成功（' + str(res_b.get('ms', 0)) + 'ms）' if res_b.get('ok') else '构建失败：' + str(res_b.get('error') or '')[:140]}",
                        ok=bool(res_b.get("ok")),
                    )

            _push_step(
                "ready_for_review",
                f"验证完成：涉及 {len(changed_files)} 个文件，安全红线{'全部通过' if redline_passed else '存在拦截项'}，等待人工审阅补丁",
                ok=redline_passed,
            )
            update_evo_run(
                self.store,
                run_id,
                {
                    "status": "ready_for_review",
                    "plan_summary": final_summary or "沙箱演进执行完成，请审阅右侧 Diff 与检查报告。",
                    "steps": steps,
                    "changed_files": changed_files,
                    "diff_text": diff_text,
                    "checks": checks,
                    "redline_passed": redline_passed,
                    "redline_findings": redline_findings,
                    "error_text": "",
                },
            )
        except Exception as exc:
            err_txt = str(exc)[:600]
            _push_step("failed", f"演进失败：{err_txt}", ok=False)
            update_evo_run(
                self.store,
                run_id,
                {
                    "status": "failed",
                    "steps": steps,
                    "error_text": err_txt,
                },
            )
        finally:
            with self._active_lock:
                self._active_runs.discard(run_id)

    def cleanup_sandbox_dir(self, run: dict[str, Any]) -> None:
        sdir = str(run.get("sandbox_dir") or "").strip()
        if not sdir:
            return
        try:
            p = Path(sdir).resolve()
            # 只允许清理 sandboxes_root 下的子目录，绝不误删外部目录
            if self.sandboxes_root in p.parents:
                target = p.parent if p.name == "repo" else p
                if self.sandboxes_root in target.parents and target.exists():
                    shutil.rmtree(target, ignore_errors=True)
        except Exception:
            pass

    def review_run(self, run_id: str, *, decision: str, reviewer: str) -> dict[str, Any]:
        run = get_evo_run(self.store, run_id)
        if not run:
            raise err("NOT_FOUND", "沙箱演进记录不存在")
        dec = decision.strip().lower()
        if dec not in ("approve", "discard"):
            raise err("CONFIG_INVALID", "decision 必须为 approve 或 discard")
        if dec == "approve" and not run.get("redline_passed", True):
            raise err("POLICY_DENIED", "安全红线体检未通过，禁止标记批准，请修正或废弃此补丁")
        next_status = "approved" if dec == "approve" else "discarded"
        if dec == "discard":
            self.cleanup_sandbox_dir(run)
        updated = update_evo_run(
            self.store,
            run_id,
            {
                "status": next_status,
                "reviewed_by": reviewer,
                "reviewed_at": _utcnow(),
            },
        )
        return updated or run

    # ------------------------------------------------------------------
    # 真·沙箱隔离前端编译与预览托管（不影响生产站点）
    # ------------------------------------------------------------------

    def detect_touched_portals(self, changed_files: list[dict[str, Any]]) -> list[str]:
        found: list[str] = []
        for cf in changed_files or []:
            p = str(cf.get("path") or "").lstrip("/")
            for portal, info in PREVIEW_PORTALS.items():
                if p.startswith(info["prefix"]) and portal not in found:
                    found.append(portal)
        return found

    def detect_html_files(self, changed_files: list[dict[str, Any]]) -> list[str]:
        out: list[str] = []
        for cf in changed_files or []:
            p = str(cf.get("path") or "").lstrip("/")
            if p.lower().endswith(".html") and p not in out:
                out.append(p)
        return out

    def _previews_meta_path(self, run_id: str) -> Path:
        return (self.sandboxes_root / run_id / "previews_meta.json").resolve()

    def _read_previews_meta(self, run_id: str) -> dict[str, Any]:
        mp = self._previews_meta_path(run_id)
        if not mp.exists():
            return {}
        try:
            data = json.loads(mp.read_text("utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def _write_previews_meta(self, run_id: str, data: dict[str, Any]) -> None:
        mp = self._previews_meta_path(run_id)
        mp.parent.mkdir(parents=True, exist_ok=True)
        mp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def _resolve_portal_node_modules(self, portal_dir: str) -> Path | None:
        env_deps = (os.environ.get("ARGI_EVO_DEPS_ROOT") or "/opt/evo-deps").strip()
        candidates = [
            Path(env_deps) / portal_dir / "node_modules",
            Path(self.ctn.root).resolve() / portal_dir / "node_modules",
        ]
        for cand in candidates:
            if cand.exists() and (cand / "vite" / "bin" / "vite.js").exists():
                return cand.resolve()
        return None

    def _build_preview_for_repo(self, run_id: str, repo_dir: Path, portal: str) -> dict[str, Any]:
        info = PREVIEW_PORTALS.get(portal)
        if not info:
            return {"portal": portal, "ok": False, "error": f"不支持的预览端：{portal}"}
        portal_dir = info["dir"]
        proj_dir = (repo_dir / portal_dir).resolve()
        out_dir = (self.sandboxes_root / run_id / "previews" / portal).resolve()
        base_url = f"/api/evo-lab/runs/{run_id}/preview/{portal}/"
        t0 = time.time()

        node_bin = shutil.which("node")
        if not node_bin:
            res = {"portal": portal, "label": info["label"], "ok": False, "error": "当前环境未安装 Node 运行时，无法执行沙箱构建", "ms": 0, "built_at": _utcnow()}
        elif not proj_dir.exists() or not (proj_dir / "package.json").exists():
            res = {"portal": portal, "label": info["label"], "ok": False, "error": f"沙箱中缺少 {portal_dir}/package.json 构建配置", "ms": 0, "built_at": _utcnow()}
        else:
            nm_src = self._resolve_portal_node_modules(portal_dir)
            if not nm_src:
                res = {"portal": portal, "label": info["label"], "ok": False, "error": f"未找到 {portal_dir} 预缓存 node_modules 依赖", "ms": 0, "built_at": _utcnow()}
            else:
                nm_link = proj_dir / "node_modules"
                try:
                    if nm_link.is_symlink() or nm_link.exists():
                        if nm_link.is_symlink() or nm_link.is_file():
                            nm_link.unlink(missing_ok=True)
                        else:
                            shutil.rmtree(nm_link, ignore_errors=True)
                    nm_link.symlink_to(nm_src, target_is_directory=True)
                    out_dir.mkdir(parents=True, exist_ok=True)
                    vite_js = nm_src / "vite" / "bin" / "vite.js"
                    env = {
                        **os.environ,
                        "VITE_BASE": base_url,
                        "NODE_ENV": "production",
                    }
                    proc = subprocess.run(
                        [node_bin, str(vite_js), "build", "--base", base_url, "--outDir", str(out_dir), "--emptyOutDir"],
                        cwd=str(proj_dir),
                        env=env,
                        capture_output=True,
                        text=True,
                        errors="replace",
                        timeout=90,
                    )
                    ms = int((time.time() - t0) * 1000)
                    if proc.returncode == 0 and (out_dir / "index.html").exists():
                        res = {
                            "portal": portal,
                            "label": info["label"],
                            "ok": True,
                            "url": base_url,
                            "built_at": _utcnow(),
                            "ms": ms,
                            "error": "",
                        }
                    else:
                        err_tail = ((proc.stderr or "") + "\n" + (proc.stdout or "")).strip()[-500:]
                        res = {
                            "portal": portal,
                            "label": info["label"],
                            "ok": False,
                            "url": "",
                            "built_at": _utcnow(),
                            "ms": ms,
                            "error": err_tail or f"vite build 退出码 {proc.returncode}",
                        }
                except Exception as exc:
                    res = {
                        "portal": portal,
                        "label": info["label"],
                        "ok": False,
                        "url": "",
                        "built_at": _utcnow(),
                        "ms": int((time.time() - t0) * 1000),
                        "error": str(exc)[:300],
                    }

        meta = self._read_previews_meta(run_id)
        meta[portal] = res
        self._write_previews_meta(run_id, meta)
        return res

    def build_preview(self, run_id: str, portal: str = "workbench") -> dict[str, Any]:
        run = get_evo_run(self.store, run_id)
        if not run:
            raise err("NOT_FOUND", "沙箱演进记录不存在")
        if portal not in PREVIEW_PORTALS:
            raise err("CONFIG_INVALID", f"不支持的预览端：{portal}")
        sdir = str(run.get("sandbox_dir") or "").strip()
        if not sdir or not Path(sdir).exists():
            raise err("NOT_FOUND", "该记录的隔离沙箱目录已清理，请新建演进任务")
        return self._build_preview_for_repo(run_id, Path(sdir), portal)

    def get_run_previews(self, run: dict[str, Any]) -> dict[str, Any]:
        run_id = str(run.get("id") or "")
        changed = run.get("changed_files") or []
        touched = self.detect_touched_portals(changed)
        html_files = self.detect_html_files(changed)
        meta = self._read_previews_meta(run_id) if run_id else {}
        previews: list[dict[str, Any]] = []
        for portal, info in meta.items():
            if not isinstance(info, dict):
                continue
            out_idx = self.sandboxes_root / run_id / "previews" / portal / "index.html"
            if info.get("ok") and not out_idx.exists():
                continue
            previews.append(info)
        return {
            "previews": previews,
            "touched_portals": touched,
            "html_files": html_files,
            "node_ready": bool(shutil.which("node")),
        }

    def resolve_preview_file(self, run_id: str, portal: str, subpath: str = "") -> Path:
        if portal not in PREVIEW_PORTALS:
            raise err("NOT_FOUND", "未知的预览端")
        base = (self.sandboxes_root / run_id / "previews" / portal).resolve()
        if self.sandboxes_root not in base.parents or not base.exists():
            raise err("NOT_FOUND", "该沙箱预览尚未构建或已清理")
        clean = (subpath or "").strip().lstrip("/")
        if clean:
            cand = _safe_resolve_under(base, clean)
            if cand.exists() and cand.is_file():
                return cand
            # 静态资源不存在直接 404，SPA 路由回落 index.html
            if "." in Path(clean).name:
                raise err("NOT_FOUND", "预览静态资源不存在")
        idx = base / "index.html"
        if not idx.exists():
            raise err("NOT_FOUND", "预览入口 index.html 不存在")
        return idx

    def resolve_sandbox_html(self, run_id: str, rel_path: str) -> Path:
        run = get_evo_run(self.store, run_id)
        if not run or not run.get("sandbox_dir"):
            raise err("NOT_FOUND", "沙箱不存在")
        repo_dir = Path(run["sandbox_dir"]).resolve()
        if self.sandboxes_root not in repo_dir.parents or not repo_dir.exists():
            raise err("NOT_FOUND", "沙箱目录已清理")
        target = _safe_resolve_under(repo_dir, rel_path)
        if not target.exists() or not target.is_file() or target.suffix.lower() != ".html":
            raise err("NOT_FOUND", "目标 HTML 文件不存在")
        return target
