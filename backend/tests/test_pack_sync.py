"""跨端审批、真实项目归档、权限和状态过滤回归，使用隔离的 SQLite。"""

from concurrent.futures import ThreadPoolExecutor

import pytest


DEMO = "/api/packs/demo/ai-hardware"
IM_DECIDE = "/api/im/pack-approval/decide"


def post(client, h, path, **body):
    result = client.post(path, json=body, headers=h)
    assert result.status_code == 200, result.text
    return result.json()


def action(d, name):
    return f"{DEMO}/deliverables/{d['id']}/{name}"


def review(d, push, decision="approve"):
    return {
        "pack_slug": "ai-hardware", "deliverable_id": d["id"], "decision": decision,
        "payload_hash": d["payload_hash"], "channel_id": push["channel_id"], "message_id": push["message_id"],
    }


def draft(client, h, pid=""):
    return post(client, h, DEMO + "/run", workflow_id="short_video_pack", project_id=pid)["deliverable"]


def send(client, h, d, cid):
    return post(client, h, action(d, "push-im"), channel_id=cid, payload_hash=d["payload_hash"])


def edit(client, h, d):
    return post(
        client, h, action(d, "revise"), payload_hash=d["payload_hash"],
        content=d["content"] + "\n\n增加实拍镜头。", reason="补镜头",
    )["deliverable"]


def archive(client, h, pid):
    r = client.get(f"/api/projects/{pid}/workspace", headers=h)
    assert r.status_code == 200, r.text
    return r.json()["deliverables"]


def login(client, username, password):
    token = post(client, {}, "/api/auth/login", account=username, password=password)["token"]
    return {"Authorization": f"Bearer {token}"}


def add_user(client, h, username, role="member"):
    password = "ArgiTest_user2026!"
    post(client, h, "/api/admin/users", username=username, display_name=username, role_id=role, password=password)
    return login(client, username, password)


@pytest.fixture
def org(client, auth_headers):
    return post(client, auth_headers, "/api/im/demo/seed")


def test_demo_approval_tracks_correct_revision_and_two_sided_decisions(client, auth_headers, org):
    h = auth_headers
    store = client.app.state.container.store
    cid, pid = org["group_channel_id"], org["demo_project_id"]
    member = login(client, org["accounts"][0]["username"], org["demo_password"])
    assert not archive(client, h, pid)
    v1 = draft(client, h, pid)
    card1 = send(client, h, v1, cid)
    assert send(client, h, v1, cid)["message_id"] == card1["message_id"]
    v2 = edit(client, h, v1)
    assert not v2["im_message_id"] and v2["history"][0]["im_message_id"] == card1["message_id"]
    assert store.get_im_message(card1["message_id"])["meta"]["status"] == "INVALIDATED"
    card2 = send(client, h, v2, cid)
    assert client.post(IM_DECIDE, json=review(v1, card1), headers=member).status_code == 409
    assert client.post(IM_DECIDE, json=review(v2, card1), headers=member).status_code == 409
    assert client.post(action(v2, "decide"), headers=h, json={"decision": "approve"}).status_code == 409
    assert client.post(action(v1, "revise"), headers=h, json={
        "payload_hash": v1["payload_hash"], "content": v1["content"],
    }).status_code == 409
    post(client, h, action(v2, "decide"), decision="reject", payload_hash=v2["payload_hash"], note="补镜头")
    assert not archive(client, h, pid)
    rejected = store.get_im_message(card2["message_id"])
    assert rejected["meta"]["status"] == "REJECTED" and "已驳回" in rejected["content"]
    assert client.post(IM_DECIDE, json=review(v2, card2), headers=member).status_code == 409

    v3 = edit(client, h, v2)
    card3 = send(client, h, v3, cid)
    result = post(client, member, IM_DECIDE, **review(v3, card3), note="通过")["deliverable"]
    assert result["status"] == "APPROVED"
    assert store.get_im_message(card3["message_id"])["meta"]["status"] == "APPROVED"
    assert store.get_im_message(card2["message_id"])["meta"]["status"] == "REJECTED"
    assert [r["status"] for r in result["history"]] == ["INVALIDATED", "REJECTED", "APPROVED"]
    assert result["history"][0]["content"] == v1["content"]
    archived, = archive(client, member, pid)
    assert archived["content"] == v3["content"] and archived["version"] == 3
    assert archived["id"] == result["project_deliverable_id"] and archived["task_id"] == v3["id"]
    assert archived["pack_source"]["payload_hash"] == v3["payload_hash"]
    assert archived["pack_source"]["im_message_id"] == card3["message_id"]
    assert archived["pack_source"]["decided_by_id"] == client.get("/api/auth/me", headers=member).json()["user_id"]
    assert not client.get(DEMO, headers=h).json()["demo"]["deliverables"][0]["can_send"]
    v4 = edit(client, h, v3)
    assert not v4.get("project_deliverable_id") and len(archive(client, h, pid)) == 1
    post(client, h, action(v4, "decide"), decision="approve", payload_hash=v4["payload_hash"])
    assert [d["version"] for d in archive(client, h, pid)] == [4, 3]


