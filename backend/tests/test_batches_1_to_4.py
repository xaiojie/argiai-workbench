"""Batches 1–4 全栈核心能力端到端回归测试（Schema v12）：
- Batch 1: 跨境电商行业包一键体验 Demo（免 6 步配置 + 哈希锁改稿作废 + 推 Argi IM 双向审批）+ Argi IM 演示组织（4 真人可登录账号 + 3 数字员工 + 群/私聊/任务卡/审批卡）
- Batch 2: 个人/企业自有 API（BYOK）与平台积分彻底解耦（0 积分全链路可用 + 未配/失效绝不静默扣积分）+ 6 种多模型调度策略与多模态分工
- Batch 3: 项目 → 对话 → 任务 → 交付物版本统一工作流 + 对话转任务提取完整多轮上下文 + 授权行业包任务汇总视图（不破 G1 隔离）
- Batch 4: 数字员工团队多智能体 3 阶段协作（主控拆解 → N 专家并行 → 审核汇总）+ 微信/Hermes 桥接统一身份渠道标识
"""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.billing import assert_sufficient_credits, settle_usage_and_charge
from app.core.errors import ArgiError
from app.core.model_routing import resolve_effective_model
from app.main import create_app


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    r = client.post("/api/auth/login", json={"account": username, "password": password})
    assert r.status_code == 200, r.text
    token = r.json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_batch1_pack_demo_and_im_demo_org_bidirectional_approval(client: TestClient, auth_headers: dict[str, str]):
    ctn = client.app.state.container
    hdrs = auth_headers

    # 1) 零配置一键获取跨境电商行业包体验 Demo
    r = client.get("/api/packs/demo/ai-hardware", headers=hdrs)
    assert r.status_code == 200, r.text
    demo = r.json()["demo"]
    assert demo["is_demo_sample"] is True
    assert len(demo["skus"]) >= 4
    assert {w["id"] for w in demo["workflows"]} == {
        "sales_drop_diagnosis", "short_video_pack", "daily_morning_brief", "sku-replenishment",
    }
    assert len(demo["deliverables"]) >= 1

    # 2) 运行短视频分镜脚本工作流
    r_run = client.post(
        "/api/packs/demo/ai-hardware/run",
        headers=hdrs,
        json={"workflow_id": "short_video_pack", "sku_id": "SKU-AM-X1", "custom_note": "强调 RTK ±2cm"},
    )
    assert r_run.status_code == 200, r_run.text
    dlv = r_run.json()["deliverable"]
    assert dlv["status"] == "WAITING_APPROVAL"
    assert dlv["revision"] == 1
    old_hash = dlv["payload_hash"]
    assert "1080×1920" in dlv["content"]

    # 3) 改稿后自动生成 v2 且旧哈希被锁定拒绝（防篡改）
    r_rev = client.post(
        f"/api/packs/demo/ai-hardware/deliverables/{dlv['id']}/revise",
        headers=hdrs,
        json={"content": dlv["content"] + "\n\n补充：增加北美独立站捆绑套餐 CTA。", "reason": "补充促销 CTA"},
    )
    assert r_rev.status_code == 200, r_rev.text
    dlv2 = r_rev.json()["deliverable"]
    assert dlv2["revision"] == 2
    assert dlv2["payload_hash"] != old_hash

    r_stale = client.post(
        f"/api/packs/demo/ai-hardware/deliverables/{dlv['id']}/decide",
        headers=hdrs,
        json={"decision": "approve", "payload_hash": old_hash, "note": "旧版本尝试批准"},
    )
    assert r_stale.status_code == 409

    # 4) 一键初始化 Argi IM 演示组织（4 真人可登录账号 + 3 数字员工 + 群聊与私聊）
    r_seed = client.post("/api/im/demo/seed", headers=hdrs, json={"reset": False})
    assert r_seed.status_code == 200, r_seed.text
    seeded = r_seed.json()
    assert len(seeded["accounts"]) == 4
    assert len(seeded["bots"]) == 3
    group_id = seeded["group_channel_id"]

    # 验证演示同事账号可真实独立登录 Argi IM
    pm_acc = seeded["accounts"][0]
    pm_hdrs = _login(client, pm_acc["username"], pm_acc["password"])
    r_me = client.get("/api/auth/me", headers=pm_hdrs)
    assert r_me.status_code == 200 and r_me.json()["authenticated"] is True

    # 5) 推送待审交付物到 Argi IM 群，并直接在 IM 侧点批准，校验双向同步
    r_push = client.post(
        f"/api/packs/demo/ai-hardware/deliverables/{dlv['id']}/push-im",
        headers=hdrs,
        json={"channel_id": group_id},
    )
    assert r_push.status_code == 200, r_push.text
    msg_id = r_push.json()["message_id"]

    r_im_ok = client.post(
        "/api/im/pack-approval/decide",
        headers=hdrs,
        json={
            "pack_slug": "ai-hardware",
            "deliverable_id": dlv["id"],
            "decision": "approve",
            "payload_hash": dlv2["payload_hash"],
            "note": "IM 群内确认放行",
            "channel_id": group_id,
            "message_id": msg_id,
        },
    )
    assert r_im_ok.status_code == 200, r_im_ok.text
    assert r_im_ok.json()["deliverable"]["status"] == "APPROVED"

    # 核验行业包 Demo 状态已同步更新为 APPROVED
    r_after = client.get("/api/packs/demo/ai-hardware", headers=hdrs)
    updated = next(d for d in r_after.json()["demo"]["deliverables"] if d["id"] == dlv["id"])
    assert updated["status"] == "APPROVED"
    assert int(ctn.store.schema_version()) >= 12


