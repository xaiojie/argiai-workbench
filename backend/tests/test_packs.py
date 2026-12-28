"""行业包发权、版本固定、灰度回滚与空间权限回归。"""

from __future__ import annotations

import sqlite3

from app.store.pack_ext import PACK_TABLES
from app.store.sqlite_store import SqliteStore

ADMIN = "/api/admin/packs"
CATALOG = "/api/packs"
GRANT = {"tenant_id": "default", "pack_id": "ai-hardware", "version": "1.0.0", "kind": "trial", "days": 7}


def _post(client, headers, path, body, expected=200):
    resp = client.post(path, headers=headers, json=body)
    assert resp.status_code == expected, resp.text
    return resp.json()


def _catalog(client, headers):
    resp = client.get(CATALOG, headers=headers)
    assert resp.status_code == 200, resp.text
    return resp.json()


def _install_data(catalog):
    return {
        "workspace_id": catalog["workspaces"][0]["id"],
        "entitlement_id": catalog["entitlements"][0]["id"],
        "market": "中国",
        "currency": "CNY",
        "connectors": ["manual"],
        "mapping": {"input": "input"},
        "workflow_id": "sku-preview",
        "approver_id": catalog["approvers"][0]["id"],
    }


def _login(client, user):
    r = _post(client, {}, "/api/auth/login", {"account": user, "password": "pack-test-1"})
    return {"Authorization": f"Bearer {r['token']}"}


def test_pack_manifest_enforcement_and_pinned_release(client, auth_headers):
    def post(path, body, expected=200):
        return _post(client, auth_headers, ADMIN + path, body, expected)

    catalog = _catalog(client, auth_headers)
    assert catalog["entitlements"] == catalog["instances"] == []
    manifest = catalog["packs"][0]["versions"][0]["manifest"]
    base = {"slug": "new-pack", "name": "新工作包", "version": "1.0.0", "manifest": manifest}
    for invalid in (
        {"secret": "unsupported"},
        {"knowledge_scopes": ["personal"]},
        {"connectors": ["shell"]},
        {"roles": ["重复", "重复"]},
        {"workflows": [manifest["workflows"][0]] * 2},
        {"workflows": [{**manifest["workflows"][0], "action": "auto_publish"}]},
        {"workflows": [{**manifest["workflows"][0], "template": "invalid"}]},
    ):
        post("", {**base, "manifest": {**manifest, **invalid}}, 422)
    post("", base)
    post("", base, 409)
    assert [p["slug"] for p in _catalog(client, auth_headers)["packs"]] == ["ai-hardware", "engineering"]
    post("/grants", {**GRANT, "pack_id": "new-pack"}, 409)
    draft = {"version": "2.0.0", "manifest": {**manifest, "roles": ["新岗位"]}}
    post("/new-pack/versions", draft)
    post("/new-pack/versions", draft, 409)
    post("/new-pack/publish", {"version": "3.0.0", "listed": True}, 404)
    post("/new-pack/publish", {"version": "1.0.0", "listed": True})
    pack = next(p for p in _catalog(client, auth_headers)["packs"] if p["id"] == "new-pack")
    assert [v["version"] for v in pack["versions"]] == ["1.0.0"]
    for days in (None, 0, 91):
        post("/grants", {**GRANT, "days": days}, 422)
    post("/grants", {**GRANT, "pack_id": "new-pack", "kind": "contract", "days": 0})
    post("/new-pack/publish", {"version": "2.0.0", "listed": True})
    ent = _catalog(client, auth_headers)["entitlements"][0]
    assert ent["version"] == "1.0.0" and ent["expires_at"] is None
    post("/new-pack/publish", {"version": "2.0.0", "listed": False})
    assert _catalog(client, auth_headers)["entitlements"][0]["status"] == "active"
    store = client.app.state.container.store
    with store._conn() as conn:
        store._exec(
            conn, "UPDATE pack_version SET manifest_json='{}' WHERE pack_id=? AND version=?", ("new-pack", "1.0.0")
        )
    response = post("/new-pack/publish", {"version": "1.0.0", "listed": True}, 409)
    assert response["code"] == "PACK_INTEGRITY"