def test_demo_membership_group_and_message_binding(client, auth_headers, org):
    h = auth_headers
    store = client.app.state.container.store
    cid = org["group_channel_id"]
    outsider = add_user(client, h, "demo_outsider")
    viewer = add_user(client, h, "demo_viewer", role="viewer")
    d = draft(client, h)
    for other in (outsider, viewer):
        assert client.post(action(d, "decide"), json={
            "decision": "approve", "payload_hash": d["payload_hash"],
        }, headers=other).status_code == 403
        assert client.post(action(d, "push-im"), json={"channel_id": cid}, headers=other).status_code == 403
        assert client.post(DEMO + "/reset", headers=other, json={}).status_code == 403
    assert client.post(DEMO + "/run", headers=viewer, json={}).status_code == 403
    assert client.post(DEMO + "/skus/SKU-AM-X1/fact-card", headers=viewer, json={}).status_code == 403
    assert not client.get(DEMO, headers=viewer).json()["demo"]["can_run"]
    assert client.post(action(d, "push-im"), headers=h, json={"channel_id": org["dm_channel_ids"][0]}).status_code == 404
    card = send(client, h, d, cid)
    assert client.post(IM_DECIDE, json=review(d, card), headers=outsider).status_code == 403
    assert client.post(IM_DECIDE, json={**review(d, card), "channel_id": "other"}, headers=h).status_code == 409
    assert client.post(IM_DECIDE, json={**review(d, card), "payload_hash": ""}, headers=h).status_code == 409
    another = store.create_im_channel(tenant_id="default", name="二审群", member_ids=["owner"])
    card2 = send(client, h, d, another["id"])
    assert store.get_im_message(card["message_id"])["meta"]["status"] == "INVALIDATED"
    assert client.post(IM_DECIDE, json=review(d, card), headers=h).status_code == 409
    store.update_im_channel(another["id"], {"status": "dissolved"})
    assert client.post(IM_DECIDE, json=review(d, card2), headers=h).status_code == 404
    assert store.get_im_message(card2["message_id"])["meta"]["status"] == "WAITING_APPROVAL"


def test_demo_fact_reset_and_legacy_migration_expire_original_cards(client, auth_headers, org):
    h = auth_headers
    store = client.app.state.container.store
    cid = org["group_channel_id"]
    d = draft(client, h)
    card = send(client, h, d, cid)
    demo = client.get(DEMO, headers=h).json()["demo"]
    fc = next(s["fact_card"] for s in demo["skus"] if s["sku_id"] == "SKU-AM-X1")
    body = {k: fc[k] for k in ("verified_claims", "forbidden_claims", "version")}
    path = DEMO + "/skus/SKU-AM-X1/fact-card"
    assert post(client, h, path, **body)["invalidated_count"] == 0
    body["forbidden_claims"].append("无条件退款")
    result = post(client, h, path, **body)
    assert result["invalidated_count"] >= 1
    assert not result["demo"]["deliverables"][0]["can_revise"]
    assert client.post(path, headers=h, json=body).status_code == 409
    assert client.post(IM_DECIDE, headers=h, json=review(d, card)).status_code == 409
    assert store.get_im_message(card["message_id"])["meta"]["status"] == "INVALIDATED"
    current = draft(client, h)
    current_card = send(client, h, current, cid)
    reset = post(client, h, DEMO + "/reset")["demo"]
    assert reset["deliverables"][0]["id"] != demo["deliverables"][-1]["id"]
    assert store.get_im_message(current_card["message_id"])["meta"]["status"] == "INVALIDATED"
    assert client.post(IM_DECIDE, headers=h, json=review(current, current_card)).status_code == 404
    seed_card = send(client, h, reset["deliverables"][0], cid)
    legacy = store.get_pack_demo_state("default", "ai-hardware")
    assert "can_reset" not in legacy and "can_approve" not in legacy["deliverables"][0]
    legacy["deliverables"][0].pop("metrics_snapshot")
    store.save_pack_demo_state("default", "ai-hardware", legacy)
    assert client.get(DEMO, headers=h).json()["demo"]["deliverables"][0]["status"] == "INVALIDATED"
    assert store.get_im_message(seed_card["message_id"])["meta"]["status"] == "INVALIDATED"


