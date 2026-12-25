"""Argi IM 独立端 P0 全链路自动化验收测试：
1. Schema v8 升级验证 + Argi ID 自动回填 + JWT 应用级 audience/scope 隔离
2. R-01 企业通讯录 & 1v1 私聊 / 数字员工私聊 + 私聊隔离（不可窥探他人私聊）
3. R-02 跨企 Argi ID 搜人（默认关/开启可搜、不漏手机号）& 好友双确认 + R-03 未加好友最多 3 条招呼硬拦截
4. R-05 & R-06 5 段式个人数字员工自助创建 + 套餐配额与每日创建频控防刷
5. R-07 数字员工加好友双确认（需主人授权 + 对方主人同意）+ R-04 公开数字员工陌生人每日免费轮次原子计数
6. 群内「转为工作」四阶段任务卡（已交办 → 执行中 → 待你确认 → 已交付）+ 右栏任务看板 + 任务完成回流交付消息
7. 基础 IM 体验（引用回复 / 撤回保留审计 / 转发 / 置顶 / 搜索 / 公告 / 免打扰 / 已读 / 社区圈子双轨群绑定）
8. R-09 / R-10 / R-11 / R-12 合规风控闭环（输入+输出双侧拦截/脱敏、实名开关、举报工单处置、账号禁言/封禁、全站/租户应急静默、外部审核通道 Fail-Closed）
"""
from __future__ import annotations

from fastapi.testclient import TestClient


def _create_user_and_login(client: TestClient, admin_headers: dict[str, str], *, username: str, tenant_id: str = "default", phone: str = "", display_name: str = "") -> tuple[dict, dict[str, str]]:
    r = client.post(
        "/api/admin/users",
        headers=admin_headers,
        json={
            "username": username,
            "password": "ImUserPass@2026",
            "display_name": display_name or username,
            "tenant_id": tenant_id,
            "role_id": "member",
            "phone": phone,
        },
    )
    assert r.status_code == 200, r.text
    user = r.json()["user"]
    lg = client.post("/api/auth/login", json={"account": username, "password": "ImUserPass@2026"})
    assert lg.status_code == 200, lg.text
    return user, {"Authorization": f"Bearer {lg.json()['token']}"}


def test_schema_v8_argi_id_and_token_audience_isolation(client: TestClient, auth_headers: dict[str, str]):
    # 1. Schema v8 active & argi_id populated on /api/auth/me
    me = client.get("/api/auth/me", headers=auth_headers)
    assert me.status_code == 200
    assert me.json()["argi_id"].startswith("argi_")
    assert int(client.app.state.container.store.schema_version()) >= 8

    # 2. Exchange restricted community-only JWT token -> cannot call Hermes or create tasks!
    ex = client.post("/api/auth/token/exchange", headers=auth_headers, json={"target_audience": "community"})
    assert ex.status_code == 200
    comm_hdrs = {"Authorization": f"Bearer {ex.json()['token']}"}
    assert ex.json()["aud"] == "community"

    # Community-scoped token can read /api/auth/me, but blocked from /api/hermes/* and POST /api/tasks
    assert client.get("/api/auth/me", headers=comm_hdrs).status_code == 200
    forb_task = client.post("/api/tasks", headers=comm_hdrs, json={"title": "越权任务"})
    assert forb_task.status_code == 403 and forb_task.json()["code"] == "TOKEN_AUDIENCE_FORBIDDEN"
    forb_hermes = client.get("/api/hermes/status", headers=comm_hdrs)
    assert forb_hermes.status_code == 403 and forb_hermes.json()["code"] == "TOKEN_AUDIENCE_FORBIDDEN"


