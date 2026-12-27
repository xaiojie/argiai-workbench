"""Argi IM 演示组织与全真协作场景幂等初始化器（Batch 1 · #4）。

为指定租户一键预置：
1. 4 位明确标识「（示例）」且均可独立登录的真人测试账号（张伟·项目负责人 / 李娜·运营 / 王磊·技术 / 陈静·财务）；
2. 3 位岗位数字员工（@xiaoji 小吉助理 / @marketer 营销专家 / @fin_analyst 经营分析师）；
3. 1 个多真人+多数字员工协作主群（AI 硬件出海 Q1 增长攻坚群），预置真实感对话历史、群文件卡片、
   四阶段交办任务卡（真实关联 tasks 表）与跨境电商行业包审批卡；
4. 当前登录账号与核心同事（张伟 / 李娜）及数字员工的 1v1 预置私聊记录，方便双浏览器账号即时互测。
"""
from __future__ import annotations

from typing import Any

from app.core.pack_demo import build_initial_demo_state
from app.core.security import hash_password

DEMO_ORG_PASSWORD = "ArgiDemo@2026!"

DEMO_PEOPLE: list[dict[str, str]] = [
    {
        "username": "demo_pm",
        "display_name": "张伟（示例）",
        "department": "产品与项目管理部",
        "job_title": "项目负责人",
        "role_title": "项目负责人（演示账号）",
        "avatar_color": "#2563EB",
        "role_id": "member",
    },
    {
        "username": "demo_ops",
        "display_name": "李娜（示例）",
        "department": "海外增长运营部",
        "job_title": "跨境电商运营",
        "role_title": "跨境运营（演示账号）",
        "avatar_color": "#EC4899",
        "role_id": "member",
    },
    {
        "username": "demo_dev",
        "display_name": "王磊（示例）",
        "department": "AI 产研中心",
        "job_title": "全栈工程师",
        "role_title": "技术研发（演示账号）",
        "avatar_color": "#0EA5E9",
        "role_id": "member",
    },
    {
        "username": "demo_fin",
        "display_name": "陈静（示例）",
        "department": "经营财经部",
        "job_title": "财务分析师",
        "role_title": "财务分析（演示账号）",
        "avatar_color": "#10B981",
        "role_id": "member",
    },
]

DEMO_BOTS: list[dict[str, Any]] = [
    {
        "handle": "xiaoji",
        "name": "小吉（示例助理）",
        "avatar_color": "#7C3AED",
        "role_title": "项目协调与任务分发数字员工",
        "system_prompt": (
            "你是 ArgiAI 团队的常驻数字员工「小吉」，擅长项目排期拆解、需求澄清、多数字员工协同分工与进度汇总。"
            "回答简明直接，优先给出结构化清单和下一步动作。"
        ),
        "skills": ["项目拆解", "会议纪要", "跨部门协调", "任务追踪"],
    },
    {
        "handle": "marketer",
        "name": "营销专家（示例）",
        "avatar_color": "#EC4899",
        "role_title": "跨境增长与短视频策划数字员工",
        "system_prompt": (
            "你是资深 AI 硬件跨境营销数字员工「营销专家」，精通北美/欧洲独立站、TikTok Shop 与 YouTube Shorts 内容增长。"
            "严禁编造未经证实的产品参数，输出方案时兼顾点击钩子、转化路径与毛利底线。"
        ),
        "skills": ["卖点提炼", "短视频分镜", "TikTok/Shorts 增长", "竞品反击"],
    },
    {
        "handle": "fin_analyst",
        "name": "经营分析师（示例）",
        "avatar_color": "#0EA5E9",
        "role_title": "电商毛利与库存预警数字员工",
        "system_prompt": (
            "你是跨境电商经营财务数字员工「经营分析师」，按确定性口径核算销售净额、退货率、贡献毛利与库存可售天数。"
            "遇到高风险指标会直接标出预警级别和停投/补货建议。"
        ),
        "skills": ["毛利核算", "退货率归因", "库存安全线预警", "经营晨报"],
    },
]