def test_two_approvers_and_project_transaction_rollback(client, auth_headers, org):
    h = auth_headers
    store = client.app.state.container.store
    cid, pid = org["group_channel_id"], org["demo_project_id"]
    d = draft(client, h, pid)
    card = send(client, h, d, cid)
    store.update_project(pid, "default", {"status": "archived"})
    assert client.post(IM_DECIDE, headers=h, json=review(d, card)).status_code == 409
    assert store.get_im_message(card["message_id"])["meta"]["status"] == "WAITING_APPROVAL"
    assert not archive(client, h, pid)
    store.update_project(pid, "default", {"status": "active"})

    def approve(im):
        if im:
            return client.post(IM_DECIDE, json=review(d, card), headers=h).status_code
        return client.post(action(d, "decide"), headers=h, json={
            "decision": "approve", "payload_hash": d["payload_hash"],
        }).status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        assert sorted(pool.map(approve, [True, False, True, False])) == [200, 409, 409, 409]
    assert len(archive(client, h, pid)) == 1
    assert store.get_im_message(card["message_id"])["meta"]["status"] == "APPROVED"


def test_pack_summary_filters_roles_and_expiration(client, auth_headers):
    h = auth_headers
    store = client.app.state.container.store
    tid = client.get("/api/auth/me", headers=h).json()["tenant_id"]
    uid = client.get("/api/auth/me", headers=h).json()["user_id"]
    ws = client.get("/api/packs", headers=h).json()["workspaces"][0]
    ent = post(client, h, "/api/admin/packs/grants", tenant_id=tid, pack_id="ai-hardware",
               version="1.0.0", kind="trial", days=7)["entitlement"]
    instance = post(client, h, "/api/packs/instances", entitlement_id=ent["id"], workspace_id=ws["id"],
                    connectors=["manual"], workflow_id="sku-preview", approver_id=uid, mapping={"input": "input"},
                    market="中国", currency="CNY")["instance"]
    url = f"/api/packs/instances/{instance['id']}/tasks"
    task = post(client, h, url, input="样例", workflow_id="sku-preview", action_key="test-summary-a")["task"]
    other = add_user(client, h, "summary_other")

    def summary(headers=h, **params):
        result = client.get("/api/tasks", params={"include_my_packs": True, **params}, headers=headers)
        assert result.status_code == 200, result.text
        assert not result.json()["items"]
        return result.json()["pack_tasks"]

    assert not summary(other)
    row, = summary(status="pending", q=task["title"])
    assert row["can_approve"] and row["role"] == "approver" and row["is_initiator"]
    assert not summary(project_id="PRJ-elsewhere") and not summary(q="未命中") and not summary(status="done")
    post(client, h, url + f"/{task['id']}/decide", intent_id=task["intent_id"],
         payload_hash=task["payload_hash"], decision="approve")
    settled, = summary(status="done")
    assert not settled["can_approve"] and settled["role"] == "initiator" and settled["is_approver"]
    second = post(client, h, url, input="样例", workflow_id="sku-preview", action_key="test-summary-b")["task"]
    with store._conn() as conn:
        store._exec(conn, "UPDATE pack_approval_intents SET expires_at=? WHERE id=?",
                    ("2020-01-01T00:00:00Z", second["intent_id"])).close()
    expired, = summary(status="INVALIDATED")
    assert not expired["can_approve"] and not summary(status="WAITING_APPROVAL")


