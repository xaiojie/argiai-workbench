"""标准 MCP 客户端与服务管理适配器（stdio / Streamable HTTP / SSE，支持平台全局与租户行业隔离双向接入）。"""
from __future__ import annotations

import json
import os
import re
import subprocess
import threading
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlparse

import httpx

PROTOCOL_VERSION = "2024-11-05"
GROUP = "mcp"
TENANT_GROUP_PREFIX = "mcp_tenant:"

INDUSTRY_SCOPES = ("all", "ai-hardware", "engineering", "custom")
ACCESS_MODES = ("read_only", "read_write_with_approval")

_BLOCKED_METADATA_HOSTS = frozenset({
    "169.254.169.254",
    "169.254.170.2",
    "metadata.google.internal",
    "metadata.goog",
    "100.100.100.200",
})

_MUTATING_TOOL_RE = re.compile(
    r"(?:^|[_\-.])(create|add|insert|write|update|edit|modify|set|put|patch|post|delete|remove|drop|submit|approve|reject|cancel|push|publish|sync_write|upsert|execute_write)(?:$|[_\-.])",
    re.I,
)

MCP_INDUSTRY_PRESETS: list[dict[str, Any]] = [
    {
        "id": "erpnext-mcp",
        "name": "erpnext-industry-mcp",
        "label": "ERPNext / Frappe 行业 MCP",
        "transport": "http",
        "url": "http://127.0.0.1:8090/mcp",
        "industry_scope": "all",
        "access_mode": "read_write_with_approval",
        "description": "对接外部 ERPNext/Frappe MCP 服务，实现物料/订单/工单查数与人工审批后单据写回。",
    },
    {
        "id": "ecommerce-wms-mcp",
        "name": "ecommerce-wms-mcp",
        "label": "电商店铺与仓储 WMS MCP",
        "transport": "http",
        "url": "http://127.0.0.1:8091/mcp",
        "industry_scope": "ai-hardware",
        "access_mode": "read_write_with_approval",
        "description": "拉取外部店铺订单、库存可售天数与投放数据，经审批后回写采购补货草稿。",
    },
    {
        "id": "engineering-bim-mcp",
        "name": "engineering-boq-mcp",
        "label": "工程图纸 / 造价与招采 MCP",
        "transport": "http",
        "url": "http://127.0.0.1:8092/mcp",
        "industry_scope": "engineering",
        "access_mode": "read_write_with_approval",
        "description": "解析外部 BOQ 工程量清单、图纸台账与材料库，经项目部审批后同步工单与领料单。",
    },
    {
        "id": "custom-http-mcp",
        "name": "custom-industry-mcp",
        "label": "自定义外部工具 MCP（HTTP / SSE）",
        "transport": "http",
        "url": "",
        "industry_scope": "custom",
        "access_mode": "read_only",
        "description": "按标准 MCP 协议接入企业自有 ERP、CRM、财务或数据中台工具接口。",
    },
]


def _now_iso() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def validate_remote_http_url(url: str) -> str:
    clean = (url or "").strip()
    if not clean:
        raise ValueError("HTTP / SSE 模式必须填写服务端 URL")
    parsed = urlparse(clean)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("仅支持 http:// 或 https:// 协议地址")
    host = (parsed.hostname or "").strip().lower()
    if not host:
        raise ValueError("服务端 URL 缺少有效主机名")
    if host in _BLOCKED_METADATA_HOSTS or host.startswith("169.254."):
        raise ValueError("出于安全限制，禁止连接云元数据内网地址")
    return clean


class McpError(RuntimeError):
    pass


@dataclass
class McpTool:
    name: str
    description: str
    input_schema: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return {"name": self.name, "description": self.description, "inputSchema": self.input_schema}


