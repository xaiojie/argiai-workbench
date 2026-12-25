"""主对话工作区会话管理、流式发起与一键转正式任务（多租户隔离 + RBAC + 能力开关保护）。"""
from __future__ import annotations

import threading

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.billing import assert_sufficient_credits
from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.core.runtime import RunRequest
from app.routers.deps import get_container, require_feature, require_perm
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/sessions", tags=["主对话工作区"])


class CreateSessionBody(BaseModel):
    title: str = "新对话"
    runner: str | None = None
    model_key: str | None = None
    approval_mode: str | None = None


class UpdateSessionBody(BaseModel):
    title: str | None = None
    runner: str | None = None
    model_key: str | None = None
    approval_mode: str | None = None


class SendMessageBody(BaseModel):
    prompt: str = Field(..., min_length=1)
    file_refs: list[str] = Field(default_factory=list)
    runner: str | None = None
    model_key: str | None = None
    approval_mode: str | None = None
    kb_scope: str = "all"     # all | personal | tenant | site | off
    ref_route: str = ""       # 可选：从社区某篇文章跳转追问时传入该文章路由，保证 100% 精准命中原文


class PromoteTaskBody(BaseModel):
    title: str | None = None
    description: str = ""
    run_immediately: bool = False
    prompt: str | None = None