def _ensure_demo_user(ctn, tenant_id: str, spec: dict[str, str], suffix: str = "") -> dict[str, Any]:
    uname = f"{spec['username']}{suffix}"
    existing = ctn.store.get_user_by_username(uname)
    if existing:
        if not existing.get("department") or not existing.get("job_title"):
            ctn.store.update_user(
                existing["id"],
                {
                    "department": spec["department"],
                    "job_title": spec["job_title"],
                    "role_title": spec["role_title"],
                },
            )
            existing = ctn.store.get_user(existing["id"]) or existing
        return existing

    return ctn.store.create_user(
        username=uname,
        tenant_id=tenant_id,
        role_id=spec["role_id"],
        password_hash=hash_password(DEMO_ORG_PASSWORD),
        display_name=spec["display_name"],
        role_title=spec["role_title"],
        avatar_color=spec["avatar_color"],
        department=spec["department"],
        job_title=spec["job_title"],
        real_name_status="verified",
        status="active",
        bio=f"{spec['department']} · {spec['job_title']}（Argi IM 演示组织成员）",
    )


def _ensure_demo_bot(ctn, tenant_id: str, actor_user_id: str, spec: dict[str, Any]) -> dict[str, Any]:
    existing = ctn.store.get_im_bot(spec["handle"], tenant_id=tenant_id)
    if existing and existing.get("tenant_id") == tenant_id:
        return existing
    return ctn.store.create_im_bot(
        tenant_id=tenant_id,
        handle=spec["handle"],
        name=spec["name"],
        avatar_color=spec["avatar_color"],
        role_title=spec["role_title"],
        system_prompt=spec["system_prompt"],
        skills=spec["skills"],
        enabled=True,
        owner_user_id=actor_user_id,
        scope="tenant",
        visibility="tenant",
        allow_friend_request=True,
        status="active",
    )


def list_demo_accounts_for_tenant(ctn, tenant_id: str) -> list[dict[str, str]]:
    users = ctn.store.list_users(tenant_id=tenant_id, status="active")
    demo_prefixes = tuple(p["username"] for p in DEMO_PEOPLE)
    out: list[dict[str, str]] = []
    for u in users:
        uname = str(u.get("username") or "")
        if any(uname == p or uname.startswith(f"{p}_") for p in demo_prefixes):
            out.append(
                {
                    "id": u["id"],
                    "username": uname,
                    "display_name": u.get("display_name") or uname,
                    "department": u.get("department") or "",
                    "job_title": u.get("job_title") or u.get("role_title") or "",
                    "argi_id": u.get("argi_id") or "",
                    "password": DEMO_ORG_PASSWORD,
                }
            )
    return out


