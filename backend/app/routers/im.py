"""二期核心接口：IM 多机器人群聊 @ 协作、群消息一键转正式任务、Cron 定时推送与统一消息中心互通。"""
from __future__ import annotations

import asyncio
import json
import re
import threading
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.core.scheduler import validate_cron
from app.routers.deps import get_client_ip, get_container, get_principal, require_feature, require_perm, resolve_admin_scope_tenant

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
    target_bot_handle: str = "argi"
    webhook_url: str = ""
    enabled: bool = True


class UpdateScheduledJobBody(BaseModel):
    name: str | None = None
    cron_expr: str | None = None
    prompt: str | None = None
    target_channel_id: str | None = None
    target_bot_handle: str | None = None
    webhook_url: str | None = None
    enabled: bool | None = None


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