class _StdioTransport:
    def __init__(self, command: str, args: list[str], env: dict[str, Any] | None = None, timeout: float = 30.0):
        self.timeout = timeout
        merged_env = dict(os.environ)
        merged_env.update({str(k): str(v) for k, v in (env or {}).items()})
        try:
            self.proc = subprocess.Popen(
                [command, *[str(a) for a in args]],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                env=merged_env,
                text=True,
                bufsize=1,
            )
        except FileNotFoundError as exc:
            raise McpError(f"启动 MCP 进程失败：未找到命令 {command}") from exc
        self._lock = threading.Lock()
        self._id = 0
        self._err: list[str] = []
        threading.Thread(target=self._drain_stderr, daemon=True).start()

    def _drain_stderr(self) -> None:
        try:
            assert self.proc.stderr is not None
            for line in self.proc.stderr:
                self._err.append(line.rstrip())
                if len(self._err) > 50:
                    self._err.pop(0)
        except Exception:
            pass

    def request(self, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        with self._lock:
            self._id += 1
            rid = self._id
            msg = {"jsonrpc": "2.0", "id": rid, "method": method, "params": params or {}}
            try:
                assert self.proc.stdin is not None and self.proc.stdout is not None
                self.proc.stdin.write(json.dumps(msg, ensure_ascii=False) + "\n")
                self.proc.stdin.flush()
                deadline = time.time() + self.timeout
                while True:
                    if time.time() > deadline:
                        raise McpError(f"MCP 响应超时：{method}")
                    line = self.proc.stdout.readline()
                    if not line:
                        raise McpError(f"MCP 进程已退出：{self._err[-3:]}")
                    try:
                        data = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    if data.get("id") != rid:
                        continue
                    if "error" in data:
                        raise McpError(f"MCP 返回错误：{data['error']}")
                    return data.get("result") or {}
            except McpError:
                raise
            except Exception as exc:
                raise McpError(f"MCP stdio 调用失败：{type(exc).__name__}: {exc}") from exc

    def notify(self, method: str, params: dict[str, Any] | None = None) -> None:
        try:
            assert self.proc.stdin is not None
            self.proc.stdin.write(json.dumps({"jsonrpc": "2.0", "method": method, "params": params or {}}) + "\n")
            self.proc.stdin.flush()
        except Exception:
            pass

    def close(self) -> None:
        try:
            if self.proc.poll() is None:
                self.proc.terminate()
                try:
                    self.proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.proc.kill()
        except Exception:
            pass


class _HttpTransport:
    def __init__(self, url: str, headers: dict[str, Any] | None = None, timeout: float = 30.0):
        self.url = url
        self.headers = {
            "Accept": "application/json, text/event-stream",
            "Content-Type": "application/json",
            **(headers or {}),
        }
        self.client = httpx.Client(timeout=timeout, trust_env=False, headers=self.headers)
        self._session_id = ""

    def request(self, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        msg = {"jsonrpc": "2.0", "id": int(time.time() * 1000) % 100000, "method": method, "params": params or {}}
        h = dict(self.headers)
        if self._session_id:
            h["Mcp-Session-Id"] = self._session_id
        try:
            r = self.client.post(self.url, json=msg, headers=h)
            if r.status_code >= 400:
                raise McpError(f"MCP HTTP {r.status_code}: {r.text[:200]}")
            sid = r.headers.get("mcp-session-id")
            if sid:
                self._session_id = sid
            body = self._parse(r.text)
            if "error" in body:
                raise McpError(f"MCP 返回错误：{body['error']}")
            return body.get("result") or {}
        except McpError:
            raise
        except Exception as exc:
            raise McpError(f"MCP HTTP 调用失败：{type(exc).__name__}: {exc}") from exc

    @staticmethod
    def _parse(text: str) -> dict[str, Any]:
        raw = (text or "").strip()
        if not raw:
            return {}
        if raw.startswith("{"):
            try:
                return json.loads(raw)
            except json.JSONDecodeError:
                pass
        for line in reversed(raw.splitlines()):
            if line.startswith("data:"):
                try:
                    return json.loads(line[5:].strip())
                except json.JSONDecodeError:
                    continue
        raise McpError("MCP 响应无法解析为 JSON-RPC")

    def notify(self, method: str, params: dict[str, Any] | None = None) -> None:
        try:
            h = dict(self.headers)
            if self._session_id:
                h["Mcp-Session-Id"] = self._session_id
            self.client.post(self.url, json={"jsonrpc": "2.0", "method": method, "params": params or {}}, headers=h)
        except Exception:
            pass

    def close(self) -> None:
        try:
            self.client.close()
        except Exception:
            pass


class McpClient:
    def __init__(self, spec: dict[str, Any]):
        self.spec = spec
        self.name = str(spec.get("name") or "mcp-server")
        self.transport: _StdioTransport | _HttpTransport | None = None
        self.tools: dict[str, McpTool] = {}
        self._timeout = float(spec.get("timeout") or 30.0)

    def connect(self) -> None:
        if self.transport is not None:
            return
        if self.spec.get("url"):
            self.transport = _HttpTransport(str(self.spec["url"]), self.spec.get("headers") or {}, self._timeout)
        elif self.spec.get("command"):
            self.transport = _StdioTransport(
                str(self.spec["command"]),
                list(self.spec.get("args") or []),
                self.spec.get("env") or {},
                self._timeout,
            )
        else:
            raise McpError(f"{self.name} 缺少 url 或 command 配置")
        self.transport.request(
            "initialize",
            {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {},
                "clientInfo": {"name": "ArgiAI", "version": "1.0.0"},
            },
        )
        self.transport.notify("notifications/initialized", {})

    def refresh_tools(self) -> list[McpTool]:
        self.connect()
        assert self.transport is not None
        res = self.transport.request("tools/list", {})
        self.tools = {}
        for item in res.get("tools") or []:
            nm = item.get("name")
            if nm:
                self.tools[nm] = McpTool(nm, item.get("description") or "", item.get("inputSchema") or {})
        return list(self.tools.values())

    def call(self, tool_name: str, args: dict[str, Any]) -> Any:
        self.connect()
        assert self.transport is not None
        res = self.transport.request("tools/call", {"name": tool_name, "arguments": args or {}})
        if res.get("isError"):
            content = res.get("content") or []
            msg = " ".join(str(c.get("text", "")) for c in content if isinstance(c, dict))
            raise McpError(msg[:400] or "MCP 工具返回错误")
        content = res.get("content") or []
        texts = [str(c.get("text", "")) for c in content if isinstance(c, dict) and c.get("type") == "text"]
        if texts:
            return "\n".join(texts)
        return res.get("structuredContent", content)

    def health(self) -> tuple[bool, str]:
        t0 = time.time()
        try:
            tools = self.refresh_tools()
            return True, f"已连接 · {len(tools)} 个工具 · {round((time.time() - t0) * 1000)}ms"
        except Exception as exc:
            return False, str(exc)[:260]

    def close(self) -> None:
        if self.transport is not None:
            self.transport.close()
            self.transport = None


class TenantMcpView:
    """租户级只读安全视图，供 DirectAgentRunner 隔离加载当前租户 + 平台 MCP 工具。"""

    def __init__(self, manager: McpManager, tenant_id: str | None):
        self.manager = manager
        self.tenant_id = tenant_id

    def list_tools(self) -> list[dict[str, Any]]:
        return self.manager.list_tools(tenant_id=self.tenant_id)

    def invoke(self, safe_name: str, args: dict[str, Any]) -> tuple[bool, Any, str | None]:
        return self.manager.invoke(safe_name, args, tenant_id=self.tenant_id)

    def is_write_safe_tool(self, safe_name: str) -> bool:
        return self.manager.is_write_safe_tool(safe_name, tenant_id=self.tenant_id)


class McpManager:
    name = "mcp"

    def __init__(self, store, policy=None):
        self.store = store
        self.policy = policy
        self._clients: dict[str, McpClient] = {}

    @staticmethod
    def _group_for(tenant_id: str | None) -> str:
        tid = (tenant_id or "").strip()
        return f"{TENANT_GROUP_PREFIX}{tid}" if tid else GROUP

    @staticmethod
    def _cache_key(name: str, tenant_id: str | None) -> str:
        tid = (tenant_id or "").strip()
        return f"tenant:{tid}:{name}" if tid else f"platform:{name}"

    @staticmethod
    def _normalize_row(row: dict[str, Any], *, scope: str, tenant_id: str = "") -> dict[str, Any]:
        out = dict(row)
        out["scope"] = scope
        out["tenant_id"] = tenant_id
        out.setdefault("transport", "http" if out.get("url") else "stdio")
        out.setdefault("industry_scope", "all")
        out.setdefault("access_mode", "read_write_with_approval")
        out.setdefault("allowed_tools", [])
        out.setdefault("write_tools", [])
        out.setdefault("cached_tools", [])
        out.setdefault("description", "")
        out.setdefault("headers", {})
        out.setdefault("env", {})
        out.setdefault("args", [])
        out.setdefault("enabled", True)
        return out

    def _raw_servers_in_group(self, group: str) -> list[dict[str, Any]]:
        rows = self.store.get_settings(group).get("servers") or []
        return [dict(s) for s in rows if isinstance(s, dict) and s.get("name")]

    def for_tenant(self, tenant_id: str | None) -> TenantMcpView:
        return TenantMcpView(self, tenant_id)

    def all_servers(self, *, tenant_id: str | None = None, include_platform: bool = True) -> list[dict[str, Any]]:
        result: list[dict[str, Any]] = []
        if include_platform:
            for s in self._raw_servers_in_group(GROUP):
                result.append(self._normalize_row(s, scope="platform", tenant_id=""))
        tid = (tenant_id or "").strip()
        if tid:
            for s in self._raw_servers_in_group(self._group_for(tid)):
                result.append(self._normalize_row(s, scope="tenant", tenant_id=tid))
        return result

    def enabled_servers(self, *, tenant_id: str | None = None, include_platform: bool = True) -> list[dict[str, Any]]:
        return [s for s in self.all_servers(tenant_id=tenant_id, include_platform=include_platform) if s.get("enabled", True)]

    def get_server(self, name: str, *, tenant_id: str | None = None, scope: str = "") -> dict[str, Any] | None:
        want = (scope or "").strip().lower()
        tid = (tenant_id or "").strip()
        if want == "tenant":
            if not tid:
                return None
            return next(
                (self._normalize_row(s, scope="tenant", tenant_id=tid) for s in self._raw_servers_in_group(self._group_for(tid)) if s["name"] == name),
                None,
            )
        if want == "platform":
            return next(
                (self._normalize_row(s, scope="platform", tenant_id="") for s in self._raw_servers_in_group(GROUP) if s["name"] == name),
                None,
            )
        # 默认优先匹配当前租户隔离服务，其次平台全局服务
        if tid:
            hit = next(
                (self._normalize_row(s, scope="tenant", tenant_id=tid) for s in self._raw_servers_in_group(self._group_for(tid)) if s["name"] == name),
                None,
            )
            if hit:
                return hit
        return next(
            (self._normalize_row(s, scope="platform", tenant_id="") for s in self._raw_servers_in_group(GROUP) if s["name"] == name),
            None,
        )

    @staticmethod
    def mask_server(row: dict[str, Any]) -> dict[str, Any]:
        out = dict(row)
        if out.get("env"):
            out["env"] = {k: "••••••" for k in out["env"]}
        if out.get("headers"):
            out["headers"] = {
                k: ("••••••" if any(t in k.lower() for t in ("auth", "key", "token", "secret")) else v)
                for k, v in out["headers"].items()
            }
        return out

    @staticmethod
    def is_write_tool(spec: dict[str, Any], tool_name: str) -> bool:
        explicit = {str(t).strip() for t in (spec.get("write_tools") or []) if str(t).strip()}
        if tool_name in explicit:
            return True
        return bool(_MUTATING_TOOL_RE.search(tool_name or ""))

    def upsert_server(self, spec: dict[str, Any], *, tenant_id: str | None = None) -> list[dict[str, Any]]:
        name = str(spec.get("name") or "").strip()
        if not name:
            raise ValueError("MCP 服务名称不能为空")
        if len(name) > 80 or not re.fullmatch(r"[A-Za-z0-9._\-\u4e00-\u9fff]+", name):
            raise ValueError("MCP 服务名称仅支持字母、数字、中文及 . _ -")

        transport = str(spec.get("transport") or ("http" if spec.get("url") else "stdio")).strip().lower()
        if transport not in ("http", "sse", "stdio"):
            raise ValueError(f"不支持的传输协议：{transport}")

        url = ""
        command = ""
        if transport in ("http", "sse"):
            url = validate_remote_http_url(str(spec.get("url") or ""))
        else:
            command = str(spec.get("command") or "").strip()
            if not command:
                raise ValueError("stdio 模式必须填写启动命令 command")

        industry_scope = str(spec.get("industry_scope") or "all").strip().lower()
        if industry_scope not in INDUSTRY_SCOPES:
            industry_scope = "all"
        access_mode = str(spec.get("access_mode") or "read_write_with_approval").strip().lower()
        if access_mode not in ACCESS_MODES:
            access_mode = "read_write_with_approval"

        group = self._group_for(tenant_id)
        existing_list = self._raw_servers_in_group(group)
        prev = next((s for s in existing_list if s["name"] == name), None)

        # 保留已加密/掩码未改动的密钥头与环境变量
        merged_headers: dict[str, str] = {}
        prev_headers = dict((prev or {}).get("headers") or {})
        for k, v in (spec.get("headers") or {}).items():
            ks = str(k).strip()
            vs = str(v)
            if not ks:
                continue
            if "••" in vs and ks in prev_headers:
                merged_headers[ks] = prev_headers[ks]
            else:
                merged_headers[ks] = vs

        merged_env: dict[str, str] = {}
        prev_env = dict((prev or {}).get("env") or {})
        for k, v in (spec.get("env") or {}).items():
            ks = str(k).strip()
            vs = str(v)
            if not ks:
                continue
            if "••" in vs and ks in prev_env:
                merged_env[ks] = prev_env[ks]
            else:
                merged_env[ks] = vs

        normalized = {
            "name": name,
            "transport": transport,
            "url": url,
            "command": command,
            "args": [str(a) for a in (spec.get("args") or []) if str(a).strip()],
            "headers": merged_headers,
            "env": merged_env,
            "enabled": bool(spec.get("enabled", True)),
            "description": str(spec.get("description") or "").strip()[:300],
            "industry_scope": industry_scope,
            "access_mode": access_mode,
            "allowed_tools": [str(t).strip() for t in (spec.get("allowed_tools") or []) if str(t).strip()],
            "write_tools": [str(t).strip() for t in (spec.get("write_tools") or []) if str(t).strip()],
            "cached_tools": list((prev or {}).get("cached_tools") or []),
            "last_test_ok": (prev or {}).get("last_test_ok"),
            "last_test_detail": (prev or {}).get("last_test_detail", ""),
            "last_tested_at": (prev or {}).get("last_tested_at", ""),
            "updated_at": _now_iso(),
        }
        items = [s for s in existing_list if s["name"] != name]
        items.append(normalized)
        self.store.set_setting(group, "servers", items)
        old = self._clients.pop(self._cache_key(name, tenant_id), None)
        if old:
            old.close()
        return items

    def set_enabled(self, name: str, enabled: bool, *, tenant_id: str | None = None) -> list[dict[str, Any]]:
        group = self._group_for(tenant_id)
        items = self._raw_servers_in_group(group)
        found = False
        for s in items:
            if s["name"] == name:
                s["enabled"] = bool(enabled)
                s["updated_at"] = _now_iso()
                found = True
        if not found:
            raise KeyError(name)
        self.store.set_setting(group, "servers", items)
        if not enabled:
            old = self._clients.pop(self._cache_key(name, tenant_id), None)
            if old:
                old.close()
        return items

    def remove_server(self, name: str, *, tenant_id: str | None = None) -> list[dict[str, Any]]:
        group = self._group_for(tenant_id)
        items = [s for s in self._raw_servers_in_group(group) if s["name"] != name]
        self.store.set_setting(group, "servers", items)
        old = self._clients.pop(self._cache_key(name, tenant_id), None)
        if old:
            old.close()
        return items

    def _client(self, spec: dict[str, Any]) -> McpClient:
        key = self._cache_key(spec["name"], spec.get("tenant_id") or None)
        c = self._clients.get(key)
        if c is None or c.spec != spec:
            if c is not None:
                c.close()
            c = McpClient(spec)
            self._clients[key] = c
        return c

    @staticmethod
    def safe_tool_name(server: str, tool: str) -> str:
        clean = lambda s: "".join(ch if (ch.isalnum() or ch in "_-") else "_" for ch in str(s))
        return f"mcp_{clean(server)}_{clean(tool)}"

    @staticmethod
    def _tool_allowed(spec: dict[str, Any], raw_tool_name: str) -> bool:
        wl = [str(x).strip() for x in (spec.get("allowed_tools") or []) if str(x).strip()]
        return not wl or raw_tool_name in wl

    def list_tools(self, *, tenant_id: str | None = None) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        seen_names: set[str] = set()
        for spec in self.enabled_servers(tenant_id=tenant_id):
            try:
                tools = self._client(spec).refresh_tools()
            except Exception:
                continue
            for t in tools:
                if not self._tool_allowed(spec, t.name):
                    continue
                is_w = self.is_write_tool(spec, t.name)
                if spec.get("access_mode") == "read_only" and is_w:
                    continue
                sname = self.safe_tool_name(spec["name"], t.name)
                if sname in seen_names:
                    continue
                seen_names.add(sname)
                out.append({
                    "name": sname,
                    "server": spec["name"],
                    "scope": spec.get("scope", "platform"),
                    "industry_scope": spec.get("industry_scope", "all"),
                    "raw_name": t.name,
                    "is_write": is_w,
                    "description": f"[{spec['name']}] {t.description}",
                    "schema": t.input_schema,
                })
        return out

    def is_write_safe_tool(self, safe_name: str, *, tenant_id: str | None = None) -> bool:
        for spec in self.enabled_servers(tenant_id=tenant_id):
            cached = list(spec.get("cached_tools") or [])
            client = self._clients.get(self._cache_key(spec["name"], spec.get("tenant_id") or None))
            tool_names = [t.name for t in client.tools.values()] if client and client.tools else [t.get("name", "") for t in cached]
            for raw in tool_names:
                if raw and self.safe_tool_name(spec["name"], raw) == safe_name:
                    return self.is_write_tool(spec, raw)
        return bool(_MUTATING_TOOL_RE.search(safe_name or ""))

    def invoke(self, safe_name: str, args: dict[str, Any], *, tenant_id: str | None = None) -> tuple[bool, Any, str | None]:
        for spec in self.enabled_servers(tenant_id=tenant_id):
            client = self._client(spec)
            try:
                tools = list(client.tools.values()) or client.refresh_tools()
            except Exception:
                continue
            for t in tools:
                if self.safe_tool_name(spec["name"], t.name) == safe_name:
                    if not self._tool_allowed(spec, t.name):
                        return False, None, f"工具 {t.name} 不在服务 {spec['name']} 允许调用的白名单中"
                    if spec.get("access_mode") == "read_only" and self.is_write_tool(spec, t.name):
                        return False, None, f"服务 {spec['name']} 为只读模式，禁止写回工具 {t.name}"
                    try:
                        return True, client.call(t.name, args), None
                    except Exception as exc:
                        return False, None, str(exc)[:300]
        return False, None, f"未找到 MCP 工具：{safe_name}"

    def call_tool(
        self,
        server_name: str,
        tool_name: str,
        args: dict[str, Any],
        *,
        tenant_id: str | None = None,
        scope: str = "",
    ) -> Any:
        spec = self.get_server(server_name, tenant_id=tenant_id, scope=scope)
        if not spec:
            raise McpError(f"MCP 服务不存在：{server_name}")
        if not spec.get("enabled", True):
            raise McpError(f"MCP 服务已停用：{server_name}")
        if not self._tool_allowed(spec, tool_name):
            raise McpError(f"工具 {tool_name} 不在该服务允许调用的白名单中")
        client = self._client(spec)
        return client.call(tool_name, args or {})

    def test_server(self, name: str, *, tenant_id: str | None = None, scope: str = "") -> dict[str, Any]:
        spec = self.get_server(name, tenant_id=tenant_id, scope=scope)
        if not spec:
            return {"ok": False, "server": name, "detail": "MCP 服务不存在", "tools": []}
        c = self._client(spec)
        ok, detail = c.health()
        tools_list = [
            {**t.to_dict(), "is_write": self.is_write_tool(spec, t.name)}
            for t in c.tools.values()
        ]
        # 持久化最新探测结果与工具清单，方便前端立即展示和勾选白名单
        group = self._group_for(spec.get("tenant_id") or None)
        rows = self._raw_servers_in_group(group)
        for r in rows:
            if r["name"] == name:
                r["last_test_ok"] = ok
                r["last_test_detail"] = detail
                r["last_tested_at"] = _now_iso()
                if ok:
                    r["cached_tools"] = tools_list
        self.store.set_setting(group, "servers", rows)
        return {
            "ok": ok,
            "server": name,
            "scope": spec.get("scope", "platform"),
            "detail": detail,
            "tools": tools_list,
        }

    def health(self) -> dict[str, Any]:
        servers = self.enabled_servers()
        return {"name": self.name, "ok": True, "enabled_servers": len(servers), "total_servers": len(self.all_servers())}

    def close_all(self) -> None:
        for c in self._clients.values():
            c.close()
