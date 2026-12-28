"""端到端自动化验收测试：
1. P1 平台基础设施开关：C 端自助注册 / 邀请码 / 手机号验证码登录 / 对象存储 OSS-R2 / 方案 B 沙箱容器
2. 二期协同：IM 多机器人 @ 协作 / 群消息一键转任务 / Cron 定时推送 / 统一消息中心
3. 三期行业与进化：知识库 + 飞书配置 / 邮件管家审批发信 / Odoo 审批写回 / 轻量进化实验室（沙箱对比 + 人工发布/回滚 + 禁改源码护栏）
"""
from __future__ import annotations

from fastapi.testclient import TestClient


def test_p1_auth_switches_storage_and_sandbox_b(client: TestClient, auth_headers: dict[str, str]):
    # 1. Default switches: self_register & phone_sms_login are OFF
    pub0 = client.get("/api/auth/public-config")
    assert pub0.status_code == 200
    assert pub0.json()["allow_self_register"] is False
    assert pub0.json()["allow_phone_login"] is False

    # Self-register rejected when switch is OFF
    r0 = client.post("/api/auth/register", json={"username": "c_user1", "password": "Password123"})
    assert r0.status_code == 403 and r0.json()["code"] == "FEATURE_DISABLED"

    # 2. Admin enables self_register (with invite code) & phone_sms_login (debug provider)
    upd = client.put(
        "/api/admin/platform/auth-config",
        headers=auth_headers,
        json={
            "allow_self_register": True,
            "require_invite_code": True,
            "allow_phone_login": True,
            "sms_provider": "debug",
        },
    )
    assert upd.status_code == 200, upd.text
    pub1 = client.get("/api/auth/public-config").json()
    assert pub1["allow_self_register"] is True and pub1["allow_phone_login"] is True and pub1["require_invite_code"] is True

    # Generate invite code
    inv_res = client.post(
        "/api/admin/platform/invite-codes",
        headers=auth_headers,
        json={"max_uses": 2, "expires_days": 7, "note": "C端测试邀请码"},
    )
    assert inv_res.status_code == 200
    inv_code = inv_res.json()["item"]["code"]

    # Register without invite code -> 422
    r_no_inv = client.post("/api/auth/register", json={"username": "c_user1", "password": "Password123"})
    assert r_no_inv.status_code == 422

    # Register with valid invite code -> 200 + JWT
    r_ok = client.post(
        "/api/auth/register",
        json={"username": "c_user1", "password": "Password123", "display_name": "C端新用户", "invite_code": inv_code},
    )
    assert r_ok.status_code == 200, r_ok.text
    assert r_ok.json()["subject"] == "c_user1" and r_ok.json()["can_access_admin"] is False

    # 3. Phone SMS OTP send + login (auto-create with invite code)
    sms = client.post("/api/auth/sms/send", json={"phone": "13800138000", "purpose": "login"})
    assert sms.status_code == 200, sms.text
    code = sms.json()["debug_code"]
    assert len(code) == 6

    # Rate limit on immediate resend
    sms2 = client.post("/api/auth/sms/send", json={"phone": "13800138000", "purpose": "login"})
    assert sms2.status_code == 429

    ph_login = client.post(
        "/api/auth/login-phone",
        json={"phone": "13800138000", "code": code, "invite_code": inv_code},
    )
    assert ph_login.status_code == 200, ph_login.text
    assert ph_login.json()["phone"] == "13800138000" and ph_login.json()["token"]

    # 4. Object Storage config + local test
    st_cfg = client.get("/api/admin/platform/storage-config", headers=auth_headers)
    assert st_cfg.status_code == 200 and st_cfg.json()["config"]["enabled"] is False
    st_test = client.post("/api/admin/platform/storage-test", headers=auth_headers, json={"provider": "local"})
    assert st_test.status_code == 200 and st_test.json()["ok"] is True

    # 5. Plan B Ephemeral Sandbox toggle + provision + stop
    sbx_on = client.put(
        "/api/admin/platform/sandbox-config",
        headers=auth_headers,
        json={"enabled": True, "image": "python:3.12-slim", "cpus": "0.5", "mem_limit": "256m", "ttl_minutes": 15},
    )
    assert sbx_on.status_code == 200 and sbx_on.json()["config"]["enabled"] is True
    prov = client.post(
        "/api/admin/platform/sandbox-instances/provision",
        headers=auth_headers,
        json={"username": "c_user1"},
    )
    assert prov.status_code == 200, prov.text
    sid = prov.json()["item"]["id"]
    stopped = client.post(f"/api/admin/platform/sandbox-instances/{sid}/stop", headers=auth_headers)
    assert stopped.status_code == 200 and stopped.json()["item"]["status"] == "stopped"


