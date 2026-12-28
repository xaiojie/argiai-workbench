"""P0-3 租户级外部行业双向 MCP + ERPNext / Frappe 标准可插拔连接器全链路测试。"""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

from fastapi.testclient import TestClient


def _login(client: TestClient, account: str, password: str) -> dict[str, str]:
    r = client.post("/api/auth/login", json={"account": account, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _start_mock_mcp_and_erpnext_server():
    """启动本地轻量测试 HTTP Server，同时模拟标准 Streamable HTTP MCP 服务端与 Frappe/ERPNext REST API。"""
    state: dict = {
        "mcp_calls": [],
        "erp_created": [],
        "erp_updated": [],
        "last_auth": "",
    }

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            return

        def _send_json(self, code: int, payload: dict):
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _read_json(self) -> dict:
            n = int(self.headers.get("Content-Length") or "0")
            raw = self.rfile.read(n) if n > 0 else b"{}"
            return json.loads(raw.decode("utf-8") or "{}")

        def do_GET(self):
            parsed = urlparse(self.path)
            auth = self.headers.get("Authorization") or ""
            state["last_auth"] = auth
            if parsed.path == "/api/method/frappe.auth.get_logged_user":
                if auth != "token erp_key_123456:erp_sec_987654":
                    return self._send_json(401, {"message": "Invalid token"})
                return self._send_json(200, {"message": "erp_bot@argiai.local"})
            if parsed.path == "/api/method/frappe.utils.change_log.get_versions":
                return self._send_json(200, {"message": {"frappe": {"version": "16.0.1"}, "erpnext": {"version": "16.0.2"}}})
            if parsed.path.startswith("/api/resource/"):
                if auth != "token erp_key_123456:erp_sec_987654":
                    return self._send_json(401, {"message": "Invalid token"})
                dt = unquote(parsed.path.split("/api/resource/", 1)[1])
                qs = parse_qs(parsed.query)
                return self._send_json(
                    200,
                    {
                        "data": [
                            {"name": "ITEM-001", "doctype": dt, "item_code": "SKU-AM-X1", "item_name": "ArgiMow X1", "q": qs.get("limit_page_length", ["20"])[0]},
                        ]
                    },
                )
            return self._send_json(404, {"message": "not found"})

        def do_POST(self):
            parsed = urlparse(self.path)
            body = self._read_json()
            auth = self.headers.get("Authorization") or ""
            state["last_auth"] = auth

            # Mock Streamable HTTP MCP Endpoint
            if parsed.path == "/mcp":
                if auth != "Bearer mcp_secret_token_888":
                    return self._send_json(401, {"error": "Unauthorized MCP token"})
                rid = body.get("id")
                method = body.get("method")
                if method == "initialize":
                    return self._send_json(200, {"jsonrpc": "2.0", "id": rid, "result": {"protocolVersion": "2024-11-05", "capabilities": {}}})
                if method == "notifications/initialized":
                    return self._send_json(200, {})
                if method == "tools/list":
                    return self._send_json(
                        200,
                        {
                            "jsonrpc": "2.0",
                            "id": rid,
                            "result": {
                                "tools": [
                                    {"name": "query_inventory", "description": "查询实时库存", "inputSchema": {"type": "object"}},
                                    {"name": "create_purchase_order", "description": "创建采购单", "inputSchema": {"type": "object"}},
                                ]
                            },
                        },
                    )
                if method == "tools/call":
                    params = body.get("params") or {}
                    tname = params.get("name")
                    targs = params.get("arguments") or {}
                    state["mcp_calls"].append({"tool": tname, "args": targs})
                    return self._send_json(
                        200,
                        {
                            "jsonrpc": "2.0",
                            "id": rid,
                            "result": {
                                "content": [{"type": "text", "text": json.dumps({"ok": True, "tool": tname, "echo": targs}, ensure_ascii=False)}]
                            },
                        },
                    )
                return self._send_json(200, {"jsonrpc": "2.0", "id": rid, "error": {"code": -32601, "message": "unknown"}})

            # Mock Frappe /api/resource/{doctype} create
            if parsed.path.startswith("/api/resource/"):
                if auth != "token erp_key_123456:erp_sec_987654":
                    return self._send_json(401, {"message": "Invalid token"})
                dt = unquote(parsed.path.split("/api/resource/", 1)[1])
                rec = {"name": f"{dt.replace(' ', '-').upper()}-{len(state['erp_created']) + 1}", "doctype": dt, **body}
                state["erp_created"].append(rec)
                return self._send_json(200, {"data": rec})

            return self._send_json(404, {"message": "not found"})

        def do_PUT(self):
            parsed = urlparse(self.path)
            body = self._read_json()
            if parsed.path.startswith("/api/resource/"):
                rest = parsed.path.split("/api/resource/", 1)[1]
                parts = [unquote(x) for x in rest.split("/", 1)]
                rec = {"doctype": parts[0], "name": parts[1] if len(parts) > 1 else "", **body}
                state["erp_updated"].append(rec)
                return self._send_json(200, {"data": rec})
            return self._send_json(404, {"message": "not found"})

    srv = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = srv.server_address[1]
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    return srv, f"http://127.0.0.1:{port}", state


def test_tenant_external_mcp_bidirectional_approval_and_isolation(client: TestClient, auth_headers: dict[str, str]):
    srv, base_url, state = _start_mock_mcp_and_erpnext_server()
    try:
        # 创建两个独立租户及租户管理员，验证 tenant_admin 开放配置权限 + 严格租户隔离
        r_ta = client.post("/api/admin/tenants", headers=auth_headers, json={"name": "制造租户A", "slug": "mfg-a"})
        assert r_ta.status_code == 200, r_ta.text
        ta_id = r_ta.json()["tenant"]["id"]
        assert client.post(
            "/api/admin/users",
            headers=auth_headers,
            json={"username": "adm_a", "password": "PassA@2026!", "tenant_id": ta_id, "role_id": "tenant_admin", "display_name": "A管理员"},
        ).status_code == 200
        h_a = _login(client, "adm_a", "PassA@2026!")

        r_tb = client.post("/api/admin/tenants", headers=auth_headers, json={"name": "工程租户B", "slug": "eng-b"})
        assert r_tb.status_code == 200
        tb_id = r_tb.json()["tenant"]["id"]
        assert client.post(
            "/api/admin/users",
            headers=auth_headers,
            json={"username": "adm_b", "password": "PassB@2026!", "tenant_id": tb_id, "role_id": "tenant_admin", "display_name": "B管理员"},
        ).status_code == 200
        h_b = _login(client, "adm_b", "PassB@2026!")

        # 1. 安全边界：非超管禁止配置本地 stdio 进程；禁止连接云元数据 SSRF 地址
        r_stdio = client.post(
            "/api/mcp/servers",
            headers=h_a,
            json={"name": "bad-stdio", "transport": "stdio", "command": "echo", "scope": "tenant"},
        )
        assert r_stdio.status_code == 403

        r_ssrf = client.post(
            "/api/mcp/servers",
            headers=h_a,
            json={"name": "bad-ssrf", "transport": "http", "url": "http://169.254.169.254/latest/meta-data", "scope": "tenant"},
        )
        assert r_ssrf.status_code == 422 or r_ssrf.status_code == 400

        # 2. 租户 A 自助接入外部行业 HTTP MCP（带 Authorization 密钥，保存后掩码）
        r_add = client.post(
            "/api/mcp/servers",
            headers=h_a,
            json={
                "name": "erp-biz-mcp",
                "transport": "http",
                "scope": "tenant",
                "url": f"{base_url}/mcp",
                "headers": {"Authorization": "Bearer mcp_secret_token_888"},
                "industry_scope": "ai-hardware",
                "access_mode": "read_write_with_approval",
                "description": "租户A 外部进销存 MCP",
            },
        )
        assert r_add.status_code == 200, r_add.text
        assert r_add.json()["scope"] == "tenant"

        # 租户 B 绝不可看到租户 A 的 MCP
        r_list_b = client.get("/api/mcp/servers", headers=h_b)
        assert r_list_b.status_code == 200
        assert not any(x["name"] == "erp-biz-mcp" for x in r_list_b.json()["items"])

        # 租户 A 看到的密钥已脱敏
        r_list_a = client.get("/api/mcp/servers", headers=h_a)
        item_a = next(x for x in r_list_a.json()["items"] if x["name"] == "erp-biz-mcp")
        assert item_a["headers"]["Authorization"] == "••••••"

        # 3. 连通性探测 & 工具清单发现
        r_test = client.post("/api/mcp/servers/erp-biz-mcp/test?scope=tenant", headers=h_a)
        assert r_test.status_code == 200, r_test.text
        t_body = r_test.json()
        assert t_body["ok"] is True
        tool_names = [t["name"] for t in t_body["tools"]]
        assert "query_inventory" in tool_names and "create_purchase_order" in tool_names
        write_flag = {t["name"]: t["is_write"] for t in t_body["tools"]}
        assert write_flag["query_inventory"] is False
        assert write_flag["create_purchase_order"] is True

        # 4. 双向调用：只读工具直出
        r_read = client.post(
            "/api/mcp/servers/erp-biz-mcp/invoke",
            headers=h_a,
            json={"tool_name": "query_inventory", "arguments": {"sku": "SKU-AM-BLADE6"}, "mode": "auto", "scope": "tenant"},
        )
        assert r_read.status_code == 200, r_read.text
        assert r_read.json()["requires_approval"] is False
        assert "SKU-AM-BLADE6" in str(r_read.json()["result"])
        assert len(state["mcp_calls"]) == 1

        # 5. 双向调用：写回工具强制进入人工审批确认门（未批准前绝不调用外部 MCP）
        r_write = client.post(
            "/api/mcp/servers/erp-biz-mcp/invoke",
            headers=h_a,
            json={
                "tool_name": "create_purchase_order",
                "arguments": {"sku": "SKU-AM-BLADE6", "qty": 120},
                "mode": "auto",
                "reason": "低库存自动补货写回",
                "scope": "tenant",
            },
        )
        assert r_write.status_code == 200, r_write.text
        w_body = r_write.json()
        assert w_body["requires_approval"] is True
        assert w_body["status"] == "PENDING"
        apr_id = w_body["approval"]["id"]
        assert len(state["mcp_calls"]) == 1  # 未批准前零写回调用

        # 租户 B 不可越权审批租户 A 的 MCP 写回单
        r_cross = client.post(f"/api/mcp/write-approve/{apr_id}", headers=h_b, json={"decision": "approve"})
        assert r_cross.status_code == 403

        # 租户 A 管理员批准后真正执行外部 MCP tools/call
        r_ok = client.post(f"/api/mcp/write-approve/{apr_id}", headers=h_a, json={"decision": "approve", "note": "核对无误放行"})
        assert r_ok.status_code == 200, r_ok.text
        assert r_ok.json()["executed"] is True
        assert len(state["mcp_calls"]) == 2
        assert state["mcp_calls"][-1]["tool"] == "create_purchase_order"

        # 6. 切换只读模式且保留掩码密钥后，再次写回必须被 403 阻断
        r_ro = client.post(
            "/api/mcp/servers",
            headers=h_a,
            json={
                "name": "erp-biz-mcp",
                "transport": "http",
                "scope": "tenant",
                "url": f"{base_url}/mcp",
                "headers": {"Authorization": "••••••"},
                "access_mode": "read_only",
            },
        )
        assert r_ro.status_code == 200
        r_ro_block = client.post(
            "/api/mcp/servers/erp-biz-mcp/invoke",
            headers=h_a,
            json={"tool_name": "create_purchase_order", "arguments": {"qty": 1}, "mode": "write", "scope": "tenant"},
        )
        assert r_ro_block.status_code == 403
        # 只读调用依然复用原密钥正常成功
        r_ro_read = client.post(
            "/api/mcp/servers/erp-biz-mcp/invoke",
            headers=h_a,
            json={"tool_name": "query_inventory", "arguments": {"sku": "SKU-AM-X1"}, "mode": "read", "scope": "tenant"},
        )
        assert r_ro_read.status_code == 200
    finally:
        srv.shutdown()
        srv.server_close()


def test_erpnext_pluggable_connector_mapping_query_and_approval_writeback(client: TestClient, auth_headers: dict[str, str]):
    srv, base_url, state = _start_mock_mcp_and_erpnext_server()
    try:
        # 1. 未绑定真实 ERPNext 时：外部非标报表仍可自动字段映射 + 导出标准 CSV + 审批 dry_run 闭环
        raw_csv = "商品编码,材料名称,申请数量,单位,需求日期,项目,备注\nSKU-AM-BLADE6,钛合金刀片,120,Nos,2027-01-05,,低库存安全补货\n"
        r_map = client.post(
            "/api/erpnext/map-preview",
            headers=auth_headers,
            json={"doctype": "Material Request", "raw_text": raw_csv},
        )
        assert r_map.status_code == 200, r_map.text
        mapped = r_map.json()
        assert mapped["valid"] is True
        assert mapped["row_count"] == 1
        assert mapped["resolved_mapping"]["商品编码"] == "item_code"
        assert mapped["resolved_mapping"]["申请数量"] == "qty"
        assert mapped["records"][0]["qty"] == 120
        assert "item_code" in mapped["standard_csv"]

        # 禁止直接写 Bin 实时结存视图
        r_bin = client.post(
            "/api/erpnext/write-request",
            headers=auth_headers,
            json={"doctype": "Bin", "action": "create", "values": {"item_code": "X", "warehouse": "W"}},
        )
        assert r_bin.status_code == 403

        # 2. 保存 ERPNext 站点与 Token（含掩码脱敏与测通）
        r_save = client.put(
            "/api/erpnext/config",
            headers=auth_headers,
            json={
                "enabled": True,
                "url": base_url,
                "api_key": "erp_key_123456",
                "api_secret": "erp_sec_987654",
                "default_company": "ArgiMow Ltd",
            },
        )
        assert r_save.status_code == 200, r_save.text
        cfg = r_save.json()["config"]
        assert cfg["configured"] is True
        assert "••••" in cfg["api_key"] and "••••" in cfg["api_secret"]

        r_test = client.post("/api/erpnext/test", headers=auth_headers, json={})
        assert r_test.status_code == 200, r_test.text
        assert r_test.json()["ok"] is True
        assert r_test.json()["logged_user"] == "erp_bot@argiai.local"
        assert r_test.json()["versions"]["erpnext"] == "16.0.2"

        # 3. 白名单只读查数 + 越界 DocType 拦截
        r_q = client.post(
            "/api/erpnext/query",
            headers=auth_headers,
            json={"doctype": "Item", "limit": 10},
        )
        assert r_q.status_code == 200, r_q.text
        assert r_q.json()["count"] == 1
        assert r_q.json()["records"][0]["item_code"] == "SKU-AM-X1"

        r_q_bad = client.post(
            "/api/erpnext/query",
            headers=auth_headers,
            json={"doctype": "User", "limit": 5},
        )
        assert r_q_bad.status_code == 403

        # 4. 将自动映射校验通过的报表提交 ERPNext 批量写回审批 → 人工批准后直写远端 ERPNext
        r_wr = client.post(
            "/api/erpnext/write-request",
            headers=auth_headers,
            json={
                "doctype": "Material Request",
                "action": "batch_create",
                "records": mapped["records"],
                "reason": "外部补货报表自动整理入单测试",
            },
        )
        assert r_wr.status_code == 200, r_wr.text
        apr_id = r_wr.json()["approval"]["id"]
        assert len(state["erp_created"]) == 0  # 未审批不落外部 ERP

        r_app = client.post(
            f"/api/erpnext/write-approve/{apr_id}",
            headers=auth_headers,
            json={"decision": "approve", "note": "人工核对通过"},
        )
        assert r_app.status_code == 200, r_app.text
        assert r_app.json()["executed"] is True
        assert r_app.json()["result"]["created_count"] == 1
        assert len(state["erp_created"]) == 1
        assert state["erp_created"][0]["doctype"] == "Material Request"
        assert state["erp_created"][0]["items"][0]["item_code"] == "SKU-AM-BLADE6"
    finally:
        srv.shutdown()
        srv.server_close()
