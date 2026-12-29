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
    list_evo_runs,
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

# 严禁进入沙箱拷贝的敏感/二进制大文件（保留 .png/.jpg/.webp/.svg/.woff/.woff2 等前端静态资源，避免沙箱编译预览裂图）
_EXCLUDED_COPY_SUFFIXES = (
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
)

# 禁止 Agent 当作文本读取/检索/改写的二进制资源后缀
_EXCLUDED_TEXT_SUFFIXES = _EXCLUDED_COPY_SUFFIXES + (
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".ico",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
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
    "max_steps": 16,
    "auto_run_checks": True,
    "default_scope_paths": [
        "backend/app",
        "frontend/src",
        "im/src",
        "community/src",
        "admin/src",
        "docs",
    ],
}

_RE_EDIT_INTENT = re.compile(r"(改|换|加|添|删|去|调|修|写|替换|新增|移除|隐藏|显示|颜色|样式|文案|标题|按钮|页面|组件|布局)")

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
            "description": "在隔离沙箱代码库的目录或单个文件中按关键词/正则（支持 | 或匹配）检索代码，返回命中行号与前后上下文。",
            "parameters": {
                "type": "object",
                "required": ["query"],
                "properties": {
                    "query": {"type": "string", "description": "搜索关键词或正则表达式（如 `今天要处理|<h3`）"},
                    "path": {"type": "string", "description": "可选，限定子目录或单个文件路径"},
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


def _is_excluded_name(name: str, is_dir: bool, *, allow_assets: bool = False) -> bool:
    if is_dir:
        return name in _EXCLUDED_DIR_NAMES
    low = name.lower()
    if low in _EXCLUDED_FILE_NAMES or low.startswith(".env."):
        return True
    suffixes = _EXCLUDED_COPY_SUFFIXES if allow_assets else _EXCLUDED_TEXT_SUFFIXES
    return any(low.endswith(suf) for suf in suffixes)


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
        self._cancel_flags: set[str] = set()
        self._reap_orphan_runs()

    def _reap_orphan_runs(self) -> int:
        """容器启动/服务初始化时自动回收因重启中断的孤儿 queued/running 任务，防止永久锁死输入框。"""
        reaped = 0
        try:
            for st in ("queued", "running"):
                for item in list_evo_runs(self.store, tenant_id="*", status=st, limit=100):
                    rid = str(item.get("id") or "")
                    if not rid:
                        continue
                    with self._active_lock:
                        if rid in self._active_runs:
                            continue
                    self._mark_run_interrupted(item, "后端服务重启导致该轮执行中断，可直接重新发送继续")
                    reaped += 1
        except Exception:
            pass
        return reaped

    def _mark_run_interrupted(self, run: dict[str, Any], reason: str) -> dict[str, Any]:
        rid = str(run.get("id") or "")
        thread = self._read_thread(rid, run)
        turns = list(thread.get("turns") or [])
        has_prev_done = any(t.get("status") == "done" for t in turns[:-1]) if len(turns) > 1 else False
        if turns and turns[-1].get("status") in ("queued", "running"):
            turns[-1]["status"] = "failed"
            turns[-1]["finished_at"] = _utcnow()
            turns[-1]["error_text"] = reason
            steps = list(turns[-1].get("steps") or [])
            steps.append({"ts": _utcnow(), "phase": "interrupted", "detail": reason, "ok": False})
            turns[-1]["steps"] = steps
            thread["turns"] = turns
            self._write_thread(rid, thread)
        else:
            steps = list(run.get("steps") or [])
            steps.append({"ts": _utcnow(), "phase": "interrupted", "detail": reason, "ok": False})
        next_status = "ready_for_review" if has_prev_done else "failed"
        updated = update_evo_run(
            self.store,
            rid,
            {"status": next_status, "steps": steps, "error_text": reason},
        )
        return updated or run

    def reconcile_if_orphan(self, run: dict[str, Any]) -> dict[str, Any]:
        """读取/续改时兜底校验：若数据库仍为 running/queued 但本进程无活跃线程且超 8 秒未更新，自动解除卡死。"""
        if run.get("status") not in ("queued", "running"):
            return run
        rid = str(run.get("id") or "")
        with self._active_lock:
            if rid in self._active_runs:
                return run
        try:
            upd = datetime.fromisoformat(str(run.get("updated_at") or "").replace("Z", "+00:00"))
            age_s = (datetime.now(UTC) - upd).total_seconds()
            if age_s < 8:
                return run
        except Exception:
            pass
        return self._mark_run_interrupted(run, "检测到该轮任务后台线程已退出（可能因重启中断），已自动解除阻塞，可重新发送")

    def cancel_run(self, run_id: str) -> dict[str, Any]:
        """用户手动中止卡住或耗时过长的沙箱任务，立即释放输入框。"""
        run = get_evo_run(self.store, run_id)
        if not run:
            raise err("NOT_FOUND", "沙箱对话记录不存在")
        with self._active_lock:
            self._cancel_flags.add(run_id)
            self._active_runs.discard(run_id)
        if run.get("status") in ("queued", "running"):
            return self._mark_run_interrupted(run, "已由管理员手动中止本轮执行，可直接修改指令重发")
        return run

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
            clean["max_steps"] = max(4, min(24, int(patch["max_steps"])))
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

    def _git_head_full(self, path: Path) -> str:
        try:
            proc = subprocess.run(
                ["git", "rev-parse", "HEAD"],
                cwd=str(path),
                capture_output=True,
                text=True,
                timeout=4,
            )
            if proc.returncode == 0:
                return proc.stdout.strip()[:64]
        except Exception:
            pass
        return ""

    def _provision_isolated_sandbox(self, run_id: str) -> tuple[Path, str, str]:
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
                # allow_assets=True：完整保留 public/ 与 src/ 下的 png/jpg/svg/webp/woff2 等前端静态资源，避免沙箱编译预览裂图
                if _is_excluded_name(entry.name, is_dir, allow_assets=True):
                    continue
                target = dst / entry.name
                if is_dir:
                    target.mkdir(parents=True, exist_ok=True)
                    _copy_tree(entry, target, depth + 1)
                else:
                    try:
                        if entry.stat().st_size <= 5 * 1024 * 1024:
                            # 使用 copyfile 而非 copy2：即使基线镜像为只读 0444，沙箱内副本仍可正常编辑与清理
                            shutil.copyfile(entry, target)
                    except Exception:
                        pass

        _copy_tree(base, repo_dir)

        # 写入沙箱专用 .gitignore（不带尾部斜杠，同时忽略目录与 node_modules 软链），避免污染多轮 Git Diff 与红线检查
        gi_path = repo_dir / ".gitignore"
        gi_extra = "\n# evo-sandbox auto ignore\nnode_modules\n**/node_modules\ndist\n**/dist\n.DS_Store\n"
        try:
            existing_gi = gi_path.read_text("utf-8", errors="replace") if gi_path.exists() else ""
            if "evo-sandbox auto ignore" not in existing_gi:
                gi_path.write_text(existing_gi.rstrip() + gi_extra, encoding="utf-8")
        except Exception:
            pass

        base_sha = ""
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
            base_sha = self._git_head_full(repo_dir)
        else:
            snap_dir = run_root / "baseline_copy"
            if snap_dir.exists():
                shutil.rmtree(snap_dir, ignore_errors=True)
            shutil.copytree(repo_dir, snap_dir)
        return repo_dir, commit, base_sha

    def _git_commit_turn(self, repo_dir: Path, turn_idx: int, label: str) -> tuple[str, bool]:
        """将当前轮次沙箱改动提交为隔离 Git 检查点（不影响生产仓），返回 (commit_sha, had_changes)。"""
        if not (shutil.which("git") and (repo_dir / ".git").exists()):
            return "", False
        try:
            subprocess.run(["git", "add", "-A"], cwd=str(repo_dir), capture_output=True, timeout=20)
            st = subprocess.run(["git", "status", "--porcelain"], cwd=str(repo_dir), capture_output=True, text=True, timeout=10)
            if not (st.stdout or "").strip():
                return self._git_head_full(repo_dir), False
            msg = f"turn-{turn_idx}: {(label or 'sandbox edit').replace(chr(10), ' ')[:72]}"
            subprocess.run(["git", "commit", "-q", "-m", msg], cwd=str(repo_dir), capture_output=True, check=True, timeout=20)
            return self._git_head_full(repo_dir), True
        except Exception:
            return self._git_head_full(repo_dir), False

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
                base_target = _safe_resolve_under(repo_dir, sub)
                if not base_target.exists():
                    return False, f"路径不存在：{sub}"
                try:
                    rx = re.compile(q, re.IGNORECASE)
                except re.error:
                    rx = re.compile(re.escape(q), re.IGNORECASE)

                # 支持传入单个文件或目录（此前对文件调用 rglob("*") 会误返回空列表）
                if base_target.is_file():
                    candidates = [base_target]
                else:
                    candidates = [
                        fp
                        for fp in base_target.rglob("*")
                        if fp.is_file()
                        and not _is_excluded_name(fp.name, False)
                        and not any(part in _EXCLUDED_DIR_NAMES for part in fp.relative_to(repo_dir).parts[:-1])
                    ]

                matches: list[tuple[str, int, list[str]]] = []
                for fp in candidates:
                    try:
                        if _is_excluded_name(fp.name, False) or fp.stat().st_size > 512 * 1024:
                            continue
                        lines = fp.read_text("utf-8", errors="ignore").splitlines()
                        rel_fp = str(fp.relative_to(repo_dir)).replace("\\", "/")
                        for idx, line in enumerate(lines, 1):
                            if rx.search(line):
                                lo = max(1, idx - 2)
                                hi = min(len(lines), idx + 2)
                                ctx = [
                                    f"{'>' if ln == idx else ' '} {ln}: {lines[ln - 1][:180]}"
                                    for ln in range(lo, hi + 1)
                                ]
                                matches.append((rel_fp, idx, ctx))
                                if len(matches) >= 30:
                                    break
                        if len(matches) >= 30:
                            break
                    except Exception:
                        continue
                if not matches:
                    return True, f"未找到匹配项：{q}（范围：{sub or '全仓'}，建议换更短关键词或用 | 组合多个候选词）"
                if len(matches) <= 10:
                    blocks = [f"[{fp}:{ln}]\n" + "\n".join(ctx) for fp, ln, ctx in matches]
                    return True, f"共命中 {len(matches)} 处（含前后2行上下文）：\n" + "\n\n".join(blocks)[:11000]
                compact = [f"{fp}:{ln}: {ctx[min(2, len(ctx)-1)].split(':', 1)[-1].strip()}" for fp, ln, ctx in matches]
                return True, f"共命中 {len(matches)} 处：\n" + "\n".join(compact)[:11000]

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
        base_sha: str = "",
        run_checks: bool = True,
    ) -> tuple[list[dict[str, Any]], str, list[dict[str, Any]], bool, list[dict[str, Any]]]:
        """提取沙箱内真实累计 Git Diff（支持多轮检查点）、执行语法/单测校验及 4 项安全红线静态扫描。"""
        diff_text = ""
        changed_files: list[dict[str, Any]] = []
        if shutil.which("git") and (repo_dir / ".git").exists():
            # 把新文件加入暂存区（intent-to-add）以便 git diff 完整输出新增文件内容
            subprocess.run(["git", "add", "-N", "."], cwd=str(repo_dir), capture_output=True, timeout=15)
            diff_cmd = ["git", "diff", "--no-color", base_sha] if base_sha else ["git", "diff", "--no-color"]
            numstat_cmd = ["git", "diff", "--numstat", base_sha] if base_sha else ["git", "diff", "--numstat"]
            diff_proc = subprocess.run(
                diff_cmd,
                cwd=str(repo_dir),
                capture_output=True,
                text=True,
                errors="replace",
                timeout=20,
            )
            diff_text = diff_proc.stdout or ""

            numstat_proc = subprocess.run(
                numstat_cmd,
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

    def _thread_path(self, run_id: str) -> Path:
        return (self.sandboxes_root / run_id / "thread.json").resolve()

    def _read_thread(self, run_id: str, run: dict[str, Any] | None = None) -> dict[str, Any]:
        tp = self._thread_path(run_id)
        if tp.exists():
            try:
                data = json.loads(tp.read_text("utf-8"))
                if isinstance(data, dict):
                    data.setdefault("base_sha", "")
                    data.setdefault("turns", [])
                    data.setdefault("checkpoints", [])
                    return data
            except Exception:
                pass
        # 兼容早期单轮历史记录：动态构造首轮会话结构
        if run:
            return {
                "base_sha": "",
                "turns": [
                    {
                        "turn_id": "T1",
                        "idx": 1,
                        "user_message": str(run.get("goal") or ""),
                        "assistant_reply": str(run.get("plan_summary") or ""),
                        "status": str(run.get("status") or "ready_for_review"),
                        "started_at": str(run.get("created_at") or ""),
                        "finished_at": str(run.get("updated_at") or ""),
                        "steps": list(run.get("steps") or []),
                        "changed_files": list(run.get("changed_files") or []),
                        "commit_sha": "",
                        "error_text": str(run.get("error_text") or ""),
                    }
                ],
                "checkpoints": [],
            }
        return {"base_sha": "", "turns": [], "checkpoints": []}

    def _write_thread(self, run_id: str, data: dict[str, Any]) -> None:
        tp = self._thread_path(run_id)
        tp.parent.mkdir(parents=True, exist_ok=True)
        tp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def get_run_thread_info(self, run: dict[str, Any]) -> dict[str, Any]:
        run_id = str(run.get("id") or "")
        thread = self._read_thread(run_id, run) if run_id else {"base_sha": "", "turns": [], "checkpoints": []}
        sdir = str(run.get("sandbox_dir") or "").strip()
        repo_ok = bool(sdir and Path(sdir).exists())
        status = str(run.get("status") or "")
        cps = list(thread.get("checkpoints") or [])
        return {
            "turns": list(thread.get("turns") or []),
            "checkpoints": cps,
            "base_sha": str(thread.get("base_sha") or ""),
            "can_continue": bool(repo_ok and status not in ("discarded", "queued", "running")),
            "can_rollback": bool(repo_ok and status not in ("discarded", "queued", "running") and len(cps) > 1),
        }

    def _build_lab_system_prompt(self, rules: list[dict[str, Any]], scope_paths: list[str], top_tree: list[str]) -> str:
        rule_blocks = []
        for r in rules:
            rule_blocks.append(f"### [{r['category']}] {r['title']}\n{r['content']}")
        rules_text = "\n\n".join(rule_blocks) or "（暂无自定义规则，请遵守通用工程最佳实践）"
        return (
            "你是 ArgiAI 独立沙箱研发实验室的高级全栈研发 Agent。\n"
            "你当前运行在**完全隔离的临时代码沙箱副本**内，所有修改仅作用于该隔离沙箱并自动编译供右侧预览，绝不触碰生产环境。\n\n"
            "【核心交互原则 — 必须严格遵守】\n"
            "1. **快准狠、少废话**：用户会直接用日常大白话提需求（不会给文件路径）。`search_code` 支持传单个文件或目录、支持 `|` 正则且自动附带前后上下文——拿到精确行后**立刻调用 `edit_file` 完成修改**，简单改文案/样式务必在 **2~3 轮内改完并收尾**，不要反复空搜或多余复查。\n"
            "2. **严禁光分析不改代码**：只要用户表达了修改/调整/新增意图，就必须在沙箱内实际调用 `edit_file` / `write_file` 落盘改动。若用户凭记忆描述的旧文案与源码略有出入（例如说「欢迎标题」而源码是「今天要处理什么工作？」），结合上下文直接定位对应组件改掉并简明说明即可。\n"
            "3. **同一会话连续迭代**：多轮对话共享同一个沙箱目录，你在前一轮改过的内容已经真实存在于当前沙箱文件里，后续轮次直接读取并继续修改即可。\n"
            "4. **回复简洁直白**：改完后用 2~4 行简洁中文说明「改了什么文件、改成了什么」，不要输出冗长八股文或超宽 Markdown 表格。\n\n"
            "【ArgiAI 四端高频文件速查地图】\n"
            "- AI 工作台（`frontend/src/`）：\n"
            "  - `frontend/src/components/WorkspaceChat.tsx`：主对话区、新对话空状态欢迎主标题（`messages.length === 0` 分支的 `<h3>`）与快捷提示词、输入框与模型切换\n"
            "  - `frontend/src/components/Sidebar.tsx`：左侧导航栏、会话列表、行业工作区入口、积分余额卡片\n"
            "  - `frontend/src/components/ProjectsView.tsx`：项目列表、项目详情、专属知识库与交付物\n"
            "  - `frontend/src/components/TasksView.tsx`：任务中心\n"
            "  - `frontend/src/components/LoginPage.tsx`：工作台登录页\n"
            "  - `frontend/src/components/BrandMark.tsx`：ARGI 品牌图标\n"
            "- Argi IM（`im/src/`）：`im/src/App.tsx`、`im/src/components/`（群聊、私聊、通讯录、数字员工）\n"
            "- 阿吉社区（`community/src/`）：`community/src/way/`（首页、频道、活动、圈子、详情页）、`community/src/data/`\n"
            "- 管理后台（`admin/src/`）：`admin/src/App.tsx`、`admin/src/components/`\n"
            "- 后端接口（`backend/app/`）：`backend/app/routers/`、`backend/app/core/`、`backend/app/store/`\n\n"
            f"【本次授权可修改目录白名单】\n{', '.join(scope_paths)}\n\n"
            f"【代码库顶层目录】\n{', '.join(top_tree[:30])}\n\n"
            f"【已固化的项目架构、开发规范与红线记忆（必须严格遵守）】\n{rules_text}"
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

        now = _utcnow()
        clean_goal = goal.strip()
        run = create_evo_run(
            self.store,
            {
                "tenant_id": "*",
                "title": (title or clean_goal.splitlines()[0][:36] or "沙箱研发对话").strip(),
                "goal": clean_goal,
                "scope_paths": scopes,
                "engine": "direct_sandbox",
                "model_source": src,
                "model_name": str(effective_model or ""),
                "sandbox_mode": "isolated_worktree",
                "status": "queued",
                "steps": [{"ts": now, "phase": "queued", "detail": "任务已入队，准备创建隔离沙箱代码副本"}],
                "created_by": created_by,
            },
        )
        run_id = run["id"]
        self._write_thread(
            run_id,
            {
                "base_sha": "",
                "turns": [
                    {
                        "turn_id": "T1",
                        "idx": 1,
                        "user_message": clean_goal,
                        "assistant_reply": "",
                        "status": "queued",
                        "started_at": now,
                        "finished_at": "",
                        "steps": [{"ts": now, "phase": "queued", "detail": "任务已入队，准备创建隔离沙箱代码副本"}],
                        "changed_files": [],
                        "commit_sha": "",
                        "error_text": "",
                    }
                ],
                "checkpoints": [],
            },
        )
        if sync:
            self._execute_turn_worker(
                run_id,
                turn_idx=1,
                user_message=clean_goal,
                is_first_turn=True,
                tenant_id=tenant_id,
                mock_client=mock_client,
            )
            return get_evo_run(self.store, run_id) or run

        t = threading.Thread(
            target=self._execute_turn_worker,
            args=(run_id,),
            kwargs={
                "turn_idx": 1,
                "user_message": clean_goal,
                "is_first_turn": True,
                "tenant_id": tenant_id,
                "mock_client": mock_client,
            },
            daemon=True,
            name=f"argi-evolab-{run_id}-t1",
        )
        t.start()
        return run

    def continue_run(
        self,
        run_id: str,
        *,
        tenant_id: str,
        message: str,
        scope_paths: list[str] | None = None,
        model_source: str = "",
        model_name: str = "",
        sync: bool = False,
        mock_client: Any = None,
    ) -> dict[str, Any]:
        """在同一对话沙箱中发起下一轮连续修改：复用已修改的代码目录与完整历史上下文，绝不重开新记录。"""
        msg = (message or "").strip()
        if not msg:
            raise err("CONFIG_INVALID", "请输入需要修改或继续调整的内容")
        run = get_evo_run(self.store, run_id)
        if not run:
            raise err("NOT_FOUND", "沙箱对话记录不存在")
        if run.get("status") == "discarded":
            raise err("POLICY_DENIED", "该沙箱会话已废弃并清理，请点「新对话」开启新沙箱")
        with self._active_lock:
            if run_id in self._active_runs or run.get("status") in ("queued", "running"):
                raise err("CONFLICT", "当前沙箱正在执行上一条指令，请等待完成后再发下一条")

        sdir = str(run.get("sandbox_dir") or "").strip()
        if not sdir or not Path(sdir).exists():
            raise err("NOT_FOUND", "该会话的隔离沙箱目录已清理，请点「新对话」开启新沙箱")

        thread = self._read_thread(run_id, run)
        turns = list(thread.get("turns") or [])
        next_idx = (max((int(t.get("idx") or 0) for t in turns), default=0)) + 1
        now = _utcnow()
        new_turn = {
            "turn_id": f"T{next_idx}",
            "idx": next_idx,
            "user_message": msg,
            "assistant_reply": "",
            "status": "running",
            "started_at": now,
            "finished_at": "",
            "steps": [{"ts": now, "phase": "continue_queued", "detail": f"第 {next_idx} 轮续改已入队，复用当前隔离沙箱目录"}],
            "changed_files": [],
            "commit_sha": "",
            "error_text": "",
        }
        turns.append(new_turn)
        thread["turns"] = turns
        self._write_thread(run_id, thread)

        patch_run: dict[str, Any] = {
            "status": "running",
            "steps": list(new_turn["steps"]),
            "error_text": "",
        }
        if scope_paths:
            clean_scopes = [s.strip().strip("/") for s in scope_paths if str(s).strip()]
            if clean_scopes:
                patch_run["scope_paths"] = clean_scopes
        if model_source:
            patch_run["model_source"] = model_source.strip().lower()
        if model_name:
            patch_run["model_name"] = model_name.strip()
        updated = update_evo_run(self.store, run_id, patch_run) or run

        if sync:
            self._execute_turn_worker(
                run_id,
                turn_idx=next_idx,
                user_message=msg,
                is_first_turn=False,
                tenant_id=tenant_id,
                mock_client=mock_client,
            )
            return get_evo_run(self.store, run_id) or updated

        t = threading.Thread(
            target=self._execute_turn_worker,
            args=(run_id,),
            kwargs={
                "turn_idx": next_idx,
                "user_message": msg,
                "is_first_turn": False,
                "tenant_id": tenant_id,
                "mock_client": mock_client,
            },
            daemon=True,
            name=f"argi-evolab-{run_id}-t{next_idx}",
        )
        t.start()
        return updated

    def rollback_run(self, run_id: str, *, commit_sha: str = "") -> dict[str, Any]:
        """将当前沙箱会话回退到指定检查点（默认撤回最近一轮改动），自动重算 Diff 并重编已预览前端。"""
        run = get_evo_run(self.store, run_id)
        if not run:
            raise err("NOT_FOUND", "沙箱对话记录不存在")
        with self._active_lock:
            if run_id in self._active_runs or run.get("status") in ("queued", "running"):
                raise err("CONFLICT", "沙箱正在执行中，请稍后再撤回")
        sdir = str(run.get("sandbox_dir") or "").strip()
        repo_dir = Path(sdir).resolve() if sdir else Path("")
        if not sdir or not repo_dir.exists() or not (repo_dir / ".git").exists():
            raise err("NOT_FOUND", "当前沙箱缺少 Git 检查点目录，无法回退")

        thread = self._read_thread(run_id, run)
        cps = list(thread.get("checkpoints") or [])
        if len(cps) <= 1:
            raise err("CONFIG_INVALID", "当前已在原始基线，无可撤回的检查点")

        target_idx = -1
        if commit_sha:
            for i, cp in enumerate(cps):
                if str(cp.get("commit_sha") or "").startswith(commit_sha.strip()):
                    target_idx = i
                    break
            if target_idx < 0:
                raise err("NOT_FOUND", "未找到目标检查点")
        else:
            target_idx = len(cps) - 2

        target_cp = cps[target_idx]
        target_sha = str(target_cp.get("commit_sha") or "").strip()
        if not target_sha:
            raise err("CONFIG_INVALID", "目标检查点无效")

        subprocess.run(["git", "reset", "--hard", target_sha], cwd=str(repo_dir), capture_output=True, check=True, timeout=20)
        subprocess.run(["git", "clean", "-fd", "-e", "node_modules", "-e", "**/node_modules"], cwd=str(repo_dir), capture_output=True, timeout=20)

        removed_shas = {str(cp.get("commit_sha") or "") for cp in cps[target_idx + 1 :]}
        thread["checkpoints"] = cps[: target_idx + 1]
        for tr in thread.get("turns") or []:
            if tr.get("commit_sha") and tr["commit_sha"] in removed_shas:
                tr["status"] = "rolled_back"
        self._write_thread(run_id, thread)

        cfg = self.get_config(mask=False)
        scope_paths = list(run.get("scope_paths") or _DEFAULT_ALLOWED_SCOPES)
        base_sha = str(thread.get("base_sha") or "")
        changed_files, diff_text, checks, redline_passed, redline_findings = self._collect_diff_and_checks(
            repo_dir,
            scope_paths,
            base_sha=base_sha,
            run_checks=bool(cfg.get("auto_run_checks", True)),
        )

        # 如果之前已经构建过某个前端预览，回退后顺手重编确保右侧画面立刻同步回退
        prev_meta = self._read_previews_meta(run_id)
        rebuild_portals = list(dict.fromkeys(self.detect_touched_portals(changed_files) + [p for p, m in prev_meta.items() if isinstance(m, dict) and m.get("ok")]))
        for portal in rebuild_portals[:2]:
            self._build_preview_for_repo(run_id, repo_dir, portal)

        updated = update_evo_run(
            self.store,
            run_id,
            {
                "status": "ready_for_review",
                "changed_files": changed_files,
                "diff_text": diff_text,
                "checks": checks,
                "redline_passed": redline_passed,
                "redline_findings": redline_findings,
                "error_text": "",
            },
        )
        return updated or run

    def _execute_turn_worker(
        self,
        run_id: str,
        *,
        turn_idx: int,
        user_message: str,
        is_first_turn: bool,
        tenant_id: str,
        mock_client: Any = None,
    ) -> None:
        with self._active_lock:
            self._active_runs.add(run_id)
        run = get_evo_run(self.store, run_id)
        if not run:
            with self._active_lock:
                self._active_runs.discard(run_id)
            return

        thread = self._read_thread(run_id, run)
        turns = list(thread.get("turns") or [])
        cur_turn = next((t for t in turns if int(t.get("idx") or 0) == turn_idx), None)
        if cur_turn is None:
            cur_turn = {
                "turn_id": f"T{turn_idx}",
                "idx": turn_idx,
                "user_message": user_message,
                "assistant_reply": "",
                "status": "running",
                "started_at": _utcnow(),
                "finished_at": "",
                "steps": [],
                "changed_files": [],
                "commit_sha": "",
                "error_text": "",
            }
            turns.append(cur_turn)
            thread["turns"] = turns

        steps: list[dict[str, Any]] = list(cur_turn.get("steps") or [])

        def _sync_thread() -> None:
            cur_turn["steps"] = steps
            self._write_thread(run_id, thread)

        def _push_step(phase: str, detail: str, ok: bool = True) -> None:
            steps.append({"ts": _utcnow(), "phase": phase, "detail": detail[:500], "ok": ok})
            _sync_thread()
            update_evo_run(self.store, run_id, {"steps": steps})

        try:
            cur_turn["status"] = "running"
            update_evo_run(self.store, run_id, {"status": "running"})

            if is_first_turn:
                _push_step("sandbox_init", "正在从只读基线复制干净源码与前端资源并初始化隔离 Git 沙箱…")
                repo_dir, base_commit, base_sha = self._provision_isolated_sandbox(run_id)
                thread["base_sha"] = base_sha
                if base_sha:
                    thread["checkpoints"] = [
                        {"idx": 0, "label": "原始基线", "commit_sha": base_sha, "created_at": _utcnow(), "changed_files": []}
                    ]
                _sync_thread()
                update_evo_run(self.store, run_id, {"sandbox_dir": str(repo_dir), "base_commit": base_commit})
                _push_step("sandbox_ready", f"隔离沙箱就绪（基线 {base_commit}），生产代码与数据库零接触")
            else:
                repo_dir = Path(str(run.get("sandbox_dir") or "")).resolve()
                if not repo_dir.exists():
                    raise err("NOT_FOUND", "隔离沙箱目录已不存在，请开启新对话")
                base_sha = str(thread.get("base_sha") or "")
                if not base_sha and (repo_dir / ".git").exists():
                    # 为兼容旧记录补录首次基线 SHA
                    proc_first = subprocess.run(
                        ["git", "rev-list", "--max-parents=0", "HEAD"],
                        cwd=str(repo_dir),
                        capture_output=True,
                        text=True,
                        timeout=6,
                    )
                    if proc_first.returncode == 0 and proc_first.stdout.strip():
                        base_sha = proc_first.stdout.strip().splitlines()[0]
                        thread["base_sha"] = base_sha
                        if not thread.get("checkpoints"):
                            thread["checkpoints"] = [
                                {"idx": 0, "label": "原始基线", "commit_sha": base_sha, "created_at": _utcnow(), "changed_files": []}
                            ]
                        # 若上一轮尚未 commit，先自动提交为 turn-1 检查点
                        prev_sha, had_prev = self._git_commit_turn(repo_dir, max(1, turn_idx - 1), run.get("title") or "上一轮改动")
                        if had_prev and prev_sha:
                            thread["checkpoints"].append({
                                "idx": max(1, turn_idx - 1),
                                "label": f"第 {max(1, turn_idx - 1)} 轮：{str(run.get('title') or '')[:24]}",
                                "commit_sha": prev_sha,
                                "created_at": _utcnow(),
                                "changed_files": list(run.get("changed_files") or []),
                            })
                        _sync_thread()
                _push_step("sandbox_reuse", f"已接入同一隔离沙箱目录，保留前 {turn_idx - 1} 轮改动继续修改")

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
            max_steps = max(4, min(24, int(cfg.get("max_steps") or 16)))

            # 组装完整多轮上下文（保留最近 6 轮已完成的问答 + 当前沙箱已改动文件摘要）
            messages: list[dict[str, Any]] = [{"role": "system", "content": sys_prompt}]
            prior_done = [t for t in turns if int(t.get("idx") or 0) < turn_idx and t.get("status") not in ("rolled_back",)]
            for pt in prior_done[-6:]:
                u_msg = str(pt.get("user_message") or "").strip()
                a_msg = str(pt.get("assistant_reply") or "").strip()
                if u_msg:
                    messages.append({"role": "user", "content": u_msg})
                if a_msg:
                    pt_files = ", ".join(cf.get("path", "") for cf in (pt.get("changed_files") or [])[:8])
                    suffix = f"\n（该轮修改的文件：{pt_files}）" if pt_files else ""
                    messages.append({"role": "assistant", "content": a_msg[:1800] + suffix})

            existing_changed = [cf.get("path", "") for cf in (run.get("changed_files") or []) if cf.get("path")]
            if not is_first_turn and existing_changed:
                cur_prompt = (
                    f"【当前沙箱已改动过的文件（你现在操作的正是已改完的这份代码）】\n{', '.join(existing_changed[:12])}\n\n"
                    f"【本轮用户新要求】\n{user_message}"
                )
            else:
                cur_prompt = user_message
            messages.append({"role": "user", "content": cur_prompt})

            final_summary = ""
            did_mutate = False
            nudge_used = 0
            turn_touched_files: list[str] = []
            looks_like_edit = bool(_RE_EDIT_INTENT.search(user_message))

            for step_idx in range(1, max_steps + 1):
                with self._active_lock:
                    if run_id in self._cancel_flags:
                        self._cancel_flags.discard(run_id)
                        return
                _push_step("agent_think", f"第 {step_idx}/{max_steps} 步：调用模型 {used_model} 分析代码并执行修改…")
                resp = client.complete(messages, tools=SANDBOX_AGENT_TOOLS, temperature=0.15)
                with self._active_lock:
                    if run_id in self._cancel_flags:
                        self._cancel_flags.discard(run_id)
                        return
                content = str(resp.get("content") or "").strip()
                tcs = resp.get("tool_calls") or []
                if content:
                    final_summary = content

                if not tcs:
                    # 防「光说不改」守卫：明确要改代码却一处都没改，强制再提醒一次直接动手
                    if looks_like_edit and not did_mutate and nudge_used < 1 and step_idx < max_steps:
                        nudge_used += 1
                        messages.append({"role": "assistant", "content": content or "已完成初步查看。"})
                        messages.append({
                            "role": "user",
                            "content": (
                                "请不要只做分析！现在立即调用 `edit_file` 或 `write_file` 在当前沙箱把我的修改要求真正改到代码里。"
                                "如果你搜不到完全一字不差的原文，请用更短的关键词重新 `search_code` 或读对应组件找到最匹配的标题/文案位置直接替换，改完再汇报。"
                            ),
                        })
                        _push_step("agent_nudge", "检测到尚未写入代码改动，自动提醒 Agent 立即定位并落盘修改…")
                        continue
                    _push_step("agent_done", "研发 Agent 已完成本轮分析与沙箱修改")
                    break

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
                    if ok_t and tname in ("edit_file", "write_file"):
                        did_mutate = True
                        p_arg = str(targs.get("path") or "").strip()
                        if p_arg and p_arg not in turn_touched_files:
                            turn_touched_files.append(p_arg)
                    if tname == "search_code":
                        q_hint = str(targs.get("query") or "")[:36]
                        p_hint = str(targs.get("path") or "全仓")[:48]
                        first_ln = (out_t.splitlines()[0] if out_t else "")[:60]
                        step_msg = f"检索「{q_hint}」({p_hint}) → {first_ln}" if ok_t else f"检索失败：{out_t[:120]}"
                    elif tname == "edit_file":
                        step_msg = f"修改文件 {targs.get('path', '')} → {'成功' if ok_t else '失败：' + out_t[:120]}"
                    elif tname == "write_file":
                        step_msg = f"写入文件 {targs.get('path', '')} → {'成功' if ok_t else '失败：' + out_t[:120]}"
                    elif tname == "read_file":
                        step_msg = f"读取文件 {targs.get('path', '')} → {'成功' if ok_t else '失败：' + out_t[:120]}"
                    else:
                        arg_hint = str(targs.get("path") or targs.get("query") or "")[:60]
                        step_msg = f"{tname}({arg_hint}) → {'成功' if ok_t else '失败：' + out_t[:120]}"
                    _push_step(f"tool:{tname}", step_msg, ok=ok_t)
                    tool_reply = out_t[:12000]
                    if looks_like_edit and not did_mutate and step_idx == max_steps - 2:
                        tool_reply += "\n\n[系统提示] 剩余步数不多，下一步请直接调用 edit_file/write_file 完成用户的修改要求。"
                    messages.append({
                        "role": "tool",
                        "tool_call_id": tc["id"],
                        "content": tool_reply,
                    })

            # 本轮落盘检查点提交（便于随时撤回到上一轮，同时保留累计 Diff）
            commit_sha, had_new_commit = self._git_commit_turn(repo_dir, turn_idx, user_message)
            base_sha = str(thread.get("base_sha") or "")

            _push_step("verify", "正在汇总累计 Unified Git Diff 并执行语法检查与 4 项安全红线静态扫描…")
            changed_files, diff_text, checks, redline_passed, redline_findings = self._collect_diff_and_checks(
                repo_dir,
                scope_paths,
                base_sha=base_sha,
                run_checks=bool(cfg.get("auto_run_checks", True)),
            )

            # 计算本轮触发的预览端（优先本轮刚改动的前端，其次累计改动的前端）
            turn_cf_objs = [{"path": p, "added": 0, "removed": 0} for p in turn_touched_files]
            touched_portals = self.detect_touched_portals(turn_cf_objs) or self.detect_touched_portals(changed_files)
            if redline_passed and touched_portals and (did_mutate or is_first_turn):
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

            cur_turn["status"] = "done"
            cur_turn["finished_at"] = _utcnow()
            cur_turn["assistant_reply"] = final_summary or "本轮沙箱修改已完成，请查看右侧最新预览与 Diff。"
            cur_turn["changed_files"] = [cf for cf in changed_files if cf.get("path") in turn_touched_files] if turn_touched_files else []
            cur_turn["commit_sha"] = commit_sha if had_new_commit else ""
            if had_new_commit and commit_sha:
                cps = list(thread.get("checkpoints") or [])
                cps.append({
                    "idx": turn_idx,
                    "label": f"第 {turn_idx} 轮：{user_message.splitlines()[0][:24]}",
                    "commit_sha": commit_sha,
                    "created_at": _utcnow(),
                    "changed_files": list(cur_turn["changed_files"]),
                })
                thread["checkpoints"] = cps
            _sync_thread()

            _push_step(
                "ready_for_review",
                f"第 {turn_idx} 轮完成：累计涉及 {len(changed_files)} 个文件，安全红线{'全部通过' if redline_passed else '存在拦截项'}",
                ok=redline_passed,
            )
            update_evo_run(
                self.store,
                run_id,
                {
                    "status": "ready_for_review",
                    "plan_summary": cur_turn["assistant_reply"],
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
            cur_turn["status"] = "failed"
            cur_turn["finished_at"] = _utcnow()
            cur_turn["error_text"] = err_txt
            _push_step("failed", f"演进失败：{err_txt}", ok=False)
            update_evo_run(
                self.store,
                run_id,
                {
                    "status": "failed" if is_first_turn else "ready_for_review",
                    "steps": steps,
                    "error_text": err_txt,
                },
            )
        finally:
            with self._active_lock:
                self._active_runs.discard(run_id)
                self._cancel_flags.discard(run_id)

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
                finally:
                    # 构建完毕立即移除临时依赖软链，确保沙箱仓库始终纯净、绝不污染后续轮次 Git Diff 与红线扫描
                    if nm_link.is_symlink():
                        nm_link.unlink(missing_ok=True)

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