def test_phase2_im_multibot_cron_push_and_notifications(client: TestClient, auth_headers: dict[str, str]):
    # 1. Built-in 4 bots and default lobby channel exist
    bots = client.get("/api/im/bots", headers=auth_headers).json()["items"]
    handles = {b["handle"] for b in bots}
    assert {"argi", "analyst", "coder", "writer"}.issubset(handles)

    # Create custom bot
    nb = client.post(
        "/api/im/bots",
        headers=auth_headers,
        json={"handle": "ops_bot", "name": "运维值班官", "role_title": "巡检", "system_prompt": "你是运维值班助手"},
    )
    assert nb.status_code == 200 and nb.json()["item"]["handle"] == "ops_bot"

    # 2. Create channel & send multi-bot @ mention message
    ch = client.post(
        "/api/im/channels",
        headers=auth_headers,
        json={"name": "研发项目协作群", "description": "自动化测试群"},
    )
    assert ch.status_code == 200
    cid = ch.json()["item"]["id"]

    sent = client.post(
        f"/api/im/channels/{cid}/messages",
        headers=auth_headers,
        json={"content": "请 @argi @analyst 一起梳理 Q1 指标", "invoke_bots": True},
    )
    assert sent.status_code == 200, sent.text
    assert len(sent.json()["bot_replies"]) == 2
    msg_id = sent.json()["message"]["id"]

    # 3. One-click promote IM message to formal task
    prom = client.post(
        f"/api/im/messages/{msg_id}/promote-task",
        headers=auth_headers,
        json={"title": "Q1 核心指标复盘任务", "run_immediately": False},
    )
    assert prom.status_code == 200, prom.text
    assert prom.json()["task"]["id"].startswith("T-")

    # 4. Scheduled Cron Push job + manual run-now delivering to IM & notifications
    job = client.post(
        "/api/im/scheduled-jobs",
        headers=auth_headers,
        json={
            "name": "每日早报推送",
            "cron_expr": "0 9 * * 1-5",
            "prompt": "汇总今日待办重点",
            "target_channel_id": cid,
            "target_bot_handle": "argi",
        },
    )
    assert job.status_code == 200, job.text
    jid = job.json()["item"]["id"]

    run_res = client.post(f"/api/im/scheduled-jobs/{jid}/run-now", headers=auth_headers)
    assert run_res.status_code == 200 and run_res.json()["job"]["run_count"] == 1
    assert run_res.json()["message"]["channel_id"] == cid

    # 5. Unified notifications center has unread entries & supports mark read
    ntf = client.get("/api/notifications", headers=auth_headers).json()
    assert ntf["total"] >= 2 and ntf["unread"] >= 1
    rd = client.post("/api/notifications/read", headers=auth_headers)
    assert rd.status_code == 200

    # 6. Multi-bot IM true SSE stream endpoint
    with client.stream(
        "POST",
        f"/api/im/channels/{cid}/messages/stream",
        headers=auth_headers,
        json={"content": "@coder 请给出一条流式排错建议"},
    ) as resp:
        assert resp.status_code == 200
        body_text = "".join(resp.iter_text())
        assert "event: user_message" in body_text
        assert "event: bot_start" in body_text
        assert "event: bot_delta" in body_text
        assert "event: bot_done" in body_text
        assert "event: end" in body_text


