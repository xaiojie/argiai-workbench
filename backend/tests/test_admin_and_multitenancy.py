"""Tests for multi-tenant isolation, RBAC permission matrix, feature flags, and /api/admin governance."""
from __future__ import annotations

from fastapi.testclient import TestClient


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    r = client.post("/api/auth/login", json={"account": username, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_multitenant_isolation_and_rbac_enforcement(client: TestClient, auth_headers: dict[str, str]):
    # 1. Super admin creates Tenant B + Tenant B Admin
    res = client.post(
        "/api/admin/tenants",
        headers=auth_headers,
        json={
            "slug": "acme-corp",
            "name": "测试企业租户 B",
            "plan": "pro",
            "init_admin_username": "acme_admin",
            "init_admin_password": "acme-password-1",
            "init_admin_display_name": "ACME 租户管理员",
        },
    )
    assert res.status_code == 200, res.text
    tenant_b = res.json()["tenant"]
    tid_b = tenant_b["id"]

    # 2. Default tenant creates session, memory, and workspace file
    s_a = client.post("/api/sessions", headers=auth_headers, json={"title": "主租户绝密会话"}).json()
    m_a = client.post("/api/memory", headers=auth_headers, json={"content": "主租户内部记忆", "scope": "personal"}).json()
    f_a = client.post("/api/files/write", headers=auth_headers, json={"path": "secret_a.txt", "content": "ONLY_IN_DEFAULT"})
    assert f_a.status_code == 200

    # 3. Tenant B Admin logs in -> strictly isolated from Tenant A data!
    hdr_b_admin = _login(client, "acme_admin", "acme-password-1")
    me_b = client.get("/api/auth/me", headers=hdr_b_admin).json()
    assert me_b["tenant_id"] == tid_b
    assert me_b["can_access_admin"] is True
    assert me_b["is_super_admin"] is False

    # Tenant B cannot see Tenant A's session, memory, or file
    assert client.get("/api/sessions", headers=hdr_b_admin).json()["total"] == 0
    assert client.get(f"/api/sessions/{s_a['id']}", headers=hdr_b_admin).status_code == 404
    assert client.get("/api/memory", headers=hdr_b_admin).json()["total"] == 0
    assert client.patch(f"/api/memory/{m_a['id']}", headers=hdr_b_admin, json={"content": "hack"}).status_code == 404
    assert client.get("/api/files/read", headers=hdr_b_admin, params={"path": "secret_a.txt"}).status_code == 404

    # Tenant B cannot access cross-tenant admin data or create tenants
    assert client.get("/api/admin/users", headers=hdr_b_admin, params={"tenant_id": "default"}).status_code == 403
    assert client.post("/api/admin/tenants", headers=hdr_b_admin, json={"slug": "evil", "name": "Evil"}).status_code == 403

    # Tenant B writes its own isolated session + file + creates a regular member & viewer
    s_b = client.post("/api/sessions", headers=hdr_b_admin, json={"title": "租户B专属对话"}).json()
    assert s_b["tenant_id"] == tid_b
    assert client.post("/api/files/write", headers=hdr_b_admin, json={"path": "acme.txt", "content": "ACME_DATA"}).status_code == 200
    assert client.get("/api/files/read", headers=auth_headers, params={"path": "acme.txt"}).status_code == 404

    u_mem = client.post(
        "/api/admin/users",
        headers=hdr_b_admin,
        json={"username": "acme_member", "password": "member-pass-1", "role_id": "member", "display_name": "普通成员"},
    )
    assert u_mem.status_code == 200, u_mem.text
    u_view = client.post(
        "/api/admin/users",
        headers=hdr_b_admin,
        json={"username": "acme_viewer", "password": "viewer-pass-1", "role_id": "viewer", "display_name": "只读访客"},
    )
    assert u_view.status_code == 200, u_view.text

    # 4. Member cannot enter /api/admin/*, Viewer cannot create sessions/memories
    hdr_member = _login(client, "acme_member", "member-pass-1")
    assert client.get("/api/admin/overview", headers=hdr_member).status_code == 403
    assert client.get("/api/sessions", headers=hdr_member).json()["total"] == 1

    hdr_viewer = _login(client, "acme_viewer", "viewer-pass-1")
    assert client.get("/api/sessions", headers=hdr_viewer).status_code == 200
    assert client.post("/api/sessions", headers=hdr_viewer, json={"title": "blocked"}).status_code == 403
    assert client.post("/api/memory", headers=hdr_viewer, json={"content": "blocked"}).status_code == 403

    # 5. Tenant feature flags take effect immediately for Tenant B without affecting Default Tenant
    off_res = client.put(
        f"/api/admin/features/tenant/{tid_b}",
        headers=hdr_b_admin,
        json={"features": {"memory": False}},
    )
    assert off_res.status_code == 200
    assert off_res.json()["effective_features"]["memory"] is False
    # Tenant B member blocked on /api/memory with 403 FEATURE_DISABLED
    blk = client.get("/api/memory", headers=hdr_member)
    assert blk.status_code == 403 and blk.json()["code"] == "FEATURE_DISABLED"
    # Default tenant still has memory enabled!
    assert client.get("/api/memory", headers=auth_headers).status_code == 200

    # 6. Force-logout & disable user take effect immediately on live JWT
    uid_mem = u_mem.json()["user"]["id"]
    assert client.post(f"/api/admin/users/{uid_mem}/force-logout", headers=hdr_b_admin).status_code == 200
    assert client.get("/api/sessions", headers=hdr_member).status_code == 401

    # Re-login then suspend entire Tenant B -> blocks even Tenant B Admin immediately
    assert client.patch(f"/api/admin/tenants/{tid_b}", headers=auth_headers, json={"status": "suspended"}).status_code == 200
    sus = client.get("/api/sessions", headers=hdr_b_admin)
    assert sus.status_code == 403 and sus.json()["code"] == "TENANT_SUSPENDED"

    # 7. Super admin can view global overview, custom roles, policy hot-reload, and audit logs
    ov = client.get("/api/admin/overview", headers=auth_headers)
    assert ov.status_code == 200
    ov_data = ov.json()
    assert ov_data["stats"]["tenants"] >= 2
    assert len(ov_data["recent_audits"]) > 0

    custom_role = client.post(
        "/api/admin/roles",
        headers=auth_headers,
        json={"name": "审计复核员", "description": "只看审计和审批", "permissions": ["admin.access", "audit.read", "approval.read"]},
    )
    assert custom_role.status_code == 200
    rid = custom_role.json()["role"]["id"]
    assert client.delete(f"/api/admin/roles/{rid}", headers=auth_headers).status_code == 200

    pol = client.put(
        "/api/admin/policy",
        headers=auth_headers,
        json={"require_approval_on_overwrite": False},
    )
    assert pol.status_code == 200
    assert client.app.state.container.policy.high_risk["require_approval_on_overwrite"] is False


def test_cms_tenant_model_override_and_token_analytics(client: TestClient, auth_headers: dict[str, str]):
    # 1. Community CMS: 5-module catalog auto-seeded + rich text sanitize + media upload + publish/draft/delete hiding
    admin_list = client.get("/api/admin/community/contents?limit=10", headers=auth_headers)
    assert admin_list.status_code == 200, admin_list.text
    counts_by_module = admin_list.json()["counts_by_module"]
    for mod in ("community", "learning", "capabilities", "hardware", "creation"):
        assert counts_by_module.get(mod, 0) > 0, f"missing seeded module: {mod}"

    pub = client.post(
        "/api/admin/community/contents",
        headers=auth_headers,
        json={
            "title": "ArgiAI 2.0 正式接入 MySQL 8.4 与多租户后台",
            "module": "learning",
            "section_route": "/learning/courses",
            "kind": "课程",
            "summary": "全站现已支持多租户隔离与动态 CMS 发布",
            "body": "<h2>富文本测试</h2><p>正文内容测试</p><script>alert(1)</script><img src=\"/api/cms-media/demo.png\" onerror=\"alert(2)\">",
            "body_format": "html",
            "tags": ["发布", "架构"],
            "status": "published",
            "pinned": True,
        },
    )
    assert pub.status_code == 200, pub.text
    cid = pub.json()["item"]["id"]
    assert "<script>" not in pub.json()["item"]["body"]
    assert "onerror=" not in pub.json()["item"]["body"]
    assert "<h2>富文本测试</h2>" in pub.json()["item"]["body"]

    draft = client.post(
        "/api/admin/community/contents",
        headers=auth_headers,
        json={"title": "草稿测试文章", "module": "hardware", "status": "draft"},
    )
    assert draft.status_code == 200
    draft_id = draft.json()["item"]["id"]

    # Public guest (no Authorization header) sees published pinned item first, never sees draft
    guest_list = client.get("/api/community/contents?limit=500&lite=1&include_hidden=1")
    assert guest_list.status_code == 200
    guest_items = guest_list.json()["items"]
    assert guest_items[0]["id"] == cid
    assert all(it["id"] != draft_id for it in guest_items)
    assert client.get(f"/api/community/contents/{cid}").status_code == 200
    assert client.get(f"/api/community/contents/{draft_id}").status_code == 404

    # Soft-deleting a seeded catalog item hides its source_route from public visitors
    seeded_learning = client.get("/api/admin/community/contents?module=learning&limit=5", headers=auth_headers).json()["items"]
    seeded_item = next(it for it in seeded_learning if it.get("source_route"))
    del_res = client.delete(f"/api/admin/community/contents/{seeded_item['id']}", headers=auth_headers)
    assert del_res.status_code == 200
    hidden_after = client.get("/api/community/contents?limit=10&include_hidden=1").json()["hidden_routes"]
    assert seeded_item["source_route"] in hidden_after

    # Rich-text CMS media upload (valid 1x1 PNG) + public unauthenticated read
    png_1x1 = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00"
        b"\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    up = client.post(
        "/api/admin/community/media",
        headers=auth_headers,
        files={"file": ("cover.png", png_1x1, "image/png")},
    )
    assert up.status_code == 200, up.text
    media_url = up.json()["url"]
    assert media_url.startswith("/api/cms-media/")
    media_get = client.get(media_url)
    assert media_get.status_code == 200 and media_get.headers["content-type"] == "image/png"

    # 2. Tenant-level independent model channel override
    t_res = client.post(
        "/api/admin/tenants",
        headers=auth_headers,
        json={"slug": "billing-co", "name": "独立计费租户", "plan": "enterprise"},
    )
    assert t_res.status_code == 200
    tid = t_res.json()["tenant"]["id"]

    # Initially inherits global
    m0 = client.get(f"/api/admin/tenants/{tid}/model-config", headers=auth_headers)
    assert m0.status_code == 200 and m0.json()["override_enabled"] is False

    # Configure independent tenant API key & model -> isolated from default tenant!
    m1 = client.put(
        f"/api/admin/tenants/{tid}/model-config",
        headers=auth_headers,
        json={
            "enabled": True,
            "provider_id": "openai",
            "base_url": "https://tenant-relay.example.com/v1",
            "model": "gpt-4o-mini",
            "api_key": "sk-tenant-isolated-9999",
        },
    )
    assert m1.status_code == 200 and m1.json()["override_enabled"] is True
    assert m1.json()["config"]["model"] == "gpt-4o-mini"
    assert m1.json()["config"]["scope"] == "tenant"
    # Default tenant remains completely untouched!
    def_cfg = client.app.state.container.model_config("default")
    assert def_cfg["scope"] == "global" and def_cfg["model"] != "gpt-4o-mini"

    # Reset back to global inheritance
    m2 = client.put(f"/api/admin/tenants/{tid}/model-config", headers=auth_headers, json={"reset": True})
    assert m2.status_code == 200 and m2.json()["override_enabled"] is False

    # 3. Token usage recording & 14-day analytics
    store = client.app.state.container.store
    store.record_token_usage(
        tenant_id=tid,
        username="tester",
        model="gpt-4o-mini",
        prompt_tokens=1000,
        completion_tokens=500,
        total_tokens=1500,
        cost_cny=0.0033,
        latency_ms=420,
        status="succeeded",
    )
    an = client.get(f"/api/admin/analytics/usage?days=7&tenant_id={tid}", headers=auth_headers)
    assert an.status_code == 200
    adata = an.json()
    assert len(adata["daily"]) == 7
    assert adata["summary"]["total_tokens"] == 1500
    assert adata["summary"]["total_runs"] == 1
    assert adata["by_model"][0]["model"] == "gpt-4o-mini"


def test_model_providers_fetch_icons_and_workbench_selection(client, auth_headers, monkeypatch):
    """验证 Schema v4：模型供应商管理、真实拉取 /v1/models、含斜杠模型 ID 编辑、开源图标配置与工作台对话模型切换。"""
    from app.adapters.openai_client import OpenAICompatClient

    # 1. Default provider seeded automatically
    p0 = client.get("/api/admin/model-providers", headers=auth_headers)
    assert p0.status_code == 200
    assert p0.json()["total"] >= 1
    assert len(p0.json()["icons"]) >= 30

    # 2. Create secondary SiliconFlow provider with configurable icon
    cp = client.post(
        "/api/admin/model-providers",
        headers=auth_headers,
        json={
            "id": "siliconflow",
            "name": "硅基流动测试通道",
            "provider_type": "siliconcloud",
            "icon": "siliconcloud",
            "base_url": "https://api.siliconflow.cn/v1",
            "api_key": "sk-sf-test-12345678",
            "enabled": True,
        },
    )
    assert cp.status_code == 200
    pid = cp.json()["item"]["id"]
    assert cp.json()["item"]["icon"] == "siliconcloud"

    # 3. Mock upstream GET /v1/models and fetch models (including slash-containing IDs + non-chat filtering)
    def _fake_list_models(self, timeout_s: float = 15.0):
        return {
            "ok": True,
            "ms": 88,
            "total": 3,
            "models": [
                {"id": "deepseek-ai/DeepSeek-R1", "owned_by": "deepseek", "context_length": 64000},
                {"id": "Qwen/Qwen2.5-72B-Instruct", "owned_by": "qwen", "context_length": 128000},
                {"id": "BAAI/bge-m3-embedding", "owned_by": "baai", "context_length": 8192},
            ],
        }

    monkeypatch.setattr(OpenAICompatClient, "list_models", _fake_list_models)
    fm = client.post(
        f"/api/admin/model-providers/{pid}/fetch-models",
        headers=auth_headers,
        json={"chat_only": True, "auto_enable": True},
    )
    assert fm.status_code == 200
    fdata = fm.json()
    assert fdata["ok"] is True
    assert fdata["fetched_count"] == 3
    assert fdata["added_count"] == 2
    assert fdata["skipped_non_chat"] == 1

    # 4. Update slash-containing model ID icon & display_name via {mid:path}
    target_mid = f"{pid}::deepseek-ai/DeepSeek-R1"
    um = client.patch(
        f"/api/admin/models/{target_mid}",
        headers=auth_headers,
        json={"display_name": "硅基 DeepSeek R1 思考版", "icon": "deepseek", "enabled": True},
    )
    assert um.status_code == 200
    assert um.json()["item"]["display_name"] == "硅基 DeepSeek R1 思考版"
    assert um.json()["item"]["icon"] == "deepseek"
    assert "reasoning" in um.json()["item"]["capabilities"]

    # 5. Workbench available models endpoint returns grouped providers + icons
    av = client.get("/api/models/available", headers=auth_headers)
    assert av.status_code == 200
    av_data = av.json()
    ids = [m["id"] for m in av_data["items"]]
    assert target_mid in ids

    # 6. Session creation & update bind selected model_key + container resolves isolated provider
    sess = client.post(
        "/api/sessions",
        headers=auth_headers,
        json={"title": "多模型测试会话", "model_key": target_mid},
    )
    assert sess.status_code == 200
    assert sess.json()["model_key"] == target_mid

    resolved = client.app.state.container.resolve_model_selection(target_mid, tenant_id="default")
    assert resolved["model"] == "deepseek-ai/DeepSeek-R1"
    assert resolved["base_url"] == "https://api.siliconflow.cn/v1"
    assert resolved["api_key"] == "sk-sf-test-12345678"
    assert resolved["use_hermes"] is False


def test_security_hardening_keyless_proxy_approval_ownership_and_sandbox(client, auth_headers, monkeypatch, tmp_path):
    """验证 A+B 安全加固：内网无 Key 代理、出口密钥脱敏、普通成员禁 auto 模式、审批点击归属校验与非管理员无 Shell 沙箱。"""
    from app.adapters.hermes_bridge import HermesBridge
    from app.core.redact import redact_secrets

    # 1. Secret output redaction
    leaked = "DEEPSEEK_API_KEY=sk-live1234567890abcdef123456 DB=mysql://argiai:SuperSecret99@db/argiai"
    scrubbed = redact_secrets(leaked, ["sk-live1234567890abcdef123456"])
    assert "sk-live1234567890abcdef123456" not in scrubbed
    assert "SuperSecret99" not in scrubbed
    assert "***REDACTED***" in scrubbed

    # 2. Internal keyless proxy auth check
    monkeypatch.setenv("HERMES_LLM_PROXY_KEY", "proxy-secret-token-xyz")
    assert client.get("/internal/llm/v1/models").status_code == 401
    assert client.get("/internal/llm/v1/models", headers={"Authorization": "Bearer wrong"}).status_code == 401
    ok_m = client.get("/internal/llm/v1/models", headers={"Authorization": "Bearer proxy-secret-token-xyz"})
    assert ok_m.status_code == 200 and len(ok_m.json()["data"]) >= 1

    # 3. HermesBridge never writes real upstream sk- key into .env when keyless proxy is enabled
    hdir = tmp_path / "hermes_sec"
    hdir.mkdir()
    (hdir / "config.yaml").write_text("model:\n  provider: deepseek\n  default: deepseek-flash\n", encoding="utf-8")
    br = HermesBridge(
        data_dir=hdir,
        endpoint="http://127.0.0.1:8642",
        proxy_url="http://backend:4182/internal/llm/v1",
        proxy_key="proxy-secret-token-xyz",
    )
    sync_r = br.sync_model_channel(
        provider="deepseek",
        base_url="https://api.deepseek.com/v1",
        model="deepseek-flash",
        api_key="sk-real-upstream-secret-key-999999",
    )
    assert sync_r["keyless_proxy"] is True
    env_txt = (hdir / ".env").read_text(encoding="utf-8")
    assert "sk-real-upstream-secret-key-999999" not in env_txt
    assert "proxy-secret-token-xyz" in env_txt
    assert "http://backend:4182/internal/llm/v1" in env_txt

    # 4. Non-admin C-end member: cannot use 'auto' approval mode & cannot approve another user's pending confirmation
    u_a = client.post(
        "/api/admin/users",
        headers=auth_headers,
        json={"username": "c_user_a", "password": "Password123!", "role_id": "member", "tenant_id": "default"},
    )
    assert u_a.status_code == 200
    tok_a = client.post("/api/auth/login", json={"account": "c_user_a", "password": "Password123!"}).json()["token"]
    hdr_a = {"Authorization": f"Bearer {tok_a}"}

    me_a = client.get("/api/auth/me", headers=hdr_a).json()
    # Decision 1A: 普通成员默认开放「全自动放行（风险自担）」，但仍隔离在无 Shell 沙箱且不持有租户管理/代审权限
    assert me_a["can_auto_approve"] is True
    assert me_a["can_use_host_hermes"] is False
    assert "capability.manage" not in me_a["permissions"]
    assert "admin.access" not in me_a["permissions"]

    # Normal member can opt into 'auto' when tenant hasn't locked it
    sa = client.post("/api/sessions", headers=hdr_a, json={"title": "C端测试", "approval_mode": "auto"})
    assert sa.status_code == 200 and sa.json()["approval_mode"] == "auto"

    # When tenant admin explicitly locks auto-approve, member is downgraded/blocked (403)
    lock_r = client.patch("/api/admin/tenants/default", headers=auth_headers, json={"config": {"lock_auto_approve": True}})
    assert lock_r.status_code == 200
    assert client.get("/api/auth/me", headers=hdr_a).json()["can_auto_approve"] is False
    sa_locked = client.post("/api/sessions", headers=hdr_a, json={"title": "锁定测试", "approval_mode": "auto"})
    assert sa_locked.status_code == 200 and sa_locked.json()["approval_mode"] == "high_risk"
    pa = client.patch(f"/api/sessions/{sa_locked.json()['id']}", headers=hdr_a, json={"approval_mode": "auto"})
    assert pa.status_code == 403
    # Unlock back so default tenant keeps standard behavior
    client.patch("/api/admin/tenants/default", headers=auth_headers, json={"config": {"lock_auto_approve": False}})

    # Approval-click ownership enforcement (even though member lacks global approval.decide)
    store = client.app.state.container.store
    owner_conf = store.create_confirmation({
        "tenant_id": "default",
        "subject": "owner",
        "action": "fs.delete",
        "tool_name": "delete_file",
        "title": "删除重要文件",
    })
    # c_user_a cannot approve owner's pending confirmation!
    hijack = client.post(f"/api/approvals/{owner_conf['id']}/decide", headers=hdr_a, json={"decision": "approve"})
    assert hijack.status_code == 403

    # c_user_a CAN approve their OWN pending confirmation & upgrade session to auto!
    own_conf = store.create_confirmation({
        "tenant_id": "default",
        "session_id": sa_locked.json()["id"],
        "subject": "c_user_a",
        "action": "fs.delete",
        "tool_name": "delete_file",
        "title": "删除自己的草稿",
    })
    ok_self = client.post(
        f"/api/approvals/{own_conf['id']}/decide",
        headers=hdr_a,
        json={"decision": "approve", "session_auto_approve": True},
    )
    assert ok_self.status_code == 200 and ok_self.json()["approval"]["status"] == "APPROVED"
    assert ok_self.json()["session_auto_approve"] is True

    # 5. Workspace internal dirs hidden & tenants/ blocked from default workspace API (P0-04)
    ctn = client.app.state.container
    (ctn.files.root / "hermes_qa").mkdir(exist_ok=True)
    (ctn.files.root / "tenants" / "leak_test").mkdir(parents=True, exist_ok=True)
    listed_names = {it["name"] for it in client.get("/api/files", headers=auth_headers).json()["items"]}
    assert not (listed_names & {"tenants", "skills", "mcp", "runs", "hermes_qa"})
    assert client.get("/api/files", headers=auth_headers, params={"path": "tenants"}).status_code == 403

    # 6. Admin system settings does not over-mask base_credits_per_1k_tokens (P1-17)
    store.set_setting("billing_config", "base_credits_per_1k_tokens", 2.5)
    store.set_setting("billing_config", "webhook_secret", "super-secret-value")
    sys_rows = client.get("/api/admin/system/settings", headers=auth_headers).json()["settings"]
    tok_row = next(r for r in sys_rows if r["group"] == "billing_config" and r["key"] == "base_credits_per_1k_tokens")
    sec_row = next(r for r in sys_rows if r["group"] == "billing_config" and r["key"] == "webhook_secret")
    assert tok_row["value"] == 2.5
    assert sec_row["value"] == "••••••••"

    # 7. Sandbox routing: non-admin & non-default-tenant forced to shell-free DirectAgentRunner
    assert ctn.make_runner("hermes", tenant_id="default", subject_is_admin=False).name == "direct"
    assert ctn.make_runner("hermes", tenant_id="tenant_ext", subject_is_admin=True).name == "direct"
    assert ctn.make_runner("hermes", tenant_id="default", subject_is_admin=True).name == "hermes"


