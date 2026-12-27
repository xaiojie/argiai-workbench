"""平台收口专项自动化回归测试（Schema v13 · 阿吉社区真实业务闭环 + Argi IM P1/P2 商业化、审核测通、回执对账、互联熔断与 1v1 WebRTC 信令）。"""
from __future__ import annotations

from fastapi.testclient import TestClient


def _login(client: TestClient, account: str, password: str) -> dict[str, str]:
    r = client.post("/api/auth/login", json={"account": account, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _ensure_member_user(client: TestClient, admin_headers: dict[str, str], username: str = "wrap_member") -> tuple[str, dict[str, str]]:
    r = client.post(
        "/api/admin/users",
        headers=admin_headers,
        json={
            "username": username,
            "password": "WrapUser@2026!",
            "display_name": f"测试成员_{username}",
            "role_id": "member",
        },
    )
    if r.status_code == 200:
        uid = r.json()["user"]["id"]
    else:
        users = client.get("/api/admin/users", headers=admin_headers).json()["items"]
        uid = next(u["id"] for u in users if u["username"] == username)
    return uid, _login(client, username, "WrapUser@2026!")


def test_schema_v13_and_community_events_loop(client: TestClient, auth_headers: dict[str, str]):
    ctn = client.app.state.container
    assert int(ctn.store.schema_version()) >= 13

    # 公开聚合计数无需登录
    pub = client.get("/api/community/events/counts")
    assert pub.status_code == 200
    assert isinstance(pub.json()["counts"], dict)

    # 匿名报名拦截 401
    unauth = client.post(
        "/api/community/events/register",
        json={
            "event_route": "/community/events/demo-ev",
            "event_title": "AI 工程落地沙龙",
            "attendee_name": "张三",
            "attendee_phone": "13800138000",
        },
    )
    assert unauth.status_code == 401

    _, member_hdr = _ensure_member_user(client, auth_headers, "ev_member")

    # 真实报名入库 + 票号生成 + 幂等
    reg1 = client.post(
        "/api/community/events/register",
        headers=member_hdr,
        json={
            "event_route": "/community/events/demo-ev",
            "event_title": "AI 工程落地沙龙",
            "event_when": "12月30日 19:30",
            "event_where": "深圳南山",
            "fee_kind": "paid",
            "price_text": "¥99",
            "pay_channel": "wechat",
            "attendee_name": "张三",
            "attendee_phone": "13800138000",
            "note": "关注多智能体落地",
        },
    )
    assert reg1.status_code == 200, reg1.text
    item1 = reg1.json()["item"]
    assert item1["ticket_code"].startswith("ARG-EV-")
    assert item1["payment_status"] in ("paid_mock", "pending_offline")

    reg2 = client.post(
        "/api/community/events/register",
        headers=member_hdr,
        json={
            "event_route": "/community/events/demo-ev",
            "event_title": "AI 工程落地沙龙",
            "attendee_name": "张三",
            "attendee_phone": "13800138000",
            "note": "更新备注",
        },
    )
    assert reg2.status_code == 200
    assert reg2.json()["item"]["ticket_code"] == item1["ticket_code"]

    # 后台核验签到
    chk = client.patch(
        f"/api/admin/community-ops/events/{item1['id']}",
        headers=auth_headers,
        json={"status": "checked_in"},
    )
    assert chk.status_code == 200
    assert chk.json()["item"]["status"] == "checked_in"

    # 用户取消报名后后台不能再签到
    can = client.post(f"/api/community/events/registrations/{item1['id']}/cancel", headers=member_hdr)
    assert can.status_code == 200
    assert can.json()["item"]["status"] == "cancelled"
    chk_fail = client.patch(
        f"/api/admin/community-ops/events/{item1['id']}",
        headers=auth_headers,
        json={"status": "checked_in"},
    )
    assert chk_fail.status_code == 409


def test_community_circles_auto_im_and_host_dms(client: TestClient, auth_headers: dict[str, str]):
    _, member_hdr = _ensure_member_user(client, auth_headers, "cir_member")

    # 1) 未入圈主理人私信：严格限制 3 条，第 4 条拦截 429
    for idx in range(3):
        r = client.post(
            "/api/community/circles/review-club/dms",
            headers=member_hdr,
            json={"content": f"咨询主理人第 {idx + 1} 条"},
        )
        assert r.status_code == 200, r.text
    r4 = client.post(
        "/api/community/circles/review-club/dms",
        headers=member_hdr,
        json={"content": "第 4 条应被拦截"},
    )
    assert r4.status_code == 429

    # 2) 开放圈子：直接加入并自动拉入 Argi IM 主群
    j_open = client.post(
        "/api/community/circles/open-club/join",
        headers=member_hdr,
        json={"circle_title": "AI 开放交流圈", "im_group_title": "AI 开放交流群", "review_mode": "open"},
    )
    assert j_open.status_code == 200, j_open.text
    assert j_open.json()["state"] == "member"
    assert j_open.json()["im_channel_id"], "开放入圈应自动创建并绑定 Argi IM 圈子群"

    # 3) 审核制圈子：提交待审 -> 后台通过 -> 自动拉入 Argi IM 群 -> 解除 3 条私信上限
    j_rev = client.post(
        "/api/community/circles/review-club/join",
        headers=member_hdr,
        json={
            "circle_title": "实战深度圈",
            "im_group_title": "实战深度圈主群",
            "review_mode": "review",
            "apply_note": "有 5 年企业软件研发经验",
        },
    )
    assert j_rev.status_code == 200
    assert j_rev.json()["state"] == "pending"
    mem_id = j_rev.json()["membership"]["id"]

    dec = client.post(
        f"/api/admin/community-ops/circles/{mem_id}/decide",
        headers=auth_headers,
        json={"decision": "approve", "review_note": "欢迎加入"},
    )
    assert dec.status_code == 200, dec.text
    assert dec.json()["item"]["status"] == "member"
    assert dec.json()["item"]["im_channel_id"], "审核通过后必须自动拉入 Argi IM 圈子群"

    # 入圈后主理人私信不再受 3 条限制
    r5 = client.post(
        "/api/community/circles/review-club/dms",
        headers=member_hdr,
        json={"content": "入圈后的第 4 条私信应放行"},
    )
    assert r5.status_code == 200


def test_community_submissions_withdraw_and_publish_cms(client: TestClient, auth_headers: dict[str, str]):
    _, member_hdr = _ensure_member_user(client, auth_headers, "sub_member")

    # 提交 + 撤回清除 PII
    s1 = client.post(
        "/api/community/submissions",
        headers=member_hdr,
        json={
            "form_route": "/community/events/apply",
            "title": "AI Agent 线下黑客松",
            "details": {"title": "AI Agent 线下黑客松", "contact": "13900139000", "plan": "两天共创"},
            "consent": True,
        },
    )
    assert s1.status_code == 200
    sid1 = s1.json()["item"]["id"]
    w1 = client.post(f"/api/community/submissions/{sid1}/withdraw", headers=member_hdr)
    assert w1.status_code == 200
    assert w1.json()["item"]["status"] == "withdrawn"
    assert w1.json()["item"]["details"] == {}

    # 知识投稿 -> 后台一键审核通过并发布至社区公开 CMS
    s2 = client.post(
        "/api/community/submissions",
        headers=member_hdr,
        json={
            "form_route": "/community/knowledge/submit",
            "title": "企业多智能体防循环熔断实践",
            "details": {
                "title": "企业多智能体防循环熔断实践",
                "body": "正文：通过双人互联确认与 3 轮上限防止死循环。",
                "credit": "阿吉社区共创作者",
            },
            "consent": True,
        },
    )
    assert s2.status_code == 200
    sid2 = s2.json()["item"]["id"]

    pub = client.post(
        f"/api/admin/community-ops/submissions/{sid2}/decide",
        headers=auth_headers,
        json={"decision": "approve", "publish_to_cms": True, "cms_module": "community"},
    )
    assert pub.status_code == 200, pub.text
    cms_id = pub.json()["published_cms_id"]
    assert cms_id.startswith("CMS-")

    # 公开 CMS 接口即可直接读到刚发布的文章
    art = client.get(f"/api/community/contents/{cms_id}")
    assert art.status_code == 200
    assert art.json()["title"] == "企业多智能体防循环熔断实践"


def test_im_p1_p2_quotas_compliance_reconcile_relay_and_calls(client: TestClient, auth_headers: dict[str, str], monkeypatch):
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    uid_b, member_hdr = _ensure_member_user(client, auth_headers, "call_peer")

    # 1) 配额查询
    q = client.get("/api/im/quotas/me", headers=member_hdr)
    assert q.status_code == 200
    assert "plan_matrix" in q.json()
    assert q.json()["bots"]["max_bots_per_user"] >= 1

    # 2) 内容审核测通：本地词库放行 + 未配阿里云 Key 触发 Fail-Closed 拦截
    t_local = client.post(
        "/api/im/admin/compliance/test",
        headers=auth_headers,
        json={"text": "正常业务协作消息", "direction": "input"},
    )
    assert t_local.status_code == 200
    assert t_local.json()["allowed"] is True

    client.put(
        "/api/im/admin/compliance",
        headers=auth_headers,
        json={"provider": "aliyun", "fail_closed": True},
    )
    t_fc = client.post(
        "/api/im/admin/compliance/test",
        headers=auth_headers,
        json={"text": "触发未配密钥的失败关闭", "direction": "input"},
    )
    assert t_fc.status_code == 200
    assert t_fc.json()["allowed"] is False
    assert "fail_closed" in t_fc.json()["matched_rule"]
    # 恢复 local 避免影响后续断言
    client.put("/api/im/admin/compliance", headers=auth_headers, json={"provider": "local"})

    # 3) 任务卡 action_key 幂等 + RECONCILE 对账 + 微群角色位与 P2 设置
    ch = client.post(
        "/api/im/channels",
        headers=auth_headers,
        json={"name": "P2 协作验证群", "kind": "group", "member_ids": [uid_b]},
    )
    assert ch.status_code == 200, ch.text
    cid = (ch.json().get("item") or ch.json().get("channel"))["id"]

    tk1 = client.post(
        f"/api/im/channels/{cid}/tasks",
        headers=auth_headers,
        json={"title": "幂等任务测试", "action_key": "idem-key-20261227-01", "run_immediately": False},
    )
    assert tk1.status_code == 200
    tk2 = client.post(
        f"/api/im/channels/{cid}/tasks",
        headers=auth_headers,
        json={"title": "幂等任务测试", "action_key": "idem-key-20261227-01", "run_immediately": False},
    )
    assert tk2.status_code == 200
    assert tk2.json().get("deduplicated") is True
    assert tk2.json()["task"]["id"] == tk1.json()["task"]["id"]

    rec = client.post(f"/api/im/channels/{cid}/tasks/reconcile", headers=auth_headers)
    assert rec.status_code == 200
    assert rec.json()["checked"] >= 1

    seat = client.patch(
        f"/api/im/channels/{cid}/members/user/{uid_b}/seat",
        headers=auth_headers,
        json={"agent_seat": "reviewer"},
    )
    assert seat.status_code == 200
    assert seat.json()["item"]["agent_seat"] == "reviewer"

    p2s = client.patch(
        f"/api/im/channels/{cid}/p2-settings",
        headers=auth_headers,
        json={"auto_card_on_mention": True, "relay_max_rounds": 2},
    )
    assert p2s.status_code == 200
    assert p2s.json()["auto_card_on_mention"] is True
    assert p2s.json()["relay_max_rounds"] == 2

    # 4) 数字员工互联与防死循环熔断（R-08）
    bots = client.get("/api/im/bots", headers=auth_headers).json()["items"]
    assert len(bots) >= 2
    b1, b2 = bots[0]["id"], bots[1]["id"]

    # 未建立互联直接接力被拒
    no_link = client.post(
        f"/api/im/channels/{cid}/bot-relay",
        headers=auth_headers,
        json={"bot_a_id": b1, "bot_b_id": b2, "topic": "讨论本周运营方案", "requested_rounds": 5},
    )
    assert no_link.status_code == 403

    lk = client.post(
        "/api/im/bot-links",
        headers=auth_headers,
        json={"bot_a_id": b1, "bot_b_id": b2, "max_relay_rounds": 2},
    )
    assert lk.status_code == 200
    assert lk.json()["item"]["status"] == "active"

    relay = client.post(
        f"/api/im/channels/{cid}/bot-relay",
        headers=auth_headers,
        json={"bot_a_id": b1, "bot_b_id": b2, "topic": "讨论本周运营方案", "requested_rounds": 6},
    )
    assert relay.status_code == 200, relay.text
    assert relay.json()["fused"] is True
    assert relay.json()["executed_rounds"] == 2
    assert relay.json()["messages"][-1]["msg_type"] == "relay_fuse"

    # 5) 1v1 WebRTC 音视频信令闭环（start -> incoming -> answer + ice -> end 写通话记录）
    dm = client.post(
        "/api/im/channels/dm",
        headers=auth_headers,
        json={"target_type": "user", "target_id": uid_b},
    )
    assert dm.status_code == 200, dm.text
    dm_cid = (dm.json().get("item") or dm.json().get("channel"))["id"]

    call_start = client.post(
        "/api/im/calls/start",
        headers=auth_headers,
        json={"channel_id": dm_cid, "call_type": "video", "offer_sdp": "v=0\r\no=caller 1 1 IN IP4 127.0.0.1\r\n"},
    )
    assert call_start.status_code == 200, call_start.text
    call_id = call_start.json()["item"]["id"]

    inc = client.get("/api/im/calls/incoming", headers=member_hdr)
    assert inc.status_code == 200
    assert any(x["id"] == call_id and x["status"] == "ringing" for x in inc.json()["items"])

    ans = client.post(
        f"/api/im/calls/{call_id}/signal",
        headers=member_hdr,
        json={"action": "answer", "sdp": "v=0\r\no=callee 2 2 IN IP4 127.0.0.1\r\n"},
    )
    assert ans.status_code == 200
    assert ans.json()["item"]["status"] == "active"

    ice = client.post(
        f"/api/im/calls/{call_id}/signal",
        headers=auth_headers,
        json={"action": "ice", "ice_candidate": {"candidate": "candidate:1 1 UDP 2122252543 127.0.0.1 50000 typ host"}},
    )
    assert ice.status_code == 200
    assert len(ice.json()["item"]["caller_ice"]) == 1

    end = client.post(
        f"/api/im/calls/{call_id}/signal",
        headers=member_hdr,
        json={"action": "end"},
    )
    assert end.status_code == 200
    assert end.json()["item"]["status"] == "ended"

    # 通话结束自动写入单聊通话记录
    dm_msgs = client.get(f"/api/im/channels/{dm_cid}/messages", headers=auth_headers).json()["items"]
    assert any(m.get("msg_type") == "call_log" for m in dm_msgs)