def test_phase3_kb_mail_odoo_and_evolution_lab(client: TestClient, auth_headers: dict[str, str]):
    # 1. Knowledge Base space + doc + upload + search + Feishu config
    sp = client.post("/api/kb/spaces", headers=auth_headers, json={"name": "交付文档库", "source_type": "mixed"})
    assert sp.status_code == 200
    sp_id = sp.json()["item"]["id"]

    doc = client.post(
        "/api/kb/documents",
        headers=auth_headers,
        json={"space_id": sp_id, "title": "Odoo 审批规范", "content": "所有 ERP 写回必须经过人工审批确认门。", "tags": ["ERP", "安全"]},
    )
    assert doc.status_code == 200
    found = client.get(f"/api/kb/documents?space_id={sp_id}&q=审批规范", headers=auth_headers).json()["items"]
    assert len(found) == 1

    f_cfg = client.put("/api/kb/feishu-config", headers=auth_headers, json={"enabled": True, "app_id": "cli_test123"})
    assert f_cfg.status_code == 200 and f_cfg.json()["config"]["app_id"] == "cli_test123"

    # 2. Mail Butler: bind account -> draft -> AI assist -> request-send approval gate -> approve
    acc = client.post(
        "/api/mail/accounts",
        headers=auth_headers,
        json={"label": "业务邮箱", "email": "ops@argiai.local", "imap_host": "", "smtp_host": ""},
    )
    assert acc.status_code == 200
    aid = acc.json()["item"]["id"]

    draft = client.post(
        "/api/mail/messages/draft",
        headers=auth_headers,
        json={"account_id": aid, "to_addrs": "client@example.com", "subject": "一期验收确认", "body": "请查收验收报告"},
    )
    assert draft.status_code == 200
    mid = draft.json()["item"]["id"]

    assist = client.post(f"/api/mail/messages/{mid}/ai-assist", headers=auth_headers, json={})
    assert assist.status_code == 200 and assist.json()["item"]["ai_draft_reply"]

    # Mail Butler true SSE stream endpoint
    with client.stream(
        "POST",
        f"/api/mail/messages/{mid}/ai-assist/stream",
        headers=auth_headers,
        json={"instruction": "简明扼要回复"},
    ) as mresp:
        assert mresp.status_code == 200
        mbody = "".join(mresp.iter_text())
        assert "event: delta" in mbody
        assert "event: done" in mbody
        assert "event: end" in mbody

    req_send = client.post(f"/api/mail/messages/{mid}/request-send", headers=auth_headers)
    assert req_send.status_code == 200 and req_send.json()["approval"]["status"] == "PENDING"

    ap_send = client.post(f"/api/mail/messages/{mid}/approve-send", headers=auth_headers, json={"decision": "approve", "note": "内容核对无误"})
    assert ap_send.status_code == 200 and ap_send.json()["sent"] is True

    # 3. Odoo ERP: whitelist check + writeback approval gate (approve & reject)
    o_cfg = client.put(
        "/api/odoo/config",
        headers=auth_headers,
        json={"enabled": True, "allowed_models": ["sale.order", "res.partner"]},
    )
    assert o_cfg.status_code == 200

    # Non-whitelisted model blocked
    o_deny = client.post("/api/odoo/query", headers=auth_headers, json={"model": "ir.config_parameter"})
    assert o_deny.status_code == 403

    # Writeback enters mandatory approval gate
    o_req = client.post(
        "/api/odoo/write-request",
        headers=auth_headers,
        json={"model": "sale.order", "action": "write", "record_ids": [101], "values": {"note": "已确认发货"}, "reason": "客户确认交期"},
    )
    assert o_req.status_code == 200
    o_apr_id = o_req.json()["approval"]["id"]
    o_ok = client.post(f"/api/odoo/write-approve/{o_apr_id}", headers=auth_headers, json={"decision": "approve", "note": "批准写回"})
    assert o_ok.status_code == 200 and o_ok.json()["executed"] is True

    # 4. Light Evolution Lab: guardrail blocks source_code + retrospective -> sandbox A/B -> publish -> rollback
    bad_evo = client.post(
        "/api/evolution/proposals",
        headers=auth_headers,
        json={"target_type": "source_code", "title": "非法改源码", "proposed_content": "print(1)"},
    )
    assert bad_evo.status_code == 422

    retro = client.post("/api/evolution/retrospective", headers=auth_headers, json={})
    assert retro.status_code == 200
    pid = retro.json()["item"]["id"]

    # Verify evolution_retrospective properly settles token usage with source_scene='evolution_lab' when LLM responds
    ctn = client.app.state.container
    orig_model_cfg = ctn.model_config
    orig_make_mc = ctn.make_model_client

    class _FakeEvoMc:
        def chat(self, messages, max_tokens=900):
            return {
                "content": '{"title":"计费回归提案","diagnosis":"测试诊断","proposed_content":"新提示词","sandbox_prompt":"请测试"}',
                "model": "deepseek-chat",
                "usage": {"prompt_tokens": 120, "completion_tokens": 80, "total_tokens": 200},
                "ms": 42,
            }

    try:
        ctn.model_config = lambda tenant_id="default": {"has_key": True, "base_url": "https://mock.local/v1", "model": "deepseek-chat"}
        ctn.make_model_client = lambda tenant_id="default": _FakeEvoMc()
        retro_billed = client.post("/api/evolution/retrospective", headers=auth_headers, json={"focus": "billing-check"})
        assert retro_billed.status_code == 200
        assert retro_billed.json()["item"]["title"] == "计费回归提案"
        with ctn.store._conn() as con:
            row = con.execute(
                "SELECT source_scene, total_tokens FROM token_usage WHERE source_scene='evolution_lab' AND total_tokens=200 ORDER BY rowid DESC LIMIT 1"
            ).fetchone()
        assert row is not None and row["source_scene"] == "evolution_lab" and int(row["total_tokens"]) == 200
    finally:
        ctn.model_config = orig_model_cfg
        ctn.make_model_client = orig_make_mc

    cmp_res = client.post(f"/api/evolution/proposals/{pid}/sandbox-compare", headers=auth_headers, json={})
    assert cmp_res.status_code == 200 and cmp_res.json()["item"]["status"] == "tested"

    pub_res = client.post(f"/api/evolution/proposals/{pid}/publish", headers=auth_headers)
    assert pub_res.status_code == 200 and pub_res.json()["item"]["status"] == "published"

    rb_res = client.post(f"/api/evolution/proposals/{pid}/rollback", headers=auth_headers)
    assert rb_res.status_code == 200 and rb_res.json()["item"]["status"] == "rolled_back"