def test_pack_grant_upgrade_rollback_revoke_and_expiry(client, auth_headers):
    def post(path, body, expected=200):
        return _post(client, auth_headers, path, body, expected)

    grant_path = ADMIN + "/grants"
    original = post(grant_path, GRANT)["entitlement"]
    catalog = _catalog(client, auth_headers)
    body = _install_data(catalog)
    for patch in (
        {"connectors": []},
        {"mapping": {"input": "SKU"}},
        {"mapping": {"input": "input", "secret": "x"}},
        {"currency": "xxx"},
        {"workflow_id": "missing"},
        {"tenant_id": "default"},
    ):
        post(CATALOG + "/instances", {**body, **patch}, 422)
    inst = post(CATALOG + "/instances", body)["instance"]
    post(CATALOG + "/instances", body, 409)
    tasks = CATALOG + f"/instances/{inst['id']}/tasks"
    draft = {"workflow_id": "sku-preview", "action_key": "initial-action", "input": "测试商品"}
    post(tasks, draft)
    for version, connectors in (("2.0.0", ["manual"]), ("3.0.0", ["csv"])):
        post(
            ADMIN + "/ai-hardware/versions",
            {"version": version, "manifest": {**inst["manifest"], "connectors": connectors}},
        )
    same_expiry = {k: v for k, v in GRANT.items() if k != "days"}
    same_expiry.update(preserve_expiry=True)
    post(grant_path, {**same_expiry, "version": "3.0.0"}, 409)
    assert client.get(tasks, headers=auth_headers).json()["items"][0]["status"] == "WAITING_APPROVAL"
    for version in ("2.0.0", "1.0.0"):
        upgraded = post(grant_path, {**same_expiry, "version": version})["entitlement"]
        assert upgraded["id"] == original["id"] and upgraded["expires_at"] == original["expires_at"]
        assert upgraded["grant_id"] != original["grant_id"]
        reloaded = _catalog(client, auth_headers)["instances"][0]
        assert reloaded["id"] == inst["id"] and reloaded["version"] == version
        assert reloaded["connectors"] == ["manual"] and reloaded["currency"] == "CNY"
    assert client.get(tasks, headers=auth_headers).json()["items"][0]["status"] == "INVALIDATED"
    post(tasks, {**draft, "action_key": "new-action"})
    post(grant_path + "/" + original["id"] + "/revoke", {})
    assert _catalog(client, auth_headers)["instances"][0]["status"] == "revoked"
    assert all(t["status"] == "INVALIDATED" for t in client.get(tasks, headers=auth_headers).json()["items"])
    post(tasks, draft, 403)
    post(grant_path, same_expiry, 409)
    post(grant_path, GRANT)
    store = client.app.state.container.store
    with store._conn() as conn:
        store._exec(
            conn, "UPDATE pack_entitlement SET expires_at=? WHERE id=?", ("2020-01-01T00:00:00Z", original["id"])
        )
    assert _catalog(client, auth_headers)["instances"][0]["status"] == "expired"
    post(tasks, draft, 403)