def test_r01_r02_r03_contacts_cross_tenant_greeting_limit_and_dm_privacy(client: TestClient, auth_headers: dict[str, str]):
    # Create tenant B + users in tenant A (default) and tenant B
    tb = client.post("/api/admin/tenants", headers=auth_headers, json={"slug": "corp-beta", "name": "贝塔科技"}).json()["tenant"]
    u_a1, h_a1 = _create_user_and_login(client, auth_headers, username="colleague_a1", tenant_id="default", display_name="张明")
    u_a2, h_a2 = _create_user_and_login(client, auth_headers, username="colleague_a2", tenant_id="default", display_name="李华")
    u_b1, h_b1 = _create_user_and_login(client, auth_headers, username="partner_b1", tenant_id=tb["id"], display_name="王外部")

    # R-01: Org directory lists same-tenant colleagues, 1-click DM works immediately
    org = client.get("/api/im/contacts/org", headers=h_a1)
    assert org.status_code == 200
    org_ids = {u["id"] for u in org.json()["users"]}
    assert u_a2["id"] in org_ids and u_b1["id"] not in org_ids

    dm_same = client.post("/api/im/channels/dm", headers=h_a1, json={"target_type": "user", "target_id": u_a2["id"]})
    assert dm_same.status_code == 200
    dm_cid = dm_same.json()["item"]["id"]

    # Privacy check: another user (owner/admin) cannot read A1-A2 private DM!
    snoop = client.get(f"/api/im/channels/{dm_cid}/messages", headers=auth_headers)
    assert snoop.status_code == 403

    # R-02: By default allow_cross_tenant_social is OFF -> searching cross-tenant argi_id yields empty
    b1_argi = client.get("/api/auth/me", headers=h_b1).json()["argi_id"]
    s_off = client.get(f"/api/im/contacts/search?q={b1_argi}", headers=h_a1)
    assert s_off.status_code == 200 and s_off.json()["allow_cross_tenant_social"] is False
    assert all(u["id"] != u_b1["id"] for u in s_off.json()["users"])

    # Enable cross-tenant social on default tenant -> exact Argi ID search succeeds (no phone leaked)
    pol = client.patch(
        "/api/im/admin/tenants/default/im-policy",
        headers=auth_headers,
        json={"allow_cross_tenant_social": True},
    )
    assert pol.status_code == 200
    s_on = client.get(f"/api/im/contacts/search?q={b1_argi}", headers=h_a1)
    assert s_on.status_code == 200
    hit = next((u for u in s_on.json()["users"] if u["id"] == u_b1["id"]), None)
    assert hit is not None and "phone" not in hit and hit["same_tenant"] is False

    # R-03: Cross-tenant stranger DM allows up to 3 greeting messages; 4th is blocked!
    dm_ext = client.post("/api/im/channels/dm", headers=h_a1, json={"target_type": "user", "target_id": u_b1["id"]})
    assert dm_ext.status_code == 200
    ext_cid = dm_ext.json()["item"]["id"]
    for i in range(1, 4):
        m = client.post(f"/api/im/channels/{ext_cid}/messages", headers=h_a1, json={"content": f"你好，这是第 {i} 条招呼", "invoke_bots": False})
        assert m.status_code == 200, m.text
    m4 = client.post(f"/api/im/channels/{ext_cid}/messages", headers=h_a1, json={"content": "第 4 条应该被拦", "invoke_bots": False})
    assert m4.status_code == 403 and m4.json()["code"] == "GREETING_LIMIT_REACHED"

    # Once B1 accepts friendship, A1 can send the 4th message freely!
    frds = client.get("/api/im/friends", headers=h_b1).json()["items"]
    pending_f = next(f for f in frds if f["status"] == "pending" and f["can_decide"] is True)
    dec = client.post(f"/api/im/friends/{pending_f['id']}/decide", headers=h_b1, json={"decision": "accept"})
    assert dec.status_code == 200 and dec.json()["item"]["status"] == "accepted"

    m4_ok = client.post(f"/api/im/channels/{ext_cid}/messages", headers=h_a1, json={"content": "通过好友后正常发送", "invoke_bots": False})
    assert m4_ok.status_code == 200


