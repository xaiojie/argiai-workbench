"""Argi IM P1/P2 路由：商业化配额查询、外部内容审核实测、任务回执对账、数字员工互联与熔断（R-08）、微群角色位、1v1 WebRTC 音视频信令。"""
from __future__ import annotations

import time
from typing import Any, Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.im_moderation import assert_user_can_speak_im, get_im_compliance_config, moderate_im_content
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, get_principal, require_feature, require_perm
from app.routers.im import (
    _assert_channel_access,
    _generate_bot_reply,
    _resolve_user_bot_quota,
    enrich_task_card_message,
)
from app.store import im_p1p2_ext as p12

router = APIRouter(prefix="/api/im", tags=["Argi IM P1/P2 商业化、互联与音视频"])


# -------------------- Pydantic Bodies --------------------

class ComplianceTestBody(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    direction: Literal["input", "output"] = "input"


class BotLinkCreateBody(BaseModel):
    bot_a_id: str = Field(..., min_length=1, max_length=64)
    bot_b_id: str = Field(..., min_length=1, max_length=64)
    max_relay_rounds: int = Field(default=3, ge=0, le=5)


class BotLinkDecideBody(BaseModel):
    decision: Literal["approve", "revoke"]


class BotRelayBody(BaseModel):
    bot_a_id: str = Field(..., min_length=1, max_length=64)
    bot_b_id: str = Field(..., min_length=1, max_length=64)
    topic: str = Field(..., min_length=1, max_length=2000)
    requested_rounds: int = Field(default=3, ge=1, le=8)


class MemberSeatBody(BaseModel):
    agent_seat: Literal["", "host", "executor", "reviewer"] = ""


class ChannelP2SettingsBody(BaseModel):
    auto_card_on_mention: bool | None = None
    relay_max_rounds: int | None = Field(default=None, ge=0, le=5)


class CallStartBody(BaseModel):
    channel_id: str = Field(..., min_length=1, max_length=64)
    call_type: Literal["audio", "video"] = "audio"
    offer_sdp: str = Field(default="", max_length=65536)


class CallSignalBody(BaseModel):
    action: Literal["answer", "ice", "reject", "end", "missed"]
    sdp: str = Field(default="", max_length=65536)
    ice_candidate: dict[str, Any] | None = None


class CallConfigBody(BaseModel):
    provider_mode: Literal["webrtc_p2p", "livekit", "trtc", "agora"] = "webrtc_p2p"
    stun_urls: list[str] = Field(default_factory=lambda: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"])
    turn_url: str = Field(default="", max_length=256)
    turn_username: str = Field(default="", max_length=128)
    turn_credential: str = Field(default="", max_length=256)
    livekit_ws_url: str = Field(default="", max_length=256)
    trtc_sdk_app_id: str = Field(default="", max_length=64)


# ============================================================
# P1-1: 商业化配额视图 & 外部审核实时测通（R-04 / R-05 / R-12）
# ============================================================

@router.get("/quotas/me")
def get_my_im_quotas(
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    q_info = _resolve_user_bot_quota(ctn, principal.tenant_id)
    owned_cnt = ctn.store.count_user_personal_bots(principal.user_id)
    today_cnt = ctn.store.count_bots_created_today(tenant_id=principal.tenant_id, owner_user_id=principal.user_id)
    plan_tier = str(tenant.get("plan_tier") or tenant.get("plan") or "enterprise").strip().lower()
    return {
        "plan_tier": plan_tier,
        "bots": {
            **q_info,
            "owned_personal_count": owned_cnt,
            "created_today_count": today_cnt,
            "remaining_slots": max(0, q_info["max_bots_per_user"] - owned_cnt),
        },
        "stranger_default_daily_turns": int(tenant.get("stranger_daily_free_turns") or 5),
        "plan_matrix": {
            "free": {"max_bots_per_user": 1, "daily_bot_create_limit": 2, "stranger_daily_free_turns": 3},
            "pro": {"max_bots_per_user": 3, "daily_bot_create_limit": 3, "stranger_daily_free_turns": 10},
            "enterprise": {"max_bots_per_user": 10, "daily_bot_create_limit": 5, "stranger_daily_free_turns": 20},
        },
    }


@router.post("/admin/compliance/test")
def admin_test_im_compliance(
    body: ComplianceTestBody,
    request: Request,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    """管理员测试当前内容审核通道（本地词库 / 阿里云绿网 / 腾讯云天御 TMS / 自定义 Webhook）。"""
    cfg = get_im_compliance_config(ctn, include_secrets=False)
    t0 = time.perf_counter()
    res = moderate_im_content(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        channel_id="compliance-probe",
        text=body.text,
        direction=body.direction,
        is_sensitive_scene=True,
        ip=get_client_ip(request),
    )
    ms = round((time.perf_counter() - t0) * 1000, 1)
    return {
        **res,
        "provider": cfg.get("provider", "local"),
        "fail_closed": bool(cfg.get("fail_closed", True)),
        "latency_ms": ms,
    }


# ============================================================
# P1-3: 任务回执幂等与 RECONCILE 对账
# ============================================================

@router.post("/channels/{cid}/tasks/reconcile")
def reconcile_channel_tasks_api(
    cid: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """对会话内所有任务卡与底层 tasks/runs 权威状态执行幂等对账，异常失联状态落 unknown 待人工核对。"""
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)

    cards = ctn.store.list_channel_task_cards(cid, limit=100)
    reconciled: list[dict[str, Any]] = []
    updated_count = 0
    unknown_count = 0

    for msg in cards:
        tid = str(msg.get("task_id") or "").strip()
        if not tid:
            continue
        meta = dict(msg.get("meta") or {})
        old_stage = str(meta.get("stage") or "assigned")
        task = ctn.store.get_task(tid, tenant_id=ch["tenant_id"])
        if not task:
            new_stage = "unknown"
            note = "未找到对应任务主账记录，已标为待核对"
        else:
            runs = ctn.store.list_runs(task_id=tid, tenant_id=ch["tenant_id"], limit=1)
            latest_run = runs[0] if runs else None
            t_status = str(task.get("status") or "").lower()
            r_status = str((latest_run or {}).get("status") or "").lower()
            if t_status in ("done", "succeeded", "completed") or r_status == "succeeded":
                new_stage = "delivered"
                note = "已核对任务与运行结果完成"
            elif t_status == "waiting_approval" or r_status == "waiting_approval":
                new_stage = "waiting_approval"
                note = "等待人工安全确认"
            elif r_status in ("running", "queued"):
                new_stage = "running"
                note = "执行中"
            elif old_stage == "running" and not latest_run:
                new_stage = "unknown"
                note = "运行回执缺失，已标为待人工核对"
            elif t_status in ("failed", "canceled", "stopped") or r_status in ("failed", "stopped"):
                new_stage = "unknown"
                note = f"执行异常结束（{r_status or t_status}），请人工复核或重跑"
            else:
                new_stage = "assigned"
                note = "已交办待启动"

        if new_stage == "unknown":
            unknown_count += 1
        if new_stage != old_stage or meta.get("reconcile_note") != note:
            ctn.store.update_im_message_meta(
                msg["id"],
                {"stage": new_stage, "reconcile_note": note, "reconciled": True},
            )
            updated_count += 1
            msg = ctn.store.get_im_message(msg["id"]) or msg
        enriched = enrich_task_card_message(ctn, msg)
        reconciled.append(
            {
                "card_message_id": msg["id"],
                "task_id": tid,
                "previous_stage": old_stage,
                "stage": new_stage,
                "note": note,
                "task_card": enriched.get("task_card"),
            }
        )

    return {
        "ok": True,
        "channel_id": cid,
        "checked": len(reconciled),
        "updated": updated_count,
        "unknown_count": unknown_count,
        "items": reconciled,
    }


# ============================================================
# P2-1: 数字员工 ↔ 数字员工互联对话与防死循环熔断（R-08）
# ============================================================

@router.get("/bot-links")
def list_im_bot_links(
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    links = p12.list_bot_links(ctn.store, tenant_id=principal.tenant_id)
    bots = {b["id"]: b for b in ctn.store.list_im_bots(tenant_id=principal.tenant_id, include_all_personal=True)}
    for lk in links:
        ba = bots.get(lk["bot_a_id"]) or {}
        bb = bots.get(lk["bot_b_id"]) or {}
        lk["bot_a"] = {"id": lk["bot_a_id"], "name": ba.get("name", lk["bot_a_id"]), "handle": ba.get("handle", "")}
        lk["bot_b"] = {"id": lk["bot_b_id"], "name": bb.get("name", lk["bot_b_id"]), "handle": bb.get("handle", "")}
    return {"items": links, "total": len(links)}


@router.post("/bot-links")
def create_im_bot_link(
    body: BotLinkCreateBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ba = ctn.store.get_im_bot(body.bot_a_id)
    bb = ctn.store.get_im_bot(body.bot_b_id)
    if not ba or not bb or ba["tenant_id"] != principal.tenant_id or bb["tenant_id"] != principal.tenant_id:
        raise err("NOT_FOUND", "指定的数字员工不存在或不属于当前企业空间")
    link = p12.create_or_approve_bot_link(
        ctn.store,
        tenant_id=principal.tenant_id,
        bot_1=ba,
        bot_2=bb,
        actor_user_id=principal.user_id,
        actor_is_admin=principal.can_access_admin(),
        max_relay_rounds=body.max_relay_rounds,
    )
    return {"item": link}


@router.post("/bot-links/{link_id}/decide")
def decide_im_bot_link(
    link_id: str,
    body: BotLinkDecideBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    link = p12.decide_bot_link(
        ctn.store,
        link_id=link_id,
        tenant_id=principal.tenant_id,
        actor_user_id=principal.user_id,
        actor_is_admin=principal.can_access_admin(),
        decision=body.decision,
    )
    return {"item": link}


@router.post("/channels/{cid}/bot-relay")
def run_im_bot_relay(
    cid: str,
    body: BotRelayBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """在群聊中触发两位已互联数字员工的受控接力讨论，达到上限自动熔断并提示真人介入（R-08）。"""
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    assert_user_can_speak_im(ctn, principal, ch)

    ba = ctn.store.get_im_bot(body.bot_a_id)
    bb = ctn.store.get_im_bot(body.bot_b_id)
    if not ba or not bb or ba["tenant_id"] != ch["tenant_id"] or bb["tenant_id"] != ch["tenant_id"]:
        raise err("NOT_FOUND", "指定的数字员工不存在")

    link = p12.get_active_bot_link(ctn.store, tenant_id=ch["tenant_id"], bot_1_id=ba["id"], bot_2_id=bb["id"])
    if not link:
        raise err("AUTH_FORBIDDEN", "两位数字员工尚未完成双方主人互联确认，无法发起互联对话")

    ch_opts = ctn.store.get_settings(f"im_channel_opts:{cid}") or {}
    ch_cap = int(ch_opts.get("relay_max_rounds") if ch_opts.get("relay_max_rounds") is not None else 3)
    effective_cap = max(0, min(5, int(link.get("max_relay_rounds", 3)), ch_cap))

    mod_in = moderate_im_content(
        ctn,
        tenant_id=ch["tenant_id"],
        user_id=principal.user_id,
        channel_id=cid,
        text=body.topic,
        direction="input",
        ip=get_client_ip(request),
    )
    if not mod_in["allowed"]:
        raise err("CONTENT_BLOCKED", mod_in["reason"])

    if effective_cap == 0:
        halt_msg = ctn.store.add_im_message(
            tenant_id=ch["tenant_id"],
            channel_id=cid,
            sender_type="system",
            sender_id="relay-fuse",
            sender_name="防循环熔断守卫",
            sender_avatar="#F59E0B",
            msg_type="relay_fuse",
            content="⚠️ 当前群聊/互联策略已将数字员工连续接力上限设为 0 轮，需真人直接主持发言。",
            meta={"fused": True, "max_rounds": 0, "executed_rounds": 0},
        )
        return {"fused": True, "executed_rounds": 0, "max_rounds": 0, "messages": [halt_msg]}

    rounds_to_run = min(body.requested_rounds, effective_cap)
    fused = body.requested_rounds > effective_cap or rounds_to_run == effective_cap
    emitted: list[dict[str, Any]] = []
    current_prompt = mod_in["text"]
    history = ctn.store.list_im_messages(cid, limit=12)

    for idx in range(rounds_to_run):
        speaker = ba if idx % 2 == 0 else bb
        peer = bb if idx % 2 == 0 else ba
        reply_text = _generate_bot_reply(
            ctn,
            tenant_id=ch["tenant_id"],
            bot=speaker,
            channel=ch,
            history=history,
            user_prompt=f"[数字员工互联接力第 {idx + 1}/{rounds_to_run} 轮 · 对话对象 @{peer['handle']}]\n{current_prompt}",
            username=principal.username,
        )
        mod_out = moderate_im_content(
            ctn,
            tenant_id=ch["tenant_id"],
            user_id=principal.user_id,
            channel_id=cid,
            text=reply_text,
            direction="output",
        )
        safe_reply = mod_out["text"] if mod_out["allowed"] else "（该轮数字员工回复命中合规拦截规则，已停止接力）"
        m = ctn.store.add_im_message(
            tenant_id=ch["tenant_id"],
            channel_id=cid,
            sender_type="bot",
            sender_id=speaker["id"],
            sender_name=speaker["name"],
            sender_avatar=speaker.get("avatar_color") or "#7C3AED",
            content=safe_reply,
            meta={"relay_round": idx + 1, "relay_cap": effective_cap, "relay_link_id": link["id"]},
            moderation_status=mod_out["status"] if mod_out["allowed"] else "blocked",
        )
        emitted.append(m)
        history.append(m)
        current_prompt = safe_reply
        if not mod_out["allowed"]:
            fused = True
            break

    if fused:
        fuse_msg = ctn.store.add_im_message(
            tenant_id=ch["tenant_id"],
            channel_id=cid,
            sender_type="system",
            sender_id="relay-fuse",
            sender_name="防循环熔断守卫",
            sender_avatar="#F59E0B",
            msg_type="relay_fuse",
            content=f"🛡️ 已达到数字员工连续互联上限（{len(emitted)}/{effective_cap} 轮），系统已自动熔断防止死循环，请真人成员确认结论或继续指示。",
            meta={"fused": True, "max_rounds": effective_cap, "executed_rounds": len(emitted), "relay_link_id": link["id"]},
        )
        emitted.append(fuse_msg)

    return {
        "ok": True,
        "fused": fused,
        "executed_rounds": min(len(emitted), effective_cap),
        "max_rounds": effective_cap,
        "messages": emitted,
    }


# ============================================================
# P2-2: 微群聊角色位（host / executor / reviewer）与 @ 自动成卡开关
# ============================================================

@router.patch("/channels/{cid}/members/{member_type}/{member_id}/seat")
def set_channel_member_seat_api(
    cid: str,
    member_type: Literal["user", "bot"],
    member_id: str,
    body: MemberSeatBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    is_mgr = principal.can_access_admin() or ch.get("owner_user_id") == principal.user_id or ch.get("created_by") == principal.username
    if not is_mgr:
        raise err("AUTH_FORBIDDEN", "仅群主或管理员可分配微群角色位")
    existing = ctn.store.get_channel_member(cid, member_type, member_id)
    role = (existing or {}).get("role") or "member"
    updated = ctn.store.upsert_channel_member(cid, member_type, member_id, role=role, agent_seat=body.agent_seat)
    return {"item": updated}


@router.get("/channels/{cid}/p2-settings")
def get_channel_p2_settings(
    cid: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    opts = ctn.store.get_settings(f"im_channel_opts:{cid}") or {}
    return {
        "channel_id": cid,
        "auto_card_on_mention": bool(opts.get("auto_card_on_mention", False)),
        "relay_max_rounds": int(opts.get("relay_max_rounds") if opts.get("relay_max_rounds") is not None else 3),
    }


@router.patch("/channels/{cid}/p2-settings")
def update_channel_p2_settings(
    cid: str,
    body: ChannelP2SettingsBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    _assert_channel_access(ctn, principal, ch)
    is_mgr = principal.can_access_admin() or ch.get("owner_user_id") == principal.user_id or ch.get("created_by") == principal.username
    if not is_mgr:
        raise err("AUTH_FORBIDDEN", "仅群主或管理员可调整群协作策略")
    cur = ctn.store.get_settings(f"im_channel_opts:{cid}") or {}
    if body.auto_card_on_mention is not None:
        cur["auto_card_on_mention"] = bool(body.auto_card_on_mention)
    if body.relay_max_rounds is not None:
        cur["relay_max_rounds"] = max(0, min(5, int(body.relay_max_rounds)))
    ctn.store.set_settings_bulk(f"im_channel_opts:{cid}", cur)
    return {
        "channel_id": cid,
        "auto_card_on_mention": bool(cur.get("auto_card_on_mention", False)),
        "relay_max_rounds": int(cur.get("relay_max_rounds", 3)),
    }


# ============================================================
# 实时音视频通话（1v1 WebRTC 语音/视频信令 + 可配 STUN/TURN）
# ============================================================

def _call_config(ctn: Container) -> dict[str, Any]:
    saved = ctn.store.get_settings("im_call_config") or {}
    stun = saved.get("stun_urls")
    if not isinstance(stun, list) or not stun:
        stun = ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"]
    ice_servers: list[dict[str, Any]] = [{"urls": stun}]
    if saved.get("turn_url"):
        turn_entry: dict[str, Any] = {"urls": [str(saved["turn_url"])]}
        if saved.get("turn_username"):
            turn_entry["username"] = str(saved["turn_username"])
        if saved.get("turn_credential"):
            turn_entry["credential"] = str(saved["turn_credential"])
        ice_servers.append(turn_entry)
    return {
        "provider_mode": str(saved.get("provider_mode") or "webrtc_p2p"),
        "stun_urls": stun,
        "turn_url": str(saved.get("turn_url") or ""),
        "turn_username": str(saved.get("turn_username") or ""),
        "has_turn_credential": bool(saved.get("turn_credential")),
        "livekit_ws_url": str(saved.get("livekit_ws_url") or ""),
        "trtc_sdk_app_id": str(saved.get("trtc_sdk_app_id") or ""),
        "ice_servers": ice_servers,
    }


@router.get("/calls/config")
def get_im_call_config(
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    return _call_config(ctn)


@router.put("/admin/calls/config")
def save_im_call_config(
    body: CallConfigBody,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    cur = ctn.store.get_settings("im_call_config") or {}
    patch = {
        "provider_mode": body.provider_mode,
        "stun_urls": [u.strip() for u in body.stun_urls if u.strip()][:6] or ["stun:stun.l.google.com:19302"],
        "turn_url": body.turn_url.strip(),
        "turn_username": body.turn_username.strip(),
        "livekit_ws_url": body.livekit_ws_url.strip(),
        "trtc_sdk_app_id": body.trtc_sdk_app_id.strip(),
    }
    if body.turn_credential.strip() and not body.turn_credential.startswith("••••"):
        patch["turn_credential"] = body.turn_credential.strip()
    elif cur.get("turn_credential"):
        patch["turn_credential"] = cur["turn_credential"]
    ctn.store.set_settings_bulk("im_call_config", patch)
    return _call_config(ctn)


@router.post("/calls/start")
def start_im_call(
    body: CallStartBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(body.channel_id)
    if not ch:
        raise err("NOT_FOUND", "会话不存在")
    if ch.get("kind") != "dm":
        raise err("CONFIG_INVALID", "当前内建实时音视频支持 1v1 真人单聊（多人音视频建议接入 LiveKit / TRTC）")
    _assert_channel_access(ctn, principal, ch)
    assert_user_can_speak_im(ctn, principal, ch)

    members = ctn.store.list_channel_members(ch["id"])
    peer = next((m for m in members if m["member_type"] == "user" and m["member_id"] != principal.user_id), None)
    if not peer:
        raise err("NOT_FOUND", "未找到对方成员")
    peer_user = ctn.store.get_user(peer["member_id"]) or {}
    cfg = _call_config(ctn)

    call = p12.create_call_session(
        ctn.store,
        tenant_id=ch["tenant_id"],
        channel_id=ch["id"],
        call_type=body.call_type,
        caller_user_id=principal.user_id,
        caller_name=principal.display_name or principal.username,
        callee_user_id=peer["member_id"],
        callee_name=peer_user.get("display_name") or peer_user.get("username") or peer["member_id"],
        offer_sdp=body.offer_sdp,
        provider_mode=cfg["provider_mode"],
    )
    return {"item": call, "ice_servers": cfg["ice_servers"]}


@router.get("/calls/incoming")
def poll_incoming_im_calls(
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    items = p12.list_active_calls_for_user(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id)
    return {"items": items, "total": len(items)}


@router.get("/calls/{call_id}")
def get_im_call_state(
    call_id: str,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    call = p12.get_call_session(ctn.store, call_id)
    if not call or principal.user_id not in (call["caller_user_id"], call["callee_user_id"]):
        raise err("NOT_FOUND", "通话会话不存在")
    return {"item": call}


@router.post("/calls/{call_id}/signal")
def signal_im_call(
    call_id: str,
    body: CallSignalBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    before = p12.get_call_session(ctn.store, call_id)
    if not before:
        raise err("NOT_FOUND", "通话会话不存在")
    updated = p12.update_call_signal(
        ctn.store,
        call_id=call_id,
        actor_user_id=principal.user_id,
        action=body.action,
        sdp=body.sdp,
        ice_candidate=body.ice_candidate,
    )
    if body.action in ("end", "reject", "missed") and before["status"] in ("ringing", "active"):
        label = "视频通话" if updated["call_type"] == "video" else "语音通话"
        desc = {
            "end": f"📞 {label}已结束（{updated['caller_name']} ↔ {updated['callee_name']}）",
            "reject": f"📞 对方已拒绝{label}",
            "missed": f"📞 {label}未接听",
        }[body.action]
        ctn.store.add_im_message(
            tenant_id=updated["tenant_id"],
            channel_id=updated["channel_id"],
            sender_type="system",
            sender_id="im-call",
            sender_name="实时音视频通话",
            sender_avatar="#0EA5E9",
            msg_type="call_log",
            content=desc,
            meta={"call_id": updated["id"], "call_type": updated["call_type"], "call_status": updated["status"]},
        )
    return {"item": updated}
