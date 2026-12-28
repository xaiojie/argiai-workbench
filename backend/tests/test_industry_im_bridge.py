"""P0-2 行业工作区 / 项目关联 IM 群联动与基于数据关系的实时报表端到端测试。"""
from __future__ import annotations

from fastapi.testclient import TestClient


def _login(client: TestClient, account: str, password: str) -> dict[str, str]:
    r = client.post("/api/auth/login", json={"account": account, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_industry_im_context_group_reports_tasks_and_tenant_isolation(client: TestClient, auth_headers: dict[str, str]):
    headers = auth_headers

    # 1. 电商样例自动绑定唯一协作群 + 返回实时指标汇总
    r1 = client.post(
        "/api/im/context/ensure-group",
        headers=headers,
        json={"context_type": "pack_demo", "context_id": "ai-hardware", "workspace_id": "default"},
    )
    assert r1.status_code == 200, r1.text
    body1 = r1.json()
    ch_ecom = body1["channel"]
    assert ch_ecom["id"].startswith("CH-")
    assert any(m["k"] == "SKU 数" and m["v"] == "4" for m in body1["live_summary"]["metrics"])

    # 幂等绑定同一群，不重复建群
    r1_dup = client.post(
        "/api/im/context/ensure-group",
        headers=headers,
        json={"context_type": "pack_demo", "context_id": "ai-hardware", "workspace_id": "default"},
    )
    assert r1_dup.status_code == 200
    assert r1_dup.json()["channel"]["id"] == ch_ecom["id"]

    # 2. 在电商项目群内实时查询关联经营报表（真实计算 ¥26,507 与 4 SKU）
    r_rep = client.post(
        "/api/im/context/dispatch",
        headers=headers,
        json={
            "channel_id": ch_ecom["id"],
            "context_type": "pack_demo",
            "context_id": "ai-hardware",
            "content": "生成当前全店实时经营状态报表",
            "action_mode": "report",
        },
    )
    assert r_rep.status_code == 200, r_rep.text
    bot_msg = r_rep.json()["bot_message"]
    assert bot_msg is not None
    assert "SKU-AM-X1" in bot_msg["content"]
    assert "¥26,507" in bot_msg["content"]
    assert bot_msg["meta"]["card_type"] == "live_report"

    # 3. 工程样例：自动按项目聚合实时过程进度报表 & 派发后台任务卡
    r_eng = client.post(
        "/api/im/context/ensure-group",
        headers=headers,
        json={"context_type": "pack_demo", "context_id": "engineering", "workspace_id": "default"},
    )
    assert r_eng.status_code == 200, r_eng.text
    ch_eng = r_eng.json()["channel"]
    assert ch_eng["id"] != ch_ecom["id"]

    r_eng_rep = client.post(
        "/api/im/context/dispatch",
        headers=headers,
        json={
            "channel_id": ch_eng["id"],
            "context_type": "pack_demo",
            "context_id": "engineering",
            "content": "看看云谷产业园和星河研发中心进度与缺料报表",
            "action_mode": "report",
        },
    )
    assert r_eng_rep.status_code == 200, r_eng_rep.text
    eng_md = r_eng_rep.json()["bot_message"]["content"]
    assert "云谷产业园" in eng_md and "WO-A02" in eng_md and "材料未齐" in eng_md

    r_task = client.post(
        "/api/im/context/dispatch",
        headers=headers,
        json={
            "channel_id": ch_eng["id"],
            "context_type": "pack_demo",
            "context_id": "engineering",
            "content": "派后台任务：跟进 B 区桥架缺少连接件并起草材料员催料单",
            "action_mode": "create_task",
        },
    )
    assert r_task.status_code == 200, r_task.text
    created_task = r_task.json()["created_task"]
    assert created_task is not None and created_task["id"].startswith("T-")
    assert r_task.json()["bot_message"]["meta"]["card_type"] == "task_card"

    # 4. 同步待审批单据到项目群，并在群内直接批准（同步更新左侧样例状态）
    # 先读取一次 demo 初始化默认待审批稿件
    r_demo = client.get("/api/packs/demo/ai-hardware", headers=headers)
    assert r_demo.status_code == 200, r_demo.text

    r_sync = client.post(
        "/api/im/context/sync-approvals",
        headers=headers,
        json={"channel_id": ch_ecom["id"], "pack_slug": "ai-hardware"},
    )
    assert r_sync.status_code == 200, r_sync.text
    assert r_sync.json()["count"] >= 1
    approval_card = next(
        m for m in r_sync.json()["messages"] if m.get("msg_type") == "pack_approval"
    )
    r_dec = client.post(
        "/api/im/pack-approval/decide",
        headers=headers,
        json={
            "pack_slug": "ai-hardware",
            "deliverable_id": approval_card["meta"]["deliverable_id"],
            "decision": "approve",
            "payload_hash": approval_card["meta"]["payload_hash"],
            "channel_id": ch_ecom["id"],
            "message_id": approval_card["id"],
            "note": "项目群抽屉批准测试",
        },
    )
    assert r_dec.status_code == 200, r_dec.text
    assert r_dec.json()["deliverable"]["status"] == "APPROVED"

    # 5. 普通项目协作群 + 实时项目报表
    r_proj = client.post(
        "/api/projects",
        headers=headers,
        json={"name": "Q4 智能硬件发布项目", "description": "打通电商与内容交付"},
    )
    assert r_proj.status_code == 200, r_proj.text
    proj_id = r_proj.json()["project"]["id"]

    r_pgrp = client.post(
        "/api/im/context/ensure-group",
        headers=headers,
        json={"context_type": "project", "context_id": proj_id},
    )
    assert r_pgrp.status_code == 200, r_pgrp.text
    ch_proj = r_pgrp.json()["channel"]

    r_prep = client.post(
        "/api/im/context/dispatch",
        headers=headers,
        json={
            "channel_id": ch_proj["id"],
            "context_type": "project",
            "context_id": proj_id,
            "content": "生成项目进度报表",
            "action_mode": "report",
        },
    )
    assert r_prep.status_code == 200, r_prep.text
    assert "Q4 智能硬件发布项目" in r_prep.json()["bot_message"]["content"]

    # 6. 跨租户严格隔离：另一个租户的成员绝不可绑定到默认租户的行业群或访问其项目
    r_t2 = client.post("/api/admin/tenants", headers=headers, json={"name": "外部测试租户", "slug": "ext-tenant"})
    assert r_t2.status_code == 200, r_t2.text
    t2_id = r_t2.json()["tenant"]["id"]

    r_u2 = client.post(
        "/api/admin/users",
        headers=headers,
        json={
            "username": "ext_member",
            "password": "ExtPass@2026!",
            "tenant_id": t2_id,
            "role_id": "tenant_admin",
            "display_name": "外部成员",
        },
    )
    assert r_u2.status_code == 200, r_u2.text
    ext_headers = _login(client, "ext_member", "ExtPass@2026!")

    r_ext_ecom = client.post(
        "/api/im/context/ensure-group",
        headers=ext_headers,
        json={"context_type": "pack_demo", "context_id": "ai-hardware", "workspace_id": "default"},
    )
    assert r_ext_ecom.status_code == 200, r_ext_ecom.text
    assert r_ext_ecom.json()["channel"]["id"] != ch_ecom["id"]

    r_ext_proj = client.post(
        "/api/im/context/ensure-group",
        headers=ext_headers,
        json={"context_type": "project", "context_id": proj_id},
    )
    assert r_ext_proj.status_code == 404