def test_demo_task_summary_project_and_participants(client, auth_headers, org):
    h = auth_headers
    member = login(client, org["accounts"][0]["username"], org["demo_password"])
    pid = post(client, h, "/api/projects", name="稿件隔离验证")["project"]["id"]
    d = draft(client, h, pid)
    other = draft(client, h, org["demo_project_id"])

    def summary(headers, **params):
        result = client.get("/api/tasks", headers=headers, params={"include_my_packs": True, "project_id": pid, **params})
        assert result.status_code == 200, result.text
        return result.json()["pack_tasks"]

    task, = summary(h, q=d["id"], status="pending")
    assert task["is_demo_sample"] and task["is_initiator"] and task["pack_slug"] == "ai-hardware"
    assert task["project_id"] == pid and task["revision"] == 1
    assert not summary(h, q=other["id"]) and not summary(member)
    workspace = f"/api/projects/{pid}/workspace"
    assert client.get(workspace, headers=h).json()["pack_tasks"] == [task]
    assert not client.get(workspace, headers=member).json()["pack_tasks"]
    projects = client.get("/api/projects", headers=h).json()["items"]
    assert next(p for p in projects if p["id"] == pid)["tasks_count"] == 1
    card = send(client, h, d, org["group_channel_id"])
    shared, = summary(member)
    assert not shared["is_initiator"] and shared["can_approve"] and shared["role"] == "approver"
    post(client, member, IM_DECIDE, **review(d, card))
    settled, = summary(member, status="done")
    assert not settled["can_approve"] and settled["is_approver"] and settled["status"] == "APPROVED"
    assert summary(h, status="APPROVED")[0]["role"] == "initiator"
    assert not summary(h, status="pending")


def test_parallel_runs_and_seed_do_not_reassign_or_lose_a_draft(client, auth_headers):
    h = auth_headers
    store = client.app.state.container.store
    pid = post(client, h, "/api/projects", name="不要自动关联出海 Q1 项目")["project"]["id"]
    with ThreadPoolExecutor(max_workers=3) as pool:
        drafts = list(pool.map(lambda _: draft(client, h, pid), range(3)))
    org = post(client, h, "/api/im/demo/seed")
    assert org["demo_project_id"] != pid
    state = store.get_pack_demo_state("default", "ai-hardware")
    items = {d["id"]: d for d in state["deliverables"]}
    for d in drafts:
        assert items[d["id"]]["project_id"] == pid and not items[d["id"]]["im_message_id"]
    seeded = items[state["seed_id"]]
    assert seeded["project_id"] == org["demo_project_id"]
    assert seeded["im_message_id"]
    assert not archive(client, h, pid) and not archive(client, h, org["demo_project_id"])


def test_demo_stale_run_does_not_settle_or_resurrect_after_reset(client, auth_headers, monkeypatch):
    from app.core import pack_demo_model

    h = auth_headers
    before = client.get(DEMO, headers=h).json()["demo"]
    settled = []

    def pending(*args):
        post(client, h, DEMO + "/reset")
        return "建议补充用户操作镜头。", {}, lambda conn: settled.append(True)

    monkeypatch.setattr(pack_demo_model, "request_demo_advice", pending)
    result = client.post(DEMO + "/run", headers=h, json={"use_live_ai": True})
    assert result.status_code == 409 and not settled
    after = client.get(DEMO, headers=h).json()["demo"]
    assert len(after["deliverables"]) == 1
    assert before["deliverables"][0]["id"] != after["deliverables"][0]["id"]


def test_recalled_card_cannot_be_approved_or_used_after_reissue(client, auth_headers, org):
    h = auth_headers
    cid = org["group_channel_id"]
    d = draft(client, h)
    card = send(client, h, d, cid)
    post(client, h, f"/api/im/messages/{card['message_id']}/recall")
    newest = client.get(DEMO, headers=h).json()["demo"]["deliverables"][0]
    assert not newest["can_approve"] and newest["can_send"]
    assert client.post(IM_DECIDE, headers=h, json=review(d, card)).status_code == 409
    assert client.post(action(d, "decide"), headers=h, json={
        "decision": "approve", "payload_hash": d["payload_hash"],
    }).status_code == 409
    fresh = send(client, h, d, cid)
    assert fresh["message_id"] != card["message_id"] and fresh["deliverable"]["can_approve"]
    assert client.post(IM_DECIDE, headers=h, json=review(d, card)).status_code == 409
    post(client, h, IM_DECIDE, **review(d, fresh))


ENGINEERING = "/api/packs/demo/engineering"


