"""任务与执行空间：多租户隔离、异步执行、取消、重跑、四段审计回执、真 SSE 流与产物管理。"""
from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Depends, Header, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.core.billing import assert_sufficient_credits
from app.core.container import Container
from app.core.errors import err
from app.core.project_context import build_project_context
from app.core.rbac import Principal
from app.core.runtime import RunRequest
from app.routers.deps import get_container, get_principal, require_feature, require_perm
from app.store.sqlite_store import utcnow

router = APIRouter(tags=["任务与执行"])


class CreateTaskBody(BaseModel):
    title: str = Field(..., min_length=1)
    description: str = ""
    project_id: str = ""
    runner: str | None = None
    run_immediately: bool = False
    file_refs: list[str] = Field(default_factory=list)


class RunTaskBody(BaseModel):
    prompt: str | None = None
    runner: str | None = None
    file_refs: list[str] = Field(default_factory=list)


class UpdateTaskBody(BaseModel):
    title: str | None = None
    description: str | None = None
    project_id: str | None = None
    status: str | None = None


def _compose_task_system_prompt(ctn: Container, principal: Principal, project_id: str, prompt: str) -> str:
    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    tenant_sys = str((tenant.get("config") or {}).get("system_prompt") or "").strip()
    proj_block = ""
    proj_meta: dict = {}
    if project_id:
        try:
            proj_block, proj_meta = build_project_context(
                ctn,
                project_id=project_id,
                tenant_id=principal.tenant_id,
                username=principal.username,
                query=prompt,
            )
        except Exception:
            proj_block, proj_meta = "", {}
    kb_block = ""
    if ctn.is_feature_enabled(principal.tenant_id, "knowledge_base"):
        try:
            kb_block, _ = ctn.rag.build_prompt_context(
                prompt,
                tenant_id=principal.tenant_id,
                username=principal.username,
                scope="all",
                priority_space_id=str(proj_meta.get("kb_space_id") or ""),
                top_k=3,
            )
        except Exception:
            kb_block = ""
    return "\n\n".join(p for p in (tenant_sys, proj_block, kb_block) if p)


