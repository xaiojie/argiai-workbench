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