def test_engineering_approval_across_im_projects_tasks_and_reset(client, auth_headers, org):
    h = auth_headers
    member = login(client, org["accounts"][0]["username"], org["demo_password"])
    pid, cid = org["demo_project_id"], org["group_channel_id"]
    commerce = client.get(DEMO, headers=h).json()["demo"]
    demo = client.get(ENGINEERING, headers=h).json()["demo"]
    assert len({wo["project_id"] for wo in demo["work_orders"]}) == 2
    assert len(demo["work_orders"]) == 4 and not demo["skus"] and not demo["can_edit_facts"]
    assert [kpi["value"] for kpi in demo["kpis"]] == ["4 单", "1 单", "1 单", "1 单"]
    body = {"workflow_id": "engineering-material", "sku_id": "WO-A02", "project_id": pid}
    first = post(client, h, ENGINEERING + "/run", **body, custom_note="复核到货日期")["deliverable"]
    assert "复核到货日期" in first["content"] and first["metrics_snapshot"]["work_order"]["planned_qty"] == 60
    base = f"{ENGINEERING}/deliverables/{first['id']}"
    assert client.post(action(first, "decide"), headers=h, json={
        "decision": "approve", "payload_hash": first["payload_hash"],
    }).status_code == 404
    rejected = post(client, h, base + "/decide", decision="reject", payload_hash=first["payload_hash"])["deliverable"]
    assert rejected["status"] == "REJECTED"
    revised = post(client, h, base + "/revise", payload_hash=first["payload_hash"],
                   content=first["content"] + "\n请附送货清单。")["deliverable"]
    assert revised["revision"] == 2 and revised["status"] == "WAITING_APPROVAL"
    card = post(client, h, base + "/push-im", channel_id=cid, payload_hash=revised["payload_hash"])
    review_body = {**review(revised, card), "pack_slug": "engineering"}
    queue = client.get("/api/tasks", headers=member, params={
        "include_my_packs": True, "q": first["id"], "status": "pending", "project_id": pid,
    }).json()["pack_tasks"]
    row, = queue
    assert row["can_approve"] and row["revision"] == 2 and row["pack_slug"] == row["pack_id"] == "engineering"
    assert client.post(IM_DECIDE, headers=member, json=review(revised, card)).status_code == 404
    approved = post(client, member, IM_DECIDE, **review_body)["deliverable"]
    assert approved["status"] == "APPROVED" and approved["project_version"] == 2
    archived = next(d for d in archive(client, member, pid) if d["task_id"] == approved["id"])
    assert archived["pack_source"]["pack_slug"] == "engineering" and archived["content"] == revised["content"]

    pending = post(client, h, ENGINEERING + "/run", **body)["deliverable"]
    im = post(client, h, f"{ENGINEERING}/deliverables/{pending['id']}/push-im", channel_id=cid,
              payload_hash=pending["payload_hash"])
    reset = post(client, h, ENGINEERING + "/reset")["demo"]
    assert reset["pack_slug"] == "engineering" and reset["work_orders"] == demo["work_orders"]
    assert all(d["id"] != pending["id"] for d in reset["deliverables"])
    assert client.app.state.container.store.get_im_message(im["message_id"])["meta"]["status"] == "INVALIDATED"
    assert client.get(DEMO, headers=h).json()["demo"] == commerce


def test_demo_industry_permissions_and_tenant_separation(client, auth_headers):
    h = auth_headers
    post(client, h, "/api/admin/tenants", slug="pack-isolation", name="另一企业",
         init_admin_username="pack_isolation", init_admin_password="pack-test-1")
    other = login(client, "pack_isolation", "pack-test-1")
    viewer = add_user(client, h, "viewer_gc", role="viewer")
    body = {"workflow_id": "engineering-order", "sku_id": "WO-B01"}
    draft = post(client, h, ENGINEERING + "/run", **body)["deliverable"]
    assert client.post(f"{ENGINEERING}/deliverables/{draft['id']}/push-im", headers=h, json={
        "payload_hash": draft["payload_hash"],
    }).status_code == 422
    assert client.app.state.container.store.get_pack_demo_state("default", "ai-hardware") is None
    assert client.post(ENGINEERING + "/run", headers=viewer, json=body).status_code == 403
    assert client.post(ENGINEERING + "/reset", headers=viewer, json={}).status_code == 403
    assert not client.get(ENGINEERING, headers=viewer).json()["demo"]["can_run"]
    assert client.post(f"{ENGINEERING}/deliverables/{draft['id']}/decide", headers=other, json={
        "decision": "approve", "payload_hash": draft["payload_hash"],
    }).status_code == 404
    assert client.post(DEMO + "/run", headers=h, json=body).status_code == 422
    assert client.post(ENGINEERING + "/run", headers=h, json={"workflow_id": "short_video_pack"}).status_code == 422
    for path, request in [
        (ENGINEERING, body),
        (DEMO, {"workflow_id": "sku-replenishment", "sku_id": "SKU-AM-BLADE6"}),
    ]:
        assert client.post(path + "/run", headers=h, json={**request, "use_live_ai": True}).status_code == 422
    saved = client.get(ENGINEERING, headers=h).json()["demo"]
    assert saved["deliverables"][0]["id"] == draft["id"]
    assert not client.get("/api/packs", headers=h).json()["entitlements"]
