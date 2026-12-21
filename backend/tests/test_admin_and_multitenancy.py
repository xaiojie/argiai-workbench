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
    # 1. Community CMS: publish + draft -> public unauthenticated endpoint returns ONLY published
    pub = client.post(
        "/api/admin/community/contents",
        headers=auth_headers,
        json={
            "title": "ArgiAI 2.0 正式接入 MySQL 8.4 与多租户后台",
            "module": "community",
            "kind": "公告",
            "summary": "全站现已支持多租户隔离与动态 CMS 发布",
            "body": "正文内容测试",
            "tags": ["发布", "架构"],
            "status": "published",
            "pinned": True,
        },
    )
    assert pub.status_code == 200, pub.text
    cid = pub.json()["item"]["id"]

    draft = client.post(
        "/api/admin/community/contents",
        headers=auth_headers,
        json={"title": "草稿测试文章", "status": "draft"},
    )
    assert draft.status_code == 200

    # Public guest (no Authorization header) sees ONLY published CMS item
    guest_list = client.get("/api/community/contents")
    assert guest_list.status_code == 200
    assert guest_list.json()["total"] == 1
    assert guest_list.json()["items"][0]["id"] == cid
    assert client.get(f"/api/community/contents/{cid}").status_code == 200
    assert client.get(f"/api/community/contents/{draft.json()['item']['id']}").status_code == 404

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