@router.get("")
def list_sessions(
    q: str = "",
    principal: Principal = Depends(require_perm("session.read")),
    _: Principal = Depends(require_feature("chat")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_sessions(q=q, tenant_id=principal.tenant_id)
    return {"items": items, "total": len(items)}


@router.post("")
def create_session(
    body: CreateSessionBody | None = None,
    principal: Principal = Depends(require_perm("session.write")),
    _: Principal = Depends(require_feature("chat")),
    ctn: Container = Depends(get_container),
):
    tenant = ctn.store.get_tenant(principal.tenant_id)
    max_sessions = int(((tenant or {}).get("quota") or {}).get("max_sessions") or 0)
    if max_sessions > 0 and ctn.store.stats(tenant_id=principal.tenant_id)["sessions"] >= max_sessions:
        raise err("QUOTA_EXCEEDED", f"当前租户会话数已达上限（{max_sessions}）")
    payload = body or CreateSessionBody()
    runner = payload.runner or ctn.default_runner()
    req_amode = (payload.approval_mode or "high_risk").strip()
    if req_amode == "auto" and not principal.can_auto_approve():
        req_amode = "high_risk"
    session = ctn.store.create_session(
        title=payload.title,
        runner=runner,
        tenant_id=principal.tenant_id,
        owner_id=principal.username,
        model_key=(payload.model_key or "").strip(),
        approval_mode=req_amode,
    )
    return session


@router.get("/{session_id}")
def get_session_detail(
    session_id: str,
    principal: Principal = Depends(require_perm("session.read")),
    _: Principal = Depends(require_feature("chat")),
    ctn: Container = Depends(get_container),
):
    session = ctn.store.get_session(session_id, tenant_id=principal.tenant_id)
    if not session:
        raise err("SESSION_NOT_FOUND")
    messages = ctn.store.list_messages(session_id=session_id, tenant_id=principal.tenant_id)
    runs = ctn.store.list_runs(session_id=session_id, tenant_id=principal.tenant_id, limit=20)
    artifacts = ctn.store.list_artifacts(session_id=session_id, tenant_id=principal.tenant_id)
    approvals = ctn.store.list_confirmations(session_id=session_id, tenant_id=principal.tenant_id)
    return {
        "session": session,
        "messages": messages,
        "runs": runs,
        "artifacts": artifacts,
        "approvals": approvals,
    }


@router.patch("/{session_id}")
def update_session(
    session_id: str,
    body: UpdateSessionBody,
    principal: Principal = Depends(require_perm("session.write")),
    _: Principal = Depends(require_feature("chat")),
    ctn: Container = Depends(get_container),
):
    if not ctn.store.get_session(session_id, tenant_id=principal.tenant_id):
        raise err("SESSION_NOT_FOUND")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if patch.get("approval_mode") == "auto" and not principal.can_auto_approve():
        raise err("AUTH_FORBIDDEN", "仅平台或租户管理员可开启「自动放行」审批模式，普通成员需逐项确认高危操作")
    return ctn.store.update_session(session_id, patch)


@router.delete("/{session_id}")
def delete_session(
    session_id: str,
    principal: Principal = Depends(require_perm("session.delete")),
    _: Principal = Depends(require_feature("chat")),
    ctn: Container = Depends(get_container),
):
    if not ctn.store.get_session(session_id, tenant_id=principal.tenant_id):
        raise err("SESSION_NOT_FOUND")
    ctn.store.update_session(session_id, {"deleted_at": utcnow()})
    return {"id": session_id, "deleted": True}


@router.post("/{session_id}/messages")
def send_message(
    session_id: str,
    body: SendMessageBody,
    principal: Principal = Depends(require_perm("session.write")),
    _: Principal = Depends(require_feature("chat")),
    ctn: Container = Depends(get_container),
):
    session = ctn.store.get_session(session_id, tenant_id=principal.tenant_id)
    if not session:
        raise err("SESSION_NOT_FOUND")
    if ctn.runs.active_count() >= ctn.max_parallel(principal.tenant_id):
        raise err("CONCURRENCY_LIMIT")

    prompt = body.prompt.strip()
    if not prompt:
        raise err("CONFIG_INVALID", "输入内容不能为空")

    existing_msgs = ctn.store.list_messages(session_id=session_id, tenant_id=principal.tenant_id)
    if not existing_msgs and session["title"] in ("新对话", "未命名会话"):
        first_line = prompt.splitlines()[0].strip() or prompt
        fallback_title = first_line[:18] + ("…" if len(first_line) > 18 else "")
        ctn.store.update_session(session_id, {"title": fallback_title})

        def _auto_title() -> None:
            try:
                try:
                    client = ctn.make_model_client(tenant_id=principal.tenant_id)
                except TypeError:
                    client = ctn.make_model_client()
                if not hasattr(client, "summarize_title"):
                    return
                ai_title = client.summarize_title(prompt)
                if not ai_title:
                    return
                latest = ctn.store.get_session(session_id)
                if latest and latest.get("title") == fallback_title:
                    ctn.store.update_session(session_id, {"title": ai_title})
            except Exception:
                pass

        threading.Thread(target=_auto_title, daemon=True, name=f"argi-title-{session_id}").start()

    history = [{"role": m["role"], "content": m["content"]} for m in existing_msgs[-16:]]
    runner = (body.runner or ctn.default_runner()).strip().lower()
    if runner not in ("hermes", "direct"):
        runner = ctn.default_runner()
    chosen_model_key = (body.model_key if body.model_key is not None else session.get("model_key") or "").strip()
    assert_sufficient_credits(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        is_super_admin=principal.is_super_admin,
        model_key=chosen_model_key,
    )
    chosen_approval = (body.approval_mode or session.get("approval_mode") or "high_risk").strip()
    if chosen_approval not in ("high_risk", "always", "auto"):
        chosen_approval = "high_risk"
    if chosen_approval == "auto" and not principal.can_auto_approve():
        chosen_approval = "high_risk"
    sess_patch: dict[str, str] = {}
    if runner != session.get("runner"):
        sess_patch["runner"] = runner
    if chosen_model_key != (session.get("model_key") or ""):
        sess_patch["model_key"] = chosen_model_key
    if chosen_approval != (session.get("approval_mode") or "high_risk"):
        sess_patch["approval_mode"] = chosen_approval
    if sess_patch:
        ctn.store.update_session(session_id, sess_patch)

    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    tenant_sys = str((tenant.get("config") or {}).get("system_prompt") or "").strip()

    # 三层知识库统一 RAG 实时召回（整站公共 + 282 篇社区文章 + 租户团队 + 当前用户个人私有库）
    kb_scope = (body.kb_scope or "all").strip().lower()
    if kb_scope not in ("all", "personal", "tenant", "site", "off"):
        kb_scope = "all"
    kb_block = ""
    kb_sources: list[dict] = []
    if kb_scope != "off" and ctn.is_feature_enabled(principal.tenant_id, "knowledge_base"):
        try:
            kb_block, kb_sources = ctn.rag.build_prompt_context(
                prompt,
                tenant_id=principal.tenant_id,
                username=principal.username,
                scope=kb_scope,
                ref_route=(body.ref_route or "").strip(),
                top_k=4,
            )
        except Exception:
            kb_block, kb_sources = "", []

    sys_parts = [p for p in (tenant_sys, kb_block) if p]
    combined_sys = "\n\n".join(sys_parts)

    run = ctn.runs.start(
        RunRequest(
            prompt=prompt,
            subject=principal.username,
            tenant_id=principal.tenant_id,
            session_id=session_id,
            task_id=session.get("task_id", ""),
            kind="chat",
            runner=runner,
            model_key=chosen_model_key,
            approval_mode=chosen_approval,
            subject_is_admin=principal.can_auto_approve(),
            file_refs=body.file_refs,
            history=history,
            system=combined_sys,
        )
    )
    if kb_sources:
        titles_preview = "、".join(f"[{s['scope_label']}] 《{s['title']}》" for s in kb_sources[:4])
        ctn.receipts.emit(
            run_id=run["id"],
            session_id=session_id,
            task_id=session.get("task_id", ""),
            event_type="tool",
            actor="knowledge_base",
            payload={
                "tool": "knowledge_base.retrieve",
                "phase": "done",
                "ok": True,
                "summary": f"已检索命中 {len(kb_sources)} 条知识库参考：{titles_preview}",
                "sources": kb_sources,
            },
        )
    return {
        "run_id": run["id"],
        "status": run["status"],
        "runner": run["runner"],
        "model": run.get("model", ""),
        "approval_mode": chosen_approval,
        "session_id": session_id,
        "kb_sources": kb_sources,
    }


@router.post("/{session_id}/promote-task")
def promote_to_task(
    session_id: str,
    body: PromoteTaskBody | None = None,
    principal: Principal = Depends(require_perm("task.write")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    """将当前对话一键转为正式异步任务。"""
    session = ctn.store.get_session(session_id, tenant_id=principal.tenant_id)
    if not session:
        raise err("SESSION_NOT_FOUND")
    payload = body or PromoteTaskBody()
    msgs = ctn.store.list_messages(session_id=session_id, tenant_id=principal.tenant_id)
    last_user = next((m["content"] for m in reversed(msgs) if m["role"] == "user"), "")
    title = (payload.title or session["title"] or last_user[:32] or "对话转入任务").strip()
    desc = payload.description.strip() or last_user

    task = ctn.store.create_task(
        title=title,
        description=desc,
        session_id=session_id,
        runner=session.get("runner") or ctn.default_runner(),
        model=ctn.active_model_name(),
        tenant_id=principal.tenant_id,
        owner_id=principal.username,
    )
    ctn.store.update_session(session_id, {"task_id": task["id"]})

    run = None
    if payload.run_immediately:
        run_prompt = (payload.prompt or desc or title).strip()
        run = ctn.runs.start(
            RunRequest(
                prompt=run_prompt,
                subject=principal.username,
                tenant_id=principal.tenant_id,
                session_id=session_id,
                task_id=task["id"],
                kind="task",
                runner=task["runner"],
                subject_is_admin=principal.can_auto_approve(),
            )
        )
    return {"task": task, "run": run}
