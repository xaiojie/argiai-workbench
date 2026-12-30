"""主对话工作区会话管理、流式发起与一键转正式任务（多租户隔离 + RBAC + 能力开关保护）。"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
import threading
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.billing import assert_sufficient_credits
from app.core.container import Container
from app.core.errors import err
from app.core.project_context import build_project_context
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
    project_id: str | None = None


class UpdateSessionBody(BaseModel):
    title: str | None = None
    runner: str | None = None
    model_key: str | None = None
    approval_mode: str | None = None
    project_id: str | None = None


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
    project_id: str = ""
    include_full_context: bool = True
    assignee_bot_ids: list[str] = Field(default_factory=list)
    run_immediately: bool = False
    prompt: str | None = None


@router.get("")
def list_sessions(
    q: str = "",
    project_id: str = "",
    principal: Principal = Depends(require_perm("session.read")),
    _: Principal = Depends(require_feature("chat")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_sessions(q=q, tenant_id=principal.tenant_id, project_id=project_id or None)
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
    if req_amode not in ("high_risk", "always", "auto"):
        req_amode = "high_risk"
    if req_amode == "auto" and not principal.can_auto_approve(tenant):
        req_amode = "high_risk"
    session = ctn.store.create_session(
        title=payload.title,
        runner=runner,
        tenant_id=principal.tenant_id,
        owner_id=principal.username,
        model_key=(payload.model_key or "").strip(),
        approval_mode=req_amode,
        project_id=(payload.project_id or "").strip(),
    )
    return session


def _collect_run_tool_traces(ctn: Container, runs: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    """按 run_id 归并去重工具执行轨迹（start/completed 原地合并为单条），保证刷新与流结束后可溯源。"""
    traces: dict[str, list[dict[str, Any]]] = {}
    for run in runs[:20]:
        rid = str(run.get("id") or "")
        if not rid:
            continue
        events = ctn.store.list_events(rid)
        merged: list[dict[str, Any]] = []
        for ev in events:
            etype = ev.get("type")
            p = ev.get("payload") if isinstance(ev.get("payload"), dict) else {}
            if etype == "tool":
                tool = str(p.get("tool") or "tool")
                phase = str(p.get("phase") or "completed")
                ok = bool(p.get("ok", True))
                preview = str(p.get("preview") or p.get("summary") or "")[:300]
                if phase in ("completed", "done") and merged:
                    # 原地更新最近一条同名 started 记录，避免出现 2 次调用变 4 条的重复堆叠
                    matched_idx = next(
                        (idx for idx in range(len(merged) - 1, -1, -1) if merged[idx]["tool"] == tool and merged[idx]["phase"] == "started"),
                        None,
                    )
                    if matched_idx is not None:
                        merged[matched_idx]["phase"] = "completed"
                        merged[matched_idx]["ok"] = ok
                        if preview:
                            merged[matched_idx]["preview"] = preview
                        continue
                merged.append({"tool": tool, "phase": "completed" if phase == "done" else phase, "ok": ok, "preview": preview})
            elif etype == "confirmation" and p.get("auto_passed"):
                merged.append({
                    "tool": str(p.get("tool_name") or "sandbox"),
                    "phase": "completed",
                    "ok": True,
                    "preview": str(p.get("reason") or p.get("title") or "自动放行")[:200],
                    "auto_passed": True,
                })
        if merged:
            traces[rid] = merged
    return traces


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
    tool_traces = _collect_run_tool_traces(ctn, runs)
    return {
        "session": session,
        "messages": messages,
        "runs": runs,
        "artifacts": artifacts,
        "approvals": approvals,
        "tool_traces": tool_traces,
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
    tenant = ctn.store.get_tenant(principal.tenant_id)
    if patch.get("approval_mode") == "auto" and not principal.can_auto_approve(tenant):
        raise err("AUTH_FORBIDDEN", "当前租户管理员已锁定高危确认策略，暂不允许切换为全自动放行模式")
    updated = ctn.store.update_session(session_id, patch)
    if patch.get("approval_mode") == "auto":
        ctn.runs.set_session_auto_approve(session_id)
    return updated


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
    runner = (body.runner or session.get("runner") or ctn.default_runner(principal.tenant_id)).strip().lower()
    if runner not in ("hermes", "octop", "direct"):
        runner = ctn.default_runner(principal.tenant_id)
    chosen_model_key = (body.model_key if body.model_key is not None else session.get("model_key") or "").strip()
    assert_sufficient_credits(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        is_super_admin=principal.is_super_admin,
        model_key=chosen_model_key,
    )
    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    chosen_approval = (body.approval_mode or session.get("approval_mode") or "high_risk").strip()
    if chosen_approval not in ("high_risk", "always", "auto"):
        chosen_approval = "high_risk"
    if chosen_approval == "auto" and not principal.can_auto_approve(tenant):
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

    tenant_sys = str((tenant.get("config") or {}).get("system_prompt") or "").strip()

    # 项目实时上下文注入（只要当前会话归属某个项目，自动注入项目目标、任务进度、最新交付物版本与专属知识库）
    proj_block = ""
    proj_meta: dict = {}
    if session.get("project_id"):
        try:
            proj_block, proj_meta = build_project_context(
                ctn,
                project_id=str(session.get("project_id") or ""),
                tenant_id=principal.tenant_id,
                username=principal.username,
                query=prompt,
            )
        except Exception:
            proj_block, proj_meta = "", {}

    # 三层知识库统一 RAG 实时召回（带 1.5s 超时降级保护，绝不拖慢对话首字延迟）
    kb_scope = (body.kb_scope or "all").strip().lower()
    if kb_scope not in ("all", "personal", "tenant", "site", "off"):
        kb_scope = "all"
    kb_block = ""
    kb_sources: list[dict] = []
    if kb_scope != "off" and ctn.is_feature_enabled(principal.tenant_id, "knowledge_base"):
        try:
            with ThreadPoolExecutor(max_workers=1) as _rag_pool:
                fut = _rag_pool.submit(
                    ctn.rag.build_prompt_context,
                    prompt,
                    tenant_id=principal.tenant_id,
                    username=principal.username,
                    scope=kb_scope,
                    ref_route=(body.ref_route or "").strip(),
                    priority_space_id=str(proj_meta.get("kb_space_id") or ""),
                    top_k=4,
                )
                kb_block, kb_sources = fut.result(timeout=1.5)
        except (FuturesTimeoutError, Exception):
            kb_block, kb_sources = "", []

    # 四层统一记忆中枢精准 Top-K 召回（个人 / 项目 / 团队 / 数字员工，引擎切换零丢失）
    mem_block = ""
    mem_hits: list[dict] = []
    if ctn.is_feature_enabled(principal.tenant_id, "memory") and ctn.memory:
        try:
            mem_block, mem_hits = ctn.memory.retrieve_for_prompt(
                prompt,
                tenant_id=principal.tenant_id,
                owner_id=principal.username,
                project_id=str(session.get("project_id") or ""),
                limit=8,
            )
        except Exception:
            mem_block, mem_hits = "", []

    sys_parts = [p for p in (tenant_sys, proj_block, kb_block) if p]
    combined_sys = "\n\n".join(sys_parts)

    run = ctn.runs.start(
        RunRequest(
            prompt=prompt,
            subject=principal.username,
            user_id=principal.user_id,
            tenant_id=principal.tenant_id,
            session_id=session_id,
            task_id=session.get("task_id", ""),
            project_id=str(session.get("project_id") or ""),
            kind="chat",
            runner=runner,
            model_key=chosen_model_key,
            approval_mode=chosen_approval,
            subject_is_admin=principal.can_use_host_hermes(),
            file_refs=body.file_refs,
            history=history,
            system=combined_sys,
            memory_context=mem_block,
        )
    )
    if mem_hits:
        mem_preview = "；".join(f"[{m['scope_label']}] {m['content'][:28]}" for m in mem_hits[:3])
        ctn.receipts.emit(
            run_id=run["id"],
            session_id=session_id,
            task_id=session.get("task_id", ""),
            event_type="tool",
            actor="memory_hub",
            payload={
                "tool": "memory.retrieve",
                "phase": "done",
                "ok": True,
                "count": len(mem_hits),
                "summary": f"参考了 {len(mem_hits)} 条长期记忆：{mem_preview}",
                "memories": mem_hits,
            },
        )
    if proj_meta:
        ctn.receipts.emit(
            run_id=run["id"],
            session_id=session_id,
            task_id=session.get("task_id", ""),
            event_type="tool",
            actor="project_context",
            payload={
                "tool": "project.context",
                "phase": "done",
                "ok": True,
                "summary": proj_meta["summary"],
                "project": proj_meta,
            },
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
        "project_context": proj_meta or None,
    }


@router.post("/{session_id}/promote-task")
def promote_to_task(
    session_id: str,
    body: PromoteTaskBody | None = None,
    principal: Principal = Depends(require_perm("task.write")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    """将当前对话一键转为正式异步任务（提取完整多轮上下文摘要、可选归属项目与数字员工团队，完成后回流原对话）。"""
    session = ctn.store.get_session(session_id, tenant_id=principal.tenant_id)
    if not session:
        raise err("SESSION_NOT_FOUND")
    payload = body or PromoteTaskBody()
    msgs = ctn.store.list_messages(session_id=session_id, tenant_id=principal.tenant_id)
    last_user = next((m["content"] for m in reversed(msgs) if m["role"] == "user"), "")
    title = (payload.title or session["title"] or last_user[:32] or "对话转入任务").strip()
    target_project_id = (payload.project_id or session.get("project_id") or "").strip()

    # 提取完整对话上下文摘要（不再仅截最后一条用户消息）
    if payload.description.strip():
        desc = payload.description.strip()
    elif payload.include_full_context and len(msgs) > 1:
        recent = [m for m in msgs[-12:] if m.get("role") in ("user", "assistant") and m.get("content")]
        ctx_lines = []
        for m in recent:
            who = "用户" if m["role"] == "user" else "助理"
            snippet = str(m["content"]).strip().replace("\n", " ")[:280]
            ctx_lines.append(f"- **{who}**：{snippet}")
        desc = (
            f"【核心需求】\n{last_user or title}\n\n"
            f"【完整对话上下文摘录（共 {len(recent)} 条）】\n" + "\n".join(ctx_lines)
        )
    else:
        desc = last_user or title

    task = ctn.store.create_task(
        title=title,
        description=desc,
        session_id=session_id,
        runner=session.get("runner") or ctn.default_runner(),
        model=ctn.active_model_name(tenant_id=principal.tenant_id, model_key=session.get("model_key") or ""),
        tenant_id=principal.tenant_id,
        owner_id=principal.username,
        project_id=target_project_id,
    )
    sess_patch: dict[str, str] = {"task_id": task["id"]}
    if target_project_id and target_project_id != (session.get("project_id") or ""):
        sess_patch["project_id"] = target_project_id
    ctn.store.update_session(session_id, sess_patch)

    run = None
    if payload.run_immediately:
        assert_sufficient_credits(
            ctn,
            tenant_id=principal.tenant_id,
            user_id=principal.user_id,
            username=principal.username,
            is_super_admin=principal.is_super_admin,
            model_key=session.get("model_key") or "",
        )
        run_prompt = (payload.prompt or desc or title).strip()
        tenant = ctn.store.get_tenant(principal.tenant_id) or {}
        tenant_sys = str((tenant.get("config") or {}).get("system_prompt") or "").strip()
        proj_block = ""
        if target_project_id:
            try:
                proj_block, _ = build_project_context(
                    ctn,
                    project_id=target_project_id,
                    tenant_id=principal.tenant_id,
                    username=principal.username,
                    query=run_prompt,
                )
            except Exception:
                proj_block = ""
        combined_sys = "\n\n".join(p for p in (tenant_sys, proj_block) if p)
        run = ctn.runs.start(
            RunRequest(
                prompt=run_prompt,
                subject=principal.username,
                user_id=principal.user_id,
                tenant_id=principal.tenant_id,
                session_id=session_id,
                task_id=task["id"],
                kind="task",
                runner=task["runner"],
                model_key=session.get("model_key") or "",
                subject_is_admin=principal.can_use_host_hermes(),
                system=combined_sys,
            )
        )
    return {"task": task, "run": run}
