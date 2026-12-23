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

from app.core.container import Container
from app.core.errors import err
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
from app.core.scheduler import validate_cron
from app.routers.deps import get_client_ip, get_container, get_principal, require_feature, require_perm, resolve_admin_scope_tenant
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/im", tags=["二期 · IM 多机器人协作与定时推送"])
notifications_router = APIRouter(prefix="/api/notifications", tags=["二期 · 统一消息中心"])

_MENTION_RE = re.compile(r"@([a-zA-Z0-9_-]{2,32})")


class BotBody(BaseModel):
    handle: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=1, max_length=64)
    avatar_color: str = "#7C3AED"
    role_title: str = "协作机器人"
    model_key: str = ""
    system_prompt: str = ""
    skills: list[str] = Field(default_factory=list)
    enabled: bool = True


class UpdateBotBody(BaseModel):
    handle: str | None = None
    name: str | None = None
    avatar_color: str | None = None
    role_title: str | None = None
    model_key: str | None = None
    system_prompt: str | None = None
    skills: list[str] | None = None
    enabled: bool | None = None


class ChannelBody(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = ""
    kind: str = "group"
    bot_ids: list[str] = Field(default_factory=list)
    pinned: bool = False


class SendImMessageBody(BaseModel):
    content: str = Field(..., min_length=1, max_length=8000)
    invoke_bots: bool = True


class PromoteImTaskBody(BaseModel):
    title: str | None = None
    description: str | None = None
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


# -------------------- 1. AI 机器人管理 --------------------
@router.get("/bots")
def list_bots(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    tid = resolve_admin_scope_tenant(request, principal, tenant_id) if principal.can_access_admin() else principal.tenant_id
    items = ctn.store.list_im_bots(tenant_id=tid)
    return {"items": items, "total": len(items)}


@router.post("/bots")
def create_bot(
    body: BotBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    bot = ctn.store.create_im_bot(
        tenant_id=principal.tenant_id,
        handle=body.handle,
        name=body.name,
        avatar_color=body.avatar_color,
        role_title=body.role_title,
        model_key=body.model_key,
        system_prompt=body.system_prompt,
        skills=body.skills,
        enabled=body.enabled,
    )
    ctn.record_audit(principal, action="im.bot.create", target_type="im_bot", target_id=bot["id"], summary=f"创建群聊机器人 @{bot['handle']}（{bot['name']}）", ip=get_client_ip(request))
    return {"item": bot}


@router.patch("/bots/{bid}")
def update_bot(
    bid: str,
    body: UpdateBotBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    bot = ctn.store.update_im_bot(bid, {k: v for k, v in body.model_dump().items() if v is not None})
    if not bot:
        raise err("NOT_FOUND", "机器人不存在")
    ctn.record_audit(principal, action="im.bot.update", target_type="im_bot", target_id=bid, summary=f"更新群聊机器人 @{bot['handle']}", ip=get_client_ip(request))
    return {"item": bot}


@router.delete("/bots/{bid}")
def delete_bot(
    bid: str,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    ok = ctn.store.delete_im_bot(bid)
    if not ok:
        raise err("CONFIG_INVALID", "内置系统机器人不可删除，或目标不存在")
    ctn.record_audit(principal, action="im.bot.delete", target_type="im_bot", target_id=bid, summary=f"删除群聊机器人 {bid}", ip=get_client_ip(request))
    return {"id": bid, "deleted": True}


# -------------------- 2. 群聊频道管理 --------------------
@router.get("/channels")
def list_channels(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    tid = resolve_admin_scope_tenant(request, principal, tenant_id) if (tenant_id and principal.can_access_admin()) else principal.tenant_id
    items = ctn.store.list_im_channels(tenant_id=tid)
    # 若新租户尚无群聊，自动创建一个默认协作群
    if not items and tid:
        created = ctn.store.create_im_channel(
            tenant_id=tid,
            name="租户多机器人协作群",
            description="支持 @argi / @analyst / @coder / @writer 多机器人并行协作与一键转任务",
            created_by=principal.username,
            pinned=True,
        )
        items = [created]
    return {"items": items, "total": len(items)}


@router.post("/channels")
def create_channel(
    body: ChannelBody,
    request: Request,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("session.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "只读角色无法新建群聊频道")
    ch = ctn.store.create_im_channel(
        tenant_id=principal.tenant_id,
        name=body.name,
        description=body.description,
        kind=body.kind,
        bot_ids=body.bot_ids,
        created_by=principal.username,
        pinned=body.pinned,
    )
    return {"item": ch}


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
    if not principal.has_any_perm("session.delete", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "当前角色无权删除群聊")
    ctn.store.delete_im_channel(cid)
    ctn.record_audit(principal, action="im.channel.delete", target_type="im_channel", target_id=cid, summary=f"删除群聊频道 {ch['name']}", ip=get_client_ip(request))
    return {"id": cid, "deleted": True}


# -------------------- 3. 群聊消息 & 多机器人 @ 并行协作回复 --------------------
@router.get("/channels/{cid}/messages")
def list_channel_messages(
    cid: str,
    limit: int = 120,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "群聊频道不存在")
    if not principal.is_super_admin and ch["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权访问其他租户群聊")
    msgs = ctn.store.list_im_messages(cid, limit=limit)
    bots = ctn.store.list_im_bots(tenant_id=ch["tenant_id"], enabled_only=True)
    return {"channel": ch, "items": msgs, "bots": bots, "total": len(msgs)}


def _build_bot_prompt_messages(
    ctn: Container,
    *,
    tenant_id: str,
    bot: dict[str, Any],
    channel: dict[str, Any],
    history: list[dict[str, Any]],
    user_prompt: str,
    username: str = "owner",
) -> list[dict[str, Any]]:
    # 自动检索三层知识库（整站 282 篇文章 + 租户团队库 + 发言人个人库）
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

    sys_prompt = (
        f"{bot.get('system_prompt') or '你是 ArgiAI 群聊协作机器人。'}\n"
        f"当前群聊：{channel['name']}。请直接针对最新消息给出专业、简洁、可落地的中文回复，可使用清晰的 Markdown 排版。{kb_ctx}"
    )
    conv_lines = []
    for m in history[-8:]:
        conv_lines.append(f"[{m['sender_name']}]: {m['content'][:500]}")
    conv_text = "\n".join(conv_lines)
    return [
        {"role": "system", "content": sys_prompt},
        {
            "role": "user",
            "content": f"近期群聊记录：\n{conv_text}\n\n请以 @{bot['handle']}（{bot['name']}）身份回复最新消息。",
        },
    ]


def _bot_fallback_reply(bot: dict[str, Any], user_prompt: str) -> str:
    return (
        f"收到！我是 @{bot['handle']}（{bot['name']} · {bot.get('role_title', '协作机器人')}）。"
        f"已记录你的请求：「{user_prompt[:120]}」。当前未检测到可用模型 Key，请在管理后台配置模型通道后即可获得实时 AI 深度协作回复。"
    )


def _generate_bot_reply(ctn: Container, *, tenant_id: str, bot: dict[str, Any], channel: dict[str, Any], history: list[dict[str, Any]], user_prompt: str, username: str = "owner") -> str:
    prompt_msgs = _build_bot_prompt_messages(
        ctn,
        tenant_id=tenant_id,
        bot=bot,
        channel=channel,
        history=history,
        user_prompt=user_prompt,
        username=username,
    )
    try:
        resolved = ctn.resolve_model_selection(bot.get("model_key") or "", tenant_id=tenant_id)
        if resolved.get("api_key") and resolved.get("base_url"):
            mc = ctn.make_model_client(
                {"base_url": resolved["base_url"], "api_key": resolved["api_key"], "model": resolved["model"]},
                tenant_id=tenant_id,
            )
            resp = mc.chat(messages=prompt_msgs, max_tokens=900)
            content = (resp.get("content") or "").strip()
            if content:
                return content
    except Exception as exc:
        return f"（@{bot['handle']} 调用大模型异常：{exc}）"

    return _bot_fallback_reply(bot, user_prompt)


@router.post("/channels/{cid}/messages")
def send_channel_message(
    cid: str,
    body: SendImMessageBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("session.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "只读角色无法在群聊发言")
    ch = ctn.store.get_im_channel(cid)
    if not ch:
        raise err("NOT_FOUND", "群聊频道不存在")
    if not principal.is_super_admin and ch["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权向其他租户群聊发消息")

    raw_mentions = list(dict.fromkeys(m.lower() for m in _MENTION_RE.findall(body.content)))
    user_msg = ctn.store.add_im_message(
        tenant_id=ch["tenant_id"],
        channel_id=cid,
        sender_type="user",
        sender_id=principal.user_id,
        sender_name=principal.display_name or principal.username,
        sender_avatar=principal.avatar_color or "#7C3AED",
        content=body.content.strip(),
        mentions=raw_mentions,
    )

    bot_replies: list[dict[str, Any]] = []
    if body.invoke_bots:
        all_bots = ctn.store.list_im_bots(tenant_id=ch["tenant_id"], enabled_only=True)
        by_handle = {b["handle"].lower(): b for b in all_bots}
        if "all" in raw_mentions:
            targets = all_bots[:4]
        else:
            targets = [by_handle[h] for h in raw_mentions if h in by_handle][:4]
        history = ctn.store.list_im_messages(cid, limit=16)
        for bot in targets:
            reply_text = _generate_bot_reply(
                ctn,
                tenant_id=ch["tenant_id"],
                bot=bot,
                channel=ch,
                history=history,
                user_prompt=body.content.strip(),
                username=principal.username,
            )
            bmsg = ctn.store.add_im_message(
                tenant_id=ch["tenant_id"],
                channel_id=cid,
                sender_type="bot",
                sender_id=bot["id"],
                sender_name=f"{bot['name']} (@{bot['handle']})",
                sender_avatar=bot.get("avatar_color") or "#7C3AED",
                content=reply_text,
                mentions=[principal.username],
                meta={"bot_handle": bot["handle"], "reply_to": user_msg["id"]},
            )
            bot_replies.append(bmsg)
            history.append(bmsg)
            ctn.store.create_notification(
                tenant_id=ch["tenant_id"],
                user_id=principal.user_id,
                kind="im_reply",
                title=f"{bot['name']} 在「{ch['name']}」回复了你",
                body=reply_text[:200],
                link=f"/workbench/?tab=im&channel={cid}",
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
    """多机器人群聊真 SSE 流式接口：毫秒级逐 token 推送每个被 @ 机器人的实时回复，结束后落库并同步通知中心。"""
    if not principal.has_any_perm("session.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "只读角色无法在群聊发言")
    ch = await asyncio.to_thread(ctn.store.get_im_channel, cid)
    if not ch:
        raise err("NOT_FOUND", "群聊频道不存在")
    if not principal.is_super_admin and ch["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权向其他租户群聊发消息")

    content_text = body.content.strip()
    raw_mentions = list(dict.fromkeys(m.lower() for m in _MENTION_RE.findall(content_text)))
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
    )

    targets: list[dict[str, Any]] = []
    if body.invoke_bots:
        all_bots = await asyncio.to_thread(ctn.store.list_im_bots, tenant_id=ch["tenant_id"], enabled_only=True)
        by_handle = {b["handle"].lower(): b for b in all_bots}
        if "all" in raw_mentions:
            targets = all_bots[:4]
        else:
            targets = [by_handle[h] for h in raw_mentions if h in by_handle][:4]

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
                        "role_title": b.get("role_title") or "协作机器人",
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
                    "role_title": bot.get("role_title") or "协作机器人",
                },
            )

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
                    )
                    resolved = ctn.resolve_model_selection(b.get("model_key") or "", tenant_id=ch["tenant_id"])
                    if resolved.get("api_key") and resolved.get("base_url"):
                        mc = ctn.make_model_client(
                            {"base_url": resolved["base_url"], "api_key": resolved["api_key"], "model": resolved["model"]},
                            tenant_id=ch["tenant_id"],
                        )
                        parts: list[str] = []
                        for chnk in mc.stream_chat(prompt_msgs, temperature=0.4):
                            if chnk.get("type") == "content" and chnk.get("text"):
                                txt = str(chnk["text"])
                                parts.append(txt)
                                loop.call_soon_threadsafe(q.put_nowait, ("delta", txt))
                        final_text = "".join(parts).strip() or _bot_fallback_reply(b, content_text)
                        loop.call_soon_threadsafe(q.put_nowait, ("done", final_text))
                    else:
                        fb = _bot_fallback_reply(b, content_text)
                        loop.call_soon_threadsafe(q.put_nowait, ("delta", fb))
                        loop.call_soon_threadsafe(q.put_nowait, ("done", fb))
                except Exception as exc:
                    err_txt = f"（@{b['handle']} 调用大模型异常：{exc}）"
                    loop.call_soon_threadsafe(q.put_nowait, ("delta", err_txt))
                    loop.call_soon_threadsafe(q.put_nowait, ("done", err_txt))

            threading.Thread(target=_worker, daemon=True, name=f"argi-im-stream-{bot['handle']}").start()

            final_reply = ""
            while True:
                kind, val = await q.get()
                if kind == "delta":
                    yield _sse("bot_delta", {"temp_id": temp_id, "bot_id": bot["id"], "handle": bot["handle"], "text": val})
                elif kind == "done":
                    final_reply = str(val or "").strip()
                    break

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
                meta={"bot_handle": bot["handle"], "reply_to": user_msg["id"]},
            )
            history.append(bmsg)
            bot_count += 1
            await asyncio.to_thread(
                ctn.store.create_notification,
                tenant_id=ch["tenant_id"],
                user_id=principal.user_id,
                kind="im_reply",
                title=f"{bot['name']} 在「{ch['name']}」回复了你",
                body=final_reply[:200],
                link=f"/workbench/?tab=im&channel={cid}",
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


@router.post("/messages/{mid}/promote-task")
def promote_im_message_to_task(
    mid: str,
    body: PromoteImTaskBody,
    principal: Principal = Depends(require_feature("im_group_chat")),
    ctn: Container = Depends(get_container),
):
    """群消息一键转为正式异步任务（与任务中心全栈打通）。"""
    if not principal.has_any_perm("task.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "当前角色无权创建正式任务")
    if not ctn.is_feature_enabled(principal.tenant_id, "tasks"):
        raise err("FEATURE_DISABLED", "当前租户未开启正式任务中心")
    msg = ctn.store.get_im_message(mid)
    if not msg:
        raise err("NOT_FOUND", "群聊消息不存在")
    if not principal.is_super_admin and msg["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户转任务")

    ch = ctn.store.get_im_channel(msg["channel_id"])
    title = (body.title or f"[群聊转任务] {msg['content'].strip().splitlines()[0][:40]}").strip()
    desc = (body.description or f"来源群聊：{ch['name'] if ch else msg['channel_id']}\n发起人：{msg['sender_name']}\n\n{msg['content']}").strip()
    task = ctn.store.create_task(
        title=title,
        description=desc,
        runner=ctn.default_runner(tenant_id=msg["tenant_id"]),
        tenant_id=msg["tenant_id"],
        owner_id=principal.username,
    )
    ctn.store.link_im_message_task(mid, task["id"])
    ctn.store.add_im_message(
        tenant_id=msg["tenant_id"],
        channel_id=msg["channel_id"],
        sender_type="system",
        sender_id="system",
        sender_name="任务协同通知",
        sender_avatar="#10B981",
        content=f"已由 {principal.display_name or principal.username} 将消息转为正式任务「{task['title']}」（ID: `{task['id']}`）",
        task_id=task["id"],
    )
    ctn.store.create_notification(
        tenant_id=msg["tenant_id"],
        user_id="*",
        kind="task_promoted",
        title=f"群消息已转为正式任务：{task['title']}",
        body=desc[:200],
        link=f"/workbench/?tab=tasks",
    )
    run_id = ""
    if body.run_immediately:
        run_id = ctn.runs.start_task(
            task["id"],
            prompt=desc,
            subject=principal.username,
            tenant_id=msg["tenant_id"],
            subject_is_admin=principal.can_auto_approve(),
        )
    return {"task": task, "run_id": run_id, "message_id": mid}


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


@router.api_route("/connectors/{cid}/webhook", methods=["GET", "POST"])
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
