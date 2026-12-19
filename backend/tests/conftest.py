"""Backend pytest fixtures with isolated temp workspace and SQLite DB."""
from __future__ import annotations

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture()
def isolated_root(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    repo_root = Path(__file__).resolve().parents[2]
    shutil.copytree(repo_root / "config", tmp_path / "config")
    (tmp_path / "var" / "hermes").mkdir(parents=True, exist_ok=True)
    (tmp_path / "workspace").mkdir(parents=True, exist_ok=True)
    monkeypatch.setenv("ARGI_AUTH", "on")
    monkeypatch.setenv("ARGI_ADMIN_PASSWORD", "test-secret-pass")
    monkeypatch.setenv("ARGI_AUTH_SECRET", "unit-test-hmac-secret")
    monkeypatch.setenv("ARGI_DB", str(tmp_path / "var" / "argiai.db"))
    monkeypatch.setenv("ARGI_WORKSPACE", str(tmp_path / "workspace"))
    monkeypatch.setenv("ARGI_HERMES_DATA", str(tmp_path / "var" / "hermes"))
    return tmp_path


@pytest.fixture()
def client(isolated_root: Path):
    app = create_app(isolated_root)
    with TestClient(app) as tc:
        yield tc


@pytest.fixture()
def auth_headers(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"account": "owner", "password": "test-secret-pass"})
    assert resp.status_code == 200
    token = resp.json()["token"]
    return {"Authorization": f"Bearer {token}"}
