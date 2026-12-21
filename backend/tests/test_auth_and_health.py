"""Tests for health probes, authentication gate, login/logout, and info."""
from __future__ import annotations

from fastapi.testclient import TestClient


def test_healthz_and_auth_gate(client: TestClient):
    assert client.get("/healthz").status_code == 200
    assert client.get("/health").status_code == 200

    # Unauthenticated calls to protected APIs must be blocked
    assert client.get("/api/info").status_code == 401
    assert client.get("/api/sessions").status_code == 401
    assert client.get("/api/files").status_code == 401


def test_login_me_and_logout_revokes_token(client: TestClient):
    bad = client.post("/api/auth/login", json={"account": "owner", "password": "wrong"})
    assert bad.status_code == 401

    ok = client.post("/api/auth/login", json={"account": "owner", "password": "test-secret-pass", "remember": True})
    assert ok.status_code == 200
    body = ok.json()
    token = body["token"]
    # Standard 3-segment HS256 JWT & 30-day TTL when remember=True
    assert len(token.split(".")) == 3 and body["jwt"] is True and body["ttl_hours"] == 720
    headers = {"Authorization": f"Bearer {token}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["subject"] == "owner"

    info = client.get("/api/info", headers=headers)
    assert info.status_code == 200
    assert info.json()["governance"] == "thin-policy"

    # Logout revokes token immediately AND persists jti in SQLite across memory clears
    out = client.post("/api/auth/logout", headers=headers)
    assert out.status_code == 200
    client.app.state.container.auth._revoked.clear()
    assert client.get("/api/info", headers=headers).status_code == 401


def test_unified_profile_bookmarks_and_password_change(client: TestClient, auth_headers: dict[str, str]):
    # 1. Read default unified profile
    p = client.get("/api/profile", headers=auth_headers)
    assert p.status_code == 200
    data = p.json()
    assert data["profile"]["account"] == "owner"
    assert "sessions" in data["stats"] and "bookmarks" in data["stats"]

    # 2. Update profile display_name & bio -> reflected in /api/auth/me
    upd = client.patch(
        "/api/profile",
        headers=auth_headers,
        json={"display_name": "小阿吉", "role_title": "产品负责人", "bio": "全栈联动测试"},
    )
    assert upd.status_code == 200
    assert upd.json()["profile"]["display_name"] == "小阿吉"
    me = client.get("/api/auth/me", headers=auth_headers).json()
    assert me["display_name"] == "小阿吉"

    # 3. Bookmark toggle & enrollment persistence
    bm1 = client.post(
        "/api/profile/bookmarks/toggle",
        headers=auth_headers,
        json={"route": "/learning/courses/d2l", "title": "动手学深度学习", "kind": "课程", "module": "learning"},
    )
    assert bm1.status_code == 200 and bm1.json()["bookmarked"] is True
    bm2 = client.post(
        "/api/profile/bookmarks/toggle",
        headers=auth_headers,
        json={"route": "/learning/courses/d2l", "title": "动手学深度学习", "kind": "课程", "module": "learning"},
    )
    assert bm2.status_code == 200 and bm2.json()["bookmarked"] is False

    en = client.post(
        "/api/profile/enrollments",
        headers=auth_headers,
        json={"route": "/community/events/product-night", "title": "AI 产品夜", "kind": "活动"},
    )
    assert en.status_code == 200 and en.json()["enrolled"] is True

    # 4. Change password & re-login with new password
    bad_pw = client.post(
        "/api/auth/password",
        headers=auth_headers,
        json={"old_password": "wrong", "new_password": "new-secure-pass"},
    )
    assert bad_pw.status_code == 401
    ok_pw = client.post(
        "/api/auth/password",
        headers=auth_headers,
        json={"old_password": "test-secret-pass", "new_password": "new-secure-pass"},
    )
    assert ok_pw.status_code == 200
    assert client.post("/api/auth/login", json={"account": "owner", "password": "new-secure-pass"}).status_code == 200
