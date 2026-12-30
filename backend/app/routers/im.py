"""二期核心接口：IM 多机器人群聊 @ 协作、群消息一键转正式任务、Cron 定时推送与统一消息中心互通。"""
from __future__ import annotations

import asyncio
import json
import re
import threading
import time
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, PlainTextResponse, StreamingResponse
from pydantic import BaseModel, Field

from app.core.billing import assert_sufficient_credits, settle_simple_chat_call
from app.core.container import Container
from app.core.errors import err
from app.core.im_moderation import assert_user_can_speak_im, moderate_im_content
from app.core.im_connectors import (
    DEFAULT_ALLOWED_PROVIDERS,
    PROVIDER_BY_ID,
    PROVIDER_CATALOG,
    merge_connector_config,
    parse_inbound_webhook,
    register_telegram_webhook,
    send_connector_message,
    serialize_connector,
)
from app.core.rbac import Principal
from app.core.runtime import RunRequest
from app.core.scheduler import validate_cron
from app.routers.deps import get_client_ip, get_container, get_principal, require_feature, require_perm, resolve_admin_scope_tenant
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/im", tags=["二期 · Argi IM 数字员工协作与定时推送"])
notifications_router = APIRouter(prefix="/api/notifications", tags=["二期 · 统一消息中心"])

_MENTION_RE = re.compile(r"@([a-zA-Z0-9_-]{2,32})")
_PLAN_BOT_QUOTA = {"free": 2, "starter": 2, "pro": 5, "enterprise": 20}


class BotBody(BaseModel):
    handle: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=1, max_length=64)
    avatar_color: str = "#7C3AED"
    role_title: str = "数字员工"
    model_key: str = ""
    system_prompt: str = ""
    skills: list[str] = Field(default_factory=list)
    enabled: bool = True
    scope: str = "personal"  # personal | tenant
    visibility: str = "tenant"  # private | tenant | public
    allow_friend_request: bool = False
    stranger_daily_free_turns: int = 5
    kb_space_ids: list[str] = Field(default_factory=list)
    capabilities: dict[str, Any] = Field(default_factory=dict)


class UpdateBotBody(BaseModel):
    handle: str | None = None
    name: str | None = None
    avatar_color: str | None = None
    role_title: str | None = None
    model_key: str | None = None
    system_prompt: str | None = None
    skills: list[str] | None = None
    enabled: bool | None = None
    scope: str | None = None
    visibility: str | None = None
    allow_friend_request: bool | None = None
    stranger_daily_free_turns: int | None = None
    kb_space_ids: list[str] | None = None
    capabilities: dict[str, Any] | None = None
    status: str | None = None


