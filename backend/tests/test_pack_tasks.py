"""G1 跨租户与包隔离、审批绑定、重试和重启恢复。"""

from concurrent.futures import ThreadPoolExecutor

import pytest
from app.main import create_app
from app.store.sqlite_store import SqliteStore
from fastapi.testclient import TestClient


def post(client, h, url, **data):
    r = client.post(url, headers=h, json=data)
    assert r.status_code == 200, r.text
    return r.json()


def user(client, h, username, tenant_id="default"):
    post(
        client,
        h,
        "/api/admin/users",
        username=username,
        tenant_id=tenant_id,
        password="TestG1User-2026",
        display_name=username,
        role_id="member",
    )
    result = post(client, {}, "/api/auth/login", account=username, password="TestG1User-2026")
    return {"Authorization": f"Bearer {result['token']}"}


def grant(client, h, pack_id="ai-hardware"):
    return post(
        client,
        h,
        "/api/admin/packs/grants",
        pack_id=pack_id,
        tenant_id="default",
        kind="trial",
        days=14,
        version="1.0.0",
    )["entitlement"]


def install(client, h, ent, ws=None):
    catalog = client.get("/api/packs", headers=h).json()
    return post(
        client,
        h,
        "/api/packs/instances",
        workspace_id=ws or catalog["workspaces"][0]["id"],
        entitlement_id=ent["id"],
        market="中国",
        currency="CNY",
        connectors=["manual"],
        mapping={"input": "input"},
        workflow_id="sku-preview",
        approver_id=client.get("/api/auth/me", headers=h).json()["user_id"],
    )["instance"]


@pytest.fixture()
def base(client, auth_headers):
    inst = install(client, auth_headers, grant(client, auth_headers))
    return "/api/packs/instances/" + inst["id"]


def draft(key="example-001", flow="sku-preview"):
    return {"action_key": key, "workflow_id": flow, "input": "样例 A", "budget": 8}


def decision(task, verb="approve"):
    return {"intent_id": task["intent_id"], "payload_hash": task["payload_hash"], "decision": verb}


def test_approval_binding_and_single_ledger(client, auth_headers, base):
    h, url = auth_headers, base + "/tasks"
    with ThreadPoolExecutor(max_workers=4) as pool:
        attempts = list(pool.map(lambda _: post(client, h, url, **draft())["task"], range(4)))
    t = attempts[0]
    assert len({a["id"] for a in attempts}) == 1 and t["status"] == "WAITING_APPROVAL"
    assert client.post(url, headers=h, json={**draft(), "budget": 12}).status_code == 409
    assert client.post(url, headers=h, json={**draft(), "tenant_id": "injected"}).status_code == 422
    assert (
        client.post(
            url, headers=h, json={**draft(), "workflow_id": "missing", "action_key": "invalid-001"}
        ).status_code
        == 422
    )
    tid = t["id"]
    store = client.app.state.container.store
    assert store.stats(tenant_id="default")["tasks"] == 1
    assert not client.get("/api/tasks", headers=h).json()["items"]
    assert client.get("/api/tasks/" + tid, headers=h).status_code == 404
    assert client.post("/api/tasks/" + tid + "/run", headers=h).status_code == 404
    assert client.delete("/api/tasks/" + tid, headers=h).status_code == 404
    assert client.post("/api/im/tasks/" + tid + "/run", headers=h, json={}).status_code == 404
    endpoint = url + "/" + tid
    edit = post(client, h, endpoint + "/revise", revision=1, input="改稿 {input}", budget=9)["task"]
    assert edit["revision"] == 2 and edit["payload_hash"] != t["payload_hash"]
    assert edit["history"][1]["status"] == "INVALIDATED"
    assert client.post(endpoint + "/decide", headers=h, json=decision(t)).status_code == 409
    bad_hash = {**decision(edit), "payload_hash": "a" * 64}
    assert client.post(endpoint + "/decide", headers=h, json=bad_hash).status_code == 409
    rejected = post(client, h, endpoint + "/decide", **decision(edit, "reject"), note="补资料")["task"]
    assert rejected["status"] == "REJECTED" and not rejected["output"]
    edit = post(client, h, endpoint + "/revise", revision=2, input="样例 B", budget=9)["task"]
    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = list(
            pool.map(
                lambda _: client.post(endpoint + "/decide", headers=h, json=decision(edit)).status_code, range(2)
            )
        )
    assert sorted(codes) == [200, 409]
    done = post(client, h, url, **draft())["task"]
    assert done["status"] == "SUCCEEDED" and done["output"] == "商品资料草稿\n样例 B"
    assert [item["status"] for item in done["history"]] == ["SUCCEEDED", "REJECTED", "INVALIDATED"]
    assert not done["can_revise"]