def test_batch2_byok_zero_credit_decoupling_and_multimodal_strategies(client: TestClient, auth_headers: dict[str, str]):
    ctn = client.app.state.container
    admin_hdrs = auth_headers

    # 创建一名普通成员并将积分清零（0.00 积分）
    r_u = client.post(
        "/api/admin/users",
        headers=admin_hdrs,
        json={
            "username": "zero_credit_user",
            "password": "ZeroUser@2026!",
            "display_name": "零积分测试成员",
            "role_id": "member",
        },
    )
    assert r_u.status_code == 200, r_u.text
    u_obj = r_u.json()["user"]
    uid = u_obj["id"]
    tid = u_obj["tenant_id"]

    # 清空该用户钱包余额（保留 0.00 积分）
    w = ctn.store.get_wallet_view(uid, tid)
    if w["available_micro"] > 0:
        ctn.store.charge_wallet_atomic(
            user_id=uid,
            tenant_id=tid,
            amount_micro=w["available_micro"],
            ref_type="test_drain",
            ref_id="drain-1",
            title="测试清零",
        )
    assert ctn.store.get_wallet_view(uid, tid)["available_micro"] == 0

    user_hdrs = _login(client, "zero_credit_user", "ZeroUser@2026!")

    # 1) 平台积分模式下，0 积分必须触发 402 INSUFFICIENT_CREDITS
    try:
        assert_sufficient_credits(ctn, tenant_id=tid, user_id=uid, username="zero_credit_user")
        assert False, "expected 402 INSUFFICIENT_CREDITS under platform mode"
    except ArgiError as exc:
        assert exc.code == "INSUFFICIENT_CREDITS"

    # 2) 切换到 personal 模式但尚未配 Key：必须明确报错 422，绝不静默切回平台积分
    r_pref = client.put(
        "/api/models/my-preferences",
        headers=user_hdrs,
        json={"source_mode": "personal", "strategy": "auto", "allow_platform_fallback": False},
    )
    assert r_pref.status_code == 200, r_pref.text
    try:
        assert_sufficient_credits(ctn, tenant_id=tid, user_id=uid, username="zero_credit_user")
        assert False, "expected PERSONAL_API_NOT_CONFIGURED when no personal key exists"
    except ArgiError as exc:
        assert exc.code == "PERSONAL_API_NOT_CONFIGURED"

    # 3) 用户配置个人 API 通道（多模型 + 多模态槽位）
    r_prov = client.post(
        "/api/models/my-providers",
        headers=user_hdrs,
        json={
            "name": "我的个人中转站",
            "provider_type": "openai",
            "base_url": "https://api.example-byok.local/v1",
            "api_key": "sk-personal-secret-12345678",
            "default_model": "gpt-4o-mini",
            "models": ["gpt-4o-mini", "gpt-4o", "deepseek-r1"],
            "capabilities": ["text_chat", "deep_reasoning", "vision_image"],
            "is_default": True,
        },
    )
    assert r_prov.status_code == 200, r_prov.text
    prov = r_prov.json()["provider"]
    assert "api_key" not in prov  # 绝不回传明文 Key
    assert prov["has_key"] is True

    # 配置自定义多模态组合并校验路由结果
    r_slots = client.put(
        "/api/models/my-preferences",
        headers=user_hdrs,
        json={
            "source_mode": "personal",
            "strategy": "custom",
            "multimodal_slots": {
                "text_chat": f"user::{prov['id']}::gpt-4o-mini",
                "deep_reasoning": f"user::{prov['id']}::deepseek-r1",
                "vision_image": f"user::{prov['id']}::gpt-4o",
            },
        },
    )
    assert r_slots.status_code == 200, r_slots.text

    route_reason = resolve_effective_model(ctn, tenant_id=tid, user_id=uid, modality="deep_reasoning")
    assert route_reason["billing_source"] == "user_byok"
    assert route_reason["model"] == "deepseek-r1"

    route_vis = resolve_effective_model(ctn, tenant_id=tid, user_id=uid, modality="vision_image")
    assert route_vis["model"] == "gpt-4o"

    # 4) 核心验收：0 积分账号使用个人 BYOK 完全免积分放行且结算扣费为 0！
    check = assert_sufficient_credits(ctn, tenant_id=tid, user_id=uid, username="zero_credit_user")
    assert check["exempt"] is True
    assert check["billing_source"] == "user_byok"

    billed = settle_usage_and_charge(
        ctn,
        tenant_id=tid,
        user_id=uid,
        username="zero_credit_user",
        model="gpt-4o-mini",
        model_key=f"user::{prov['id']}::gpt-4o-mini",
        prompt_tokens=1500,
        completion_tokens=800,
        billing_source="user_byok",
    )
    assert billed["exempt"] is True
    assert billed["credits_charged"] == 0.0
    assert ctn.store.get_wallet_view(uid, tid)["available_micro"] == 0