class ChannelBody(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = ""
    kind: str = "group"
    bot_ids: list[str] = Field(default_factory=list)
    member_ids: list[str] = Field(default_factory=list)
    announcement: str = ""
    external_notice: dict[str, Any] = Field(default_factory=dict)
    pinned: bool = False


class SendImMessageBody(BaseModel):
    content: str = Field(..., min_length=1, max_length=8000)
    invoke_bots: bool = True
    reply_to_msg_id: str = ""
    msg_type: str = "text"
    meta: dict[str, Any] = Field(default_factory=dict)
    file_refs: list[str] = Field(default_factory=list)


class PromoteImTaskBody(BaseModel):
    title: str | None = None
    description: str | None = None
    assignee_bot_handle: str = "argi"
    run_immediately: bool = False


class ScheduledJobBody(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    cron_expr: str = Field(..., min_length=5, max_length=64)
    prompt: str = Field(..., min_length=1, max_length=4000)
    target_channel_id: str = ""
    target_connector_id: str = ""
    target_bot_handle: str = "argi"
    webhook_url: str = ""
    enabled: bool = True


class UpdateScheduledJobBody(BaseModel):
    name: str | None = None
    cron_expr: str | None = None
    prompt: str | None = None
    target_channel_id: str | None = None
    target_connector_id: str | None = None
    target_bot_handle: str | None = None
    webhook_url: str | None = None
    enabled: bool | None = None


class ConnectorBody(BaseModel):
    provider: str = Field(..., min_length=2, max_length=32)
    mode: str = "webhook"
    scope: str = "personal"
    name: str = Field(..., min_length=1, max_length=120)
    description: str = ""
    config: dict[str, Any] = Field(default_factory=dict)
    bot_handle: str = "argi"
    model_key: str = ""
    kb_scope: str = "all"
    sync_to_session: bool = True
    enabled: bool = True


class UpdateConnectorBody(BaseModel):
    mode: str | None = None
    name: str | None = None
    description: str | None = None
    config: dict[str, Any] | None = None
    bot_handle: str | None = None
    model_key: str | None = None
    kb_scope: str | None = None
    sync_to_session: bool | None = None
    enabled: bool | None = None


class ConnectorTestBody(BaseModel):
    title: str = "ArgiAI 外部 IM 渠道连通测试"
    text: str = "你好！这是一条来自 ArgiAI 工作台的渠道连通性测试消息。收到即表示出站推送配置正常。"
    target_chat_id: str = ""


class ConnectorSimulateBody(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    sender: str = "联调测试成员"
    send_outbound: bool = False


class ConnectorPolicyBody(BaseModel):
    allow_personal_connectors: bool = True
    allowed_providers: list[str] = Field(default_factory=lambda: list(DEFAULT_ALLOWED_PROVIDERS))


class BroadcastNotificationBody(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    body: str = ""
    kind: str = "announcement"
    link: str = ""
    tenant_id: str | None = None


# -------------------- 1. 数字员工管理（支持个人 5 段式自助创建 + 套餐配额与每日防刷限频） --------------------
def _resolve_user_bot_quota(ctn: Container, tenant_id: str) -> dict[str, int]:
    tenant = ctn.store.get_tenant(tenant_id) or {}
    tier = str(tenant.get("plan_tier") or tenant.get("plan") or "enterprise").strip().lower()
    raw_max = tenant.get("max_bots_per_user")
    max_per_user = int(raw_max) if (raw_max is not None and int(raw_max) > 0) else _PLAN_BOT_QUOTA.get(tier, 5)
    daily_user = int(tenant.get("daily_bot_create_limit") or 3)
    return {
        "max_bots_per_user": max_per_user,
        "daily_user_limit": daily_user,
        "daily_tenant_limit": 20,
    }


@router.get("/bots")
def list_bots(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    is_admin = principal.can_access_admin()
    tid = resolve_admin_scope_tenant(request, principal, tenant_id) if is_admin else principal.tenant_id
    items = ctn.store.list_im_bots(
        tenant_id=tid,
        viewer_user_id=principal.user_id,
        include_all_personal=bool(is_admin and tenant_id is not None),
    )
    # 标注同一数字员工在工作台 / Argi IM / 外部微信·企微·飞书等渠道的统一绑定关系
    connectors = ctn.store.list_im_connectors(tenant_id=tid)
    for b in items:
        h = str(b.get("handle") or "").lower()
        bound = [
            {
                "id": c["id"],
                "provider": c["provider"],
                "name": c["name"],
                "mode": c.get("mode") or "webhook",
                "enabled": bool(c.get("enabled")),
            }
            for c in connectors
            if str(c.get("bot_handle") or "").lower() == h
        ]
        b["bound_connectors"] = bound
        b["unified_channels"] = ["工作台", "Argi IM", *[PROVIDER_BY_ID.get(c["provider"], {}).get("short", c["provider"]) for c in bound if c["enabled"]]]
    q_info = _resolve_user_bot_quota(ctn, principal.tenant_id)
    owned_cnt = ctn.store.count_user_personal_bots(principal.user_id)
    today_cnt = ctn.store.count_bots_created_today(tenant_id=principal.tenant_id, owner_user_id=principal.user_id)
    return {
        "items": items,
        "total": len(items),
        "quota": {
            **q_info,
            "owned_personal_count": owned_cnt,
            "created_today_count": today_cnt,
        },
    }


@router.post("/bots")
def create_bot(
    body: BotBody,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    is_admin = principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage")
    req_scope = (body.scope or ("tenant" if is_admin else "personal")).strip().lower()
    if req_scope not in ("personal", "tenant"):
        req_scope = "personal"

    if req_scope == "tenant" and not is_admin:
        raise err("AUTH_FORBIDDEN", "仅管理员可创建企业级共享数字员工，普通成员请选择创建个人数字员工")
    if req_scope == "personal" and not principal.has_any_perm("session.write", "capability.manage", "tenant.settings"):
        raise err("AUTH_FORBIDDEN", "只读角色无法创建数字员工")

    # R-05 & R-06: 实名/防刷限频/套餐配额校验（普通成员强制校验；超管在管理台建租户级数字员工不受个人限额阻塞）
    if req_scope == "personal" or not is_admin:
        assert_user_can_speak_im(ctn, principal, None)
        q_info = _resolve_user_bot_quota(ctn, principal.tenant_id)
        owned_cnt = ctn.store.count_user_personal_bots(principal.user_id)
        if owned_cnt >= q_info["max_bots_per_user"]:
            raise err(
                "QUOTA_EXCEEDED",
                f"个人数字员工数量已达当前套餐上限（{owned_cnt}/{q_info['max_bots_per_user']}），请停用/删除闲置数字员工或升级套餐",
            )
        today_user = ctn.store.count_bots_created_today(tenant_id=principal.tenant_id, owner_user_id=principal.user_id)
        if today_user >= q_info["daily_user_limit"]:
            raise err("RATE_LIMITED", f"今日创建数字员工已达上限（{q_info['daily_user_limit']} 个/日），请明日再试")
        today_tenant = ctn.store.count_bots_created_today(tenant_id=principal.tenant_id)
        if today_tenant >= q_info["daily_tenant_limit"]:
            raise err("RATE_LIMITED", f"当前企业今日数字员工创建已达防刷上限（{q_info['daily_tenant_limit']} 个/日）")

    vis = (body.visibility or ("tenant" if req_scope == "tenant" else "private")).strip().lower()
    if vis not in ("private", "tenant", "public"):
        vis = "private"

    bot = ctn.store.create_im_bot(
        tenant_id=principal.tenant_id,
        handle=body.handle,
        name=body.name,
        avatar_color=body.avatar_color,
        role_title=body.role_title or "数字员工",
        model_key=body.model_key,
        system_prompt=body.system_prompt,
        skills=body.skills,
        enabled=body.enabled,
        owner_user_id=principal.user_id if req_scope == "personal" else "",
        scope=req_scope,
        visibility=vis,
        allow_friend_request=bool(body.allow_friend_request),
        stranger_daily_free_turns=max(0, int(body.stranger_daily_free_turns)),
        kb_space_ids=body.kb_space_ids,
        capabilities=body.capabilities,
    )
    ctn.record_audit(
        principal,
        action="im.bot.create",
        target_type="im_bot",
        target_id=bot["id"],
        summary=f"创建{req_scope}数字员工 @{bot['handle']}（{bot['name']}）",
        ip=get_client_ip(request),
    )
    return {"item": bot}


@router.patch("/bots/{bid}")
def update_bot(
    bid: str,
    body: UpdateBotBody,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_im_bot(bid)
    if not existing:
        raise err("NOT_FOUND", "数字员工不存在")
    is_admin = principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage")
    is_owner = existing.get("owner_user_id") == principal.user_id
    if not principal.is_super_admin:
        if existing["tenant_id"] != principal.tenant_id:
            raise err("AUTH_FORBIDDEN", "无权跨租户修改数字员工")
        if not (is_owner or is_admin):
            raise err("AUTH_FORBIDDEN", "仅数字员工归属人或管理员可修改配置")
    bot = ctn.store.update_im_bot(bid, {k: v for k, v in body.model_dump().items() if v is not None})
    ctn.record_audit(principal, action="im.bot.update", target_type="im_bot", target_id=bid, summary=f"更新数字员工 @{bot['handle']}", ip=get_client_ip(request))
    return {"item": bot}


@router.delete("/bots/{bid}")
def delete_bot(
    bid: str,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_im_bot(bid)
    if not existing:
        raise err("NOT_FOUND", "数字员工不存在")
    is_admin = principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage")
    is_owner = existing.get("owner_user_id") == principal.user_id
    if not principal.is_super_admin:
        if existing["tenant_id"] != principal.tenant_id:
            raise err("AUTH_FORBIDDEN", "无权删除其他租户数字员工")
        if not (is_owner or is_admin):
            raise err("AUTH_FORBIDDEN", "仅数字员工归属人或管理员可删除")
    ok = ctn.store.delete_im_bot(bid)
    if not ok:
        raise err("CONFIG_INVALID", "内置系统数字员工不可删除，或目标不存在")
    ctn.record_audit(principal, action="im.bot.delete", target_type="im_bot", target_id=bid, summary=f"删除数字员工 {bid}", ip=get_client_ip(request))
    return {"id": bid, "deleted": True}


# -------------------- 2. 群聊与私聊频道管理 --------------------
def _assert_channel_access(ctn: Container, principal: Principal, ch: dict[str, Any]) -> None:
    """校验会话访问边界：私聊（dm/bot_dm）严格限定仅本人参与可见，不泄露他人未授权私聊。"""
    kind = ch.get("kind") or "group"
    if kind in ("dm", "bot_dm"):
        if ctn.store.is_channel_member(ch["id"], principal.user_id, principal.username):
            return
        raise err("AUTH_FORBIDDEN", "无权查看他人的私聊会话")
    if principal.is_super_admin:
        return
    if ch["tenant_id"] == principal.tenant_id:
        return
    if ctn.store.is_channel_member(ch["id"], principal.user_id, principal.username):
        return
    raise err("AUTH_FORBIDDEN", "无权访问其他租户群聊")


def _enrich_channel_for_user(ctn: Container, ch: dict[str, Any], user_id: str) -> dict[str, Any]:
    out = dict(ch)
    mem = ctn.store.get_channel_member(ch["id"], "user", user_id)
    out["unread_count"] = ctn.store.unread_count_for_channel(ch["id"], user_id)
    out["muted"] = bool((mem or {}).get("muted"))
    members = ctn.store.list_channel_members(ch["id"])
    out["member_count"] = len(members)
    # 若为 1v1 真人私聊，展示对端昵称与 Argi ID
    if ch.get("kind") == "dm":
        other = next((m for m in members if m["member_type"] == "user" and m["member_id"] != user_id), None)
        if other:
            u = ctn.store.get_user(other["member_id"])
            if u:
                out["peer_user"] = {
                    "id": u["id"],
                    "argi_id": u.get("argi_id") or "",
                    "display_name": u["display_name"],
                    "avatar_color": u.get("avatar_color") or "#7C3AED",
                    "avatar_url": u.get("avatar_url") or "",
                    "same_tenant": u["tenant_id"] == ch["tenant_id"],
                }
                out["display_name"] = u["display_name"]
    elif ch.get("kind") == "bot_dm":
        bm = next((m for m in members if m["member_type"] == "bot"), None)
        if bm:
            b = ctn.store.get_im_bot(bm["member_id"])
            if b:
                out["peer_bot"] = {
                    "id": b["id"],
                    "handle": b["handle"],
                    "name": b["name"],
                    "role_title": b.get("role_title") or "数字员工",
                    "avatar_color": b.get("avatar_color") or "#7C3AED",
                }
                out["display_name"] = b["name"]
    return out


@router.get("/channels")
def list_channels(
    request: Request,
    tenant_id: str | None = None,
    admin_view: bool = False,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    # 管理后台视角只看群聊，不越权暴露用户私聊
    if admin_view and principal.can_access_admin():
        tid = resolve_admin_scope_tenant(request, principal, tenant_id)
        items = [c for c in ctn.store.list_im_channels(tenant_id=tid) if c.get("kind") == "group"]
        return {"items": items, "total": len(items)}

    tid = principal.tenant_id
    items = ctn.store.list_visible_im_channels(tenant_id=tid, user_id=principal.user_id, username=principal.username)
    if not items and tid:
        created = ctn.store.create_im_channel(
            tenant_id=tid,
            name="全员数字员工协作群",
            description="支持 @argi / @analyst / @coder / @writer 多数字员工并行协作与一键转为工作",
            created_by=principal.username,
            owner_user_id=principal.user_id,
            pinned=True,
        )
        ctn.store.upsert_channel_member(created["id"], "user", principal.user_id, role="owner")
        for bid in created.get("bot_ids") or []:
            ctn.store.upsert_channel_member(created["id"], "bot", bid, role="member", agent_seat="executor")
        items = [created]
    enriched = [_enrich_channel_for_user(ctn, c, principal.user_id) for c in items]
    return {"items": enriched, "total": len(enriched)}


@router.post("/channels")
def create_channel(
    body: ChannelBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("session.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "只读角色无法新建群聊频道")
    assert_user_can_speak_im(ctn, principal, None)
    member_ids = list(dict.fromkeys([principal.user_id, *[str(m).strip() for m in body.member_ids if str(m).strip()]]))
    bot_ids = [str(b).strip() for b in body.bot_ids if str(b).strip()]
    ch = ctn.store.create_im_channel(
        tenant_id=principal.tenant_id,
        name=body.name,
        description=body.description,
        kind=body.kind,
        bot_ids=bot_ids if bot_ids else None,
        member_ids=member_ids,
        created_by=principal.username,
        owner_user_id=principal.user_id,
        announcement=body.announcement,
        external_notice=body.external_notice,
        pinned=body.pinned,
    )
    ctn.store.upsert_channel_member(ch["id"], "user", principal.user_id, role="owner")
    for mid in member_ids:
        if mid != principal.user_id:
            u = ctn.store.get_user(mid)
            if u:
                ctn.store.upsert_channel_member(ch["id"], "user", u["id"], role="member")
    for bid in ch.get("bot_ids") or []:
        ctn.store.upsert_channel_member(ch["id"], "bot", bid, role="member", agent_seat="executor")
    return {"item": _enrich_channel_for_user(ctn, ch, principal.user_id)}


@router.delete("/channels/{cid}")
def delete_channel(
    cid: str,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "群聊频道不存在")
    if not principal.is_super_admin and ch["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权删除其他租户群聊")
    is_owner = ch.get("owner_user_id") == principal.user_id or ch.get("created_by") == principal.username
    if not is_owner and not principal.has_any_perm("session.delete", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "当前角色无权删除群聊")
    ctn.store.delete_im_channel(cid)
    ctn.record_audit(principal, action="im.channel.delete", target_type="im_channel", target_id=cid, summary=f"删除群聊频道 {ch['name']}", ip=get_client_ip(request))
    return {"id": cid, "deleted": True}


# -------------------- 3. 群聊/单聊消息、合规审核、招呼拦截与四阶段任务卡 --------------------
def enrich_task_card_message(ctn: Container, msg: dict[str, Any]) -> dict[str, Any]:
    """实时同步任务主账状态到消息流中的四阶段任务卡（已交办 → 执行中 → 待你确认 → 已交付）。"""
    tid = str(msg.get("task_id") or "").strip()
    if not tid:
        return msg
    task = ctn.store.get_task(tid)
    if not task:
        return msg
    t_status = str(task.get("status") or "pending")
    pending_confs = ctn.store.list_confirmations(status="PENDING", tenant_id=task["tenant_id"], limit=50)
    task_conf = next((c for c in pending_confs if c.get("task_id") == tid), None)
    if task_conf or t_status == "waiting_approval":
        stage = "waiting_approval"
        stage_label = "待你确认"
    elif t_status == "running":
        stage = "running"
        stage_label = "执行中"
    elif t_status == "done":
        stage = "delivered"
        stage_label = "已交付"
    elif t_status in ("failed", "cancelled"):
        stage = t_status
        stage_label = "执行异常" if t_status == "failed" else "已取消"
    else:
        stage = "assigned"
        stage_label = "已交办"
    out = dict(msg)
    out["task_card"] = {
        "task_id": task["id"],
        "title": task["title"],
        "status": t_status,
        "stage": stage,
        "stage_label": stage_label,
        "confirmation_id": task_conf["id"] if task_conf else "",
        "confirmation_title": task_conf["title"] if task_conf else "",
        "updated_at": task.get("updated_at") or "",
    }
    return out


@router.get("/channels/{cid}/messages")
def list_channel_messages(
    cid: str,
    limit: int = 120,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    msgs = ctn.store.list_im_messages(cid, limit=limit)
    by_id = {m["id"]: m for m in msgs}
    enriched_msgs = []
    for m in msgs:
        em = enrich_task_card_message(ctn, m)
        if em.get("reply_to_msg_id") and em["reply_to_msg_id"] in by_id:
            ref = by_id[em["reply_to_msg_id"]]
            em["reply_preview"] = {
                "id": ref["id"],
                "sender_name": ref["sender_name"],
                "content": ref["content"][:120],
            }
        enriched_msgs.append(em)
    bots = ctn.store.list_im_bots(tenant_id=ch["tenant_id"], enabled_only=True, viewer_user_id=principal.user_id)
    if (ch.get("kind") or "group") == "group":
        # 公共群聊的快捷 @ 列表不暴露个人私密数字员工（仅展示企业/公开及显式拉入本群的数字员工）
        ch_bot_ids = set(ch.get("bot_ids") or [])
        bots = [
            b for b in bots
            if not (b.get("scope") == "personal" and b.get("visibility") == "private" and b["id"] not in ch_bot_ids)
        ]

    # 若为跨租户未加好友单聊，返回招呼剩余次数提示
    greeting_info = _inspect_dm_greeting_state(ctn, principal, ch)
    return {
        "channel": _enrich_channel_for_user(ctn, ch, principal.user_id),
        "items": enriched_msgs,
        "bots": bots,
        "total": len(enriched_msgs),
        "greeting": greeting_info,
    }


def _inspect_dm_greeting_state(ctn: Container, principal: Principal, ch: dict[str, Any]) -> dict[str, Any] | None:
    """检查 1v1 真人单聊是否受 R-03 未加好友 3 条招呼消息限制。"""
    if ch.get("kind") != "dm":
        return None
    members = ctn.store.list_channel_members(ch["id"])
    other_mem = next((m for m in members if m["member_type"] == "user" and m["member_id"] != principal.user_id), None)
    if not other_mem:
        return None
    peer = ctn.store.get_user(other_mem["member_id"])
    if not peer:
        return None
    if peer["tenant_id"] == principal.tenant_id:
        return {"restricted": False, "same_tenant": True, "status": "colleague", "remaining": None}
    frd = ctn.store.get_friendship("user", principal.user_id, "user", peer["id"])
    if frd and frd["status"] == "accepted":
        return {"restricted": False, "same_tenant": False, "status": "accepted", "friendship_id": frd["id"], "remaining": None}
    if frd and frd["status"] == "blocked":
        return {"restricted": True, "same_tenant": False, "status": "blocked", "friendship_id": frd["id"], "remaining": 0}
    used = int((frd or {}).get("greeting_count") or 0)
    return {
        "restricted": True,
        "same_tenant": False,
        "status": (frd or {}).get("status") or "stranger",
        "friendship_id": (frd or {}).get("id") or "",
        "peer_user_id": peer["id"],
        "used": used,
        "limit": 3,
        "remaining": max(0, 3 - used),
    }


def _enforce_dm_greeting_before_send(ctn: Container, principal: Principal, ch: dict[str, Any]) -> None:
    """R-03: 跨企未加好友单聊，第 4 条招呼消息强制拦截，引导申请加好友。"""
    state = _inspect_dm_greeting_state(ctn, principal, ch)
    if not state or not state.get("restricted"):
        return
    if state.get("status") == "blocked":
        raise err("AUTH_FORBIDDEN", "对方已将你拉黑或拒绝接收消息")
    fid = state.get("friendship_id") or ""
    peer_uid = state.get("peer_user_id") or ""
    if not fid and peer_uid:
        created = ctn.store.create_or_update_friendship(
            requester_type="user",
            requester_id=principal.user_id,
            target_type="user",
            target_id=peer_uid,
            initiator_user_id=principal.user_id,
            approver_user_id=peer_uid,
            status="pending",
            note="招呼会话自动发起",
            greeting_count=0,
        )
        fid = created["id"]
    used = int(state.get("used") or 0)
    if used >= 3:
        raise err(
            "GREETING_LIMIT_REACHED",
            "对方尚未通过好友申请，未加好友最多发送 3 条招呼消息，请等待对方同意后再继续对话",
            detail={"limit": 3, "used": used, "friendship_id": fid},
        )
    if fid:
        ctn.store.increment_greeting_count(fid)


def _resolve_target_bots_for_channel(
    ctn: Container,
    *,
    ch: dict[str, Any],
    principal: Principal,
    raw_mentions: list[str],
    invoke_bots: bool,
) -> list[dict[str, Any]]:
    if not invoke_bots:
        return []
    # bot_dm：与数字员工 1v1 私聊，无需每次手动输入 @handle 自动唤醒该数字员工
    if ch.get("kind") == "bot_dm":
        members = ctn.store.list_channel_members(ch["id"])
        bm = next((m for m in members if m["member_type"] == "bot"), None)
        bid = bm["member_id"] if bm else ((ch.get("bot_ids") or [""])[0])
        bot = ctn.store.get_im_bot(bid) if bid else None
        return [bot] if (bot and bot.get("enabled") and bot.get("status") == "active") else []

    all_bots = ctn.store.list_im_bots(tenant_id=ch["tenant_id"], enabled_only=True, viewer_user_id=principal.user_id)
    by_handle = {b["handle"].lower(): b for b in all_bots}
    if "all" in raw_mentions:
        return all_bots[:4]
    return [by_handle[h] for h in raw_mentions if h in by_handle][:4]


def _check_stranger_bot_quota(ctn: Container, principal: Principal, bot: dict[str, Any]) -> str | None:
    """R-04: 非归属人且跨租户（或公开数字员工陌生人）按原子计数器校验每日免费轮次。超额返回引导文案。"""
    owner_uid = str(bot.get("owner_user_id") or "").strip()
    if not owner_uid or owner_uid == principal.user_id or bot.get("is_system"):
        return None
    if bot.get("tenant_id") == principal.tenant_id and bot.get("visibility") != "public":
        return None
    # 已通过双确认建立好友/授权关系则不限陌生轮次
    frd = ctn.store.get_friendship("user", principal.user_id, "bot", bot["id"])
    if frd and frd.get("status") == "accepted":
        return None
    limit = int(bot.get("stranger_daily_free_turns") if bot.get("stranger_daily_free_turns") is not None else 5)
    allowed, used, lim = ctn.store.consume_stranger_turn(principal.user_id, bot["id"], limit)
    if not allowed:
        return (
            f"💡 今日与公开数字员工「{bot['name']}」的免费体验轮次已用完（{used}/{lim} 轮）。\n"
            f"请申请添加该数字员工为好友（需主人授权确认）或联系管理员升级套餐后继续深度协作。"
        )
    return None


def _collect_im_file_refs(
    file_refs: list[str] | None,
    meta: dict[str, Any] | None,
    history: list[dict[str, Any]],
) -> list[str]:
    found: list[str] = []
    for p in file_refs or []:
        if p and str(p).strip() and str(p).strip() not in found:
            found.append(str(p).strip())
    if isinstance(meta, dict):
        if meta.get("file_path") and str(meta["file_path"]).strip() not in found:
            found.append(str(meta["file_path"]).strip())
        for p in meta.get("file_refs") or []:
            if p and str(p).strip() not in found:
                found.append(str(p).strip())
    # 也自动带上最近 3 条中刚发送的文件附件，方便用户先传文件再接着发一句“帮我总结上面的表格”
    if not found:
        for m in reversed(history[-4:]):
            if m.get("recalled"):
                continue
            mm = m.get("meta") if isinstance(m.get("meta"), dict) else {}
            if mm.get("file_path") and str(mm["file_path"]).strip() not in found:
                found.append(str(mm["file_path"]).strip())
            for p in mm.get("file_refs") or []:
                if p and str(p).strip() not in found:
                    found.append(str(p).strip())
            if len(found) >= 3:
                break
    return found[:5]


def _build_bot_prompt_messages(
    ctn: Container,
    *,
    tenant_id: str,
    bot: dict[str, Any],
    channel: dict[str, Any],
    history: list[dict[str, Any]],
    user_prompt: str,
    username: str = "owner",
    file_refs: list[str] | None = None,
    meta: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    from app.core.file_parser import build_multimodal_user_content, extract_file_for_ai, format_files_prompt_block

    # 按数字员工显式授权知识库范围召回（未显式指定时默认按发言人三层知识库召回）
    kb_ctx = ""
    if ctn.is_feature_enabled(tenant_id, "knowledge_base"):
        try:
            rag_block, _ = ctn.rag.build_prompt_context(
                user_prompt,
                tenant_id=tenant_id,
                username=username,
                scope="all",
                top_k=3,
                max_total_chars=3600,
            )
            if rag_block:
                kb_ctx = f"\n\n{rag_block}"
        except Exception:
            kb_ctx = ""

    # 统一记忆中枢按相关性召回（个人 + 团队 + 本数字员工岗位记忆）
    mem_ctx = ""
    if ctn.is_feature_enabled(tenant_id, "memory") and ctn.memory:
        try:
            mem_block, _ = ctn.memory.retrieve_for_prompt(
                user_prompt,
                tenant_id=tenant_id,
                owner_id=username,
                bot_id=str(bot.get("id") or ""),
                limit=6,
            )
            if mem_block:
                mem_ctx = f"\n\n{mem_block}"
        except Exception:
            mem_ctx = ""

    # 解析消息附带或刚上传的文件/图片（支持 PDF/Word/Excel/PPT/文本/图片视觉）
    effective_refs = _collect_im_file_refs(file_refs, meta, history)
    parsed_files = []
    file_ctx = ""
    if effective_refs:
        try:
            fs = ctn.files_for_tenant(tenant_id)
            parsed_files = [extract_file_for_ai(fs, rel, max_chars=9000, include_image_data=True) for rel in effective_refs]
            block = format_files_prompt_block(parsed_files, header="【本次会话上传/附带的文件内容】")
            if block:
                file_ctx = f"\n\n{block}"
        except Exception:
            file_ctx = ""

    caps = bot.get("capabilities") if isinstance(bot.get("capabilities"), dict) else {}
    forbidden = str(caps.get("forbidden_rules") or "").strip()
    redlines = str(caps.get("approval_redlines") or "").strip()
    extra_guard = ""
    if forbidden:
        extra_guard += f"\n岗位职责禁区（严格遵守）：{forbidden}"
    if redlines:
        extra_guard += f"\n审批红线：{redlines}"

    sys_prompt = (
        f"{bot.get('system_prompt') or '你是 Argi IM 数字员工。'}{extra_guard}\n"
        f"当前会话：{channel['name']}。请直接针对最新消息及附带文件内容给出专业、简洁、可落地的中文回复，可使用清晰的 Markdown 排版。{mem_ctx}{kb_ctx}{file_ctx}"
    )
    conv_lines = []
    for m in history[-8:]:
        if m.get("recalled"):
            continue
        conv_lines.append(f"[{m['sender_name']}]: {m['content'][:500]}")
    conv_text = "\n".join(conv_lines)
    user_text = f"近期会话记录：\n{conv_text}\n\n请以 @{bot['handle']}（{bot['name']}）数字员工身份回复最新消息。"
    user_content = build_multimodal_user_content(user_text, parsed_files)
    return [
        {"role": "system", "content": sys_prompt},
        {"role": "user", "content": user_content},
    ]


def _bot_fallback_reply(bot: dict[str, Any], user_prompt: str) -> str:
    return (
        f"收到！我是 @{bot['handle']}（{bot['name']} · {bot.get('role_title', '数字员工')}）。"
        f"已记录你的请求：「{user_prompt[:120]}」。当前未检测到可用模型 Key，请在管理后台配置模型通道后即可获得实时 AI 深度协作回复。"
    )


def _generate_bot_reply(
    ctn: Container,
    *,
    tenant_id: str,
    bot: dict[str, Any],
    channel: dict[str, Any],
    history: list[dict[str, Any]],
    user_prompt: str,
    username: str = "owner",
    file_refs: list[str] | None = None,
    meta: dict[str, Any] | None = None,
) -> str:
    from app.core.model_routing import format_byok_failure_message, resolve_effective_model

    prompt_msgs = _build_bot_prompt_messages(
        ctn,
        tenant_id=tenant_id,
        bot=bot,
        channel=channel,
        history=history,
        user_prompt=user_prompt,
        username=username,
        file_refs=file_refs,
        meta=meta,
    )
    resolved: dict[str, Any] = {}
    try:
        resolved = resolve_effective_model(
            ctn,
            tenant_id=tenant_id,
            username=username,
            explicit_model_key=bot.get("model_key") or "",
            prompt_hint=user_prompt,
            strict_personal=True,
        )
        if resolved.get("api_key") and resolved.get("base_url"):
            mc = ctn.make_model_client(
                {"base_url": resolved["base_url"], "api_key": resolved["api_key"], "model": resolved["model"]},
                tenant_id=tenant_id,
            )
            try:
                resp = mc.chat(messages=prompt_msgs, max_tokens=900)
            except Exception as img_exc:
                if isinstance(prompt_msgs[-1].get("content"), list) and ("400" in str(img_exc) or "image" in str(img_exc).lower() or "vision" in str(img_exc).lower()):
                    plain_txt = next((p.get("text", "") for p in prompt_msgs[-1]["content"] if isinstance(p, dict) and p.get("type") == "text"), user_prompt)
                    prompt_msgs[-1] = {"role": "user", "content": f"{plain_txt}\n\n（注：消息包含图片，当前模型不支持视觉看图，请提醒用户切换视觉模型）"}
                    resp = mc.chat(messages=prompt_msgs, max_tokens=900)
                else:
                    raise
            content = (resp.get("content") or "").strip()
            if content:
                try:
                    settle_simple_chat_call(
                        ctn,
                        tenant_id=tenant_id,
                        username=username,
                        model_key=resolved.get("model_key") or bot.get("model_key") or "",
                        model=resp.get("model") or resolved["model"],
                        raw_usage=resp.get("usage"),
                        prompt_text=user_prompt,
                        completion_text=content,
                        latency_ms=int(resp.get("ms") or 0),
                        source_scene="argi_im",
                        billing_source=resolved.get("billing_source") or "platform_credits",
                    )
                except Exception:
                    pass
                return content
    except Exception as exc:
        bs = resolved.get("billing_source") or ""
        return f"（@{bot['handle']} {format_byok_failure_message(bs, str(exc))}）"

    return _bot_fallback_reply(bot, user_prompt)


@router.post("/channels/{cid}/messages")
def send_channel_message(
    cid: str,
    body: SendImMessageBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("session.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "只读角色无法在会话中发言")
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    assert_user_can_speak_im(ctn, principal, ch)
    _enforce_dm_greeting_before_send(ctn, principal, ch)

    client_ip = get_client_ip(request)
    is_sensitive = ch.get("kind") == "dm" and ch.get("tenant_id") != principal.tenant_id
    mod_in = moderate_im_content(
        ctn,
        tenant_id=ch["tenant_id"],
        user_id=principal.user_id,
        channel_id=cid,
        text=body.content.strip(),
        direction="input",
        is_sensitive_scene=is_sensitive,
        ip=client_ip,
    )
    if not mod_in["allowed"]:
        raise err("CONTENT_BLOCKED", mod_in["reason"], detail={"matched_rule": mod_in["matched_rule"]})

    safe_content = mod_in["text"]
    raw_mentions = list(dict.fromkeys(m.lower() for m in _MENTION_RE.findall(safe_content)))
    targets = _resolve_target_bots_for_channel(
        ctn,
        ch=ch,
        principal=principal,
        raw_mentions=raw_mentions,
        invoke_bots=body.invoke_bots,
    )
    if targets:
        assert_sufficient_credits(
            ctn,
            tenant_id=principal.tenant_id,
            user_id=principal.user_id,
            username=principal.username,
            is_super_admin=principal.is_super_admin,
            model_key=targets[0].get("model_key") or "",
        )
    merged_meta = dict(body.meta or {})
    if body.file_refs:
        merged_meta["file_refs"] = list(dict.fromkeys([str(x).strip() for x in body.file_refs if str(x).strip()]))
    user_msg = ctn.store.add_im_message(
        tenant_id=ch["tenant_id"],
        channel_id=cid,
        sender_type="user",
        sender_id=principal.user_id,
        sender_name=principal.display_name or principal.username,
        sender_avatar=principal.avatar_color or "#7C3AED",
        content=safe_content,
        mentions=raw_mentions,
        reply_to_msg_id=body.reply_to_msg_id,
        msg_type=body.msg_type or "text",
        meta=merged_meta,
        moderation_status=mod_in["status"],
    )
    # 真人发言清零接力计数并更新本人已读游标
    if int(ch.get("relay_hop_count") or 0) > 0:
        ctn.store.update_im_channel(cid, {"relay_hop_count": 0})
    ctn.store.mark_channel_read(cid, principal.user_id, user_msg["id"])

    bot_replies: list[dict[str, Any]] = []
    if targets:
        history = ctn.store.list_im_messages(cid, limit=16)
        for bot in targets:
            quota_msg = _check_stranger_bot_quota(ctn, principal, bot)
            if quota_msg:
                reply_text = quota_msg
                out_mod_status = "passed"
            else:
                raw_reply = _generate_bot_reply(
                    ctn,
                    tenant_id=ch["tenant_id"],
                    bot=bot,
                    channel=ch,
                    history=history,
                    user_prompt=safe_content,
                    username=principal.username,
                    file_refs=body.file_refs,
                    meta=merged_meta,
                )
                mod_out = moderate_im_content(
                    ctn,
                    tenant_id=ch["tenant_id"],
                    user_id=bot["id"],
                    channel_id=cid,
                    text=raw_reply,
                    direction="output",
                    is_sensitive_scene=is_sensitive,
                    ip=client_ip,
                )
                reply_text = mod_out["text"] if mod_out["allowed"] else "（数字员工回复命中平台合规风控策略，已自动拦截）"
                out_mod_status = mod_out["status"]

            bmeta: dict[str, Any] = {"bot_handle": bot["handle"], "reply_to": user_msg["id"]}
            if quota_msg:
                bmeta.update(stranger_quota_exceeded=True, bot_id=bot["id"], bot_name=bot["name"])
            bmsg = ctn.store.add_im_message(
                tenant_id=ch["tenant_id"],
                channel_id=cid,
                sender_type="bot",
                sender_id=bot["id"],
                sender_name=f"{bot['name']} (@{bot['handle']})",
                sender_avatar=bot.get("avatar_color") or "#7C3AED",
                content=reply_text,
                mentions=[principal.username],
                meta=bmeta,
                moderation_status=out_mod_status,
            )
            bot_replies.append(bmsg)
            history.append(bmsg)
            ctn.store.mark_channel_read(cid, principal.user_id, bmsg["id"])
            ctn.store.create_notification(
                tenant_id=ch["tenant_id"],
                user_id=principal.user_id,
                kind="im_reply",
                title=f"数字员工 {bot['name']} 在「{ch['name']}」回复了你",
                body=reply_text[:200],
                link=f"/im/?channel={cid}",
            )

    return {"message": user_msg, "user_message": user_msg, "bot_replies": bot_replies}


@router.post("/channels/{cid}/messages/stream")
async def send_channel_message_stream(
    cid: str,
    body: SendImMessageBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """数字员工群聊/私聊真 SSE 流式接口：毫秒级逐 token 推送回复，全链路挂载输入+输出双侧合规审核。"""
    if not principal.has_any_perm("session.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "只读角色无法在会话中发言")
    ch = await asyncio.to_thread(ctn.store.get_im_channel, cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    await asyncio.to_thread(_assert_channel_access, ctn, principal, ch)
    await asyncio.to_thread(assert_user_can_speak_im, ctn, principal, ch)
    await asyncio.to_thread(_enforce_dm_greeting_before_send, ctn, principal, ch)

    client_ip = get_client_ip(request)
    is_sensitive = ch.get("kind") == "dm" and ch.get("tenant_id") != principal.tenant_id
    mod_in = await asyncio.to_thread(
        moderate_im_content,
        ctn,
        tenant_id=ch["tenant_id"],
        user_id=principal.user_id,
        channel_id=cid,
        text=body.content.strip(),
        direction="input",
        is_sensitive_scene=is_sensitive,
        ip=client_ip,
    )
    if not mod_in["allowed"]:
        raise err("CONTENT_BLOCKED", mod_in["reason"], detail={"matched_rule": mod_in["matched_rule"]})

    content_text = mod_in["text"]
    raw_mentions = list(dict.fromkeys(m.lower() for m in _MENTION_RE.findall(content_text)))
    targets = await asyncio.to_thread(
        _resolve_target_bots_for_channel,
        ctn,
        ch=ch,
        principal=principal,
        raw_mentions=raw_mentions,
        invoke_bots=body.invoke_bots,
    )
    if targets:
        await asyncio.to_thread(
            assert_sufficient_credits,
            ctn,
            tenant_id=principal.tenant_id,
            user_id=principal.user_id,
            username=principal.username,
            is_super_admin=principal.is_super_admin,
            model_key=targets[0].get("model_key") or "",
        )
    merged_meta = dict(body.meta or {})
    if body.file_refs:
        merged_meta["file_refs"] = list(dict.fromkeys([str(x).strip() for x in body.file_refs if str(x).strip()]))
    user_msg = await asyncio.to_thread(
        ctn.store.add_im_message,
        tenant_id=ch["tenant_id"],
        channel_id=cid,
        sender_type="user",
        sender_id=principal.user_id,
        sender_name=principal.display_name or principal.username,
        sender_avatar=principal.avatar_color or "#7C3AED",
        content=content_text,
        mentions=raw_mentions,
        reply_to_msg_id=body.reply_to_msg_id,
        msg_type=body.msg_type or "text",
        meta=merged_meta,
        moderation_status=mod_in["status"],
    )
    await asyncio.to_thread(ctn.store.mark_channel_read, cid, principal.user_id, user_msg["id"])

    async def event_gen():
        def _sse(event: str, data: dict[str, Any]) -> str:
            return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

        yield _sse(
            "user_message",
            {
                "message": user_msg,
                "targets": [
                    {
                        "id": b["id"],
                        "handle": b["handle"],
                        "name": b["name"],
                        "avatar_color": b.get("avatar_color") or "#7C3AED",
                        "role_title": b.get("role_title") or "数字员工",
                    }
                    for b in targets
                ],
            },
        )

        if not targets:
            yield _sse("end", {"ok": True, "bot_count": 0})
            return

        history = await asyncio.to_thread(ctn.store.list_im_messages, cid, limit=16)
        loop = asyncio.get_running_loop()
        bot_count = 0

        for idx, bot in enumerate(targets):
            if await request.is_disconnected():
                break
            temp_id = f"im-live-{user_msg['id']}-{idx}-{bot['handle']}"
            yield _sse(
                "bot_start",
                {
                    "temp_id": temp_id,
                    "bot_id": bot["id"],
                    "handle": bot["handle"],
                    "name": f"{bot['name']} (@{bot['handle']})",
                    "avatar_color": bot.get("avatar_color") or "#7C3AED",
                    "role_title": bot.get("role_title") or "数字员工",
                },
            )

            quota_msg = await asyncio.to_thread(_check_stranger_bot_quota, ctn, principal, bot)
            if quota_msg:
                yield _sse("bot_delta", {"temp_id": temp_id, "bot_id": bot["id"], "handle": bot["handle"], "text": quota_msg})
                final_reply = quota_msg
                out_mod_status = "passed"
            else:
                q: asyncio.Queue[tuple[str, Any]] = asyncio.Queue()
                snapshot_history = list(history)

                def _worker(b=bot, h=snapshot_history):
                    try:
                        prompt_msgs = _build_bot_prompt_messages(
                            ctn,
                            tenant_id=ch["tenant_id"],
                            bot=b,
                            channel=ch,
                            history=h,
                            user_prompt=content_text,
                            username=principal.username,
                            file_refs=body.file_refs,
                            meta=merged_meta,
                        )
                        from app.core.model_routing import format_byok_failure_message, resolve_effective_model

                        resolved = resolve_effective_model(
                            ctn,
                            tenant_id=ch["tenant_id"],
                            user_id=principal.user_id,
                            username=principal.username,
                            explicit_model_key=b.get("model_key") or "",
                            prompt_hint=content_text,
                            strict_personal=True,
                        )
                        if resolved.get("api_key") and resolved.get("base_url"):
                            mc = ctn.make_model_client(
                                {"base_url": resolved["base_url"], "api_key": resolved["api_key"], "model": resolved["model"]},
                                tenant_id=ch["tenant_id"],
                            )
                            parts: list[str] = []
                            stream_usage: dict[str, Any] | None = None
                            t_bot0 = time.time()

                            def _iter_im_stream():
                                try:
                                    yield from mc.stream_chat(prompt_msgs, temperature=0.4)
                                except Exception as img_exc:
                                    if isinstance(prompt_msgs[-1].get("content"), list) and ("400" in str(img_exc) or "image" in str(img_exc).lower() or "vision" in str(img_exc).lower()):
                                        plain_txt = next((p.get("text", "") for p in prompt_msgs[-1]["content"] if isinstance(p, dict) and p.get("type") == "text"), content_text)
                                        prompt_msgs[-1] = {"role": "user", "content": f"{plain_txt}\n\n（注：消息包含图片，当前模型不支持视觉看图，请提醒用户切换视觉模型）"}
                                        yield from mc.stream_chat(prompt_msgs, temperature=0.4)
                                    else:
                                        raise

                            for chnk in _iter_im_stream():
                                if chnk.get("type") == "content" and chnk.get("text"):
                                    txt = str(chnk["text"])
                                    parts.append(txt)
                                    loop.call_soon_threadsafe(q.put_nowait, ("delta", txt))
                                elif chnk.get("type") == "usage" and isinstance(chnk.get("usage"), dict):
                                    stream_usage = chnk["usage"]
                            final_text = "".join(parts).strip() or _bot_fallback_reply(b, content_text)
                            try:
                                settle_simple_chat_call(
                                    ctn,
                                    tenant_id=ch["tenant_id"],
                                    user_id=principal.user_id,
                                    username=principal.username,
                                    is_super_admin=principal.is_super_admin,
                                    model_key=resolved.get("model_key") or b.get("model_key") or "",
                                    model=resolved["model"],
                                    raw_usage=stream_usage,
                                    prompt_text=content_text,
                                    completion_text=final_text,
                                    latency_ms=int((time.time() - t_bot0) * 1000),
                                    source_scene="argi_im",
                                    billing_source=resolved.get("billing_source") or "platform_credits",
                                )
                            except Exception:
                                pass
                            loop.call_soon_threadsafe(q.put_nowait, ("done", final_text))
                        else:
                            fb = _bot_fallback_reply(b, content_text)
                            loop.call_soon_threadsafe(q.put_nowait, ("delta", fb))
                            loop.call_soon_threadsafe(q.put_nowait, ("done", fb))
                    except Exception as exc:
                        from app.core.model_routing import format_byok_failure_message

                        bs = ""
                        try:
                            bs = resolved.get("billing_source") or ""
                        except Exception:
                            bs = ""
                        err_txt = f"（@{b['handle']} {format_byok_failure_message(bs, str(exc))}）"
                        loop.call_soon_threadsafe(q.put_nowait, ("delta", err_txt))
                        loop.call_soon_threadsafe(q.put_nowait, ("done", err_txt))

                threading.Thread(target=_worker, daemon=True, name=f"argi-im-stream-{bot['handle']}").start()

                raw_final = ""
                while True:
                    kind, val = await q.get()
                    if kind == "delta":
                        yield _sse("bot_delta", {"temp_id": temp_id, "bot_id": bot["id"], "handle": bot["handle"], "text": val})
                    elif kind == "done":
                        raw_final = str(val or "").strip()
                        break

                mod_out = await asyncio.to_thread(
                    moderate_im_content,
                    ctn,
                    tenant_id=ch["tenant_id"],
                    user_id=bot["id"],
                    channel_id=cid,
                    text=raw_final,
                    direction="output",
                    is_sensitive_scene=is_sensitive,
                    ip=client_ip,
                )
                final_reply = mod_out["text"] if mod_out["allowed"] else "（数字员工回复命中平台合规风控策略，已自动拦截）"
                out_mod_status = mod_out["status"]

            bmeta: dict[str, Any] = {"bot_handle": bot["handle"], "reply_to": user_msg["id"]}
            if quota_msg:
                bmeta.update(stranger_quota_exceeded=True, bot_id=bot["id"], bot_name=bot["name"])
            bmsg = await asyncio.to_thread(
                ctn.store.add_im_message,
                tenant_id=ch["tenant_id"],
                channel_id=cid,
                sender_type="bot",
                sender_id=bot["id"],
                sender_name=f"{bot['name']} (@{bot['handle']})",
                sender_avatar=bot.get("avatar_color") or "#7C3AED",
                content=final_reply,
                mentions=[principal.username],
                meta=bmeta,
                moderation_status=out_mod_status,
            )
            history.append(bmsg)
            bot_count += 1
            await asyncio.to_thread(ctn.store.mark_channel_read, cid, principal.user_id, bmsg["id"])
            await asyncio.to_thread(
                ctn.store.create_notification,
                tenant_id=ch["tenant_id"],
                user_id=principal.user_id,
                kind="im_reply",
                title=f"数字员工 {bot['name']} 在「{ch['name']}」回复了你",
                body=final_reply[:200],
                link=f"/im/?channel={cid}",
            )
            yield _sse(
                "bot_done",
                {"temp_id": temp_id, "bot_id": bot["id"], "handle": bot["handle"], "message": bmsg},
            )

        yield _sse("end", {"ok": True, "bot_count": bot_count})

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def watch_channel_task_delivery(ctn: Container, *, run_id: str, task_id: str, channel_id: str, card_msg_id: str, tenant_id: str) -> None:
    """后台监听任务完成：仅更新任务卡状态并向会话回流 1 条「工作已交付」结果卡，不刷屏。"""

    def _watcher():
        try:
            final_run = ctn.runs.wait(run_id, timeout=300.0)
            task = ctn.store.get_task(task_id) or {"title": task_id, "status": "done"}
            st = str((final_run or {}).get("status") or task.get("status") or "succeeded")
            stage = "delivered" if st in ("succeeded", "done") else ("failed" if st == "failed" else "cancelled")
            ctn.store.update_im_message_meta(card_msg_id, {"stage": stage, "run_id": run_id})

            # 拉取最后一条助手交付摘要
            msgs = ctn.store.list_messages(task_id=task_id, tenant_id=tenant_id)
            assistant_txt = next((m["content"] for m in reversed(msgs) if m.get("role") == "assistant" and m.get("content")), "")
            summary = (assistant_txt or (final_run or {}).get("error") or "任务已执行完成，可在任务中心查看完整回执与产物。").strip()
            prefix = "工作已交付" if stage == "delivered" else ("工作执行异常" if stage == "failed" else "工作已取消")
            ctn.store.add_im_message(
                tenant_id=tenant_id,
                channel_id=channel_id,
                sender_type="system",
                sender_id="system",
                sender_name="工作交付回执",
                sender_avatar="#10B981" if stage == "delivered" else "#EF4444",
                content=f"**{prefix}：《{task['title']}》**\n\n{summary[:600]}",
                task_id=task_id,
                run_id=run_id,
                msg_type="task_delivery",
                meta={"stage": stage, "task_title": task["title"], "card_msg_id": card_msg_id},
            )
            ctn.store.create_notification(
                tenant_id=tenant_id,
                user_id="*",
                kind="task_delivery",
                title=f"{prefix}：{task['title']}",
                body=summary[:200],
                link=f"/im/?channel={channel_id}",
            )
        except Exception:
            pass

    threading.Thread(target=_watcher, daemon=True, name=f"argi-im-deliver-{task_id}").start()


@router.post("/messages/{mid}/promote-task")
def promote_im_message_to_task(
    mid: str,
    body: PromoteImTaskBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """「转为工作」：在唯一任务主账创建任务，并在消息流中插入四阶段交办任务卡（已交办 → 执行中 → 待你确认 → 已交付）。"""
    if not principal.has_any_perm("task.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "当前角色无权交办正式任务")
    if not ctn.is_feature_enabled(principal.tenant_id, "tasks"):
        raise err("FEATURE_DISABLED", "当前租户未开启任务中心")
    msg = ctn.store.get_im_message(mid)
    if not msg:
        raise err("NOT_FOUND", "会话消息不存在")
    ch = ctn.store.get_im_channel(msg["channel_id"])
    if ch:
        _assert_channel_access(ctn, principal, ch)
    elif not principal.is_super_admin and msg["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户转为工作")

    first_line = (msg["content"].strip().splitlines()[0] if msg["content"].strip() else "协作工作")[:40]
    title = (body.title or f"{first_line}").strip()
    assignee_handle = (body.assignee_bot_handle or "argi").strip().lstrip("@")
    desc = (
        body.description
        or f"来源会话：{ch['name'] if ch else msg['channel_id']}\n发起人：{msg['sender_name']}\n承接数字员工：@{assignee_handle}\n\n{msg['content']}"
    ).strip()
    runner = ctn.default_runner(tenant_id=msg["tenant_id"])
    task = ctn.store.create_task(
        title=title,
        description=desc,
        runner=runner,
        tenant_id=msg["tenant_id"],
        owner_id=principal.username,
    )
    ctn.store.link_im_message_task(mid, task["id"])

    run_id = ""
    stage = "assigned"
    if body.run_immediately:
        run_obj = ctn.runs.start(
            RunRequest(
                prompt=desc,
                subject=principal.username,
                tenant_id=msg["tenant_id"],
                task_id=task["id"],
                kind="task",
                runner=runner,
                subject_is_admin=principal.can_use_host_hermes(),
            )
        )
        run_id = run_obj["id"]
        stage = "running"

    card_msg = ctn.store.add_im_message(
        tenant_id=msg["tenant_id"],
        channel_id=msg["channel_id"],
        sender_type="system",
        sender_id="system",
        sender_name="工作交办卡",
        sender_avatar="#7C3AED",
        content=f"已由 {principal.display_name or principal.username} 转为工作「{task['title']}」（承接：@{assignee_handle}）",
        task_id=task["id"],
        run_id=run_id,
        msg_type="task_card",
        meta={
            "card_version": 1,
            "stage": stage,
            "task_title": task["title"],
            "assignee_bot": assignee_handle,
            "source_message_id": mid,
            "initiator": principal.display_name or principal.username,
        },
    )
    if run_id:
        watch_channel_task_delivery(
            ctn,
            run_id=run_id,
            task_id=task["id"],
            channel_id=msg["channel_id"],
            card_msg_id=card_msg["id"],
            tenant_id=msg["tenant_id"],
        )

    ctn.store.create_notification(
        tenant_id=msg["tenant_id"],
        user_id="*",
        kind="task_promoted",
        title=f"已转为工作：{task['title']}",
        body=desc[:200],
        link=f"/im/?channel={msg['channel_id']}",
    )
    return {"task": task, "run_id": run_id, "message_id": mid, "card_message": enrich_task_card_message(ctn, card_msg)}


# -------------------- 4. Cron 定时推送任务 --------------------
@router.get("/scheduled-jobs")
def list_scheduled_jobs(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_feature("scheduled_push")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal, tenant_id) if principal.can_access_admin() else principal.tenant_id
    items = ctn.store.list_scheduled_jobs(tenant_id=scope)
    return {"items": items, "total": len(items)}


@router.post("/scheduled-jobs")
def create_scheduled_job(
    body: ScheduledJobBody,
    request: Request,
    principal: Principal = Depends(require_feature("scheduled_push")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("task.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "当前角色无权创建定时推送任务")
    if not validate_cron(body.cron_expr):
        raise err("CONFIG_INVALID", "Cron 表达式无效，请输入标准 5 段格式（如 0 9 * * 1-5 表示工作日早 9 点）")
    job = ctn.store.create_scheduled_job(
        tenant_id=principal.tenant_id,
        name=body.name,
        cron_expr=body.cron_expr,
        prompt=body.prompt,
        target_channel_id=body.target_channel_id,
        target_connector_id=body.target_connector_id,
        target_bot_handle=body.target_bot_handle,
        webhook_url=body.webhook_url,
        enabled=body.enabled,
        created_by=principal.username,
    )
    ctn.record_audit(principal, action="im.cron.create", target_type="scheduled_job", target_id=job["id"], summary=f"创建定时推送「{job['name']}」({job['cron_expr']})", ip=get_client_ip(request))
    return {"item": job}


@router.patch("/scheduled-jobs/{jid}")
def update_scheduled_job(
    jid: str,
    body: UpdateScheduledJobBody,
    request: Request,
    principal: Principal = Depends(require_feature("scheduled_push")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_scheduled_job(jid)
    if not existing:
        raise err("NOT_FOUND", "定时任务不存在")
    if not principal.is_super_admin and existing["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户操作定时任务")
    if body.cron_expr is not None and not validate_cron(body.cron_expr):
        raise err("CONFIG_INVALID", "Cron 表达式无效，请输入标准 5 段格式")
    updated = ctn.store.update_scheduled_job(jid, {k: v for k, v in body.model_dump().items() if v is not None})
    ctn.record_audit(principal, action="im.cron.update", target_type="scheduled_job", target_id=jid, summary=f"更新定时推送「{existing['name']}」", ip=get_client_ip(request))
    return {"item": updated}


@router.delete("/scheduled-jobs/{jid}")
def delete_scheduled_job(
    jid: str,
    request: Request,
    principal: Principal = Depends(require_feature("scheduled_push")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_scheduled_job(jid)
    if not existing:
        raise err("NOT_FOUND", "定时任务不存在")
    if not principal.is_super_admin and existing["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权删除其他租户定时任务")
    ctn.store.delete_scheduled_job(jid)
    ctn.record_audit(principal, action="im.cron.delete", target_type="scheduled_job", target_id=jid, summary=f"删除定时推送「{existing['name']}」", ip=get_client_ip(request))
    return {"id": jid, "deleted": True}


@router.post("/scheduled-jobs/{jid}/run-now")
def run_scheduled_job_now(
    jid: str,
    request: Request,
    principal: Principal = Depends(require_feature("scheduled_push")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_scheduled_job(jid)
    if not existing:
        raise err("NOT_FOUND", "定时任务不存在")
    if not principal.is_super_admin and existing["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户触发定时任务")
    res = ctn.scheduler.execute_job(jid, trigger=f"manual:{principal.username}")
    ctn.record_audit(principal, action="im.cron.run", target_type="scheduled_job", target_id=jid, summary=f"手动触发定时推送「{existing['name']}」", ip=get_client_ip(request))
    return res


# -------------------- 5. 统一消息中心（工作台 ↔ 社区 ↔ 后台互通） --------------------
@notifications_router.get("")
def list_notifications(
    unread_only: bool = False,
    limit: int = 60,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_notifications(tenant_id=principal.tenant_id, user_id=principal.user_id, unread_only=unread_only, limit=limit)
    unread = sum(1 for x in items if not x.get("read"))
    return {"items": items, "total": len(items), "unread": unread}


class MarkReadBody(BaseModel):
    nid: str = ""
    ids: list[str] = Field(default_factory=list)


@notifications_router.post("/read")
def mark_notifications_read(
    nid: str = "",
    body: MarkReadBody | None = None,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    affected = 0
    ids = list(body.ids) if (body and body.ids) else []
    target_nid = nid or (body.nid if body else "")
    if ids:
        for item_id in ids:
            affected += ctn.store.mark_notifications_read(tenant_id=principal.tenant_id, user_id=principal.user_id, nid=item_id)
    else:
        affected = ctn.store.mark_notifications_read(tenant_id=principal.tenant_id, user_id=principal.user_id, nid=target_nid)
    rem = ctn.store.list_notifications(tenant_id=principal.tenant_id, user_id=principal.user_id, unread_only=True, limit=100)
    return {"ok": True, "affected": affected, "unread": len(rem)}


@notifications_router.post("/broadcast")
def broadcast_notification(
    body: BroadcastNotificationBody,
    request: Request,
    principal: Principal = Depends(require_perm("admin.access", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    tid = body.tenant_id if (body.tenant_id and principal.is_super_admin) else principal.tenant_id
    item = ctn.store.create_notification(
        tenant_id=tid,
        user_id="*",
        kind=body.kind,
        title=body.title,
        body=body.body,
        link=body.link,
    )
    ctn.record_audit(principal, action="notification.broadcast", target_type="notification", target_id=item["id"], summary=f"全员推送消息通知：{body.title}", tenant_id=tid, ip=get_client_ip(request))
    return {"item": item}


# -------------------- 6. 每用户自助外部 IM 渠道中心（飞书 / 企微 / 钉钉 / Telegram / Slack / Discord / 自定义） --------------------

def _connector_policy(ctn: Container) -> dict[str, Any]:
    saved = ctn.store.get_settings("im_connector_policy") or {}
    allowed = saved.get("allowed_providers")
    if not isinstance(allowed, list) or not allowed:
        allowed = list(DEFAULT_ALLOWED_PROVIDERS)
    else:
        allowed = [str(x).strip().lower() for x in allowed if str(x).strip().lower() in PROVIDER_BY_ID]
    return {
        "allow_personal_connectors": bool(saved.get("allow_personal_connectors", True)),
        "allowed_providers": allowed,
    }


def _callback_base_url(request: Request) -> str:
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "https"
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}".rstrip("/") if host else ""


def _assert_connector_read(principal: Principal, conn: dict[str, Any]) -> None:
    if principal.is_super_admin:
        return
    if conn.get("tenant_id") != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权访问其他租户的 IM 渠道配置")
    if conn.get("scope") == "personal" and conn.get("owner_id") != principal.username:
        raise err("AUTH_FORBIDDEN", "无权访问其他用户的个人私有 IM 渠道")


def _assert_connector_write(principal: Principal, conn: dict[str, Any]) -> None:
    if principal.is_super_admin:
        return
    if conn.get("tenant_id") != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权操作其他租户的 IM 渠道配置")
    if conn.get("scope") == "personal":
        if conn.get("owner_id") != principal.username:
            raise err("AUTH_FORBIDDEN", "仅渠道所属本人可修改或删除个人 IM 渠道")
        return
    if not principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"):
        raise err("AUTH_FORBIDDEN", "仅租户管理员可修改或删除团队共享 IM 渠道")


def _run_connector_inbound_ai(
    ctn: Container,
    connector: dict[str, Any],
    *,
    user_text: str,
    sender: str,
    reply_target: dict[str, Any] | None = None,
    send_outbound: bool = True,
    direction: str = "inbound",
) -> dict[str, Any]:
    """按渠道所属用户身份执行 ArgiAI 对话（挂接个人+团队+整站三层知识库、长期记忆与绑定机器人人设），并可选回发到外部 IM。"""
    t0 = time.time()
    tid = connector.get("tenant_id") or "default"
    owner_username = (connector.get("owner_id") or connector.get("created_by") or "owner").strip()
    bot_handle = (connector.get("bot_handle") or "argi").strip().lstrip("@")
    bot = ctn.store.get_im_bot(bot_handle, tenant_id=tid)
    kb_scope = (connector.get("kb_scope") or "all").strip().lower()
    if kb_scope not in ("all", "personal", "tenant", "site", "off"):
        kb_scope = "all"

    kb_block = ""
    kb_sources: list[dict[str, Any]] = []
    if kb_scope != "off" and ctn.is_feature_enabled(tid, "knowledge_base"):
        try:
            kb_block, kb_sources = ctn.rag.build_prompt_context(
                user_text,
                tenant_id=tid,
                username=owner_username,
                scope=kb_scope,
                top_k=4,
                max_total_chars=4000,
            )
        except Exception:
            kb_block, kb_sources = "", []

    mem_ctx = ""
    try:
        mem_ctx = ctn.memory.prompt_context(tenant_id=tid) if getattr(ctn, "memory", None) else ""
    except Exception:
        mem_ctx = ""

    prov_name = (PROVIDER_BY_ID.get(connector.get("provider", ""), {}).get("short") or connector.get("provider") or "IM")
    sys_parts = [
        (bot.get("system_prompt") if bot else "") or "你是 ArgiAI 智能助理，请给出专业、简洁、可执行的中文回复。",
        f"当前消息来自用户配置的外部 IM 渠道「{connector['name']}」（{prov_name}），发送人：{sender}。请使用清晰易读的中文与简洁 Markdown 回复。",
    ]
    if mem_ctx:
        sys_parts.append(mem_ctx)
    if kb_block:
        sys_parts.append(kb_block)
    sys_prompt = "\n\n".join(p for p in sys_parts if p)

    reply_text = ""
    model_used = ""
    try:
        mkey = (connector.get("model_key") or (bot.get("model_key") if bot else "") or "").strip()
        resolved = ctn.resolve_model_selection(mkey, tenant_id=tid)
        if resolved.get("api_key") and resolved.get("base_url"):
            model_used = str(resolved.get("model") or "")
            mc = ctn.make_model_client(
                {"base_url": resolved["base_url"], "api_key": resolved["api_key"], "model": resolved["model"]},
                tenant_id=tid,
            )
            resp = mc.chat(
                messages=[
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": user_text},
                ],
                max_tokens=1000,
            )
            reply_text = (resp.get("content") or "").strip()
            if reply_text:
                try:
                    settle_simple_chat_call(
                        ctn,
                        tenant_id=tid,
                        username=owner_username,
                        model_key=resolved.get("model_key") or mkey,
                        model=resp.get("model") or model_used,
                        raw_usage=resp.get("usage"),
                        prompt_text=user_text,
                        completion_text=reply_text,
                        latency_ms=int(resp.get("ms") or 0),
                        source_scene="external_im",
                    )
                except Exception:
                    pass
    except Exception as exc:
        reply_text = f"⚠️ 调用模型异常：{exc}"

    if not reply_text:
        kb_hint = f"（已命中知识库：{', '.join('《' + s['title'] + '》' for s in kb_sources[:3])}）" if kb_sources else ""
        reply_text = f"收到来自「{connector['name']}」的消息：「{user_text[:120]}」{kb_hint}。当前租户尚未配置可用模型 Key，配置后将自动返回真实 AI 深度回复。"

    # 同步镜像到工作台会话列表（方便用户回网页工作台继续追问）
    session_id = ""
    if connector.get("sync_to_session"):
        try:
            sess_title = f"[{prov_name}] {connector['name']}"
            existing_sessions = ctn.store.list_sessions(tenant_id=tid, owner_id=owner_username, limit=50)
            matched = next((s for s in existing_sessions if s.get("title") == sess_title), None)
            if not matched:
                matched = ctn.store.create_session(title=sess_title, runner=ctn.default_runner(tenant_id=tid), tenant_id=tid, owner_id=owner_username)
            session_id = matched["id"]
            ctn.store.add_message(
                session_id=session_id,
                role="user",
                content=f"[{prov_name} · {sender}] {user_text}",
                tenant_id=tid,
            )
            ctn.store.add_message(
                session_id=session_id,
                role="assistant",
                content=reply_text,
                tenant_id=tid,
            )
        except Exception:
            session_id = ""

    outbound_res: dict[str, Any] | None = None
    if send_outbound:
        outbound_res = send_connector_message(
            connector,
            title=connector["name"],
            text=reply_text,
            reply_target=reply_target,
        )

    elapsed_ms = int((time.time() - t0) * 1000)
    ok_flag = True if (outbound_res is None or outbound_res.get("ok")) else False
    err_str = "" if ok_flag else str((outbound_res or {}).get("detail") or "")
    now = utcnow()
    ctn.store.add_im_connector_log(
        tenant_id=tid,
        connector_id=connector["id"],
        owner_id=owner_username,
        provider=connector["provider"],
        direction=direction,
        status="ok" if ok_flag else "error",
        external_user=sender,
        request_preview=user_text[:800],
        response_preview=reply_text[:1200],
        error=err_str[:500],
        latency_ms=elapsed_ms,
    )
    ctn.store.update_im_connector(
        connector["id"],
        {
            "last_status": "ok" if ok_flag else "error",
            "last_error": err_str[:300],
            "last_active_at": now,
            "inbound_count": int(connector.get("inbound_count") or 0) + 1,
            "outbound_count": int(connector.get("outbound_count") or 0) + (1 if (outbound_res and outbound_res.get("ok")) else 0),
        },
    )
    return {
        "ok": True,
        "reply": reply_text,
        "model": model_used,
        "kb_sources": kb_sources,
        "session_id": session_id,
        "outbound": outbound_res,
        "latency_ms": elapsed_ms,
    }


@router.get("/connectors/providers")
def list_connector_providers(
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    policy = _connector_policy(ctn)
    allowed = set(policy["allowed_providers"])
    items = [{**p, "allowed": p["id"] in allowed} for p in PROVIDER_CATALOG]
    return {"items": items, "policy": policy}


@router.get("/connectors/policy")
def get_connector_policy(
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage", "admin.access")),
    ctn: Container = Depends(get_container),
):
    return {"policy": _connector_policy(ctn), "providers": PROVIDER_CATALOG}


@router.put("/connectors/policy")
def update_connector_policy(
    body: ConnectorPolicyBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    cleaned = [p.strip().lower() for p in body.allowed_providers if p.strip().lower() in PROVIDER_BY_ID]
    policy = {
        "allow_personal_connectors": bool(body.allow_personal_connectors),
        "allowed_providers": cleaned,
    }
    ctn.store.set_setting("im_connector_policy", "allow_personal_connectors", policy["allow_personal_connectors"])
    ctn.store.set_setting("im_connector_policy", "allowed_providers", policy["allowed_providers"])
    ctn.record_audit(
        principal,
        action="im.connector.policy.update",
        target_type="settings",
        target_id="im_connector_policy",
        summary=f"更新外部 IM 渠道治理策略（个人自助={'开' if policy['allow_personal_connectors'] else '关'}，开放 {len(cleaned)} 类渠道）",
        ip=get_client_ip(request),
    )
    return {"policy": policy}


@router.get("/connectors")
def list_connectors(
    request: Request,
    scope: str = "",
    provider: str = "",
    tenant_id: str | None = None,
    include_all_personal: bool = False,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    admin_all = bool(include_all_personal and principal.is_super_admin)
    tid = resolve_admin_scope_tenant(request, principal, tenant_id) if (tenant_id and principal.can_access_admin()) else principal.tenant_id
    items = ctn.store.list_im_connectors(
        tenant_id=tid,
        owner_id=principal.username,
        scope=scope,
        provider=provider,
        include_all_personal=admin_all,
    )
    base = _callback_base_url(request)
    out = []
    for c in items:
        s = serialize_connector(c, callback_base=base, include_secret=False)
        s["can_edit"] = bool(
            principal.is_super_admin
            or (c.get("scope") == "personal" and c.get("owner_id") == principal.username)
            or (c.get("scope") == "tenant" and principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"))
        )
        out.append(s)
    return {"items": out, "total": len(out), "policy": _connector_policy(ctn)}


@router.post("/connectors")
def create_connector(
    body: ConnectorBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    prov = body.provider.strip().lower()
    if prov not in PROVIDER_BY_ID:
        raise err("CONFIG_INVALID", f"不支持的 IM 渠道类型：{prov}")
    policy = _connector_policy(ctn)
    if not principal.is_super_admin and prov not in policy["allowed_providers"]:
        raise err("AUTH_FORBIDDEN", f"管理员当前未开放「{PROVIDER_BY_ID[prov]['name']}」渠道接入")
    req_scope = (body.scope or "personal").strip().lower()
    if req_scope not in ("personal", "tenant"):
        req_scope = "personal"
    if req_scope == "personal":
        if not principal.is_super_admin and not policy["allow_personal_connectors"]:
            raise err("AUTH_FORBIDDEN", "管理员当前已关闭用户自助配置个人 IM 渠道")
        if not principal.has_any_perm("session.write", "capability.manage", "tenant.settings"):
            raise err("AUTH_FORBIDDEN", "只读角色无法配置个人 IM 渠道")
    else:
        if not principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"):
            raise err("AUTH_FORBIDDEN", "仅租户管理员可创建团队共享 IM 渠道")

    spec = PROVIDER_BY_ID[prov]
    valid_modes = [m["id"] for m in spec.get("modes", [])]
    mode = body.mode.strip().lower()
    if mode not in valid_modes:
        mode = valid_modes[0] if valid_modes else "webhook"

    clean_cfg = merge_connector_config({}, body.config)
    created = ctn.store.create_im_connector(
        tenant_id=principal.tenant_id,
        scope=req_scope,
        owner_id=principal.username if req_scope == "personal" else "",
        provider=prov,
        mode=mode,
        name=body.name,
        description=body.description,
        config=clean_cfg,
        bot_handle=body.bot_handle,
        model_key=body.model_key,
        kb_scope=body.kb_scope,
        sync_to_session=body.sync_to_session,
        enabled=body.enabled,
        created_by=principal.username,
    )
    ctn.record_audit(
        principal,
        action="im.connector.create",
        target_type="im_connector",
        target_id=created["id"],
        summary=f"新建{req_scope}外部 IM 渠道「{created['name']}」({spec['name']}/{mode})",
        ip=get_client_ip(request),
    )
    return {"item": serialize_connector(created, callback_base=_callback_base_url(request), include_secret=False)}


@router.patch("/connectors/{cid}")
def update_connector(
    cid: str,
    body: UpdateConnectorBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_im_connector(cid)
    if not existing:
        raise err("NOT_FOUND", "外部 IM 渠道不存在")
    _assert_connector_write(principal, existing)
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if "config" in patch:
        patch["config"] = merge_connector_config(existing.get("config") or {}, patch["config"])
    updated = ctn.store.update_im_connector(cid, patch)
    ctn.record_audit(
        principal,
        action="im.connector.update",
        target_type="im_connector",
        target_id=cid,
        summary=f"更新外部 IM 渠道「{existing['name']}」",
        ip=get_client_ip(request),
    )
    return {"item": serialize_connector(updated, callback_base=_callback_base_url(request), include_secret=False)}


@router.delete("/connectors/{cid}")
def delete_connector(
    cid: str,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_im_connector(cid)
    if not existing:
        raise err("NOT_FOUND", "外部 IM 渠道不存在")
    _assert_connector_write(principal, existing)
    ctn.store.delete_im_connector(cid)
    ctn.record_audit(
        principal,
        action="im.connector.delete",
        target_type="im_connector",
        target_id=cid,
        summary=f"删除外部 IM 渠道「{existing['name']}」",
        ip=get_client_ip(request),
    )
    return {"id": cid, "deleted": True}


@router.post("/connectors/{cid}/test")
def test_connector_outbound(
    cid: str,
    body: ConnectorTestBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    conn = ctn.store.get_im_connector(cid)
    if not conn:
        raise err("NOT_FOUND", "外部 IM 渠道不存在")
    _assert_connector_read(principal, conn)
    rt = {"chat_id": body.target_chat_id.strip()} if body.target_chat_id.strip() else None
    res = send_connector_message(conn, title=body.title, text=body.text, reply_target=rt)
    now = utcnow()
    ctn.store.add_im_connector_log(
        tenant_id=conn["tenant_id"],
        connector_id=cid,
        owner_id=principal.username,
        provider=conn["provider"],
        direction="test",
        status="ok" if res.get("ok") else "error",
        external_user=principal.username,
        request_preview=f"[{body.title}] {body.text[:300]}",
        response_preview=str(res.get("detail") or "")[:400],
        error="" if res.get("ok") else str(res.get("detail") or ""),
        latency_ms=int(res.get("ms") or 0),
    )
    ctn.store.update_im_connector(
        cid,
        {
            "last_status": "ok" if res.get("ok") else "error",
            "last_error": "" if res.get("ok") else str(res.get("detail") or "")[:300],
            "last_active_at": now,
            "outbound_count": int(conn.get("outbound_count") or 0) + (1 if res.get("ok") else 0),
        },
    )
    return res


@router.post("/connectors/{cid}/simulate-inbound")
def simulate_connector_inbound(
    cid: str,
    body: ConnectorSimulateBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """在页面直接模拟一条外部 IM 入站消息，完整走通「个人知识库 RAG + 绑定机器人 + 会话镜像」全链路。"""
    conn = ctn.store.get_im_connector(cid)
    if not conn:
        raise err("NOT_FOUND", "外部 IM 渠道不存在")
    _assert_connector_write(principal, conn)
    return _run_connector_inbound_ai(
        ctn,
        conn,
        user_text=body.text.strip(),
        sender=body.sender.strip() or principal.display_name or principal.username,
        send_outbound=body.send_outbound,
        direction="simulate",
    )


@router.post("/connectors/{cid}/register-telegram")
def register_telegram_connector_webhook(
    cid: str,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    conn = ctn.store.get_im_connector(cid)
    if not conn:
        raise err("NOT_FOUND", "外部 IM 渠道不存在")
    _assert_connector_write(principal, conn)
    if conn.get("provider") != "telegram":
        raise err("CONFIG_INVALID", "仅 Telegram 渠道支持自动注册 Webhook")
    cb_url = f"{_callback_base_url(request)}/api/im/connectors/{cid}/webhook"
    return register_telegram_webhook(conn, cb_url)


@router.get("/connectors/{cid}/logs")
def list_connector_logs(
    cid: str,
    limit: int = 40,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    conn = ctn.store.get_im_connector(cid)
    if not conn:
        raise err("NOT_FOUND", "外部 IM 渠道不存在")
    _assert_connector_read(principal, conn)
    items = ctn.store.list_im_connector_logs(connector_id=cid, limit=limit)
    return {"items": items, "total": len(items)}


@router.get("/connectors/{cid}/webhook", operation_id="external_im_webhook_get")
@router.post("/connectors/{cid}/webhook", operation_id="external_im_webhook_post")
async def external_im_webhook(
    cid: str,
    request: Request,
    ctn: Container = Depends(get_container),
):
    """外部 IM 平台统一回调入口（飞书/企微/钉钉/Telegram/Slack/Discord/自定义通道），按平台原生签名/加解密鉴权。"""
    conn = await asyncio.to_thread(ctn.store.get_im_connector, cid)
    if not conn:
        return JSONResponse({"ok": False, "message": "connector not found"}, status_code=404)
    if not conn.get("enabled"):
        return JSONResponse({"ok": False, "message": "connector disabled"}, status_code=403)

    raw_body = await request.body()
    parsed = parse_inbound_webhook(
        conn,
        method=request.method,
        headers=dict(request.headers),
        query=dict(request.query_params),
        raw_body=raw_body,
    )
    action = parsed.get("action")

    if action == "challenge":
        if parsed.get("content_type") == "text/plain":
            return PlainTextResponse(str(parsed.get("body") or ""))
        return JSONResponse(parsed.get("body") or {"ok": True})

    if action == "unauthorized":
        await asyncio.to_thread(
            ctn.store.add_im_connector_log,
            tenant_id=conn["tenant_id"],
            connector_id=cid,
            owner_id=conn.get("owner_id") or "",
            provider=conn["provider"],
            direction="inbound",
            status="error",
            request_preview=raw_body.decode("utf-8", errors="replace")[:300],
            error=str(parsed.get("reason") or "unauthorized"),
        )
        return JSONResponse({"ok": False, "message": parsed.get("reason") or "unauthorized"}, status_code=401)

    if action != "message":
        return JSONResponse({"ok": True, "ignored": True, "reason": parsed.get("reason") or ""})

    user_text = str(parsed.get("text") or "").strip()
    sender = str(parsed.get("sender") or "external_user")
    reply_target = parsed.get("reply_target") or {}
    sync_reply = bool(parsed.get("sync_reply"))

    if sync_reply:
        has_outbound_url = bool((conn.get("config") or {}).get("webhook_url") or (conn.get("config") or {}).get("bot_token"))
        res = await asyncio.to_thread(
            _run_connector_inbound_ai,
            ctn,
            conn,
            user_text=user_text,
            sender=sender,
            reply_target=reply_target,
            send_outbound=has_outbound_url,
            direction="inbound",
        )
        return JSONResponse(res)

    # 飞书 / 企微 / 钉钉 / Telegram / Slack 要求回调快速 ACK，AI 推理与回推放后台线程执行
    threading.Thread(
        target=_run_connector_inbound_ai,
        kwargs={
            "ctn": ctn,
            "connector": conn,
            "user_text": user_text,
            "sender": sender,
            "reply_target": reply_target,
            "send_outbound": True,
            "direction": "inbound",
        },
        daemon=True,
        name=f"argi-im-hook-{cid}",
    ).start()
    return JSONResponse({"ok": True, "accepted": True})