def seed_im_demo_organization(
    ctn,
    tenant_id: str,
    actor_user_id: str,
    actor_username: str = "owner",
    *,
    reset: bool = False,
) -> dict[str, Any]:
    """为当前租户幂等初始化 Argi IM 演示组织、群聊、私聊、任务卡与行业包审批卡。"""
    actor_user = ctn.store.get_user(actor_user_id) or ctn.store.get_user_by_username(actor_username)
    if not actor_user:
        actor_user = {"id": actor_user_id, "username": actor_username, "display_name": actor_username}

    suffix = ""
    probe = ctn.store.get_user_by_username("demo_pm")
    if probe and probe.get("tenant_id") != tenant_id:
        short = tenant_id.replace("TNT-", "")[:4].lower()
        suffix = f"_{short}"

    users: list[dict[str, Any]] = []
    for spec in DEMO_PEOPLE:
        users.append(_ensure_demo_user(ctn, tenant_id, spec, suffix=suffix))
    user_by_role = {DEMO_PEOPLE[i]["username"]: users[i] for i in range(len(users))}

    bots: list[dict[str, Any]] = []
    for bspec in DEMO_BOTS:
        bots.append(_ensure_demo_bot(ctn, tenant_id, actor_user["id"], bspec))
    bot_by_handle = {b["handle"]: b for b in bots}

    demo_state = ctn.store.get_pack_demo_state(tenant_id, "ai-hardware")
    if not demo_state:
        demo_state = build_initial_demo_state()
        ctn.store.save_pack_demo_state(tenant_id, "ai-hardware", demo_state)
    first_dlv = (demo_state.get("deliverables") or [None])[0]

    demo_file_rel = "demo_q1_overseas_brief.md"
    try:
        fs = ctn.files_for_tenant(tenant_id)
        if not fs.exists(demo_file_rel):
            fs.write_text(
                demo_file_rel,
                "# AI 硬件出海 Q1 增长攻坚简报（演示样例）\n\n"
                "- **重点商品**：ArgiMow X1 无边界 RTK 智能割草机（近 7 日环比 -34.2%）\n"
                "- **高毛利耗材**：钛合金替换刀片 6 片装（美东仓仅剩 6 天可售，需暂停投流）\n"
                "- **核心行动**：上线「主机+1年刀片订阅」组合包 + 发布 3 支实拍竖屏短视频。\n",
            )
    except Exception:
        pass

    group_name = "AI 硬件出海 Q1 增长攻坚群（演示）"
    all_channels = ctn.store.list_im_channels(tenant_id=tenant_id)
    demo_group = next(
        (c for c in all_channels if c.get("name") == group_name or c.get("source_object_id") == "demo-q1-growth"),
        None,
    )
    member_user_ids = list({actor_user["id"], *[u["id"] for u in users]})
    bot_ids = [b["id"] for b in bots]

    if demo_group and reset:
        with ctn.store._lock, ctn.store._conn() as conn:
            cur = ctn.store._exec(conn, "DELETE FROM im_messages WHERE channel_id=?", (demo_group["id"],))
            if ctn.store.dialect == "mysql":
                cur.close()

    if not demo_group:
        demo_group = ctn.store.create_im_channel(
            tenant_id=tenant_id,
            name=group_name,
            description="跨部门真人成员 + 岗位数字员工协同演示群（含任务交办、群文件、行业包审批卡）",
            kind="group",
            bot_ids=bot_ids,
            member_ids=member_user_ids,
            created_by=actor_user["username"],
            owner_user_id=actor_user["id"],
            source_object_type="project",
            source_object_id="demo-q1-growth",
            announcement=(
                "【演示说明】本群含 4 位可独立登录的示例同事账号与 3 位岗位数字员工；"
                "可 @xiaoji / @marketer / @fin_analyst 协同，或直接点击下方行业包审批卡体验审批闭环。"
            ),
            pinned=True,
        )
    for uid in member_user_ids:
        ctn.store.upsert_channel_member(
            demo_group["id"],
            "user",
            uid,
            role="owner" if uid == actor_user["id"] else "member",
        )
    for bid in bot_ids:
        ctn.store.upsert_channel_member(demo_group["id"], "bot", bid, role="member", agent_seat="executor")

    existing_msgs = ctn.store.list_im_messages(demo_group["id"], limit=20)
    if len(existing_msgs) == 0:
        pm = user_by_role["demo_pm"]
        ops = user_by_role["demo_ops"]
        dev = user_by_role["demo_dev"]
        fin = user_by_role["demo_fin"]
        b_fin = bot_by_handle["fin_analyst"]
        b_mkt = bot_by_handle["marketer"]
        b_xj = bot_by_handle["xiaoji"]

        ctn.store.add_im_message(
            tenant_id=tenant_id,
            channel_id=demo_group["id"],
            sender_type="user",
            sender_id=pm["id"],
            sender_name=pm["display_name"],
            sender_avatar=pm.get("avatar_color") or "#2563EB",
            content="大家早！刚看北美站本周数据，ArgiMow X1 主机销量掉得有点明显，@fin_analyst 先帮我们拉一下核心原因和各渠道毛利现状。",
            mentions=["fin_analyst"],
        )
        ctn.store.add_im_message(
            tenant_id=tenant_id,
            channel_id=demo_group["id"],
            sender_type="bot",
            sender_id=b_fin["id"],
            sender_name=b_fin["name"],
            sender_avatar=b_fin.get("avatar_color") or "#0EA5E9",
            content=(
                "已核对近 7 日全渠道体验样例经营数据：\n"
                "1. **主力主机 `SKU-AM-X1`**：近 7 日 112 台（¥198,240），**环比下跌 -34.2%**，主因 TikTok US 曝光下滑 48% + 竞品降价 $150，独立站加购率降至 2.6%。\n"
                "2. **高毛利耗材 `SKU-AM-BLADE6`**：复购暴涨 +22.8%，但**美东仓仅剩 6 天可售**，建议立刻暂停站外投流排期。\n"
                "3. **综合毛利**：当前贡献毛利率 34.0%，建议通过「主机 + 刀片订阅捆绑」反击，避免直接裸降价。"
            ),
            meta={"bot_handle": b_fin["handle"]},
        )
        ctn.store.add_im_message(
            tenant_id=tenant_id,
            channel_id=demo_group["id"],
            sender_type="user",
            sender_id=ops["id"],
            sender_name=ops["display_name"],
            sender_avatar=ops.get("avatar_color") or "#EC4899",
            content="我这边把 Q1 攻坚简报和最新实拍素材清单放群文件了，@marketer 基于 X1 事实卡先出 3 条不踩合规红线的竖屏短视频脚本方向。",
            mentions=["marketer"],
        )
        ctn.store.add_im_message(
            tenant_id=tenant_id,
            channel_id=demo_group["id"],
            sender_type="user",
            sender_id=ops["id"],
            sender_name=ops["display_name"],
            sender_avatar=ops.get("avatar_color") or "#EC4899",
            msg_type="file_ref",
            content=f"📎 共享工作区文件：{demo_file_rel}",
            meta={"file_path": demo_file_rel, "file_name": "Q1出海攻坚简报（样例）.md", "size": 512},
        )
        ctn.store.add_im_message(
            tenant_id=tenant_id,
            channel_id=demo_group["id"],
            sender_type="bot",
            sender_id=b_mkt["id"],
            sender_name=b_mkt["name"],
            sender_avatar=b_mkt.get("avatar_color") or "#EC4899",
            content=(
                "已结合 `SKU-AM-X1` 事实卡（RTK ±2cm / 45° 爬坡 / IPX6 防水，规避禁词红线）规划 3 组差异化脚本：\n"
                "- **脚本 A（TikTok 痛点对比）**：暴晒埋线 vs 手机 8 分钟无线建图，主打「主机+1年刀片订阅立省 $120」；\n"
                "- **脚本 B（YouTube Shorts 硬核实测）**：树荫 RTK 精度实测 + 3 分钟换刀片特写；\n"
                "- **脚本 C（老客复购）**：90 天刀片磨损草尖对比，撬动高毛利耗材订阅。"
            ),
            meta={"bot_handle": b_mkt["handle"]},
        )
        ctn.store.add_im_message(
            tenant_id=tenant_id,
            channel_id=demo_group["id"],
            sender_type="user",
            sender_id=dev["id"],
            sender_name=dev["display_name"],
            sender_avatar=dev.get("avatar_color") or "#0EA5E9",
            content="独立站捆绑套餐 SKU 映射和 UTM 7 天归因字段我这边已联调好，审批通过随时可切上线。",
        )
        ctn.store.add_im_message(
            tenant_id=tenant_id,
            channel_id=demo_group["id"],
            sender_type="user",
            sender_id=fin["id"],
            sender_name=fin["display_name"],
            sender_avatar=fin.get("avatar_color") or "#10B981",
            content="财务核算确认：捆绑赠送 1 年刀片 + 停机坪 5 折方案综合成本仅 $38，毛利率可稳守 33% 以上，比直接降价 $150 划算太多！",
        )

        # 示范项目先建好，方便任务和交付物直接归属项目
        existing_projects = ctn.store.list_projects(tenant_id)
        demo_project = next((p for p in existing_projects if "Q1" in p["name"] or "出海" in p["name"]), None)
        if not demo_project:
            demo_project = ctn.store.create_project(
                tenant_id,
                actor_user["username"],
                {
                    "name": "AI 硬件出海 Q1 增长项目（示例）",
                    "description": "归拢 ArgiMow X1 主机止跌反击、短视频素材生产、耗材库存预警与全渠道毛利复盘的统一项目工作区。",
                    "color": "#7C3AED",
                    "member_ids": [actor_user["username"], *[u["username"] for u in users]],
                    "bot_ids": bot_ids,
                },
            )

        demo_task = ctn.store.create_task(
            title="【示例任务】ArgiMow X1 北美 Q1 营销反击与 3 版短视频交付包",
            description="整合经营分析、3 组短视频分镜脚本与财务毛利核验，生成可交付 Q1 攻坚方案。",
            runner="direct",
            model=ctn.active_model_name(tenant_id=tenant_id),
            tenant_id=tenant_id,
            owner_id=actor_user["username"],
            project_id=demo_project["id"] if demo_project else "",
        )
        ctn.store.update_task(demo_task["id"], {"status": "done"})
        ctn.store.add_im_message(
            tenant_id=tenant_id,
            channel_id=demo_group["id"],
            sender_type="bot",
            sender_id=b_xj["id"],
            sender_name=b_xj["name"],
            sender_avatar=b_xj.get("avatar_color") or "#7C3AED",
            msg_type="task_card",
            task_id=demo_task["id"],
            content=f"已由 @xiaoji 将本群讨论转为正式任务「{demo_task['title']}」，当前状态：已交付",
            meta={
                "bot_handle": b_xj["handle"],
                "task_id": demo_task["id"],
                "title": demo_task["title"],
                "status": "done",
                "stage": 4,
                "assignee_bot_handle": "xiaoji",
                "assignee_name": b_xj["name"],
            },
        )

        if first_dlv:
            approval_msg = ctn.store.add_im_message(
                tenant_id=tenant_id,
                channel_id=demo_group["id"],
                sender_type="bot",
                sender_id=b_xj["id"],
                sender_name="行业包审批官",
                sender_avatar="#10B981",
                msg_type="pack_approval",
                content=(
                    f"📋 **行业包待审批交付物**：{first_dlv['title']}\n"
                    f"- 关联商品：{first_dlv.get('sku_name') or first_dlv.get('sku_id')}\n"
                    f"- 版本哈希：`v{first_dlv['revision']} · {first_dlv['payload_hash'][:12]}...`\n"
                    f"- 请负责人在下方卡片直接点击「批准交付」或「驳回修改」，结果将实时同步回跨境电商行业包。"
                ),
                meta={
                    "bot_handle": "xiaoji",
                    "pack_slug": "ai-hardware",
                    "deliverable_id": first_dlv["id"],
                    "title": first_dlv["title"],
                    "sku_id": first_dlv.get("sku_id", ""),
                    "revision": first_dlv["revision"],
                    "payload_hash": first_dlv["payload_hash"],
                    "status": first_dlv["status"],
                    "is_demo_sample": True,
                },
            )
            first_dlv["im_channel_id"] = demo_group["id"]
            first_dlv["im_message_id"] = approval_msg["id"]
            ctn.store.save_pack_demo_state(tenant_id, "ai-hardware", demo_state)
            if demo_project and not ctn.store.list_project_deliverables(demo_project["id"], tenant_id):
                ctn.store.create_project_deliverable(
                    demo_project["id"],
                    tenant_id,
                    {
                        "task_id": demo_task["id"],
                        "title": first_dlv["title"],
                        "kind": "pack_output",
                        "content": first_dlv["content"],
                        "created_by": actor_user["username"],
                    },
                )

    dm_pairs = [
        (
            "user",
            user_by_role["demo_pm"],
            "老板您好，我刚在《AI 硬件出海 Q1 增长攻坚群》拉齐了运营、研发和财务，X1 主机的营销反击方案也推到群里等您拍板啦。您可以用 demo_pm 账号在另一个浏览器登录直接和我实时互发测试！",
        ),
        (
            "user",
            user_by_role["demo_ops"],
            "您好！美东仓刀片耗材库存只剩 6 天了，我在跨境电商行业包里点了一下「每日经营晨报」就能直接生成停投建议，非常顺手。",
        ),
        (
            "bot",
            bot_by_handle["marketer"],
            "你好！我是你的专属跨境增长数字员工「营销专家」，随时告诉我 SKU 卖点或竞品痛点，我可以立刻帮你输出 3 版带钩子 A/B 的短视频分镜脚本。",
        ),
    ]
    dm_channel_ids: list[str] = []
    for target_type, target_obj, greeting in dm_pairs:
        if target_type == "user" and target_obj["id"] == actor_user["id"]:
            continue
        ch = ctn.store.find_or_create_dm_channel(
            tenant_id=tenant_id,
            user_a=actor_user,
            target_type=target_type,
            target_obj=target_obj,
        )
        dm_channel_ids.append(ch["id"])
        msgs = ctn.store.list_im_messages(ch["id"], limit=5)
        if not msgs:
            ctn.store.add_im_message(
                tenant_id=tenant_id,
                channel_id=ch["id"],
                sender_type=target_type,
                sender_id=target_obj["id"],
                sender_name=target_obj["display_name"] if target_type == "user" else target_obj["name"],
                sender_avatar=target_obj.get("avatar_color") or "#7C3AED",
                content=greeting,
                meta={"bot_handle": target_obj.get("handle", "")} if target_type == "bot" else {},
            )

    existing_projects = ctn.store.list_projects(tenant_id)
    demo_project = next((p for p in existing_projects if "Q1" in p["name"] or "出海" in p["name"]), None)
    if not demo_project:
        demo_project = ctn.store.create_project(
            tenant_id,
            actor_user["username"],
            {
                "name": "AI 硬件出海 Q1 增长项目（示例）",
                "description": "归拢 ArgiMow X1 主机止跌反击、短视频素材生产、耗材库存预警与全渠道毛利复盘的统一项目工作区。",
                "color": "#7C3AED",
                "member_ids": [actor_user["username"], *[u["username"] for u in users]],
                "bot_ids": bot_ids,
            },
        )

    return {
        "ok": True,
        "tenant_id": tenant_id,
        "demo_password": DEMO_ORG_PASSWORD,
        "accounts": list_demo_accounts_for_tenant(ctn, tenant_id),
        "bots": [{"id": b["id"], "handle": b["handle"], "name": b["name"]} for b in bots],
        "group_channel_id": demo_group["id"],
        "group_name": demo_group["name"],
        "dm_channel_ids": dm_channel_ids,
        "demo_project_id": demo_project["id"] if demo_project else "",
    }