def test_pack_tenant_and_private_workspace_visibility(client, auth_headers):
    def post(path, body, expected=200):
        return _post(client, auth_headers, path, body, expected)

    post(ADMIN + "/grants", GRANT)
    catalog = _catalog(client, auth_headers)
    member = post("/api/admin/users", {"username": "packmember", "password": "pack-test-1", "role_id": "member"})[
        "user"
    ]
    member_auth = _login(client, "packmember")
    admin_b = post(
        "/api/admin/tenants",
        {
            "slug": "pack-customer",
            "name": "另一企业",
            "init_admin_username": "otheradmin",
            "init_admin_password": "pack-test-1",
        },
    )
    other_auth = _login(client, "otheradmin")
    tenant_id = admin_b["tenant"]["id"]
    private = post(CATALOG + "/workspaces", {"name": "内部审批"})["workspace"]
    post(CATALOG + "/workspaces", {"name": "无效", "member_ids": [admin_b["init_admin"]["id"]]}, 422)
    shared = post(CATALOG + "/workspaces", {"name": "业务一组", "member_ids": [member["id"]]})["workspace"]
    body = {**_install_data(catalog), "workspace_id": private["id"]}
    post(CATALOG + "/instances", {**body, "approver_id": member["id"]}, 422)
    inst = post(CATALOG + "/instances", body)["instance"]
    shared_inst = post(
        CATALOG + "/instances",
        {
            **body,
            "workspace_id": shared["id"],
            "approver_id": member["id"],
            "connectors": ["csv"],
            "mapping": {"input": "SKU"},
        },
    )["instance"]
    for auth in (member_auth, other_auth):
        assert client.get(ADMIN, headers=auth).status_code == 403
        _post(client, auth, ADMIN + "/grants", GRANT, 403)
        assert client.get(f"{CATALOG}/instances/{inst['id']}", headers=auth).status_code == 404
        assert client.get(f"{CATALOG}/instances/{inst['id']}/tasks", headers=auth).status_code == 404
    _post(client, member_auth, CATALOG + "/instances", body, 403)
    _post(client, other_auth, CATALOG + "/instances", body, 404)
    assert [i["id"] for i in _catalog(client, member_auth)["instances"]] == [shared_inst["id"]]
    assert _catalog(client, other_auth)["instances"] == []
    comm = post("/api/auth/token/exchange", {"target_audience": "community"})
    assert client.get(CATALOG, headers={"Authorization": "Bearer " + comm["token"]}).status_code == 403
    scoped = {**auth_headers, "X-Tenant-Id": tenant_id}
    assert client.get(ADMIN, headers=scoped).json()["entitlements"] == []
    _post(client, scoped, ADMIN + "/grants", GRANT, 403)
    post(ADMIN + "/grants", {**GRANT, "tenant_id": tenant_id})
    other_catalog = _catalog(client, other_auth)
    assert other_catalog["can_manage"] and len(other_catalog["workspaces"]) == 1
    _post(client, other_auth, CATALOG + "/instances", _install_data(other_catalog))


def test_pack_schema_upgrade_is_repeatable(tmp_path):
    path = tmp_path / "existing.db"
    store = SqliteStore(path)
    # 模拟已有业务数据的 v10 数据库，重新初始化两次，应只植入一次目录且保留运营选择。
    store.create_task(title="原有通用任务", description="", runner="direct", model="test")
    with sqlite3.connect(path) as conn:
        for table in PACK_TABLES:
            conn.execute(f"DROP TABLE {table}")
        conn.execute("UPDATE schema_meta SET value='10' WHERE `key`='schema_version'")
    upgraded = SqliteStore(path)
    assert len(upgraded.list_tasks()) == 1
    upgraded.publish_pack("ai-hardware", "1.0.0", False)
    restored = SqliteStore(path)
    snapshot = restored.admin_packs(None)
    assert {p["slug"]: p["listed"] for p in snapshot["packs"]} == {"ai-hardware": False, "engineering": True}
    assert snapshot["entitlements"] == []
    assert restored.table_counts()["pack_offer"] == 4


def test_upgrade_preserves_custom_engineering_pack(tmp_path):
    path = tmp_path / "custom-pack.db"
    SqliteStore(path)
    # 模拟升级前运营人员已使用 engineering 标识自行发布并下架一个私有版本。
    with sqlite3.connect(path) as conn:
        conn.execute("UPDATE pack_definition SET name='自有施工管理', listed=0, active_version='2.1.0' WHERE id='engineering'")
        conn.execute("UPDATE pack_version SET version='2.1.0' WHERE pack_id='engineering'")
        conn.execute("DELETE FROM pack_offer WHERE pack_id='engineering' AND kind='trial'")
    restored = SqliteStore(path)
    pack = next(p for p in restored.admin_packs(None)["packs"] if p["id"] == "engineering")
    assert pack["name"] == "自有施工管理" and not pack["listed"] and pack["active_version"] == "2.1.0"
    assert [v["version"] for v in pack["versions"]] == ["2.1.0"]
    assert restored.table_counts()["pack_offer"] == 3
