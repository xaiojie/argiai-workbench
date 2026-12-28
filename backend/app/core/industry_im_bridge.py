"""行业工作区 / 项目关联 IM 群联动与基于数据关系的实时状态报表引擎。

核心定位（2026-12-28 架构定调）：
1. 租户强隔离绑定：每个工作空间×行业包（样例或正式实例）或项目自动绑定唯一 Argi IM 协作群，
   同一群在工作区右侧抽屉与独立 /im/ 端实时共享同一份 im_channels / im_messages 真账；
2. 后台静默执行 + 前台高频交互：耗时任务拆解沉入唯一 tasks 后台主账，机器人在群内监听指令，
   即时返回基于底层数据关系的 Markdown 实时报表、实体追踪卡或互动任务卡；
3. 零幻觉、零积分阻塞：数据查询与实时报表直接关联实时业务库计算，即使当前尚无专属前端页面，
   只要底层数据关系存在即可随时问出真实进度、缺口、异常与待审状态。
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import UTC, datetime
from typing import Any

from app.core.errors import err
from app.core.pack_demo import DEMO_SLUGS, build_initial_demo_state, refresh_demo_state
from app.core.pack_demo_metrics import money, pct
from app.core.rbac import Principal
from app.store.pack_demo_sync import demo_tx, demo_view


def _now_hm() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")


def _context_source_key(tenant_id: str, context_type: str, context_id: str, workspace_id: str = "") -> tuple[str, str]:
    ctype = (context_type or "").strip().lower()
    cid = (context_id or "").strip()
    ws = (workspace_id or "default").strip() or "default"
    if ctype == "project":
        return "ctx_project", f"{tenant_id}:{cid}"
    return f"ctx_{ctype}", f"{tenant_id}:{ws}:{cid}"


def _default_channel_title(ctn: Any, principal: Principal, context_type: str, context_id: str, title: str = "") -> str:
    clean = (title or "").strip()
    if clean:
        return clean[:80]
    if context_type == "pack_demo":
        return "工程管理 · 项目协作群" if context_id == "engineering" else "电商经营 · 业务协作群"
    if context_type == "pack_instance":
        return f"行业工作区 · {context_id} 协作群"
    if context_type == "project":
        proj = ctn.store.get_project(context_id, tenant_id=principal.tenant_id)
        if proj:
            return f"项目群 · {proj['name']}"
    return f"协作群 · {context_id}"


def verify_context_access(ctn: Any, principal: Principal, context_type: str, context_id: str) -> dict[str, Any]:
    """校验租户与对象归属权限，防止跨租户或越权绑定群聊。"""
    if context_type == "pack_demo":
        if context_id not in DEMO_SLUGS:
            raise err("NOT_FOUND", f"不支持的行业样例：{context_id}")
        return {"kind": "pack_demo", "slug": context_id}
    if context_type == "pack_instance":
        with ctn.store.pack_task_tx() as conn:
            row = ctn.store.require_pack_instance(conn, principal, context_id, allow_inactive=True)
        return {"kind": "pack_instance", "instance": row}
    if context_type == "project":
        proj = ctn.store.get_project(context_id, tenant_id=principal.tenant_id)
        if not proj:
            raise err("NOT_FOUND", "项目不存在或当前账号无权访问")
        return {"kind": "project", "project": proj}
    raise err("CONFIG_INVALID", f"未知的协作上下文类型：{context_type}")


def ensure_context_channel(
    ctn: Any,
    principal: Principal,
    *,
    context_type: str,
    context_id: str,
    workspace_id: str = "",
    title: str = "",
) -> dict[str, Any]:
    """查找或创建严格租户隔离的行业/项目关联 Argi IM 协作群，并确保当前成员与协作机器人均在群内。"""
    verify_context_access(ctn, principal, context_type, context_id)
    stype, sid = _context_source_key(principal.tenant_id, context_type, context_id, workspace_id)

    with ctn.store._conn() as conn:
        ex = ctn.store._fetchone(
            conn,
            """SELECT * FROM im_channels
               WHERE tenant_id=? AND source_object_type=? AND source_object_id=? AND status<>'dissolved'
               LIMIT 1""",
            (principal.tenant_id, stype, sid),
        )
    if ex:
        ch = ctn.store._decode_channel(ex)
        if ch:
            member_ids = list(ch.get("member_ids") or [])
            changed = False
            if principal.user_id not in member_ids:
                member_ids.append(principal.user_id)
                changed = True
            if changed:
                ch = ctn.store.update_im_channel(ch["id"], {"member_ids": member_ids}) or ch
            ctn.store.upsert_channel_member(ch["id"], "user", principal.user_id, role="member")
            return ch

    all_bots = ctn.store.list_im_bots(tenant_id=principal.tenant_id, enabled_only=True)
    preferred_handles = ("argi", "analyst", "writer")
    bot_ids = [b["id"] for b in all_bots if b.get("handle") in preferred_handles][:3]
    if not bot_ids:
        bot_ids = [b["id"] for b in all_bots[:2]]

    ch_name = _default_channel_title(ctn, principal, context_type, context_id, title)
    desc = (
        f"与工作区（{context_type}:{context_id}）实时绑定的协作群。"
        "机器人监听群内指令，直接关联底层业务数据生成实时状态报表，并将耗时拆解派发至后台任务队列。"
    )
    ch = ctn.store.create_im_channel(
        tenant_id=principal.tenant_id,
        name=ch_name,
        description=desc,
        kind="group",
        bot_ids=bot_ids,
        member_ids=[principal.user_id],
        created_by=principal.username,
        owner_user_id=principal.user_id,
        source_object_type=stype,
        source_object_id=sid,
    )
    ctn.store.upsert_channel_member(ch["id"], "user", principal.user_id, role="owner")
    for bid in ch.get("bot_ids") or []:
        ctn.store.upsert_channel_member(ch["id"], "bot", bid, role="member", agent_seat="executor")

    welcome = (
        f"已关联当前工作区「{ch_name}」。\n\n"
        "- 直接输入**「生成实时状态报表」**或点击上方快捷按钮，按底层数据关系即时查数出表；\n"
        "- 输入具体编号（如 SKU / 工单号）可查询关联进度与阻断原因；\n"
        "- 输入**「派后台任务：……」**即可将长耗时动作沉入后台队列，结果与审批卡实时回推本群。"
    )
    ctn.store.add_im_message(
        tenant_id=principal.tenant_id,
        channel_id=ch["id"],
        sender_type="bot",
        sender_id=bot_ids[0] if bot_ids else "BOT-argi",
        sender_name="阿吉 · 协作监听助理",
        sender_avatar="#1D4ED8",
        content=welcome,
        meta={"card_type": "context_welcome", "context_type": context_type, "context_id": context_id},
    )
    return ch


def _load_demo_state_readonly(ctn: Any, principal: Principal, slug: str) -> dict[str, Any]:
    raw = ctn.store.get_pack_demo_state(principal.tenant_id, slug)
    if not raw or raw.get("pack_slug") != slug:
        raw = build_initial_demo_state(slug)
    return demo_view(ctn, principal, refresh_demo_state(raw))


def _external_connectors_badge(ctn: Any, tenant_id: str) -> str:
    mcp_cnt = len(ctn.mcp.enabled_servers(tenant_id=tenant_id))
    en_cfg = ctn.store.get_settings(f"erpnext:{tenant_id}") or {}
    en_on = bool(en_cfg.get("enabled") and en_cfg.get("url"))
    parts: list[str] = []
    if mcp_cnt:
        parts.append(f"外部 MCP {mcp_cnt} 个")
    if en_on:
        parts.append("ERPNext 已接入")
    return " · ".join(parts)


def build_context_live_summary(
    ctn: Any,
    principal: Principal,
    context_type: str,
    context_id: str,
    *,
    scope_id: str = "",
) -> dict[str, Any]:
    """返回轻量实时汇总指标（供抽屉头部状态条与徽章展示）。"""
    ext_badge = _external_connectors_badge(ctn, principal.tenant_id)
    ext_suffix = f" · {ext_badge}" if ext_badge else ""
    if context_type == "pack_demo":
        state = _load_demo_state_readonly(ctn, principal, context_id)
        dlvs = list(state.get("deliverables") or [])
        pending = sum(1 for d in dlvs if d.get("status") == "WAITING_APPROVAL")
        if context_id == "engineering":
            wos = list(state.get("work_orders") or [])
            if scope_id:
                wos = [w for w in wos if w.get("project_id") == scope_id]
            blocked = sum(1 for w in wos if w.get("status") in ("材料未齐", "待验收"))
            return {
                "label": f"工程管理 · 实时连库{ext_suffix}",
                "metrics": [
                    {"k": "工单数", "v": str(len(wos))},
                    {"k": "需关注", "v": str(blocked)},
                    {"k": "待审批", "v": str(pending)},
                ],
                "pending_approvals": pending,
                "alerts_count": blocked,
                "quick_prompts": [
                    {"id": "report", "label": "项目进度报表", "mode": "report", "text": "生成当前各工程项目施工进度与验收汇总报表"},
                    {"id": "alerts", "label": "缺料与待验预警", "mode": "alerts", "text": "列出当前缺料阻断与待验收工单清单"},
                    {"id": "task", "label": "派后台催料任务", "mode": "create_task", "text": "派后台任务：梳理当前缺料工单并起草材料员催料与到货核对清单"},
                ],
            }
        skus = list(state.get("skus") or [])
        orders = list(state.get("recent_orders") or [])
        if scope_id:
            orders = [o for o in orders if o.get("channel") == scope_id]
        alert_skus = sum(1 for s in skus if s.get("status") not in (None, "", "healthy", "正常"))
        return {
            "label": f"电商经营 · 实时连库{ext_suffix}",
            "metrics": [
                {"k": "SKU 数", "v": str(len(skus))},
                {"k": "预警品", "v": str(alert_skus)},
                {"k": "待审批", "v": str(pending)},
            ],
            "pending_approvals": pending,
            "alerts_count": alert_skus,
            "quick_prompts": [
                {"id": "report", "label": "经营状态报表", "mode": "report", "text": "生成当前全店商品销量、库存与毛利实时经营报表"},
                {"id": "alerts", "label": "异常与待审汇总", "mode": "alerts", "text": "列出当前销量下滑、库存偏低及待审批事项清单"},
                {"id": "task", "label": "派后台补货复盘", "mode": "create_task", "text": "派后台任务：复盘低库存与高退款 SKU 并整理本周采购与投放调整建议"},
            ],
        }

    if context_type == "pack_instance":
        with ctn.store.pack_task_tx() as conn:
            inst = ctn.store.require_pack_instance(conn, principal, context_id, allow_inactive=True)
        tasks = ctn.store.list_pack_tasks(principal, context_id)
        pending = sum(1 for t in tasks if t.get("status") == "WAITING_APPROVAL")
        reconcile = sum(1 for t in tasks if t.get("status") == "UNKNOWN_EXTERNAL_RESULT")
        return {
            "label": f"{inst['name']} · 正式实例连库{ext_suffix}",
            "metrics": [
                {"k": "任务数", "v": str(len(tasks))},
                {"k": "待审批", "v": str(pending)},
                {"k": "待核对", "v": str(reconcile)},
            ],
            "pending_approvals": pending,
            "alerts_count": reconcile,
            "quick_prompts": [
                {"id": "report", "label": "实例进度报表", "mode": "report", "text": "汇总当前正式实例全部任务状态与交付进展报表"},
                {"id": "alerts", "label": "待审与待核对", "mode": "alerts", "text": "列出当前待审批及待核对外部回执的任务清单"},
                {"id": "task", "label": "派后台复核任务", "mode": "create_task", "text": "派后台任务：核对本空间最近交付记录并输出异常检查清单"},
            ],
        }

    # project
    proj = ctn.store.get_project(context_id, tenant_id=principal.tenant_id) or {"name": context_id}
    tasks = ctn.store.list_tasks(tenant_id=principal.tenant_id, project_id=context_id, limit=100)
    dlvs = ctn.store.list_project_deliverables(context_id, principal.tenant_id, limit=100)
    running = sum(1 for t in tasks if t.get("status") in ("queued", "running", "waiting_approval"))
    return {
        "label": f"{proj.get('name', context_id)} · 项目连库{ext_suffix}",
        "metrics": [
            {"k": "任务数", "v": str(len(tasks))},
            {"k": "推进中", "v": str(running)},
            {"k": "交付物", "v": str(len(dlvs))},
        ],
        "pending_approvals": sum(1 for t in tasks if t.get("status") == "waiting_approval"),
        "alerts_count": running,
        "quick_prompts": [
            {"id": "report", "label": "项目状态报表", "mode": "report", "text": "生成当前项目任务进度、交付版本与待确认事项报表"},
            {"id": "alerts", "label": "阻塞与待办", "mode": "alerts", "text": "列出本项目当前未完成任务与待审批节点"},
            {"id": "task", "label": "派后台执行任务", "mode": "create_task", "text": "派后台任务：梳理本项目当前所有交付物版本并总结下一步推进清单"},
        ],
    }


_ECOM_STATUS_LABEL = {
    "low_stock": "库存偏低",
    "high_refund": "退款偏高",
    "sales_drop": "销量下滑",
    "healthy": "正常",
    "insufficient_data": "数据待核对",
}


def _ecom_status_zh(raw: str | None) -> str:
    return _ECOM_STATUS_LABEL.get(raw or "", raw or "正常")


def _ecommerce_report(state: dict[str, Any], *, scope_id: str = "", focus: str = "report", question: str = "") -> str:
    skus = list(state.get("skus") or [])
    orders = list(state.get("recent_orders") or [])
    if scope_id:
        orders = [o for o in orders if o.get("channel") == scope_id]
    dlvs = list(state.get("deliverables") or [])
    metrics = state.get("metrics") or {}

    # 实体精准点查（用户输入了某个 SKU 编号或商品名关键词）
    q_low = (question or "").casefold()
    matched_sku = next(
        (s for s in skus if s["sku_id"].casefold() in q_low or (s["name"][:8].casefold() in q_low and len(q_low) >= 4)),
        None,
    )
    if matched_sku and focus == "auto":
        sku_orders = [o for o in orders if o.get("sku_id") == matched_sku["sku_id"]]
        sku_dlvs = [d for d in dlvs if d.get("sku_id") == matched_sku["sku_id"]]
        claims = matched_sku.get("fact_card", {}).get("verified_claims") or []
        dos = f"（预计可售 {matched_sku['dos_days']} 天）" if matched_sku.get("dos_days") is not None else ""
        return "\n".join([
            f"### 实体关联追踪 · `{matched_sku['sku_id']}` {matched_sku['name']}",
            f"- **经营状态**：`{_ecom_status_zh(matched_sku.get('status'))}`｜7日销量 **{matched_sku.get('sales_7d_qty') or 0} 件**（较前7日 {matched_sku.get('prior_7d_qty', 0)} 件）｜当前库存 **{matched_sku.get('stock_qty', 0)} 件**{dos}",
            f"- **关联订单**：当前范围共 {len(sku_orders)} 笔；净销售额 {money(matched_sku.get('sales_7d_cny'))}；贡献毛利 {money(matched_sku.get('margin_cny'))}",
            f"- **风险诊断**：{matched_sku.get('alert_reason') or matched_sku.get('alert_title') or '运行平稳'}",
            f"- **关联草稿 / 审批**：共 {len(sku_dlvs)} 份" + (
                "，最新：" + f"「{sku_dlvs[0]['title']}」v{sku_dlvs[0]['revision']}（{sku_dlvs[0]['status']}）" if sku_dlvs else "（暂无，可在群里直接派发诊断或补货任务）"
            ),
            f"- **事实卡合规依据**：{claims[0] if claims else '已挂载合规红线'}",
            f"\n> 数据来源：当前电商工作区实时数据关系（{_now_hm()}）",
        ])

    # 若指定单渠道，基于关联订单动态重算口径
    if scope_id:
        net_val = sum(float(o.get("net_cny") or 0) for o in orders)
        margin_val = sum(float(o.get("margin_cny") or 0) for o in orders)
        refund_val = sum(float(o.get("refund_cny") or 0) for o in orders)
        margin_p = (margin_val / net_val * 100) if net_val > 0 else None
        refund_p = (refund_val / net_val * 100) if net_val > 0 else None
    else:
        net_val = metrics.get("sales_7d_cny")
        margin_val = metrics.get("margin_cny")
        margin_p = metrics.get("margin_pct")
        refund_p = metrics.get("refund_rate_pct")

    lines = [
        f"### 电商经营 · 实时数据关系报表" + (f"（渠道：{scope_id}）" if scope_id else "（全店）"),
        f"- **经营总览**：近 7 日净销售额 **{money(net_val)}**｜贡献毛利 **{money(margin_val)}**（毛利率 {pct(margin_p)}）｜退款率 **{pct(refund_p)}**",
    ]
    rows_sku = [s for s in skus if (focus != "alerts" or s.get("status") not in ("healthy", "正常"))]
    lines.append("")
    lines.append("| SKU | 商品 | 7日销量 | 净销售额 | 当前库存 | 经营状态 |")
    lines.append("| :--- | :--- | ---: | ---: | ---: | :--- |")
    for s in rows_sku:
        lines.append(
            f"| `{s['sku_id']}` | {s['name'][:18]} | {s.get('sales_7d_qty') or 0} 件 | {money(s.get('sales_7d_cny'))} | {s.get('stock_qty', 0)} 件 | **{_ecom_status_zh(s.get('status'))}** |"
        )

    pending_dlvs = [d for d in dlvs if d.get("status") == "WAITING_APPROVAL"]
    lines.append("")
    lines.append(f"**待审批队列（{len(pending_dlvs)} 项）**：")
    if pending_dlvs:
        for d in pending_dlvs[:5]:
            lines.append(f"- `{d['id']}` · **{d['title']}**（v{d['revision']}，待审批）")
    else:
        lines.append("- 当前无积压待审批单据。")
    lines.append(f"\n> 实时连库汇总（{len(skus)} SKU × {len(orders)} 订单 × {len(dlvs)} 业务单据 · {_now_hm()}），无需独立报表页即可随时按维度追问。")
    return "\n".join(lines)


def _engineering_report(state: dict[str, Any], *, scope_id: str = "", focus: str = "report", question: str = "") -> str:
    wos = list(state.get("work_orders") or [])
    if scope_id:
        wos = [w for w in wos if w.get("project_id") == scope_id]
    dlvs = list(state.get("deliverables") or [])

    q_low = (question or "").casefold()
    matched_wo = next(
        (w for w in wos if w["id"].casefold() in q_low or w["name"].casefold() in q_low),
        None,
    )
    if matched_wo and focus == "auto":
        return "\n".join([
            f"### 工单关联追踪 · `{matched_wo['id']}` {matched_wo['name']}",
            f"- **所属项目**：{matched_wo['project_name']}（合同 `{matched_wo['contract']}` · 图纸 `{matched_wo['drawing']}`）",
            f"- **三量实时对比**：计划 **{matched_wo['planned_qty']}{matched_wo['unit']}** ｜ 已报工 **{matched_wo['reported_qty']}{matched_wo['unit']}** ｜ 已验收 **{matched_wo['accepted_qty']}{matched_wo['unit']}**",
            f"- **班组与材料状态**：{matched_wo['team']} ｜ {matched_wo['material']} ｜ 当前状态：**{matched_wo['status']}**",
            f"- **当前过程建议**：{matched_wo.get('alert_reason', '按节点持续推进')}",
            f"\n> 数据来源：工程管理实时工单与图纸关系（{_now_hm()}）",
        ])

    # 按项目维度自动聚合（即使无单独项目汇总报表页，通过工单×项目关系实时算表）
    by_proj: dict[str, dict[str, Any]] = {}
    for w in wos:
        pid = w["project_id"]
        g = by_proj.setdefault(pid, {
            "name": w["project_name"], "contract": w["contract"], "count": 0,
            "budget": 0, "blocked": 0, "accepted": 0, "pending_accept": 0,
        })
        g["count"] += 1
        g["budget"] += int(w.get("budget_cny") or 0)
        if w["status"] == "材料未齐":
            g["blocked"] += 1
        if w["status"] == "待验收":
            g["pending_accept"] += 1
        if w["status"] == "已验收":
            g["accepted"] += 1

    lines = [
        f"### 工程管理 · 实时过程进度报表" + (f"（项目：{scope_id}）" if scope_id else "（全部项目）"),
        "",
        "| 项目 | 合同编号 | 工单总数 | 已验收 | 待验收 | 缺料阻断 | 关联预算 |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for g in by_proj.values():
        lines.append(
            f"| {g['name']} | `{g['contract']}` | {g['count']} | {g['accepted']} | {g['pending_accept']} | **{g['blocked']}** | ¥{g['budget']:,} |"
        )

    show_wos = [w for w in wos if (focus != "alerts" or w["status"] in ("材料未齐", "待验收"))]
    lines.append("")
    lines.append("| 工单 | 项目 / 施工段 | 班组 | 计划 / 报工 / 验收 | 材料条件 | 状态 |")
    lines.append("| :--- | :--- | :--- | :--- | :--- | :--- |")
    for w in show_wos:
        u = w["unit"]
        lines.append(
            f"| `{w['id']}` | {w['project_name']} · {w['name']} | {w['team']} | {w['planned_qty']}/{w['reported_qty']}/{w['accepted_qty']} {u} | {w['material']} | **{w['status']}** |"
        )

    pending_dlvs = [d for d in dlvs if d.get("status") == "WAITING_APPROVAL"]
    lines.append("")
    lines.append(f"**待审批文稿队列（{len(pending_dlvs)} 项）**：")
    if pending_dlvs:
        for d in pending_dlvs[:5]:
            lines.append(f"- `{d['id']}` · **{d['title']}**（v{d['revision']}，待审批）")
    else:
        lines.append("- 当前无积压待审单据。")
    lines.append(f"\n> 实时连库汇总（{len(by_proj)} 项目 × {len(wos)} 工单 × {len(dlvs)} 审批单 · {_now_hm()}），报工量与验收量严格分离。")
    return "\n".join(lines)


def _instance_report(ctn: Any, principal: Principal, instance_id: str, *, focus: str = "report") -> str:
    with ctn.store.pack_task_tx() as conn:
        inst = ctn.store.require_pack_instance(conn, principal, instance_id, allow_inactive=True)
    tasks = ctn.store.list_pack_tasks(principal, instance_id)
    counts: dict[str, int] = defaultdict(int)
    for t in tasks:
        counts[t.get("status") or "UNKNOWN"] += 1
    filtered = [
        t for t in tasks
        if focus != "alerts" or t.get("status") in ("WAITING_APPROVAL", "UNKNOWN_EXTERNAL_RESULT", "REJECTED", "FAILED")
    ]
    lines = [
        f"### 正式行业实例 · 实时任务与交付报表（{inst['name']}）",
        f"- **实例配置**：市场 `{inst['market']}`｜币种 `{inst['currency']}`｜版本 `v{inst['version']}`｜状态 `{inst['status']}`",
        f"- **任务汇总**：总计 **{len(tasks)}** 项｜待审批 **{counts['WAITING_APPROVAL']}**｜待核对回执 **{counts['UNKNOWN_EXTERNAL_RESULT']}**｜已完成 **{counts['SUCCEEDED']}**",
        "",
        "| 任务编号 | 流程 | 状态 | 更新时间 |",
        "| :--- | :--- | :--- | :--- |",
    ]
    for t in filtered[:12]:
        lines.append(f"| `{t['id']}` | {t.get('title') or t.get('workflow_id')} | **{t['status']}** | {(t.get('updated_at') or '')[:16]} |")
    if not filtered:
        lines.append("| — | 当前筛选范围内无异常或待处理任务 | 正常 | — |")
    lines.append(f"\n> 实时连库汇总（正式实例 `{instance_id}` · {_now_hm()}）")
    return "\n".join(lines)


def _project_report(ctn: Any, principal: Principal, project_id: str, *, focus: str = "report") -> str:
    proj = ctn.store.get_project(project_id, tenant_id=principal.tenant_id)
    if not proj:
        raise err("NOT_FOUND", "项目不存在")
    sessions = ctn.store.list_sessions(tenant_id=principal.tenant_id, project_id=project_id, limit=100)
    tasks = ctn.store.list_tasks(tenant_id=principal.tenant_id, project_id=project_id, limit=100)
    dlvs = ctn.store.list_project_deliverables(project_id, principal.tenant_id, limit=100)
    done = sum(1 for t in tasks if t.get("status") in ("completed", "succeeded", "done"))
    active = [t for t in tasks if t.get("status") not in ("completed", "succeeded", "done", "cancelled")]
    show_tasks = active if focus == "alerts" else tasks
    lines = [
        f"### 项目实时进度报表 · {proj['name']}",
        f"- **核心指标**：对话 **{len(sessions)}** 条｜后台任务 **{len(tasks)}** 项（已完成 {done} / 推进中 {len(active)}）｜交付物版本 **{len(dlvs)}** 份",
        "",
        "| 任务 | 状态 | 更新时间 |",
        "| :--- | :--- | :--- |",
    ]
    for t in show_tasks[:10]:
        lines.append(f"| {t.get('title') or t['id']} | **{t.get('status')}** | {(t.get('updated_at') or '')[:16]} |")
    if not show_tasks:
        lines.append("| 当前无进行中后台任务 | 空闲 | — |")
    if dlvs:
        lines.append("")
        lines.append("**最新交付物版本**：")
        for d in dlvs[:5]:
            lines.append(f"- `{d['title']}` · **v{d.get('version', 1)}**（{(d.get('created_at') or '')[:16]}）")
    lines.append(f"\n> 项目实时数据汇总（`{project_id}` · {_now_hm()}）")
    return "\n".join(lines)


def build_live_relation_report(
    ctn: Any,
    principal: Principal,
    context_type: str,
    context_id: str,
    *,
    scope_id: str = "",
    focus: str = "report",
    question: str = "",
) -> str:
    if context_type == "pack_demo":
        state = _load_demo_state_readonly(ctn, principal, context_id)
        if context_id == "engineering":
            return _engineering_report(state, scope_id=scope_id, focus=focus, question=question)
        return _ecommerce_report(state, scope_id=scope_id, focus=focus, question=question)
    if context_type == "pack_instance":
        return _instance_report(ctn, principal, context_id, focus=focus)
    return _project_report(ctn, principal, context_id, focus=focus)


def dispatch_context_bot_response(
    ctn: Any,
    principal: Principal,
    *,
    channel: dict[str, Any],
    user_msg: dict[str, Any],
    context_type: str,
    context_id: str,
    scope_id: str = "",
    action_mode: str = "auto",
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """机器人监听项目/行业群消息：按意图自动出实时报表、派发后台任务卡或联动实体查询。"""
    text = (user_msg.get("content") or "").strip()
    bot_ids = list(channel.get("bot_ids") or [])
    bot = ctn.store.get_im_bot(bot_ids[0]) if bot_ids else None
    bot_id = bot["id"] if bot else "BOT-argi"
    bot_name = (bot["name"] if bot else "阿吉") + " · 协作监听"
    bot_color = (bot.get("avatar_color") if bot else None) or "#1D4ED8"

    want_task = action_mode == "create_task" or bool(
        re.search(r"(?:派|建|创建|提交|安排).{0,4}(?:后台)?任务|交办给后台|后台执行|后台帮我", text)
    )
    want_alerts = action_mode == "alerts" or bool(
        re.search(r"预警|异常|缺料|阻断|待审|待办|风险|积压|退货|退款|库存偏低|滞销", text)
    )
    want_report = action_mode == "report" or want_alerts or bool(
        re.search(r"报表|进度|状态|数据|汇总|看板|销量|毛利|工单|验收|多少|统计|明细|清单|查一下|看看|SKU-|WO-|GC-", text, re.I)
    )

    if want_task:
        if not principal.has_perm("task.write"):
            reply = ctn.store.add_im_message(
                tenant_id=principal.tenant_id,
                channel_id=channel["id"],
                sender_type="bot",
                sender_id=bot_id,
                sender_name=bot_name,
                sender_avatar=bot_color,
                content="当前账号为只读权限，无法直接向后台派发执行任务；你仍可随时查询实时状态报表。",
                reply_to_msg_id=user_msg["id"],
                meta={"card_type": "context_notice", "context_type": context_type, "context_id": context_id},
            )
            return reply, None

        clean_title = re.sub(r"^(?:@\S+\s*)?(?:派后台任务|创建后台任务|派任务|建任务|后台执行)[:：\s]*", "", text).strip()
        task_title = (clean_title or text)[:72]
        task_prompt = (
            f"【来源：项目关联群「{channel['name']}」｜上下文：{context_type}:{context_id}"
            + (f"｜范围：{scope_id}" if scope_id else "")
            + f"】\n\n用户指令：{text}\n\n请基于当前工作区数据完成拆解与起草，关键决策与外发操作需保留人工审批确认。"
        )
        task = ctn.store.create_task(
            title=task_title,
            description=task_prompt,
            tenant_id=principal.tenant_id,
            owner_id=principal.user_id,
            project_id=context_id if context_type == "project" else "",
        )
        card_meta = {
            "card_type": "task_card",
            "task_id": task["id"],
            "task_title": task["title"],
            "stage": "assigned",
            "status": task.get("status") or "queued",
            "source_msg_id": user_msg["id"],
            "context_type": context_type,
            "context_id": context_id,
        }
        bot_msg = ctn.store.add_im_message(
            tenant_id=principal.tenant_id,
            channel_id=channel["id"],
            sender_type="bot",
            sender_id=bot_id,
            sender_name=bot_name,
            sender_avatar=bot_color,
            content=(
                f"已将任务沉入后台队列：`{task['id']}` · **{task['title']}**\n"
                "后台自动推进中，涉及高危动作或阶段成果时会直接推回本群由你确认。"
            ),
            task_id=task["id"],
            reply_to_msg_id=user_msg["id"],
            meta=card_meta,
        )
        return bot_msg, task

    if want_report:
        focus = "alerts" if (action_mode == "alerts" or (want_alerts and action_mode == "auto" and "报表" not in text)) else (
            "auto" if action_mode == "auto" else "report"
        )
        report_md = build_live_relation_report(
            ctn, principal, context_type, context_id, scope_id=scope_id, focus=focus, question=text,
        )
        bot_msg = ctn.store.add_im_message(
            tenant_id=principal.tenant_id,
            channel_id=channel["id"],
            sender_type="bot",
            sender_id=bot_id,
            sender_name=bot_name,
            sender_avatar=bot_color,
            content=report_md,
            reply_to_msg_id=user_msg["id"],
            meta={
                "card_type": "live_report",
                "context_type": context_type,
                "context_id": context_id,
                "scope_id": scope_id,
                "generated_at": _now_hm(),
            },
        )
        return bot_msg, None

    # 常规协作对话：给出当前关联工作区的实时脉搏 + 清晰引导
    live = build_context_live_summary(ctn, principal, context_type, context_id, scope_id=scope_id)
    metrics_str = " · ".join(f"{m['k']} {m['v']}" for m in live["metrics"])
    bot_msg = ctn.store.add_im_message(
        tenant_id=principal.tenant_id,
        channel_id=channel["id"],
        sender_type="bot",
        sender_id=bot_id,
        sender_name=bot_name,
        sender_avatar=bot_color,
        content=(
            f"已记录到「{channel['name']}」协作上下文（当前实时状态：{metrics_str}）。\n"
            "如需即时拉取关联数据报表，请直接回复**「看报表」**或输入具体编号（如 `SKU-AM-X1` / `WO-A02`）；"
            "如需后台拆解执行，回复**「派后台任务：具体目标」**即可自动入队。"
        ),
        reply_to_msg_id=user_msg["id"],
        meta={"card_type": "context_ack", "context_type": context_type, "context_id": context_id},
    )
    return bot_msg, None


def sync_pending_demo_approvals_to_channel(
    ctn: Any,
    principal: Principal,
    *,
    slug: str,
    channel_id: str,
) -> dict[str, Any]:
    """将当前行业样例中尚未推送到本群的待审批单据，走同一事务同步推入当前项目群，方便在右侧抽屉直接批单。"""
    from app.store.pack_demo_sync import can_edit

    pushed: list[str] = []
    with demo_tx(ctn.store, principal.tenant_id, slug) as sync:
        for d in sync.state.get("deliverables") or []:
            if d.get("status") != "WAITING_APPROVAL" or not can_edit(principal, d):
                continue
            if d.get("im_channel_id") == channel_id and d.get("im_message_id"):
                continue
            sync.push(d, channel_id, principal.user_id, principal.username)
            pushed.append(d["id"])
    return {"pushed": pushed, "count": len(pushed)}