def test_three_tier_kb_personal_isolation_and_site_rag(client, auth_headers):
    """验证三层知识库（整站公共 + 租户团队 + 个人私有）严格隔离、社区文章转存与对话 RAG 联动。"""
    # 1. 创建同一租户下的两个普通成员 alice 与 bob
    for uname in ("alice_kb", "bob_kb"):
        r = client.post(
            "/api/admin/users",
            headers=auth_headers,
            json={"username": uname, "password": "UserPass@123", "display_name": uname, "role_id": "member"},
        )
        assert r.status_code == 200, r.text

    tok_a = client.post("/api/auth/login", json={"account": "alice_kb", "password": "UserPass@123"}).json()["token"]
    tok_b = client.post("/api/auth/login", json={"account": "bob_kb", "password": "UserPass@123"}).json()["token"]
    h_a = {"Authorization": f"Bearer {tok_a}"}
    h_b = {"Authorization": f"Bearer {tok_b}"}

    # 2. 两人访问 /api/kb/spaces 均自动拥有专属个人知识库，且同时可见整站公共库
    sp_a = client.get("/api/kb/spaces", headers=h_a)
    assert sp_a.status_code == 200
    a_items = sp_a.json()["items"]
    a_personal = next(x for x in a_items if x["scope"] == "personal")
    site_sp = next(x for x in a_items if x["scope"] == "site")
    assert a_personal["owner_id"] == "alice_kb"
    assert site_sp["readonly"] is True

    # 3. 普通成员不可写入整站公共知识库（403）
    forbid_site = client.post(
        "/api/kb/documents",
        headers=h_a,
        json={"space_id": site_sp["id"], "title": "越权写入整站", "content": "hack"},
    )
    assert forbid_site.status_code == 403

    # 4. Alice 在个人知识库写入私密笔记
    secret_doc = client.post(
        "/api/kb/documents",
        headers=h_a,
        json={
            "space_id": a_personal["id"],
            "title": "星辰秘密报价单",
            "content": "内部机密预算为 888 万人民币，仅供 Alice 本人查阅。",
            "tags": ["机密"],
        },
    )
    assert secret_doc.status_code == 200
    secret_id = secret_doc.json()["item"]["id"]

    # 5. 同租户的 Bob 完全看不到、删不掉、也 RAG 召回不到 Alice 的个人文档！
    bob_list = client.get("/api/kb/documents?scope=personal", headers=h_b)
    assert bob_list.status_code == 200
    assert all(d["id"] != secret_id for d in bob_list.json()["items"])

    bob_read_space = client.get(f"/api/kb/documents?space_id={a_personal['id']}", headers=h_b)
    assert bob_read_space.status_code == 403

    bob_del = client.delete(f"/api/kb/documents/{secret_id}", headers=h_b)
    assert bob_del.status_code == 403

    bob_rag = client.post("/api/kb/retrieve", headers=h_b, json={"query": "星辰秘密报价单预算多少？"})
    assert bob_rag.status_code == 200
    assert all(h["id"] != secret_id for h in bob_rag.json()["items"])

    # 6. Alice 自己能精准 RAG 召回自己的个人文档
    alice_rag = client.post("/api/kb/retrieve", headers=h_a, json={"query": "星辰秘密报价单预算多少？"})
    assert alice_rag.status_code == 200
    assert any(h["id"] == secret_id and h["scope"] == "personal" for h in alice_rag.json()["items"])

    # 7. 在整站发布一篇社区文章《具身智能探索圈》，验证全员 RAG 精准召回 + 一键转存个人知识库 + 主对话 kb_sources 联动
    art = client.post(
        "/api/admin/community/contents",
        headers=auth_headers,
        json={
            "module": "community",
            "section_route": "/community/circles",
            "source_route": "/community/circles/embodied-ai-test",
            "kind": "主题圈",
            "title": "具身智能探索圈",
            "summary": "聚焦人形机器人、ROS 2 与多模态感知控制的一线开发者实践圈子。",
            "body": "<h2>圈子定位</h2><p>每周三晚拆解具身智能论文与真机部署案例，开放 ROS 2 仿真项目结队。</p>",
            "status": "published",
        },
    )
    assert art.status_code == 200
    art_id = art.json()["item"]["id"]

    site_rag = client.post(
        "/api/kb/retrieve",
        headers=h_b,
        json={"query": "我刚看了阿吉社区的《具身智能探索圈》，请帮我提炼最值得行动的 3 条要点"},
    )
    assert site_rag.status_code == 200
    hits = site_rag.json()["items"]
    assert hits and hits[0]["title"] == "具身智能探索圈" and hits[0]["scope"] == "site"

    # 一键转存到 Bob 个人知识库（同时验证 content_id 与 source_route 两种方式）
    saved = client.post("/api/kb/save-from-community", headers=h_b, json={"content_id": art_id})
    assert saved.status_code == 200 and saved.json()["item"]["scope"] == "personal"
    saved_by_route = client.post(
        "/api/kb/save-from-community",
        headers=h_b,
        json={"source_route": "/community/circles/embodied-ai-test"},
    )
    assert saved_by_route.status_code == 200 and saved_by_route.json()["item"]["scope"] == "personal"

    # 主对话发起时自动返回 kb_sources 命中来源
    sess = client.post("/api/sessions", headers=h_b, json={"title": "RAG联调"}).json()
    sent = client.post(
        f"/api/sessions/{sess['id']}/messages",
        headers=h_b,
        json={
            "prompt": "我刚看了阿吉社区的《具身智能探索圈》，请帮我提炼要点",
            "kb_scope": "all",
            "ref_route": "/community/circles/embodied-ai-test",
        },
    )
    assert sent.status_code == 200
    kb_sources = sent.json().get("kb_sources") or []
    assert any(s["title"] == "具身智能探索圈" for s in kb_sources)


