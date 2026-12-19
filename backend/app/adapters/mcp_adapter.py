"""标准 MCP 客户端与服务管理适配器（stdio / Streamable HTTP，复用 argiai-legacy 精简零依赖实现）。"""
from __future__ import annotations

import json
import os
import subprocess
import threading
import time
from dataclasses import dataclass
from typing import Any

import httpx

PROTOCOL_VERSION = "2024-11-05"
GROUP = "mcp"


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


class McpManager:
    name = "mcp"

    def __init__(self, store, policy=None):
        self.store = store
        self.policy = policy
        self._clients: dict[str, McpClient] = {}

    def all_servers(self) -> list[dict[str, Any]]:
        rows = self.store.get_settings(GROUP).get("servers") or []
        return [dict(s) for s in rows if isinstance(s, dict) and s.get("name")]

    def enabled_servers(self) -> list[dict[str, Any]]:
        return [s for s in self.all_servers() if s.get("enabled", True)]

    def upsert_server(self, spec: dict[str, Any]) -> list[dict[str, Any]]:
        name = str(spec.get("name") or "").strip()
        if not name:
            raise ValueError("MCP 服务名称不能为空")
        transport = str(spec.get("transport") or ("http" if spec.get("url") else "stdio")).strip().lower()
        if transport == "http" and not str(spec.get("url") or "").strip():
            raise ValueError("HTTP 模式必须填写服务端 URL")
        if transport == "stdio" and not str(spec.get("command") or "").strip():
            raise ValueError("stdio 模式必须填写启动命令 command")

        normalized = {
            "name": name,
            "transport": transport,
            "url": str(spec.get("url") or "").strip(),
            "command": str(spec.get("command") or "").strip(),
            "args": list(spec.get("args") or []),
            "headers": dict(spec.get("headers") or {}),
            "env": dict(spec.get("env") or {}),
            "enabled": bool(spec.get("enabled", True)),
            "description": str(spec.get("description") or "").strip(),
        }
        items = [s for s in self.all_servers() if s["name"] != name]
        items.append(normalized)
        self.store.set_setting(GROUP, "servers", items)
        old = self._clients.pop(name, None)
        if old:
            old.close()
        return items

    def set_enabled(self, name: str, enabled: bool) -> list[dict[str, Any]]:
        items = self.all_servers()
        found = False
        for s in items:
            if s["name"] == name:
                s["enabled"] = bool(enabled)
                found = True
        if not found:
            raise KeyError(name)
        self.store.set_setting(GROUP, "servers", items)
        if not enabled:
            old = self._clients.pop(name, None)
            if old:
                old.close()
        return items

    def remove_server(self, name: str) -> list[dict[str, Any]]:
        items = [s for s in self.all_servers() if s["name"] != name]
        self.store.set_setting(GROUP, "servers", items)
        old = self._clients.pop(name, None)
        if old:
            old.close()
        return items

    def _client(self, spec: dict[str, Any]) -> McpClient:
        name = spec["name"]
        c = self._clients.get(name)
        if c is None or c.spec != spec:
            if c is not None:
                c.close()
            c = McpClient(spec)
            self._clients[name] = c
        return c

    @staticmethod
    def safe_tool_name(server: str, tool: str) -> str:
        clean = lambda s: "".join(ch if (ch.isalnum() or ch in "_-") else "_" for ch in str(s))
        return f"mcp_{clean(server)}_{clean(tool)}"

    def list_tools(self) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for spec in self.enabled_servers():
            try:
                tools = self._client(spec).refresh_tools()
            except Exception:
                continue
            for t in tools:
                out.append({
                    "name": self.safe_tool_name(spec["name"], t.name),
                    "server": spec["name"],
                    "raw_name": t.name,
                    "description": f"[{spec['name']}] {t.description}",
                    "schema": t.input_schema,
                })
        return out

    def invoke(self, safe_name: str, args: dict[str, Any]) -> tuple[bool, Any, str | None]:
        for spec in self.enabled_servers():
            client = self._client(spec)
            try:
                tools = client.tools.values() or client.refresh_tools()
            except Exception:
                continue
            for t in tools:
                if self.safe_tool_name(spec["name"], t.name) == safe_name:
                    try:
                        return True, client.call(t.name, args), None
                    except Exception as exc:
                        return False, None, str(exc)[:300]
        return False, None, f"未找到 MCP 工具：{safe_name}"

    def test_server(self, name: str) -> dict[str, Any]:
        spec = next((s for s in self.all_servers() if s["name"] == name), None)
        if not spec:
            return {"ok": False, "server": name, "detail": "MCP 服务不存在", "tools": []}
        c = self._client(spec)
        ok, detail = c.health()
        return {"ok": ok, "server": name, "detail": detail, "tools": [t.to_dict() for t in c.tools.values()]}

    def health(self) -> dict[str, Any]:
        servers = self.enabled_servers()
        return {"name": self.name, "ok": True, "enabled_servers": len(servers), "total_servers": len(self.all_servers())}

    def close_all(self) -> None:
        for c in self._clients.values():
            c.close()
        self._clients.clear()
