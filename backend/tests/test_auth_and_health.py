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


def test_avatar_upload_and_session_approval_mode(client, auth_headers):
    """验证真实图片头像上传持久化、免鉴权静态访问、预设头像切换及会话审批模式（high_risk/always/auto）。"""
    # 1x1 transparent PNG bytes
    png_bytes = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
        b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    up = client.post(
        "/api/profile/avatar",
        headers=auth_headers,
        files={"file": ("avatar.png", png_bytes, "image/png")},
    )
    assert up.status_code == 200
    av_url = up.json()["avatar_url"]
    assert av_url.startswith("/api/avatars/") and av_url.endswith(".png")

    # Public GET avatar works without Authorization header (for <img> tags across all SPAs)
    img_resp = client.get(av_url)
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"] == "image/png"
    assert img_resp.content == png_bytes

    # Reflected in /api/auth/me and /api/profile
    me = client.get("/api/auth/me", headers=auth_headers).json()
    assert me["avatar_url"] == av_url

    # Reject non-image payload
    bad = client.post(
        "/api/profile/avatar",
        headers=auth_headers,
        files={"file": ("fake.png", b"not-a-png", "image/png")},
    )
    assert bad.status_code == 422

    # Preset avatar update
    preset_r = client.patch("/api/profile", headers=auth_headers, json={"avatar_url": "preset:argi-bot"})
    assert preset_r.status_code == 200 and preset_r.json()["profile"]["avatar_url"] == "preset:argi-bot"

    # Session approval_mode create & update
    s1 = client.post("/api/sessions", headers=auth_headers, json={"title": "严格审批会话", "approval_mode": "always"})
    assert s1.status_code == 200 and s1.json()["approval_mode"] == "always"
    sid = s1.json()["id"]
    s2 = client.patch(f"/api/sessions/{sid}", headers=auth_headers, json={"approval_mode": "auto"})
    assert s2.status_code == 200 and s2.json()["approval_mode"] == "auto"