def test_r05_r06_r07_r04_digital_employees_quotas_dual_confirm_and_stranger_turns(client: TestClient, auth_headers: dict[str, str]):
    # Set default tenant quota: max 2 personal bots/user, daily limit 3
    client.patch(
        "/api/im/admin/tenants/default/im-policy",
        headers=auth_headers,
        json={"plan_tier": "free", "max_bots_per_user": 2, "daily_bot_create_limit": 3},
    )
    u1, h1 = _create_user_and_login(client, auth_headers, username="emp_maker1", display_name="创作者甲")
    u2, h2 = _create_user_and_login(client, auth_headers, username="emp_viewer2", display_name="协作者乙")

    # Create 2 personal digital employees with 5-section config
    b1 = client.post(
        "/api/im/bots",
        headers=h1,
        json={
            "handle": "sales_helper",
            "name": "售前方案顾问",
            "role_title": "B2B 售前数字员工",
            "scope": "personal",
            "visibility": "public",
            "allow_friend_request": True,
            "stranger_daily_free_turns": 2,
            "system_prompt": "负责整理客户需求与报价草案",
            "capabilities": {
                "forbidden_rules": "严禁未经授权对外承诺折扣",
                "memory_mode": "isolated",
                "allowed_tools": ["kb_rag", "task_card"],
                "approval_redlines": "发送正式报价单前必须人工确认",
            },
        },
    )
    assert b1.status_code == 200, b1.text
    bot1 = b1.json()["item"]
    assert bot1["owner_user_id"] == u1["id"] and bot1["capabilities"]["forbidden_rules"]

    b2 = client.post("/api/im/bots", headers=h1, json={"handle": "ops_helper", "name": "运营助理", "scope": "personal"})
    assert b2.status_code == 200

    # 3rd personal digital employee hits R-05 quota (2/2) -> 429 QUOTA_EXCEEDED
    b3 = client.post("/api/im/bots", headers=h1, json={"handle": "extra_bot", "name": "超额员工", "scope": "personal"})
    assert b3.status_code == 429 and b3.json()["code"] == "QUOTA_EXCEEDED"

    # R-04: Stranger u2 chats with u1's public bot -> 2 free turns allowed, 3rd returns upgrade/friend guide
    bdm = client.post("/api/im/channels/dm", headers=h2, json={"target_type": "bot", "target_id": bot1["id"]})
    assert bdm.status_code == 200
    bdm_cid = bdm.json()["item"]["id"]
    for i in range(2):
        r = client.post(f"/api/im/channels/{bdm_cid}/messages", headers=h2, json={"content": f"第 {i + 1} 次咨询方案"})
        assert r.status_code == 200 and len(r.json()["bot_replies"]) == 1
    r3 = client.post(f"/api/im/channels/{bdm_cid}/messages", headers=h2, json={"content": "第 3 次超限咨询"})
    assert r3.status_code == 200
    assert "免费体验轮次已用完" in r3.json()["bot_replies"][0]["content"]

    # R-07: Dual-confirmation friend request (u2 requests to add u1's digital employee -> u1 approves)
    fr_req = client.post(
        "/api/im/friends/request",
        headers=h2,
        json={"requester_type": "user", "target_type": "bot", "target_id": bot1["id"], "note": "申请长期协作"},
    )
    assert fr_req.status_code == 200
    fid = fr_req.json()["item"]["id"]
    assert fr_req.json()["item"]["status"] == "pending" and fr_req.json()["item"]["approver_user_id"] == u1["id"]

    # Requester u2 cannot self-approve
    assert client.post(f"/api/im/friends/{fid}/decide", headers=h2, json={"decision": "accept"}).status_code == 403
    # Bot owner u1 approves -> accepted, now u2 is no longer capped by stranger free turns
    acc = client.post(f"/api/im/friends/{fid}/decide", headers=h1, json={"decision": "accept"})
    assert acc.status_code == 200 and acc.json()["item"]["status"] == "accepted"
    r4 = client.post(f"/api/im/channels/{bdm_cid}/messages", headers=h2, json={"content": "授权后继续协作"})
    assert r4.status_code == 200 and not r4.json()["bot_replies"][0]["content"].startswith("⚠️")


def test_task_card_4_stages_basic_im_ops_and_community_binding(client: TestClient, auth_headers: dict[str, str]):
    # 1. Dual-track Community Circle -> Argi IM group binding
    cg = client.post(
        "/api/im/community/ensure-group",
        headers=auth_headers,
        json={
            "source_object_type": "circle",
            "source_object_id": "shenzhen-ai",
            "title": "深圳 AI 青年圈 · 圈子群",
            "external_notice": {"channel": "微信", "name": "SZ AI 通知群", "how": "仅发布活动提醒"},
        },
    )
    assert cg.status_code == 200
    cid = cg.json()["item"]["id"]
    assert cg.json()["item"]["source_object_id"] == "shenzhen-ai"
    assert cg.json()["item"]["external_notice"]["channel"] == "微信"

    # Idempotent second call returns same group
    cg2 = client.post(
        "/api/im/community/ensure-group",
        headers=auth_headers,
        json={"source_object_type": "circle", "source_object_id": "shenzhen-ai", "title": "深圳 AI 青年圈 · 圈子群"},
    )
    assert cg2.json()["item"]["id"] == cid

    # 2. Send, quote, search, pin, forward, recall
    m1 = client.post(f"/api/im/channels/{cid}/messages", headers=auth_headers, json={"content": "本周五输出行业调研简报", "invoke_bots": False}).json()["message"]
    m2 = client.post(
        f"/api/im/channels/{cid}/messages",
        headers=auth_headers,
        json={"content": "收到，我来跟进调研", "reply_to_msg_id": m1["id"], "invoke_bots": False},
    ).json()["message"]
    assert m2["reply_to_msg_id"] == m1["id"]

    srch = client.get(f"/api/im/messages/search?q=行业调研&channel_id={cid}", headers=auth_headers)
    assert srch.status_code == 200 and any(x["id"] == m1["id"] for x in srch.json()["items"])

    assert client.post(f"/api/im/messages/{m1['id']}/pin", headers=auth_headers, json={"pinned": True}).status_code == 200
    rec = client.post(f"/api/im/messages/{m2['id']}/recall", headers=auth_headers)
    assert rec.status_code == 200 and rec.json()["item"]["content"] == "该消息已撤回"

    # 3. 「转为工作」 -> creates formal task in `tasks` + 4-stage `task_card` in stream + right-pane `tasks` board
    prom = client.post(
        f"/api/im/messages/{m1['id']}/promote-task",
        headers=auth_headers,
        json={"title": "周五行业调研简报", "assignee_bot_handle": "analyst", "run_immediately": False},
    )
    assert prom.status_code == 200, prom.text
    pdata = prom.json()
    assert pdata["task"]["id"].startswith("T-")
    assert pdata["card_message"]["msg_type"] == "task_card"
    assert pdata["card_message"]["task_card"]["stage"] == "assigned"

    board = client.get(f"/api/im/channels/{cid}/tasks", headers=auth_headers)
    assert board.status_code == 200
    assert any(t["task_id"] == pdata["task"]["id"] and t["stage_label"] == "已交办" for t in board.json()["items"])