def test_per_user_external_im_connectors_isolation_and_webhooks(client: TestClient, auth_headers: dict[str, str]):
    """验证每用户自助外部 IM 渠道中心：7 大渠道清单、同租户个人私有隔离、凭证脱敏、飞书/企微加密验签握手、自定义双向入站 + 个人知识库 RAG 联动与后台策略治理。"""
    import base64
    import hashlib
    import struct
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

    # 1. 创建同租户两位普通成员
    for uname in ("im_alice", "im_bob"):
        r = client.post(
            "/api/admin/users",
            headers=auth_headers,
            json={"username": uname, "password": "ImUserPass@2026", "display_name": uname, "role_id": "member"},
        )
        assert r.status_code == 200, r.text

    tok_a = client.post("/api/auth/login", json={"account": "im_alice", "password": "ImUserPass@2026"}).json()["token"]
    tok_b = client.post("/api/auth/login", json={"account": "im_bob", "password": "ImUserPass@2026"}).json()["token"]
    h_a = {"Authorization": f"Bearer {tok_a}"}
    h_b = {"Authorization": f"Bearer {tok_b}"}

    # 2. 获取全部 7 大外部 IM 渠道模板清单
    provs = client.get("/api/im/connectors/providers", headers=h_a)
    assert provs.status_code == 200
    prov_ids = {p["id"] for p in provs.json()["items"]}
    assert {"feishu", "wecom", "dingtalk", "telegram", "slack", "discord", "custom"}.issubset(prov_ids)

    # 3. Alice 给自己个人知识库写入一条私有文档，稍后验证外部 IM 入站对话自动命中个人库
    a_spaces = client.get("/api/kb/spaces?scope=personal", headers=h_a).json()["items"]
    a_pid = [s["id"] for s in a_spaces if s["scope"] == "personal"][0]
    client.post(
        "/api/kb/documents",
        headers=h_a,
        json={"space_id": a_pid, "title": "Alice飞书专属暗号", "content": "内部验收暗号是 ARGI_EXT_IM_7788"},
    )

    # 4. Alice 新建个人飞书自建应用渠道（凭证必须自动脱敏）
    fs = client.post(
        "/api/im/connectors",
        headers=h_a,
        json={
            "provider": "feishu",
            "mode": "app",
            "scope": "personal",
            "name": "Alice 的飞书助理",
            "config": {
                "app_id": "cli_alice_test",
                "app_secret": "super_secret_feishu_9999",
                "verification_token": "verify_tok_alice",
            },
            "bot_handle": "argi",
            "kb_scope": "all",
        },
    )
    assert fs.status_code == 200, fs.text
    fs_item = fs.json()["item"]
    fs_id = fs_item["id"]
    assert fs_item["scope"] == "personal" and fs_item["owner_id"] == "im_alice"
    assert "••••" in fs_item["config"]["app_secret"] and "super_secret" not in fs_item["config"]["app_secret"]
    assert f"/api/im/connectors/{fs_id}/webhook" in fs_item["callback_url"]

    # 5. 同租户成员 Bob 不可见、不可修改、不可删除、不可查看 Alice 个人渠道日志
    bob_list = client.get("/api/im/connectors", headers=h_b).json()["items"]
    assert all(c["id"] != fs_id for c in bob_list)
    assert client.patch(f"/api/im/connectors/{fs_id}", headers=h_b, json={"name": "越权改名"}).status_code == 403
    assert client.delete(f"/api/im/connectors/{fs_id}", headers=h_b).status_code == 403
    assert client.get(f"/api/im/connectors/{fs_id}/logs", headers=h_b).status_code == 403

    # 6. 飞书 url_verification 回调握手验签测试
    ch_bad = client.post(
        f"/api/im/connectors/{fs_id}/webhook",
        json={"type": "url_verification", "token": "wrong_token", "challenge": "c1"},
    )
    assert ch_bad.status_code == 401
    ch_ok = client.post(
        f"/api/im/connectors/{fs_id}/webhook",
        json={"type": "url_verification", "token": "verify_tok_alice", "challenge": "feishu-ok-42"},
    )
    assert ch_ok.status_code == 200 and ch_ok.json()["challenge"] == "feishu-ok-42"

    # 7. 企业微信 WXBizMsgCrypt AES-256-CBC GET URL 验证测试
    raw_aes = b"0123456789abcdef0123456789abcdef"  # 32 bytes
    enc_aes_key = base64.b64encode(raw_aes).decode().rstrip("=")
    wc = client.post(
        "/api/im/connectors",
        headers=h_a,
        json={
            "provider": "wecom",
            "mode": "app",
            "scope": "personal",
            "name": "Alice 的企微应用",
            "config": {
                "corp_id": "ww_alice_corp",
                "agent_id": "1000001",
                "app_secret": "wecom_sec_123456",
                "verification_token": "wecom_tok_88",
                "encoding_aes_key": enc_aes_key,
            },
        },
    ).json()["item"]
    # 按企微标准格式加密 echostr
    plain_echo = b"wecom_verified_echo_2026"
    raw_msg = b"1234567890123456" + struct.pack("!I", len(plain_echo)) + plain_echo + b"ww_alice_corp"
    pad_len = 32 - (len(raw_msg) % 32)
    raw_msg += bytes([pad_len]) * pad_len
    enc_op = Cipher(algorithms.AES(raw_aes), modes.CBC(raw_aes[:16])).encryptor()
    echostr_b64 = base64.b64encode(enc_op.update(raw_msg) + enc_op.finalize()).decode()
    ts_s, nonce_s = "1735000000", "nonce99"
    sig = hashlib.sha1("".join(sorted(["wecom_tok_88", ts_s, nonce_s, echostr_b64])).encode()).hexdigest()
    wc_verify = client.get(
        f"/api/im/connectors/{wc['id']}/webhook",
        params={"msg_signature": sig, "timestamp": ts_s, "nonce": nonce_s, "echostr": echostr_b64},
    )
    assert wc_verify.status_code == 200 and wc_verify.text == "wecom_verified_echo_2026"

    # 8. 自定义通用双向渠道：验签 + 入站对话自动命中 Alice 个人知识库 + 同步镜像工作台会话 + 审计日志
    cu = client.post(
        "/api/im/connectors",
        headers=h_a,
        json={
            "provider": "custom",
            "mode": "app",
            "scope": "personal",
            "name": "Alice 微信桥接通道",
            "config": {"inbound_token": "custom_bridge_tok_123"},
            "bot_handle": "argi",
            "kb_scope": "all",
            "sync_to_session": True,
        },
    ).json()["item"]
    assert client.post(
        f"/api/im/connectors/{cu['id']}/webhook",
        headers={"X-Argi-Token": "bad"},
        json={"text": "hello"},
    ).status_code == 401
    hook_ok = client.post(
        f"/api/im/connectors/{cu['id']}/webhook",
        headers={"X-Argi-Token": "custom_bridge_tok_123"},
        json={"text": "Alice飞书专属暗号是什么？ARGI_EXT_IM_7788", "sender": "wx_alice"},
    )
    assert hook_ok.status_code == 200, hook_ok.text
    hd = hook_ok.json()
    assert hd["ok"] is True and hd["reply"] and hd["session_id"]
    assert any(s["title"] == "Alice飞书专属暗号" for s in (hd.get("kb_sources") or []))

    # 模拟入站接口 + 收发日志校验
    sim = client.post(
        f"/api/im/connectors/{cu['id']}/simulate-inbound",
        headers=h_a,
        json={"text": "请确认一下我的通道是否畅通", "sender": "Alice"},
    )
    assert sim.status_code == 200 and sim.json()["ok"] is True
    logs = client.get(f"/api/im/connectors/{cu['id']}/logs", headers=h_a).json()["items"]
    assert len(logs) >= 2

    # 9. 定时任务绑定外部 IM 渠道 + 后台治理策略开关
    job = client.post(
        "/api/im/scheduled-jobs",
        headers=auth_headers,
        json={
            "name": "外部IM联动日报",
            "cron_expr": "0 9 * * *",
            "prompt": "生成今日简报",
            "target_connector_id": cu["id"],
        },
    )
    assert job.status_code == 200 and job.json()["item"]["target_connector_id"] == cu["id"]

    pol_put = client.put(
        "/api/im/connectors/policy",
        headers=auth_headers,
        json={"allow_personal_connectors": True, "allowed_providers": ["feishu", "wecom"]},
    )
    assert pol_put.status_code == 200
    # 停用 telegram 后，普通成员无法新建 telegram 渠道
    deny_tg = client.post(
        "/api/im/connectors",
        headers=h_b,
        json={"provider": "telegram", "mode": "app", "name": "被禁用的TG", "config": {"bot_token": "123:abc"}},
    )
    assert deny_tg.status_code == 403
    # 恢复全渠道开放
    client.put(
        "/api/im/connectors/policy",
        headers=auth_headers,
        json={"allow_personal_connectors": True, "allowed_providers": ["feishu", "wecom", "dingtalk", "telegram", "slack", "discord", "custom"]},
    )
