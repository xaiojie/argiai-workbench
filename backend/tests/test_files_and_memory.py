"""Tests for workspace file management, traversal protection, and long-term memory lifecycle."""
from __future__ import annotations

from fastapi.testclient import TestClient


def test_files_crud_upload_search_and_sandbox(client: TestClient, auth_headers: dict[str, str]):
    # Write and read
    r = client.post("/api/files/write", headers=auth_headers, json={"path": "docs/spec.md", "content": "# ArgiAI\nHermes MVP"})
    assert r.status_code == 200

    rd = client.get("/api/files/read", headers=auth_headers, params={"path": "docs/spec.md"})
    assert rd.status_code == 200
    assert "Hermes MVP" in rd.json()["content"]

    # Upload
    up = client.post(
        "/api/files/upload",
        headers=auth_headers,
        data={"dir": "uploads"},
        files={"file": ("hello.txt", b"hello argiai", "text/plain")},
    )
    assert up.status_code == 200
    assert up.json()["file"]["path"] == "uploads/hello.txt"

    # Search
    sr = client.get("/api/files/search", headers=auth_headers, params={"q": "Hermes"})
    assert sr.status_code == 200
    assert any(it["path"] == "docs/spec.md" for it in sr.json()["items"])

    # Recursive tree for @file autocomplete
    tr = client.get("/api/files/tree", headers=auth_headers)
    assert tr.status_code == 200
    paths = [it["path"] for it in tr.json()["items"]]
    assert "docs/spec.md" in paths and "uploads/hello.txt" in paths

    tr_q = client.get("/api/files/tree", headers=auth_headers, params={"q": "spec"})
    assert tr_q.status_code == 200
    assert [it["path"] for it in tr_q.json()["items"]] == ["docs/spec.md"]

    # Path traversal must be rejected
    esc = client.get("/api/files/read", headers=auth_headers, params={"path": "../../etc/passwd"})
    assert esc.status_code == 403

    # Delete
    dl = client.delete("/api/files", headers=auth_headers, params={"path": "uploads/hello.txt"})
    assert dl.status_code == 200
    assert client.get("/api/files/read", headers=auth_headers, params={"path": "uploads/hello.txt"}).status_code == 404


def test_memory_lifecycle(client: TestClient, auth_headers: dict[str, str]):
    created = client.post(
        "/api/memory",
        headers=auth_headers,
        json={"content": "回复请优先用简洁要点", "scope": "preference", "candidate": True},
    )
    assert created.status_code == 200
    mid = created.json()["id"]
    assert created.json()["state"] == "cand"

    # Adopt
    adopted = client.post(f"/api/memory/{mid}/adopt", headers=auth_headers)
    assert adopted.status_code == 200
    assert adopted.json()["state"] == "adopted"

    # Update
    upd = client.patch(f"/api/memory/{mid}", headers=auth_headers, json={"content": "回复请用中文并列要点"})
    assert upd.status_code == 200
    assert "并列要点" in upd.json()["content"]

    # Revoke & restore
    rev = client.post(f"/api/memory/{mid}/revoke", headers=auth_headers)
    assert rev.status_code == 200
    assert rev.json()["state"] == "revoked"

    res = client.post(f"/api/memory/{mid}/restore", headers=auth_headers)
    assert res.status_code == 200
    assert res.json()["state"] == "adopted"

    # Delete
    rem = client.delete(f"/api/memory/{mid}", headers=auth_headers)
    assert rem.status_code == 200
