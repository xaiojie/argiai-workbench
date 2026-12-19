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

    ok = client.post("/api/auth/login", json={"account": "owner", "password": "test-secret-pass"})
    assert ok.status_code == 200
    token = ok.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["subject"] == "owner"

    info = client.get("/api/info", headers=headers)
    assert info.status_code == 200
    assert info.json()["governance"] == "thin-policy"

    # Logout revokes token immediately
    out = client.post("/api/auth/logout", headers=headers)
    assert out.status_code == 200
    assert client.get("/api/info", headers=headers).status_code == 401
