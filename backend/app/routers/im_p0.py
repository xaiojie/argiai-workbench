"""Argi IM 独立端 P0 扩展路由：
- 个人名片与 Argi ID
- R-01 企业通讯录 / R-02 跨企 Argi ID 搜人与好友申请 / R-07 数字员工双确认加好友
- 1v1 真人单聊（dm）与数字员工私聊（bot_dm）、群设置/成员/公告/置顶/免打扰/已读/群文件
- 消息撤回、软删、转发、置顶、全文检索
- 社区对象（圈子/课程/活动）↔ Argi IM 双轨群自动绑定
- 本会话「任务」看板（复用 tasks 唯一主账）与直接发起/执行任务
- 用户举报工单 + 管理后台合规风控（全站应急静默、实名开关、第三方审核通道、词库、审核日志、举报处置、租户策略与账号禁言/封禁）
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.billing import assert_sufficient_credits
from app.core.container import Container
from app.core.errors import err
from app.core.im_moderation import (
    assert_user_can_speak_im,
    get_im_compliance_config,
    moderate_im_content,
    save_im_compliance_config,
)
from app.core.rbac import Principal
from app.core.runtime import RunRequest
from app.routers.deps import get_client_ip, get_container, get_principal, require_feature, require_perm, resolve_admin_scope_tenant
from app.routers.im import (
    _assert_channel_access,
    _enrich_channel_for_user,
    enrich_task_card_message,
    watch_channel_task_delivery,
)

router = APIRouter(prefix="/api/im", tags=["Argi IM 独立端 · P0 核心闭环"])


class UpdateImProfileBody(BaseModel):
    display_name: str | None = None
    department: str | None = None
    job_title: str | None = None
    role_title: str | None = None


class OpenDmBody(BaseModel):
    target_type: str = "user"  # user | bot
    target_id: str = Field(..., min_length=1)


class FriendRequestBody(BaseModel):
    requester_type: str = "user"  # user | bot
    requester_id: str = ""
    target_type: str = "user"  # user | bot
    target_id: str = Field(..., min_length=1)
    note: str = ""


class DecideFriendBody(BaseModel):
    decision: str = Field(..., min_length=4, max_length=16)  # accept | reject | block | revoke


class UpdateChannelBody(BaseModel):
    name: str | None = None
    description: str | None = None
    announcement: str | None = None
    pinned: bool | None = None
    status: str | None = None
    external_notice: dict[str, Any] | None = None


class AddChannelMembersBody(BaseModel):
    user_ids: list[str] = Field(default_factory=list)
    bot_ids: list[str] = Field(default_factory=list)


class MuteChannelBody(BaseModel):
    muted: bool = True


class MarkReadChannelBody(BaseModel):
    last_msg_id: str = ""


class ForwardMessageBody(BaseModel):
    target_channel_id: str = Field(..., min_length=1)


class PinMessageBody(BaseModel):
    pinned: bool = True


class CreateChannelTaskBody(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    description: str = ""
    assignee_bot_handle: str = "argi"
    run_immediately: bool = False
    action_key: str = Field(default="", max_length=128)


class EnsureCommunityGroupBody(BaseModel):
    source_object_type: str = "circle"  # circle | course | event | project
    source_object_id: str = Field(..., min_length=1, max_length=120)
    title: str = Field(..., min_length=1, max_length=120)
    external_notice: dict[str, Any] | None = None


class CreateReportBody(BaseModel):
    target_type: str = Field(..., min_length=2, max_length=24)  # message | channel | user | bot
    target_id: str = Field(..., min_length=1, max_length=120)
    channel_id: str = ""
    reason: str = Field(..., min_length=1, max_length=120)
    detail: str = ""


class ComplianceConfigBody(BaseModel):
    global_emergency_mute: bool | None = None
    require_real_name: bool | None = None
    moderation_enabled: bool | None = None
    provider: str | None = None
    fail_closed: bool | None = None
    aliyun_access_key_id: str | None = None
    aliyun_access_key_secret: str | None = None
    aliyun_endpoint: str | None = None
    tencent_secret_id: str | None = None
    tencent_secret_key: str | None = None
    tencent_region: str | None = None
    webhook_url: str | None = None
    webhook_secret: str | None = None
    retention_days: int | None = None


class TenantImPolicyBody(BaseModel):
    plan_tier: str | None = None
    max_bots_per_user: int | None = None
    daily_bot_create_limit: int | None = None
    allow_cross_tenant_social: bool | None = None
    require_real_name_for_im: bool | None = None
    bot_relay_max_hops: int | None = None
    im_emergency_muted: bool | None = None


class UserImStatusBody(BaseModel):
    im_status: str | None = None  # active | muted | banned
    real_name_status: str | None = None  # unverified | verified | restricted


class ModerationRuleBody(BaseModel):
    category: str = "custom"
    pattern: str = Field(..., min_length=1, max_length=200)
    match_mode: str = "keyword"
    action: str = "block"
    enabled: bool = True
    tenant_id: str = "*"


class UpdateModerationRuleBody(BaseModel):
    category: str | None = None
    pattern: str | None = None
    match_mode: str | None = None
    action: str | None = None
    enabled: bool | None = None


class ResolveReportBody(BaseModel):
    status: str = "resolved"  # resolved | dismissed
    action_taken: str = "none"  # none | delete_message | mute_user | ban_user | mute_channel | disable_bot
    handle_note: str = ""


# -------------------- 1. 个人 IM 名片与 Argi ID --------------------
@router.get("/profile")
def get_im_profile(
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    prof = ctn.user_profile(principal.username)
    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    comp = get_im_compliance_config(ctn, include_secrets=False)
    return {
        "profile": prof,
        "tenant_policy": {
            "tenant_id": principal.tenant_id,
            "tenant_name": tenant.get("name") or principal.tenant_id,
            "plan_tier": tenant.get("plan_tier") or "enterprise",
            "max_bots_per_user": tenant.get("max_bots_per_user", 5),
            "daily_bot_create_limit": tenant.get("daily_bot_create_limit", 3),
            "allow_cross_tenant_social": bool(tenant.get("allow_cross_tenant_social")),
            "require_real_name_for_im": bool(tenant.get("require_real_name_for_im") or comp.get("require_real_name")),
            "im_emergency_muted": bool(tenant.get("im_emergency_muted") or comp.get("global_emergency_mute")),
        },
    }


@router.patch("/profile")
def update_im_profile(
    body: UpdateImProfileBody,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if patch:
        ctn.store.update_user(principal.user_id, patch)
    return {"profile": ctn.user_profile(principal.username)}


# -------------------- 2. 通讯录与跨企好友关系（R-01 / R-02 / R-07） --------------------
@router.get("/contacts/org")
def list_org_contacts(
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    users = ctn.store.search_im_contacts_org(principal.tenant_id)
    bots = ctn.store.list_im_bots(tenant_id=principal.tenant_id, enabled_only=True, viewer_user_id=principal.user_id)
    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    return {
        "tenant_name": tenant.get("name") or principal.tenant_id,
        "allow_cross_tenant_social": bool(tenant.get("allow_cross_tenant_social")),
        "users": users,
        "bots": bots,
    }


@router.get("/contacts/search")
def search_contacts(
    q: str = "",
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    allow_cross = bool(tenant.get("allow_cross_tenant_social"))
    users = ctn.store.search_im_user_by_argi_id(
        q,
        requester_tenant_id=principal.tenant_id,
        allow_cross_tenant=allow_cross,
    )
    # 搜公开/可被加好友的数字员工
    kw = q.strip().lower().lstrip("@")
    bots = []
    if kw:
        for b in ctn.store.list_im_bots(tenant_id=principal.tenant_id, enabled_only=True, viewer_user_id=principal.user_id):
            if kw in b["handle"].lower() or kw in b["name"].lower():
                if b["tenant_id"] != principal.tenant_id and not allow_cross:
                    continue
                bots.append(
                    {
                        "id": b["id"],
                        "handle": b["handle"],
                        "name": b["name"],
                        "role_title": b.get("role_title") or "数字员工",
                        "avatar_color": b.get("avatar_color") or "#7C3AED",
                        "visibility": b.get("visibility") or "tenant",
                        "allow_friend_request": bool(b.get("allow_friend_request")),
                        "owner_user_id": b.get("owner_user_id") or "",
                        "same_tenant": b["tenant_id"] == principal.tenant_id,
                    }
                )
    return {"users": users, "bots": bots, "allow_cross_tenant_social": allow_cross}


def _describe_entity(ctn: Container, etype: str, eid: str, viewer_tenant: str) -> dict[str, Any]:
    if etype == "bot":
        b = ctn.store.get_im_bot(eid)
        if b:
            return {
                "type": "bot",
                "id": b["id"],
                "name": b["name"],
                "sub": f"@{b['handle']} · {b.get('role_title') or '数字员工'}",
                "avatar_color": b.get("avatar_color") or "#7C3AED",
                "avatar_url": "",
                "owner_user_id": b.get("owner_user_id") or "",
            }
        return {"type": "bot", "id": eid, "name": eid, "sub": "数字员工", "avatar_color": "#7C3AED", "avatar_url": ""}
    u = ctn.store.get_user(eid)
    if u:
        return {
            "type": "user",
            "id": u["id"],
            "name": u["display_name"],
            "sub": u.get("argi_id") or u["username"],
            "avatar_color": u.get("avatar_color") or "#7C3AED",
            "avatar_url": u.get("avatar_url") or "",
            "same_tenant": u["tenant_id"] == viewer_tenant,
        }
    return {"type": "user", "id": eid, "name": eid, "sub": "", "avatar_color": "#7C3AED", "avatar_url": ""}


@router.get("/friends")
def list_friends(
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    owned_bots = [
        b["id"]
        for b in ctn.store.list_im_bots(tenant_id=principal.tenant_id, viewer_user_id=principal.user_id)
        if b.get("owner_user_id") == principal.user_id
    ]
    rows = ctn.store.list_friendships_for_user(principal.user_id, owned_bot_ids=owned_bots)
    items = []
    for f in rows:
        item = dict(f)
        item["requester_info"] = _describe_entity(ctn, f["requester_type"], f["requester_id"], principal.tenant_id)
        item["target_info"] = _describe_entity(ctn, f["target_type"], f["target_id"], principal.tenant_id)
        item["can_decide"] = (f["status"] == "pending") and (f["approver_user_id"] == principal.user_id)
        items.append(item)
    return {"items": items, "total": len(items)}


@router.post("/friends/request")
def request_friendship(
    body: FriendRequestBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """发起好友 / 数字员工互联双确认申请（R-02 / R-07）：严禁 AI 自主发起，数字员工必须经主人授权发起并由对方真人/主人确认。"""
    assert_user_can_speak_im(ctn, principal, None)
    req_type = body.requester_type.strip().lower()
    tgt_type = body.target_type.strip().lower()
    if req_type not in ("user", "bot") or tgt_type not in ("user", "bot"):
        raise err("CONFIG_INVALID", "实体类型仅支持 user 或 bot")

    if req_type == "user":
        req_id = principal.user_id
    else:
        my_bot = ctn.store.get_im_bot(body.requester_id)
        if not my_bot:
            raise err("NOT_FOUND", "发起方数字员工不存在")
        if my_bot.get("owner_user_id") != principal.user_id and not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "仅数字员工归属主人可授权发起好友申请（R-07）")
        if not my_bot.get("allow_friend_request"):
            raise err("AUTH_FORBIDDEN", "请先在数字员工设定页开启「允许主人授权添加外部好友」开关")
        req_id = my_bot["id"]

    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    allow_cross = bool(tenant.get("allow_cross_tenant_social"))

    if tgt_type == "user":
        tgt_user = ctn.store.get_user(body.target_id) or ctn.store.get_user_by_argi_id(body.target_id)
        if not tgt_user:
            raise err("NOT_FOUND", "目标用户不存在")
        if tgt_user["id"] == principal.user_id:
            raise err("CONFIG_INVALID", "不能添加自己为好友")
        if tgt_user["tenant_id"] != principal.tenant_id and not allow_cross:
            raise err("AUTH_FORBIDDEN", "当前空间未开启跨企业社交开关，暂不支持跨企业加好友")
        tgt_id = tgt_user["id"]
        approver_uid = tgt_user["id"]
        tgt_tid = tgt_user["tenant_id"]
    else:
        tgt_bot = ctn.store.get_im_bot(body.target_id)
        if not tgt_bot:
            raise err("NOT_FOUND", "目标数字员工不存在")
        if tgt_bot["tenant_id"] != principal.tenant_id and not allow_cross:
            raise err("AUTH_FORBIDDEN", "当前空间未开启跨企业社交开关")
        if not tgt_bot.get("allow_friend_request") and tgt_bot.get("owner_user_id") != principal.user_id:
            raise err("AUTH_FORBIDDEN", "该数字员工主人未开放好友互联申请（R-07）")
        tgt_id = tgt_bot["id"]
        approver_uid = tgt_bot.get("owner_user_id") or ""
        if not approver_uid:
            # 租户/系统级数字员工由本租户管理员或直接通过
            approver_uid = principal.user_id
        tgt_tid = tgt_bot["tenant_id"]

    existing = ctn.store.get_friendship(req_type, req_id, tgt_type, tgt_id)
    if existing and existing.get("status") == "blocked":
        raise err("AUTH_FORBIDDEN", "无法向已拉黑对象发起申请")

    initial_status = "accepted" if approver_uid == principal.user_id else "pending"
    frd = ctn.store.create_or_update_friendship(
        requester_type=req_type,
        requester_id=req_id,
        target_type=tgt_type,
        target_id=tgt_id,
        initiator_user_id=principal.user_id,
        approver_user_id=approver_uid,
        status=initial_status,
        note=body.note,
    )
    if approver_uid and approver_uid != principal.user_id:
        ctn.store.create_notification(
            tenant_id=tgt_tid,
            user_id=approver_uid,
            kind="friend_request",
            title=f"收到来自 {principal.display_name or principal.username} 的好友/互联申请",
            body=body.note or "请在 Argi IM 通讯录中审核确认（双确认生效）",
            link="/im/?tab=contacts",
        )
    ctn.record_audit(
        principal,
        action="im.friend.request",
        target_type=tgt_type,
        target_id=tgt_id,
        summary=f"发起 {req_type}:{req_id} -> {tgt_type}:{tgt_id} 好友/互联申请",
        ip=get_client_ip(request),
    )
    return {"item": frd}


@router.post("/friends/{fid}/decide")
def decide_friendship(
    fid: str,
    body: DecideFriendBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    frd = ctn.store.get_friendship_by_id(fid)
    if not frd:
        raise err("NOT_FOUND", "好友申请不存在")
    dec = body.decision.strip().lower()
    if dec not in ("accept", "reject", "block", "revoke"):
        raise err("CONFIG_INVALID", "decision 仅支持 accept / reject / block / revoke")
    if dec in ("accept", "reject"):
        if frd["approver_user_id"] != principal.user_id and not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "仅对方本人或数字员工归属主人可同意或拒绝该申请")
    else:
        if principal.user_id not in (frd["initiator_user_id"], frd["approver_user_id"]) and not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "无权变更该好友关系")

    updated = ctn.store.decide_friendship(fid, dec)
    ctn.record_audit(
        principal,
        action=f"im.friend.{dec}",
        target_type="im_friendship",
        target_id=fid,
        summary=f"好友/互联申请处置：{dec}",
        ip=get_client_ip(request),
    )
    return {"item": updated}


# -------------------- 3. 单聊打开、群设置、成员管理、已读/免打扰与群文件 --------------------
@router.post("/channels/dm")
def open_dm_channel(
    body: OpenDmBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    assert_user_can_speak_im(ctn, principal, None)
    ttype = body.target_type.strip().lower()
    me_user = ctn.store.get_user(principal.user_id) or {"id": principal.user_id, "username": principal.username, "display_name": principal.display_name}
    if ttype == "bot":
        bot = ctn.store.get_im_bot(body.target_id, tenant_id=principal.tenant_id)
        if not bot:
            raise err("NOT_FOUND", "目标数字员工不存在")
        if bot["scope"] == "personal" and bot["visibility"] == "private" and bot["owner_user_id"] != principal.user_id:
            raise err("AUTH_FORBIDDEN", "该数字员工仅主人私密可见")
        ch = ctn.store.find_or_create_dm_channel(
            tenant_id=principal.tenant_id,
            user_a=me_user,
            target_type="bot",
            target_obj=bot,
        )
        return {"item": _enrich_channel_for_user(ctn, ch, principal.user_id)}

    peer = ctn.store.get_user(body.target_id) or ctn.store.get_user_by_argi_id(body.target_id)
    if not peer:
        raise err("NOT_FOUND", "目标联系人不存在")
    if peer["id"] == principal.user_id:
        raise err("CONFIG_INVALID", "无需与自己发起私聊")
    if peer["tenant_id"] != principal.tenant_id:
        tenant = ctn.store.get_tenant(principal.tenant_id) or {}
        frd = ctn.store.get_friendship("user", principal.user_id, "user", peer["id"])
        if not tenant.get("allow_cross_tenant_social") and not (frd and frd["status"] == "accepted"):
            raise err("AUTH_FORBIDDEN", "当前空间未开启跨企业社交开关")
    ch = ctn.store.find_or_create_dm_channel(
        tenant_id=principal.tenant_id,
        user_a=me_user,
        target_type="user",
        target_obj=peer,
    )
    return {"item": _enrich_channel_for_user(ctn, ch, principal.user_id)}


@router.patch("/channels/{cid}")
def update_channel(
    cid: str,
    body: UpdateChannelBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    mem = ctn.store.get_channel_member(cid, "user", principal.user_id)
    is_mgr = (
        principal.can_access_admin()
        or ch.get("owner_user_id") == principal.user_id
        or ch.get("created_by") == principal.username
        or (mem and mem.get("role") in ("owner", "admin"))
    )
    if not is_mgr:
        raise err("AUTH_FORBIDDEN", "仅群主或管理员可修改群设置与公告")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    updated = ctn.store.update_im_channel(cid, patch)
    ctn.record_audit(principal, action="im.channel.update", target_type="im_channel", target_id=cid, summary=f"更新会话设置「{ch['name']}」", ip=get_client_ip(request))
    return {"item": _enrich_channel_for_user(ctn, updated or ch, principal.user_id)}


@router.get("/channels/{cid}/members")
def list_channel_members(
    cid: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    rows = ctn.store.list_channel_members(cid)
    items = []
    for r in rows:
        info = _describe_entity(ctn, r["member_type"], r["member_id"], principal.tenant_id)
        items.append({**r, **info})
    return {"items": items, "total": len(items)}


@router.post("/channels/{cid}/members")
def add_channel_members(
    cid: str,
    body: AddChannelMembersBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    if ch.get("kind") != "group":
        raise err("CONFIG_INVALID", "仅群聊支持添加成员")
    added = 0
    cur_mids = list(ch.get("member_ids") or [])
    cur_bids = list(ch.get("bot_ids") or [])
    for uid in body.user_ids:
        u = ctn.store.get_user(uid) or ctn.store.get_user_by_argi_id(uid)
        if not u:
            continue
        if u["tenant_id"] != principal.tenant_id:
            frd = ctn.store.get_friendship("user", principal.user_id, "user", u["id"])
            if not (frd and frd["status"] == "accepted"):
                continue
        ctn.store.upsert_channel_member(cid, "user", u["id"], role="member")
        if u["id"] not in cur_mids:
            cur_mids.append(u["id"])
        added += 1
    for bid in body.bot_ids:
        b = ctn.store.get_im_bot(bid, tenant_id=principal.tenant_id)
        if not b:
            continue
        ctn.store.upsert_channel_member(cid, "bot", b["id"], role="member", agent_seat="executor")
        if b["id"] not in cur_bids:
            cur_bids.append(b["id"])
        added += 1
    ctn.store.update_im_channel(cid, {"member_ids": cur_mids, "bot_ids": cur_bids})
    return {"ok": True, "added": added}


@router.delete("/channels/{cid}/members/{member_type}/{member_id}")
def remove_channel_member_api(
    cid: str,
    member_type: str,
    member_id: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    is_self = member_type == "user" and member_id == principal.user_id
    is_mgr = principal.can_access_admin() or ch.get("owner_user_id") == principal.user_id or ch.get("created_by") == principal.username
    if not is_self and not is_mgr:
        raise err("AUTH_FORBIDDEN", "仅群主或管理员可移除成员")
    ctn.store.remove_channel_member(cid, member_type, member_id)
    if member_type == "user":
        ctn.store.update_im_channel(cid, {"member_ids": [x for x in (ch.get("member_ids") or []) if x != member_id]})
    elif member_type == "bot":
        ctn.store.update_im_channel(cid, {"bot_ids": [x for x in (ch.get("bot_ids") or []) if x != member_id]})
    return {"ok": True, "removed": member_id}


@router.post("/channels/{cid}/read")
def mark_channel_read_api(
    cid: str,
    body: MarkReadChannelBody | None = None,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    ctn.store.mark_channel_read(cid, principal.user_id, (body.last_msg_id if body else ""))
    return {"ok": True, "unread_count": 0}


@router.post("/channels/{cid}/mute")
def mute_channel_api(
    cid: str,
    body: MuteChannelBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    mem = ctn.store.set_channel_mute(cid, principal.user_id, body.muted)
    return {"ok": True, "muted": bool(mem.get("muted"))}


@router.get("/channels/{cid}/files")
def list_channel_files_api(
    cid: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    items = ctn.store.list_channel_files(cid)
    return {"items": items, "total": len(items)}


# -------------------- 4. 社区对象 ↔ Argi IM 双轨群自动绑定 --------------------
@router.post("/community/ensure-group")
def ensure_community_group(
    body: EnsureCommunityGroupBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """社区圈子/课程/活动报名或打开群聊时，自动绑定并加入唯一 Argi IM 主群（可选展示微信/飞书通知群入口，不搬运聊天正文）。"""
    ch = ctn.store.find_or_create_community_channel(
        tenant_id=principal.tenant_id,
        source_object_type=body.source_object_type,
        source_object_id=body.source_object_id,
        name=body.title,
        creator_username=principal.username,
        user_id=principal.user_id,
        external_notice=body.external_notice,
    )
    return {"item": _enrich_channel_for_user(ctn, ch, principal.user_id)}


# -------------------- 5. 消息撤回、软删、转发、置顶与搜索 --------------------
@router.post("/messages/{mid}/recall")
def recall_message_api(
    mid: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    msg = ctn.store.get_im_message(mid)
    if not msg:
        raise err("NOT_FOUND", "消息不存在")
    ch = ctn.store.get_im_channel(msg["channel_id"])
    if ch:
        _assert_channel_access(ctn, principal, ch)
    is_sender = msg["sender_id"] == principal.user_id
    is_mgr = principal.can_access_admin() or (ch and (ch.get("owner_user_id") == principal.user_id or ch.get("created_by") == principal.username))
    if not is_sender and not is_mgr:
        raise err("AUTH_FORBIDDEN", "仅消息发送人或群主/管理员可撤回消息")
    updated = ctn.store.recall_im_message(mid)
    return {"item": updated}


@router.delete("/messages/{mid}")
def soft_delete_message_api(
    mid: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    msg = ctn.store.get_im_message(mid)
    if not msg:
        raise err("NOT_FOUND", "消息不存在")
    ch = ctn.store.get_im_channel(msg["channel_id"])
    if ch:
        _assert_channel_access(ctn, principal, ch)
    is_sender = msg["sender_id"] == principal.user_id
    is_mgr = principal.can_access_admin() or (ch and ch.get("owner_user_id") == principal.user_id)
    if not is_sender and not is_mgr:
        raise err("AUTH_FORBIDDEN", "无权删除他人消息")
    ctn.store.soft_delete_im_message(mid)
    return {"id": mid, "deleted": True, "retention_mode": "soft_delete_180d"}


@router.post("/messages/{mid}/forward")
def forward_message_api(
    mid: str,
    body: ForwardMessageBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    src = ctn.store.get_im_message(mid)
    if not src or src.get("recalled"):
        raise err("NOT_FOUND", "原消息不存在或已撤回")
    src_ch = ctn.store.get_im_channel(src["channel_id"])
    if src_ch:
        _assert_channel_access(ctn, principal, src_ch)
    dst_ch = ctn.store.get_im_channel(body.target_channel_id)
    if not dst_ch:
        raise err("NOT_FOUND", "目标会话不存在")
    _assert_channel_access(ctn, principal, dst_ch)
    assert_user_can_speak_im(ctn, principal, dst_ch)

    mod = moderate_im_content(
        ctn,
        tenant_id=dst_ch["tenant_id"],
        user_id=principal.user_id,
        channel_id=dst_ch["id"],
        text=src["content"],
        direction="input",
        ip=get_client_ip(request),
    )
    if not mod["allowed"]:
        raise err("CONTENT_BLOCKED", mod["reason"])

    fwd = ctn.store.add_im_message(
        tenant_id=dst_ch["tenant_id"],
        channel_id=dst_ch["id"],
        sender_type="user",
        sender_id=principal.user_id,
        sender_name=principal.display_name or principal.username,
        sender_avatar=principal.avatar_color or "#7C3AED",
        content=mod["text"],
        forwarded_from_id=src["id"],
        msg_type=src.get("msg_type") or "text",
        meta={"forwarded_from_sender": src["sender_name"], "forwarded_from_channel": src_ch["name"] if src_ch else ""},
        moderation_status=mod["status"],
    )
    return {"item": fwd}


@router.post("/messages/{mid}/pin")
def pin_message_api(
    mid: str,
    body: PinMessageBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    msg = ctn.store.get_im_message(mid)
    if not msg:
        raise err("NOT_FOUND", "消息不存在")
    ch = ctn.store.get_im_channel(msg["channel_id"])
    if ch:
        _assert_channel_access(ctn, principal, ch)
    updated = ctn.store.update_im_message_meta(mid, {"pinned": bool(body.pinned)})
    return {"item": updated}


@router.get("/messages/search")
def search_messages_api(
    q: str = "",
    channel_id: str = "",
    limit: int = 40,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    visible = ctn.store.list_visible_im_channels(
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
    )
    ch_map = {c["id"]: c["name"] for c in visible}
    hits = ctn.store.search_im_messages(
        visible_channel_ids=list(ch_map.keys()),
        q=q,
        channel_id=channel_id,
        limit=limit,
    )
    for h in hits:
        h["channel_name"] = ch_map.get(h["channel_id"], h["channel_id"])
    return {"items": hits, "total": len(hits)}


# -------------------- 6. 本会话「任务」看板（复用唯一 tasks 主账） --------------------
@router.get("/channels/{cid}/tasks")
def list_channel_tasks_api(
    cid: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    cards = ctn.store.list_channel_task_cards(cid)
    seen_tids: set[str] = set()
    items = []
    for m in cards:
        tid = m.get("task_id") or ""
        if not tid or tid in seen_tids:
            continue
        seen_tids.add(tid)
        enriched = enrich_task_card_message(ctn, m)
        if enriched.get("task_card"):
            items.append(
                {
                    **enriched["task_card"],
                    "card_message_id": m["id"],
                    "assignee_bot": (m.get("meta") or {}).get("assignee_bot") or "argi",
                    "initiator": (m.get("meta") or {}).get("initiator") or m.get("sender_name") or "",
                    "created_at": m["created_at"],
                }
            )
    return {"items": items, "total": len(items)}


@router.post("/channels/{cid}/tasks")
def create_channel_task_api(
    cid: str,
    body: CreateChannelTaskBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("task.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "当前角色无权交办任务")
    if not ctn.is_feature_enabled(principal.tenant_id, "tasks"):
        raise err("FEATURE_DISABLED", "当前租户未开启任务中心")
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    assert_user_can_speak_im(ctn, principal, ch)

    # P1-3 幂等去重：相同 action_key 重试直接返回已有任务卡
    act_key = (body.action_key or "").strip()
    if act_key:
        for existing_card in ctn.store.list_channel_task_cards(cid, limit=100):
            if (existing_card.get("meta") or {}).get("action_key") == act_key:
                ex_task = ctn.store.get_task(existing_card.get("task_id") or "", tenant_id=ch["tenant_id"])
                return {
                    "task": ex_task,
                    "run_id": existing_card.get("run_id") or "",
                    "card_message": enrich_task_card_message(ctn, existing_card),
                    "deduplicated": True,
                }

    assignee = (body.assignee_bot_handle or "argi").strip().lstrip("@")
    desc = body.description.strip() or f"来源会话：{ch['name']}\n承接数字员工：@{assignee}\n\n{body.title.strip()}"
    runner = ctn.default_runner(tenant_id=ch["tenant_id"])
    task = ctn.store.create_task(
        title=body.title.strip(),
        description=desc,
        runner=runner,
        tenant_id=ch["tenant_id"],
        owner_id=principal.username,
    )
    run_id = ""
    stage = "assigned"
    if body.run_immediately:
        run_obj = ctn.runs.start(
            RunRequest(
                prompt=desc,
                subject=principal.username,
                tenant_id=ch["tenant_id"],
                task_id=task["id"],
                kind="task",
                runner=runner,
                subject_is_admin=principal.can_use_host_hermes(),
            )
        )
        run_id = run_obj["id"]
        stage = "running"

    card_msg = ctn.store.add_im_message(
        tenant_id=ch["tenant_id"],
        channel_id=cid,
        sender_type="system",
        sender_id="system",
        sender_name="工作交办卡",
        sender_avatar="#7C3AED",
        content=f"已由 {principal.display_name or principal.username} 交办工作「{task['title']}」（承接：@{assignee}）",
        task_id=task["id"],
        run_id=run_id,
        msg_type="task_card",
        meta={
            "card_version": 1,
            "stage": stage,
            "task_title": task["title"],
            "assignee_bot": assignee,
            "initiator": principal.display_name or principal.username,
            **({"action_key": act_key} if act_key else {}),
        },
    )
    if run_id:
        watch_channel_task_delivery(
            ctn,
            run_id=run_id,
            task_id=task["id"],
            channel_id=cid,
            card_msg_id=card_msg["id"],
            tenant_id=ch["tenant_id"],
        )
    return {"task": task, "run_id": run_id, "card_message": enrich_task_card_message(ctn, card_msg)}


@router.post("/tasks/{task_id}/run")
def run_channel_task_api(
    task_id: str,
    channel_id: str = "",
    card_msg_id: str = "",
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("task.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "当前角色无权执行任务")
    task = ctn.store.get_task(task_id, tenant_id=principal.tenant_id)
    if not task:
        raise err("TASK_NOT_FOUND", "任务不存在")
    assert_sufficient_credits(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        is_super_admin=principal.is_super_admin,
        model_key=task.get("model") or "",
    )
    runner = task.get("runner") or ctn.default_runner(tenant_id=principal.tenant_id)
    run_obj = ctn.runs.start(
        RunRequest(
            prompt=task.get("description") or task["title"],
            subject=principal.username,
            tenant_id=task["tenant_id"],
            task_id=task["id"],
            kind="task",
            runner=runner,
            subject_is_admin=principal.can_use_host_hermes(),
        )
    )
    if channel_id and card_msg_id:
        ctn.store.update_im_message_meta(card_msg_id, {"stage": "running", "run_id": run_obj["id"]})
        watch_channel_task_delivery(
            ctn,
            run_id=run_obj["id"],
            task_id=task["id"],
            channel_id=channel_id,
            card_msg_id=card_msg_id,
            tenant_id=task["tenant_id"],
        )
    return {"task": task, "run": run_obj}


# -------------------- 7. 用户举报工单（R-11） --------------------
@router.post("/reports")
def create_report_api(
    body: CreateReportBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ttype = body.target_type.strip().lower()
    if ttype not in ("message", "channel", "user", "bot"):
        raise err("CONFIG_INVALID", "举报对象仅支持 message / channel / user / bot")
    snapshot: dict[str, Any] = {}
    channel_id = body.channel_id.strip()
    if ttype == "message":
        m = ctn.store.get_im_message(body.target_id, include_deleted=True)
        if m:
            channel_id = channel_id or m["channel_id"]
            snapshot = {
                "message_id": m["id"],
                "sender_id": m["sender_id"],
                "sender_name": m["sender_name"],
                "content": m["content"][:1000],
                "created_at": m["created_at"],
            }
    elif ttype == "channel":
        c = ctn.store.get_im_channel(body.target_id)
        if c:
            channel_id = c["id"]
            snapshot = {"channel_id": c["id"], "name": c["name"], "owner_user_id": c.get("owner_user_id") or ""}
    elif ttype == "user":
        u = ctn.store.get_user(body.target_id)
        if u:
            snapshot = {"user_id": u["id"], "username": u["username"], "display_name": u["display_name"], "argi_id": u.get("argi_id") or ""}
    elif ttype == "bot":
        b = ctn.store.get_im_bot(body.target_id)
        if b:
            snapshot = {"bot_id": b["id"], "handle": b["handle"], "name": b["name"], "owner_user_id": b.get("owner_user_id") or ""}

    rep = ctn.store.create_im_report(
        tenant_id=principal.tenant_id,
        reporter_id=principal.user_id,
        reporter_name=principal.display_name or principal.username,
        target_type=ttype,
        target_id=body.target_id,
        channel_id=channel_id,
        reason=body.reason,
        detail=body.detail,
        snapshot=snapshot,
    )
    ctn.record_audit(
        principal,
        action="im.report.create",
        target_type=ttype,
        target_id=body.target_id,
        summary=f"提交 IM 合规举报（{body.reason}）",
        ip=get_client_ip(request),
    )
    return {"item": rep}


# -------------------- 8. 管理后台合规风控、敏感词库、举报处置与租户策略 --------------------
@router.get("/admin/compliance")
def admin_get_compliance(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("admin.access", "tenant.settings", "tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    cfg = get_im_compliance_config(ctn, include_secrets=False)
    tenants = ctn.store.list_tenants() if principal.is_super_admin else [t for t in [ctn.store.get_tenant(principal.tenant_id)] if t]
    users = ctn.store.list_users(tenant_id=scope_tid)[:100]
    return {
        "config": cfg,
        "tenants": [
            {
                "id": t["id"],
                "name": t["name"],
                "plan_tier": t.get("plan_tier") or t.get("plan") or "enterprise",
                "max_bots_per_user": t.get("max_bots_per_user", 5),
                "daily_bot_create_limit": t.get("daily_bot_create_limit", 3),
                "allow_cross_tenant_social": bool(t.get("allow_cross_tenant_social")),
                "require_real_name_for_im": bool(t.get("require_real_name_for_im")),
                "bot_relay_max_hops": t.get("bot_relay_max_hops", 3),
                "im_emergency_muted": bool(t.get("im_emergency_muted")),
            }
            for t in tenants
        ],
        "users": [
            {
                "id": u["id"],
                "username": u["username"],
                "display_name": u["display_name"],
                "tenant_id": u["tenant_id"],
                "argi_id": u.get("argi_id") or "",
                "phone": u.get("phone") or "",
                "real_name_status": u.get("real_name_status") or "unverified",
                "im_status": u.get("im_status") or "active",
            }
            for u in users
        ],
    }


@router.put("/admin/compliance")
def admin_save_compliance(
    body: ComplianceConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.manage", "capability.manage", "tenant.settings")),
    ctn: Container = Depends(get_container),
):
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    cfg = save_im_compliance_config(ctn, patch)
    ctn.record_audit(
        principal,
        action="im.compliance.update",
        target_type="settings",
        target_id="im_compliance",
        summary=f"更新 Argi IM 全站合规风控配置（全站静默={'开' if cfg.get('global_emergency_mute') else '关'}，审核通道={cfg.get('provider')}）",
        ip=get_client_ip(request),
    )
    return {"config": cfg}


@router.patch("/admin/tenants/{tid}/im-policy")
def admin_update_tenant_im_policy(
    tid: str,
    body: TenantImPolicyBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    if not principal.is_super_admin and tid != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权修改其他租户 IM 策略")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    updated = ctn.store.update_tenant(tid, patch)
    if not updated:
        raise err("NOT_FOUND", "租户不存在")
    ctn.record_audit(
        principal,
        action="im.tenant_policy.update",
        target_type="tenant",
        target_id=tid,
        summary=f"更新租户 {tid} Argi IM 社交、配额与静默策略",
        detail=patch,
        tenant_id=tid,
        ip=get_client_ip(request),
    )
    return {"tenant": updated}


@router.patch("/admin/users/{uid}/im-status")
def admin_update_user_im_status(
    uid: str,
    body: UserImStatusBody,
    request: Request,
    principal: Principal = Depends(require_perm("user.write", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    u = ctn.store.get_user(uid)
    if not u:
        raise err("NOT_FOUND", "用户不存在")
    if not principal.is_super_admin and u["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权操作其他租户用户")
    patch: dict[str, Any] = {}
    if body.im_status is not None:
        if body.im_status not in ("active", "muted", "banned"):
            raise err("CONFIG_INVALID", "im_status 仅支持 active / muted / banned")
        patch["im_status"] = body.im_status
    if body.real_name_status is not None:
        if body.real_name_status not in ("unverified", "verified", "restricted"):
            raise err("CONFIG_INVALID", "real_name_status 仅支持 unverified / verified / restricted")
        patch["real_name_status"] = body.real_name_status
    updated = ctn.store.update_user(u["id"], patch)
    ctn.record_audit(
        principal,
        action="im.user_status.update",
        target_type="user",
        target_id=u["id"],
        summary=f"更新用户 {u['username']} IM 风控状态：{patch}",
        tenant_id=u["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"user": updated}


@router.get("/admin/moderation-rules")
def admin_list_moderation_rules(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("admin.access", "tenant.settings", "tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_moderation_rules(tenant_id=scope_tid)
    return {"items": items, "total": len(items)}


@router.post("/admin/moderation-rules")
def admin_create_moderation_rule(
    body: ModerationRuleBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    tid = body.tenant_id if principal.is_super_admin else principal.tenant_id
    rule = ctn.store.create_moderation_rule(
        tenant_id=tid or "*",
        category=body.category,
        pattern=body.pattern,
        match_mode=body.match_mode,
        action=body.action,
        enabled=body.enabled,
        created_by=principal.username,
    )
    ctn.record_audit(
        principal,
        action="im.moderation_rule.create",
        target_type="im_moderation_rule",
        target_id=rule["id"],
        summary=f"新增 IM 审核规则 [{rule['category']}/{rule['action']}] {rule['pattern']}",
        ip=get_client_ip(request),
    )
    return {"item": rule}


@router.patch("/admin/moderation-rules/{rid}")
def admin_update_moderation_rule(
    rid: str,
    body: UpdateModerationRuleBody,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    updated = ctn.store.update_moderation_rule(rid, {k: v for k, v in body.model_dump().items() if v is not None})
    if not updated:
        raise err("NOT_FOUND", "审核规则不存在")
    return {"item": updated}


@router.delete("/admin/moderation-rules/{rid}")
def admin_delete_moderation_rule(
    rid: str,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    ok = ctn.store.delete_moderation_rule(rid)
    if not ok:
        raise err("NOT_FOUND", "审核规则不存在")
    return {"id": rid, "deleted": True}


@router.get("/admin/moderation-logs")
def admin_list_moderation_logs(
    request: Request,
    tenant_id: str | None = None,
    limit: int = 100,
    principal: Principal = Depends(require_perm("admin.access", "audit.read", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_moderation_logs(tenant_id=scope_tid, limit=limit)
    return {"items": items, "total": len(items)}


@router.get("/admin/reports")
def admin_list_reports(
    request: Request,
    tenant_id: str | None = None,
    status: str | None = None,
    principal: Principal = Depends(require_perm("admin.access", "tenant.settings", "tenant.manage", "audit.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_im_reports(tenant_id=scope_tid, status=status)
    return {"items": items, "total": len(items)}


@router.post("/admin/reports/{rid}/resolve")
def admin_resolve_report(
    rid: str,
    body: ResolveReportBody,
    request: Request,
    principal: Principal = Depends(require_perm("user.write", "tenant.settings", "tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    rep = ctn.store.get_im_report(rid)
    if not rep:
        raise err("NOT_FOUND", "举报工单不存在")
    if not principal.is_super_admin and rep["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权处置其他租户举报")

    act = body.action_taken.strip().lower()
    snap = rep.get("snapshot") or {}
    if act == "delete_message" and rep["target_type"] == "message":
        ctn.store.soft_delete_im_message(rep["target_id"])
    elif act == "mute_user":
        uid = rep["target_id"] if rep["target_type"] == "user" else snap.get("sender_id")
        if uid:
            ctn.store.update_user(str(uid), {"im_status": "muted"})
    elif act == "ban_user":
        uid = rep["target_id"] if rep["target_type"] == "user" else snap.get("sender_id")
        if uid:
            ctn.store.update_user(str(uid), {"im_status": "banned"})
    elif act == "mute_channel":
        cid = rep["target_id"] if rep["target_type"] == "channel" else rep.get("channel_id")
        if cid:
            ctn.store.update_im_channel(str(cid), {"status": "muted"})
    elif act == "disable_bot":
        bid = rep["target_id"] if rep["target_type"] == "bot" else snap.get("bot_id")
        if bid:
            ctn.store.update_im_bot(str(bid), {"enabled": False, "status": "disabled"})

    updated = ctn.store.resolve_im_report(
        rid,
        handler_id=principal.user_id,
        status="dismissed" if body.status == "dismissed" else "resolved",
        action_taken=act,
        handle_note=body.handle_note,
    )
    ctn.record_audit(
        principal,
        action="im.report.resolve",
        target_type="im_report",
        target_id=rid,
        summary=f"处置举报工单 {rid}（动作：{act}）",
        tenant_id=rep["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"item": updated}


# ============================================================
# Batch 1 · Argi IM 演示组织一键初始化 & 群内行业包审批卡实时同步
# ============================================================
class SeedImDemoBody(BaseModel):
    reset: bool = False


class ImPackApprovalDecideBody(BaseModel):
    pack_slug: str = "ai-hardware"
    deliverable_id: str = Field(..., min_length=1)
    decision: str = Field(..., pattern="^(approve|reject)$")
    payload_hash: str = Field(default="", max_length=64)
    note: str = Field(default="", max_length=500)
    channel_id: str = Field(..., min_length=1, max_length=64)
    message_id: str = Field(..., min_length=1, max_length=64)


@router.get("/demo/accounts")
def get_im_demo_accounts(
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    """列出当前租户已预置的 Argi IM 演示组织可登录账号（明确标识示例身份，便于双端真人互测）。"""
    from app.core.im_demo_seed import DEMO_ORG_PASSWORD, list_demo_accounts_for_tenant

    return {
        "accounts": list_demo_accounts_for_tenant(ctn, principal.tenant_id),
        "default_password": DEMO_ORG_PASSWORD,
    }


@router.post("/demo/seed", dependencies=[Depends(require_feature("im_group_chat")), Depends(require_feature("tasks"))])
def seed_im_demo_org(
    body: SeedImDemoBody | None = None,
    request: Request = None,
    principal: Principal = Depends(require_perm("task.write")),
    ctn: Container = Depends(get_container),
):
    """一键为当前租户幂等初始化 Argi IM 演示组织（4 位可登录同事 + 3 位数字员工 + 协作群 + 私聊 + 任务卡与行业包审批卡）。"""
    from app.core.im_demo_seed import seed_im_demo_organization

    want_reset = bool(body and body.reset)
    if want_reset and not (principal.is_super_admin or principal.role_id == "tenant_admin"):
        raise err("AUTH_FORBIDDEN", "仅管理员可重置演示组织对话记录")
    result = seed_im_demo_organization(
        ctn,
        principal.tenant_id,
        principal.user_id,
        principal.username,
        reset=want_reset,
    )
    if request:
        ctn.record_audit(
            principal,
            action="im.demo.seed",
            target_type="im_demo",
            target_id=result["group_channel_id"],
            summary="初始化 Argi IM 演示组织与协作场景数据",
            ip=get_client_ip(request),
        )
    return result


@router.post("/pack-approval/decide", dependencies=[Depends(require_feature("tasks"))])
def decide_im_pack_approval_card(
    body: ImPackApprovalDecideBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """IM 和工作台走同一审批事务，额外校验当前群和原卡身份。"""
    from app.store.pack_demo_sync import demo_tx

    assert_user_can_speak_im(ctn, principal)
    with demo_tx(ctn.store, principal.tenant_id, body.pack_slug) as sync:
        item = sync.decide(principal, body.deliverable_id, body, via_im=True)
    ctn.record_audit(
        principal, action="im.pack_approval.decide", target_type="pack_demo", target_id=item["id"],
        summary=f"IM 审批行业包样例 v{item['revision']} · {item['status']}", ip=get_client_ip(request),
    )
    return {"ok": True, "deliverable": item}


# -------------------- 10. 行业工作区 / 项目关联 IM 群联动与实时查数报表 --------------------

class EnsureContextGroupBody(BaseModel):
    context_type: str = Field(..., pattern=r"^(pack_demo|pack_instance|project)$")
    context_id: str = Field(..., min_length=1, max_length=120)
    workspace_id: str = Field(default="", max_length=120)
    scope_id: str = Field(default="", max_length=120)
    title: str = Field(default="", max_length=120)


class ContextDispatchBody(BaseModel):
    channel_id: str = Field(..., min_length=1, max_length=120)
    context_type: str = Field(..., pattern=r"^(pack_demo|pack_instance|project)$")
    context_id: str = Field(..., min_length=1, max_length=120)
    scope_id: str = Field(default="", max_length=120)
    content: str = Field(default="", max_length=4000)
    auto_reply: bool = True
    action_mode: str = Field(default="auto", pattern=r"^(auto|report|alerts|create_task|chat_only)$")
    file_refs: list[str] = Field(default_factory=list)


class SyncContextApprovalsBody(BaseModel):
    channel_id: str = Field(..., min_length=1, max_length=120)
    pack_slug: str = Field(..., min_length=1, max_length=64)


def _enrich_context_messages(ctn: Container, channel_id: str, limit: int = 50) -> list[dict[str, Any]]:
    raw = ctn.store.list_im_messages(channel_id, limit=limit)
    return [enrich_task_card_message(ctn, m) for m in raw]


@router.post("/context/ensure-group")
def ensure_context_im_group(
    body: EnsureContextGroupBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """自动绑定行业工作区（电商/工程/正式实例）或项目对应的唯一 Argi IM 协作群，返回群聊、最新消息及实时数据汇总。"""
    from app.core.industry_im_bridge import build_context_live_summary, ensure_context_channel

    ch = ensure_context_channel(
        ctn,
        principal,
        context_type=body.context_type,
        context_id=body.context_id,
        workspace_id=body.workspace_id,
        title=body.title,
    )
    msgs = _enrich_context_messages(ctn, ch["id"], limit=50)
    live = build_context_live_summary(
        ctn, principal, body.context_type, body.context_id, scope_id=body.scope_id,
    )
    return {
        "channel": _enrich_channel_for_user(ctn, ch, principal.user_id),
        "messages": msgs,
        "live_summary": live,
    }


@router.post("/context/dispatch")
def dispatch_context_im_message(
    body: ContextDispatchBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """在行业/项目关联群发消息：实时经合规审核落库，机器人自动监听并输出连库报表或派发后台任务卡。"""
    from app.core.industry_im_bridge import (
        build_context_live_summary,
        dispatch_context_bot_response,
        verify_context_access,
    )

    verify_context_access(ctn, principal, body.context_type, body.context_id)
    ch = ctn.store.get_im_channel(body.channel_id)
    if not ch:
        raise err("NOT_FOUND", "关联项目群不存在")
    _assert_channel_access(ctn, principal, ch)
    assert_user_can_speak_im(ctn, principal, ch)

    clean_refs = list(dict.fromkeys([str(x).strip() for x in (body.file_refs or []) if str(x).strip()]))[:5]
    text = body.content.strip()
    if not text and clean_refs:
        names = "、".join(r.split("/")[-1] for r in clean_refs)
        text = f"📎 上传了 {len(clean_refs)} 份资料（{names}），请帮我结合当前项目分析要点与下一步建议。"
    if not text:
        raise err("CONFIG_INVALID", "请输入消息内容或附带文件")

    mod = moderate_im_content(
        ctn,
        tenant_id=ch["tenant_id"],
        user_id=principal.user_id,
        channel_id=ch["id"],
        text=text,
        direction="input",
        ip=get_client_ip(request),
    )
    if not mod.get("allowed", True):
        raise err("CONTENT_BLOCKED", mod.get("reason") or "消息未通过合规审核，已拦截")

    safe_text = mod.get("text") or text
    msg_meta: dict[str, Any] = {
        "context_type": body.context_type,
        "context_id": body.context_id,
        "scope_id": body.scope_id,
    }
    if clean_refs:
        msg_meta["file_refs"] = clean_refs

    user_msg = ctn.store.add_im_message(
        tenant_id=ch["tenant_id"],
        channel_id=ch["id"],
        sender_type="user",
        sender_id=principal.user_id,
        sender_name=principal.display_name or principal.username,
        sender_avatar="",
        content=safe_text,
        meta=msg_meta,
    )

    bot_msg = None
    created_task = None
    should_reply = body.action_mode != "chat_only" and (
        body.auto_reply or "@" in safe_text or body.action_mode != "auto" or bool(clean_refs)
    )
    if should_reply:
        bot_msg, created_task = dispatch_context_bot_response(
            ctn,
            principal,
            channel=ch,
            user_msg=user_msg,
            context_type=body.context_type,
            context_id=body.context_id,
            scope_id=body.scope_id,
            action_mode=body.action_mode,
            file_refs=clean_refs,
        )

    msgs = _enrich_context_messages(ctn, ch["id"], limit=50)
    live = build_context_live_summary(
        ctn, principal, body.context_type, body.context_id, scope_id=body.scope_id,
    )
    return {
        "user_message": user_msg,
        "bot_message": enrich_task_card_message(ctn, bot_msg) if bot_msg else None,
        "created_task": created_task,
        "messages": msgs,
        "live_summary": live,
    }


@router.post("/context/sync-approvals", dependencies=[Depends(require_feature("tasks"))])
def sync_context_pending_approvals(
    body: SyncContextApprovalsBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """将当前行业样例中待审批的单据一键同步推入当前项目群，便于团队直接在右侧群抽屉批单。"""
    from app.core.industry_im_bridge import sync_pending_demo_approvals_to_channel

    ch = ctn.store.get_im_channel(body.channel_id)
    if not ch:
        raise err("NOT_FOUND", "关联项目群不存在")
    _assert_channel_access(ctn, principal, ch)
    res = sync_pending_demo_approvals_to_channel(
        ctn, principal, slug=body.pack_slug, channel_id=ch["id"],
    )
    msgs = _enrich_context_messages(ctn, ch["id"], limit=50)
    return {**res, "messages": msgs}