def test_expiry_restart_reconcile_and_revoke(client, auth_headers, base, isolated_root):
    h, url = auth_headers, base + "/tasks"
    manual = post(client, h, url, **draft("example-002", "sku-handoff"))["task"]
    endpoint = url + "/" + manual["id"]
    pending = post(client, h, endpoint + "/decide", **decision(manual))["task"]
    assert pending["status"] == "UNKNOWN_EXTERNAL_RESULT" and pending["can_reconcile"]
    old = post(client, h, url, **draft())["task"]
    store = client.app.state.container.store
    with store._conn() as conn:
        store._exec(
            conn,
            "UPDATE pack_approval_intents SET expires_at='2000-01-01T00:00:00Z' WHERE id=?",
            (old["intent_id"],),
        )
    with TestClient(create_app(isolated_root)) as restarted:
        records = {r["id"]: r for r in restarted.get(url, headers=h).json()["items"]}
        assert records[old["id"]]["status"] == "INVALIDATED"
        assert records[manual["id"]]["status"] == "UNKNOWN_EXTERNAL_RESULT"
        body = {"intent_id": pending["intent_id"], "outcome": "succeeded", "evidence": "人工回执 R-1"}
        for _ in range(2):
            result = post(restarted, h, endpoint + "/reconcile", **body)["task"]
            assert result["status"] == "SUCCEEDED" and result["evidence"] == body["evidence"]
        assert (
            restarted.post(endpoint + "/reconcile", headers=h, json={**body, "outcome": "failed"}).status_code
            == 409
        )
        task = post(restarted, h, url, **draft("example-004"))["task"]
        eid = restarted.get(base, headers=h).json()["instance"]["entitlement_id"]
        post(restarted, h, "/api/admin/packs/grants/" + eid + "/revoke")
        assert restarted.post(url, headers=h, json=draft()).status_code == 403
        assert restarted.get(base + "/knowledge", headers=h).status_code == 403
        grant(restarted, h)
        assert (
            restarted.post(url + "/" + task["id"] + "/decide", headers=h, json=decision(task)).status_code == 409
        )
        records = {r["id"]: r for r in restarted.get(url, headers=h).json()["items"]}
        assert records[task["id"]]["status"] == "INVALIDATED"
        assert records[manual["id"]]["status"] == "SUCCEEDED"


def test_scope_boundaries(client, auth_headers, base):
    h = auth_headers
    writer = user(client, h, "g1_user_a")
    peer = user(client, h, "g1_user_b")
    tenant = post(client, h, "/api/admin/tenants", slug="g1-other", name="其他租户")["tenant"]
    outsider = user(client, h, "g1_user_c", tenant["id"])
    t = post(client, writer, base + "/tasks", **draft())["task"]
    assert not t["can_decide"] and t["can_revise"]
    url = base + "/tasks/" + t["id"]
    assert client.post(url + "/decide", headers=writer, json=decision(t)).status_code == 403
    assert client.get(base + "/tasks", headers=peer).json()["items"] == []
    assert client.get(base + "/tasks", headers=outsider).status_code == 404
    assert client.post(url + "/revise", headers=peer, json={"revision": 1, "input": "代改"}).status_code == 404
    assert post(client, h, url + "/decide", **decision(t))["task"]["status"] == "SUCCEEDED"
    assert (
        client.post(
            base + "/knowledge", headers=writer, json={"scope": "instance", "title": "资料", "text": "正文"}
        ).status_code
        == 403
    )
    post(client, h, base + "/knowledge", scope="instance", title="本包", text="仅实例可见")
    post(client, h, base + "/knowledge", scope="workspace", title="共享", text="明确共享")
    inst = client.get(base, headers=h).json()["instance"]
    post(
        client, h, "/api/admin/packs", slug="alternate", name="样例二", version="1.0.0", manifest=inst["manifest"]
    )
    post(client, h, "/api/admin/packs/alternate/publish", version="1.0.0", listed=True)
    ent = grant(client, h, "alternate")
    other = "/api/packs/instances/" + install(client, h, ent)["id"]
    assert [d["title"] for d in client.get(other + "/knowledge", headers=h).json()["items"]] == ["共享"]
    assert client.get(other + "/tasks", headers=h).json()["items"] == []
    workspace = post(client, h, "/api/packs/workspaces", name="隔离空间")["workspace"]
    private = "/api/packs/instances/" + install(client, h, ent, workspace["id"])["id"]
    assert client.get(private + "/knowledge", headers=h).json()["items"] == []
    assert client.get(private + "/knowledge", headers=peer).status_code == 404
    assert client.get(private + "/tasks", headers=peer).status_code == 404
    community = post(client, h, "/api/auth/token/exchange", target_audience="community")["token"]
    assert client.get(base + "/tasks", headers={"Authorization": "Bearer " + community}).status_code == 403


def test_v10_tasks_migrate_without_changing_scope(tmp_path):
    import sqlite3

    db = tmp_path / "pre-g1.db"
    with sqlite3.connect(db) as conn:
        conn.executescript("""
            CREATE TABLE tasks (id TEXT PRIMARY KEY,tenant_id TEXT,owner_id TEXT,title TEXT,description TEXT,
                session_id TEXT,status TEXT,runner TEXT,model TEXT,created_at TEXT,updated_at TEXT,deleted_at TEXT);
            INSERT INTO tasks VALUES ('T-existing','default','owner','历史任务','','','done','direct','','','',NULL);
        """)
    for _ in range(2):
        store = SqliteStore(db)
        assert int(store.schema_version()) >= 11
        assert store.list_tasks()[0]["pack_instance_id"] == ""
        assert store.get_task("T-existing")["status"] == "done"


