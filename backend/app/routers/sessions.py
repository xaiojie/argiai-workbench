"""主对话工作区会话管理、流式发起与一键转正式任务。"""
from __future__ import annotations

import threading

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.runtime import RunRequest
from app.routers.deps import get_container, get_subject
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/sessions", tags=["主对话工作区"])


class CreateSessionBody(BaseModel):
    title: str = "新对话"
    runner: str | None = None


class UpdateSessionBody(BaseModel):
    title: str | None = None
    runner: str | None = None


class SendMessageBody(BaseModel):
    prompt: str = Field(..., min_length=1)
    file_refs: list[str] = Field(default_factory=list)
    runner: str | None = None


class PromoteTaskBody(BaseModel):
    title: str | None = None
    description: str = ""
    run_immediately: bool = False
    prompt: str | None = None


@router.get("")
def list_sessions(q: str = "", ctn: Container = Depends(get_container)):
    items = ctn.store.list_sessions(q=q)
    return {"items": items, "total": len(items)}


@router.post("")
def create_session(body: CreateSessionBody | None = None, ctn: Container = Depends(get_container)):
    payload = body or CreateSessionBody()
    runner = payload.runner or ctn.default_runner()
    session = ctn.store.create_session(title=payload.title, runner=runner)
    return session


@router.get("/{session_id}")
def get_session_detail(session_id: str, ctn: Container = Depends(get_container)):
    session = ctn.store.get_session(session_id)
    if not session:
        raise err("SESSION_NOT_FOUND")
    messages = ctn.store.list_messages(session_id=session_id)
    runs = ctn.store.list_runs(session_id=session_id, limit=20)
    artifacts = ctn.store.list_artifacts(session_id=session_id)
    approvals = ctn.store.list_confirmations(session_id=session_id)
    return {
        "session": session,
        "messages": messages,
        "runs": runs,
        "artifacts": artifacts,
        "approvals": approvals,
    }


@router.patch("/{session_id}")
def update_session(session_id: str, body: UpdateSessionBody, ctn: Container = Depends(get_container)):
    if not ctn.store.get_session(session_id):
        raise err("SESSION_NOT_FOUND")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    return ctn.store.update_session(session_id, patch)


@router.delete("/{session_id}")
def delete_session(session_id: str, ctn: Container = Depends(get_container)):
    if not ctn.store.get_session(session_id):
        raise err("SESSION_NOT_FOUND")
    ctn.store.update_session(session_id, {"deleted_at": utcnow()})
    return {"id": session_id, "deleted": True}


@router.post("/{session_id}/messages")
def send_message(
    session_id: str,
    body: SendMessageBody,
    subject: str = Depends(get_subject),
    ctn: Container = Depends(get_container),
):
    session = ctn.store.get_session(session_id)
    if not session:
        raise err("SESSION_NOT_FOUND")
    if ctn.runs.active_count() >= ctn.max_parallel():
        raise err("CONCURRENCY_LIMIT")

    prompt = body.prompt.strip()
    if not prompt:
        raise err("CONFIG_INVALID", "输入内容不能为空")

    # 首次发消息时先设置简短占位标题，并异步调用 AI 凝练自然标题
    existing_msgs = ctn.store.list_messages(session_id=session_id)
    if not existing_msgs and session["title"] in ("新对话", "未命名会话"):
        first_line = prompt.splitlines()[0].strip() or prompt
        fallback_title = first_line[:18] + ("…" if len(first_line) > 18 else "")
        ctn.store.update_session(session_id, {"title": fallback_title})

        def _auto_title() -> None:
            try:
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
    if runner != session.get("runner"):
        ctn.store.update_session(session_id, {"runner": runner})

    run = ctn.runs.start(
        RunRequest(
            prompt=prompt,
            subject=subject,
            session_id=session_id,
            task_id=session.get("task_id", ""),
            kind="chat",
            runner=runner,
            file_refs=body.file_refs,
            history=history,
        )
    )
    return {"run_id": run["id"], "status": run["status"], "runner": run["runner"], "session_id": session_id}


@router.post("/{session_id}/promote-task")
def promote_to_task(
    session_id: str,
    body: PromoteTaskBody | None = None,
    subject: str = Depends(get_subject),
    ctn: Container = Depends(get_container),
):
    """将当前对话一键转为正式异步任务。"""
    session = ctn.store.get_session(session_id)
    if not session:
        raise err("SESSION_NOT_FOUND")
    payload = body or PromoteTaskBody()
    msgs = ctn.store.list_messages(session_id=session_id)
    last_user = next((m["content"] for m in reversed(msgs) if m["role"] == "user"), "")
    title = (payload.title or session["title"] or last_user[:32] or "对话转入任务").strip()
    desc = payload.description.strip() or last_user

    task = ctn.store.create_task(
        title=title,
        description=desc,
        session_id=session_id,
        runner=session.get("runner") or ctn.default_runner(),
        model=ctn.active_model_name(),
    )
    ctn.store.update_session(session_id, {"task_id": task["id"]})

    run = None
    if payload.run_immediately:
        run_prompt = (payload.prompt or desc or title).strip()
        run = ctn.runs.start(
            RunRequest(
                prompt=run_prompt,
                subject=subject,
                session_id=session_id,
                task_id=task["id"],
                kind="task",
                runner=task["runner"],
            )
        )
    return {"task": task, "run": run}