def test_batch3_projects_workflow_and_batch4_multi_agent_team(client: TestClient, auth_headers: dict[str, str], monkeypatch):
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    ctn = client.app.state.container
    hdrs = auth_headers

    # 1) 创建项目
    r_p = client.post(
        "/api/projects",
        headers=hdrs,
        json={"name": "海外新品上市营销项目", "description": "整合市场调研、文案、视觉与审批交付"},
    )
    assert r_p.status_code == 200, r_p.text
    proj = r_p.json()["project"]
    pid = proj["id"]

    # 2) 在项目内新建对话并写入多轮上下文，再一键转为正式任务
    r_s = client.post(f"/api/projects/{pid}/sessions", headers=hdrs, json={"title": "上市策略讨论"})
    assert r_s.status_code == 200, r_s.text
    sid = r_s.json()["session"]["id"]

    ctn.store.add_message(session_id=sid, role="user", content="我们要在北美推出新款无边界割草机，预算 5 万美金。", tenant_id="default")
    ctn.store.add_message(session_id=sid, role="assistant", content="收到，建议按独立站 + TikTok + Shorts 三线并行。", tenant_id="default")
    ctn.store.add_message(session_id=sid, role="user", content="请重点突出 45 度爬坡和 8 分钟建图。", tenant_id="default")

    r_prom = client.post(
        f"/api/sessions/{sid}/promote-task",
        headers=hdrs,
        json={"project_id": pid, "include_full_context": True, "run_immediately": False},
    )
    assert r_prom.status_code == 200, r_prom.text
    task = r_prom.json()["task"]
    assert task["project_id"] == pid
    assert "预算 5 万美金" in task["description"]
    assert "45 度爬坡" in task["description"]

    # 3) 交付物版本自动递增（v1 -> v2）
    r_d1 = client.post(
        f"/api/projects/{pid}/deliverables",
        headers=hdrs,
        json={"title": "北美上市主方案", "content": "# 第一版方案", "session_id": sid, "post_to_session": True},
    )
    assert r_d1.status_code == 200 and r_d1.json()["deliverable"]["version"] == 1
    r_d2 = client.post(
        f"/api/projects/{pid}/deliverables",
        headers=hdrs,
        json={"title": "北美上市主方案", "content": "# 第二版修订方案", "session_id": sid},
    )
    assert r_d2.status_code == 200 and r_d2.json()["deliverable"]["version"] == 2

    # 4) Batch 4：发起 3 阶段多智能体团队协作（主控拆解 → 并行专家 → 汇总交付）
    r_team = client.post(
        "/api/teams/collaborate",
        headers=hdrs,
        json={
            "goal": "为 ArgiMow X1 制定北美 Q2 增长与短视频营销方案",
            "project_id": pid,
            "session_id": sid,
            "create_task": True,
            "save_deliverable": True,
        },
    )
    assert r_team.status_code == 200, r_team.text
    run = r_team.json()["run"]
    assert run["status"] == "succeeded"
    assert len(run["plan"]) >= 1
    assert len(run["worker_outputs"]) == len(run["plan"])
    assert "多智能体" in run["final_synthesis"] or len(run["final_synthesis"]) > 60
    assert run["deliverable"] is not None

    # 5) 核验项目工作区完整聚合了对话、任务、交付物、团队协作记录
    r_ws = client.get(f"/api/projects/{pid}/workspace", headers=hdrs)
    assert r_ws.status_code == 200, r_ws.text
    ws = r_ws.json()
    assert len(ws["sessions"]) >= 1
    assert len(ws["tasks"]) >= 2
    assert len(ws["deliverables"]) >= 3
    assert len(ws["team_runs"]) >= 1

    # 6) 核验任务接口支持授权行业包任务汇总（不破坏原任务隔离）
    r_t = client.get("/api/tasks?include_my_packs=1", headers=hdrs)
    assert r_t.status_code == 200 and "pack_tasks" in r_t.json()

    # 7) 核验微信桥接渠道目录与数字员工统一渠道标识
    r_cat = client.get("/api/im/connectors/providers", headers=hdrs)
    assert r_cat.status_code == 200
    pids = [p["id"] for p in (r_cat.json().get("providers") or r_cat.json().get("items") or [])]
    assert "weixin_bridge" in pids

    r_bots = client.get("/api/im/bots", headers=hdrs)
    assert r_bots.status_code == 200
    assert all("工作台" in b.get("unified_channels", []) and "Argi IM" in b.get("unified_channels", []) for b in r_bots.json()["items"])