@router.get("/api/tasks")
def list_tasks(
    status: str | None = None,
    q: str = "",
    project_id: str = "",
    include_my_packs: bool = False,
    principal: Principal = Depends(require_perm("task.read")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_tasks(status=status, q=q, tenant_id=principal.tenant_id, project_id=project_id or None)
    for item in items:
        runs = ctn.store.list_runs(task_id=item["id"], tenant_id=principal.tenant_id, limit=1)
        item["latest_run"] = runs[0] if runs else None
        item["artifacts_count"] = len(ctn.store.list_artifacts(task_id=item["id"], tenant_id=principal.tenant_id))
    res: dict[str, object] = {"items": items, "total": len(items)}
    if include_my_packs:
        res["pack_tasks"] = ctn.store.list_authorized_pack_tasks_summary(
            principal, status=status, q=q, project_id=project_id,
            im_enabled=ctn.is_feature_enabled(principal.tenant_id, "im_group_chat"),
        )
    return res


@router.post("/api/tasks")
def create_task(
    body: CreateTaskBody,
    principal: Principal = Depends(require_perm("task.write")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    tenant = ctn.store.get_tenant(principal.tenant_id)
    max_tasks = int(((tenant or {}).get("quota") or {}).get("max_tasks") or 0)
    if max_tasks > 0 and ctn.store.stats(tenant_id=principal.tenant_id)["tasks"] >= max_tasks:
        raise err("QUOTA_EXCEEDED", f"当前租户任务数已达上限（{max_tasks}）")
    runner = (body.runner or ctn.default_runner()).strip().lower()
    if runner not in ("hermes", "direct"):
        runner = ctn.default_runner()
    task = ctn.store.create_task(
        title=body.title,
        description=body.description,
        runner=runner,
        model=ctn.active_model_name(),
        tenant_id=principal.tenant_id,
        owner_id=principal.username,
        project_id=body.project_id.strip(),
    )
    run = None
    if body.run_immediately:
        if ctn.runs.active_count() >= ctn.max_parallel(principal.tenant_id):
            raise err("CONCURRENCY_LIMIT")
        assert_sufficient_credits(
            ctn,
            tenant_id=principal.tenant_id,
            user_id=principal.user_id,
            username=principal.username,
            is_super_admin=principal.is_super_admin,
        )
        prompt = body.description.strip() or body.title.strip()
        combined_sys = _compose_task_system_prompt(ctn, principal, body.project_id.strip(), prompt)
        run = ctn.runs.start(
            RunRequest(
                prompt=prompt,
                subject=principal.username,
                user_id=principal.user_id,
                tenant_id=principal.tenant_id,
                task_id=task["id"],
                kind="task",
                runner=runner,
                subject_is_admin=principal.can_use_host_hermes(),
                file_refs=body.file_refs,
                system=combined_sys,
            )
        )
    return {"task": task, "run": run}


@router.get("/api/tasks/{task_id}")
def get_task_detail(
    task_id: str,
    principal: Principal = Depends(require_perm("task.read")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    task = ctn.store.get_task(task_id, tenant_id=principal.tenant_id)
    if not task:
        raise err("TASK_NOT_FOUND")
    runs = ctn.store.list_runs(task_id=task_id, tenant_id=principal.tenant_id, limit=30)
    artifacts = ctn.store.list_artifacts(task_id=task_id, tenant_id=principal.tenant_id)
    latest_events = ctn.store.list_events(runs[0]["id"]) if runs else []
    return {
        "task": task,
        "runs": runs,
        "artifacts": artifacts,
        "latest_events": latest_events,
    }


@router.patch("/api/tasks/{task_id}")
def update_task(
    task_id: str,
    body: UpdateTaskBody,
    principal: Principal = Depends(require_perm("task.write")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    task = ctn.store.get_task(task_id, tenant_id=principal.tenant_id)
    if not task:
        raise err("TASK_NOT_FOUND")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if "project_id" in patch and patch["project_id"]:
        if not ctn.store.get_project(str(patch["project_id"]).strip(), tenant_id=principal.tenant_id):
            raise err("NOT_FOUND", "目标项目不存在")
        patch["project_id"] = str(patch["project_id"]).strip()
    if "status" in patch and patch["status"] not in ("todo", "queued", "running", "waiting_approval", "done", "failed", "cancelled"):
        raise err("CONFIG_INVALID", "不支持的任务状态")
    updated = ctn.store.update_task(task_id, patch)
    return {"task": updated}


@router.delete("/api/tasks/{task_id}")
def delete_task(
    task_id: str,
    principal: Principal = Depends(require_perm("task.delete")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    if not ctn.store.get_task(task_id, tenant_id=principal.tenant_id):
        raise err("TASK_NOT_FOUND")
    ctn.store.update_task(task_id, {"deleted_at": utcnow()})
    return {"id": task_id, "deleted": True}


@router.post("/api/tasks/{task_id}/run")
def run_task(
    task_id: str,
    body: RunTaskBody | None = None,
    x_idem_key: str | None = Header(None),
    principal: Principal = Depends(require_perm("task.write")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    task = ctn.store.get_task(task_id, tenant_id=principal.tenant_id)
    if not task:
        raise err("TASK_NOT_FOUND")
    if x_idem_key:
        old_rid = ctn.store.get_idem(x_idem_key, f"task-run:{principal.tenant_id}:{task_id}")
        if old_rid:
            old = ctn.store.get_run(old_rid, tenant_id=principal.tenant_id)
            return {"run_id": old_rid, "status": old["status"] if old else "queued", "deduped": True}
    if ctn.runs.active_count() >= ctn.max_parallel(principal.tenant_id):
        raise err("CONCURRENCY_LIMIT")
    assert_sufficient_credits(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        is_super_admin=principal.is_super_admin,
        model_key=task.get("model") or "",
    )

    payload = body or RunTaskBody()
    prompt = (payload.prompt or task.get("description") or task["title"]).strip()
    runner = (payload.runner or task.get("runner") or ctn.default_runner()).strip().lower()
    combined_sys = _compose_task_system_prompt(ctn, principal, str(task.get("project_id") or ""), prompt)
    run = ctn.runs.start(
        RunRequest(
            prompt=prompt,
            subject=principal.username,
            user_id=principal.user_id,
            tenant_id=principal.tenant_id,
            session_id=task.get("session_id", ""),
            task_id=task_id,
            kind="task",
            runner=runner,
            subject_is_admin=principal.can_use_host_hermes(),
            file_refs=payload.file_refs,
            system=combined_sys,
        )
    )
    if x_idem_key:
        ctn.store.remember_idem(x_idem_key, f"task-run:{principal.tenant_id}:{task_id}", run["id"])
    return {"run_id": run["id"], "status": run["status"], "runner": run["runner"]}


@router.get("/api/runs/{run_id}")
def get_run(
    run_id: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    tid = None if principal.is_super_admin else principal.tenant_id
    run = ctn.store.get_run(run_id, tenant_id=tid)
    if not run:
        raise err("RUN_NOT_FOUND")
    events = ctn.store.list_events(run_id)
    artifacts = ctn.store.list_artifacts(run_id=run_id, tenant_id=tid)
    approvals = ctn.store.list_confirmations(run_id=run_id, tenant_id=tid)
    return {"run": run, "events": events, "artifacts": artifacts, "approvals": approvals}


@router.get("/api/runs/{run_id}/stream")
async def stream_run(
    run_id: str,
    request: Request,
    after: int = 0,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    tid = None if principal.is_super_admin else principal.tenant_id
    if not await asyncio.to_thread(ctn.store.get_run, run_id, tenant_id=tid):
        raise err("RUN_NOT_FOUND")

    async def event_gen():
        cursor = max(0, int(after))
        idle = 0
        wake_ev, unsub = ctn.receipts.subscribe(run_id)
        try:
            while True:
                if await request.is_disconnected():
                    break
                wake_ev.clear()
                events = await asyncio.to_thread(ctn.store.list_events, run_id, cursor)
                for ev in events:
                    cursor = int(ev["seq"])
                    yield f"id: {cursor}\nevent: {ev['type']}\ndata: {json.dumps(ev, ensure_ascii=False)}\n\n"
                run = await asyncio.to_thread(ctn.store.get_run, run_id)
                if run and run["status"] in ("succeeded", "failed", "rejected", "stopped"):
                    # 终态前再捞一次尾部事件，保证最后一个 token / receipt 零遗漏
                    tail = await asyncio.to_thread(ctn.store.list_events, run_id, cursor)
                    for ev in tail:
                        cursor = int(ev["seq"])
                        yield f"id: {cursor}\nevent: {ev['type']}\ndata: {json.dumps(ev, ensure_ascii=False)}\n\n"
                    yield f"event: end\ndata: {json.dumps({'run_id': run_id, 'status': run['status']}, ensure_ascii=False)}\n\n"
                    break
                if events:
                    idle = 0
                    continue
                try:
                    await asyncio.wait_for(wake_ev.wait(), timeout=0.35)
                except asyncio.TimeoutError:
                    idle += 1
                    if idle % 25 == 0:
                        yield ": keep-alive\n\n"
        finally:
            unsub()

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/api/runs/{run_id}/stop")
def stop_run(
    run_id: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    tid = None if principal.is_super_admin else principal.tenant_id
    if not ctn.store.get_run(run_id, tenant_id=tid):
        raise err("RUN_NOT_FOUND")
    return {"run_id": run_id, "stopped": ctn.runs.stop(run_id)}


@router.get("/api/tasks/{task_id}/audit")
def export_task_audit(
    task_id: str,
    principal: Principal = Depends(require_perm("task.read", "audit.read")),
    ctn: Container = Depends(get_container),
):
    tid = None if principal.is_super_admin else principal.tenant_id
    if not ctn.store.get_task(task_id, tenant_id=tid):
        raise err("TASK_NOT_FOUND")
    runs = ctn.store.list_runs(task_id=task_id, tenant_id=tid, limit=50)
    lines = []
    for r in reversed(runs):
        for ev in ctn.store.list_events(r["id"]):
            lines.append(json.dumps(ev, ensure_ascii=False))
    return {"task_id": task_id, "count": len(lines), "jsonl": "\n".join(lines)}


@router.get("/api/artifacts")
def list_artifacts(
    session_id: str = "",
    task_id: str = "",
    run_id: str = "",
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_artifacts(run_id=run_id, session_id=session_id, task_id=task_id, tenant_id=principal.tenant_id)
    return {"items": items, "total": len(items)}