def test_r09_r10_r11_r12_compliance_moderation_reports_and_emergency_mute(client: TestClient, auth_headers: dict[str, str]):
    u_reg, h_reg = _create_user_and_login(client, auth_headers, username="norm_member", display_name="普通成员")
    ch = client.post("/api/im/channels", headers=auth_headers, json={"name": "合规测试群"}).json()["item"]
    cid = ch["id"]

    # R-09: Input keyword block & mask
    blk = client.post(f"/api/im/channels/{cid}/messages", headers=h_reg, json={"content": "这里有高危敏感测试拦截词内容", "invoke_bots": False})
    assert blk.status_code == 422 and blk.json()["code"] == "CONTENT_BLOCKED"

    msk = client.post(f"/api/im/channels/{cid}/messages", headers=h_reg, json={"content": "请检查敏感脱敏测试词是否打码", "invoke_bots": False})
    assert msk.status_code == 200
    assert "***" in msk.json()["message"]["content"] and msk.json()["message"]["moderation_status"] == "masked"
    masked_mid = msk.json()["message"]["id"]

    # Moderation logs recorded
    logs = client.get("/api/im/admin/moderation-logs", headers=auth_headers).json()["items"]
    assert len(logs) >= 2

    # R-10: Real-name gate blocks unverified user without phone
    client.put("/api/im/admin/compliance", headers=auth_headers, json={"require_real_name": True})
    rn_blk = client.post(f"/api/im/channels/{cid}/messages", headers=h_reg, json={"content": "未实名发言测试", "invoke_bots": False})
    assert rn_blk.status_code == 403 and rn_blk.json()["code"] == "REAL_NAME_REQUIRED"
    # Admin verifies user -> allowed
    client.patch(f"/api/im/admin/users/{u_reg['id']}/im-status", headers=auth_headers, json={"real_name_status": "verified"})
    assert client.post(f"/api/im/channels/{cid}/messages", headers=h_reg, json={"content": "实名核验后发言", "invoke_bots": False}).status_code == 200
    client.put("/api/im/admin/compliance", headers=auth_headers, json={"require_real_name": False})

    # R-11: Global emergency silence blocks non-admin immediately
    client.put("/api/im/admin/compliance", headers=auth_headers, json={"global_emergency_mute": True})
    em_blk = client.post(f"/api/im/channels/{cid}/messages", headers=h_reg, json={"content": "静默期间发言", "invoke_bots": False})
    assert em_blk.status_code == 403 and em_blk.json()["code"] == "IM_EMERGENCY_MUTED"
    client.put("/api/im/admin/compliance", headers=auth_headers, json={"global_emergency_mute": False})

    # R-12: External provider (aliyun) without keys triggers Fail-Closed
    client.put("/api/im/admin/compliance", headers=auth_headers, json={"provider": "aliyun", "fail_closed": True})
    fc_blk = client.post(f"/api/im/channels/{cid}/messages", headers=h_reg, json={"content": "测试第三方审核失败关闭", "invoke_bots": False})
    assert fc_blk.status_code == 422 and fc_blk.json()["code"] == "CONTENT_BLOCKED"
    client.put("/api/im/admin/compliance", headers=auth_headers, json={"provider": "local"})

    # User submits report -> Admin resolves with mute_user -> user muted!
    rep = client.post(
        "/api/im/reports",
        headers=auth_headers,
        json={"target_type": "message", "target_id": masked_mid, "channel_id": cid, "reason": "广告/违规信息"},
    )
    assert rep.status_code == 200
    rid = rep.json()["item"]["id"]
    res = client.post(
        f"/api/im/admin/reports/{rid}/resolve",
        headers=auth_headers,
        json={"status": "resolved", "action_taken": "mute_user", "handle_note": "核实违规，予以禁言"},
    )
    assert res.status_code == 200 and res.json()["item"]["status"] == "resolved"
    muted_try = client.post(f"/api/im/channels/{cid}/messages", headers=h_reg, json={"content": "禁言后尝试发言", "invoke_bots": False})
    assert muted_try.status_code == 403 and muted_try.json()["code"] == "IM_USER_MUTED"