def test_public_samples_respect_listing_and_do_not_grant_access(client, auth_headers):
    url = "/api/community/pack-samples"
    items = client.get(url).json()["items"]
    assert all(set(item) == {"slug", "name", "description"} for item in items)
    assert {item["slug"] for item in items} == {"ai-hardware", "engineering"}
    assert not client.get("/api/packs", headers=auth_headers).json()["entitlements"]
    post(client, auth_headers, "/api/admin/packs/ai-hardware/publish", version="1.0.0", listed=False)
    assert [item["slug"] for item in client.get(url).json()["items"]] == ["engineering"]
    post(client, auth_headers, "/api/admin/packs/engineering/publish", version="1.0.0", listed=False)
    assert client.get(url).json()["items"] == []


def test_manual_receipt_after_renewal_is_not_a_retry(client, auth_headers, base):
    h, url = auth_headers, base + "/tasks"
    task = post(client, h, url, **draft("manual-renew", "sku-handoff"))["task"]
    endpoint = url + "/" + task["id"]
    pending = post(client, h, endpoint + "/decide", **decision(task))["task"]
    assert pending["status"] == "UNKNOWN_EXTERNAL_RESULT"
    grant(client, h)
    assert client.post(endpoint + "/decide", headers=h, json=decision(task)).status_code == 409
    body = {"intent_id": task["intent_id"], "outcome": "failed", "evidence": "人工核验未投递，编号 E-01"}
    failed = post(client, h, endpoint + "/reconcile", **body)["task"]
    assert failed["status"] == "FAILED" and not failed["can_reconcile"]
    assert (
        client.post(endpoint + "/reconcile", headers=h, json={**body, "outcome": "succeeded"}).status_code == 409
    )
    assert len(client.get(url, headers=h).json()["items"]) == 1


def test_pack_approval_integrity_and_timeout(client, auth_headers, base, monkeypatch):
    from app.store import pack_tasks

    url = base + "/tasks"
    task = post(client, auth_headers, url, **draft())["task"]
    endpoint = url + "/" + task["id"] + "/decide"
    with monkeypatch.context() as m:
        m.setattr(pack_tasks, "_now", lambda minutes=0: task["expires_at"])
        assert client.post(endpoint, headers=auth_headers, json=decision(task)).status_code == 409
        store = client.app.state.container.store
        store.expire_pack_intents()
    assert client.get(url, headers=auth_headers).json()["items"][0]["status"] == "INVALIDATED"
    with store._conn() as conn:
        store._exec(
            conn, "UPDATE pack_approval_intents SET payload_hash=? WHERE id=?", ("b" * 64, task["intent_id"])
        )
    assert client.get(url, headers=auth_headers).status_code == 409


def test_engineering_trial_install_and_manual_receipt(client, auth_headers):
    h = auth_headers
    catalog = client.get("/api/packs", headers=h).json()
    assert not catalog["entitlements"] and not catalog["instances"]
    entitlement = post(client, h, "/api/packs/self-trial", pack_id="engineering", days=14, version="1.0.0")["entitlement"]
    inst = post(
        client, h, "/api/packs/instances", entitlement_id=entitlement["id"], workspace_id=catalog["workspaces"][0]["id"],
        market="中国", currency="CNY", connectors=["csv", "manual"], mapping={"input": "工单"},
        workflow_id="engineering-order", approver_id=client.get("/api/auth/me", headers=h).json()["user_id"],
    )["instance"]
    assert inst["pack_id"] == "engineering"
    path = "/api/packs/instances/" + inst["id"] + "/tasks"
    assert client.post(path, headers=h, json=draft()).status_code == 422
    work = post(client, h, path, workflow_id="engineering-order", action_key="engineering-a01",
                input="A 区桥架安装", csv_column="施工内容")["task"]
    assert work["csv_column"] == "施工内容" and work["action"] == "preview"
    approved = post(client, h, path + "/" + work["id"] + "/decide", **decision(work))["task"]
    assert approved["status"] == "SUCCEEDED" and "A 区桥架安装" in approved["output"]
    materials = post(client, h, path, workflow_id="engineering-material", action_key="engineering-a02",
                     input="B 区缺少连接件")["task"]
    endpoint = path + "/" + materials["id"]
    pending = post(client, h, endpoint + "/decide", **decision(materials))["task"]
    assert pending["status"] == "UNKNOWN_EXTERNAL_RESULT" and pending["can_reconcile"]
    final = post(client, h, endpoint + "/reconcile", intent_id=materials["intent_id"],
                 outcome="succeeded", evidence="材料组确认收到，回执单号 CL-001")["task"]
    assert final["status"] == "SUCCEEDED" and "CL-001" in final["evidence"]
    assert client.app.state.container.store.get_pack_demo_state("default", "engineering") is None
