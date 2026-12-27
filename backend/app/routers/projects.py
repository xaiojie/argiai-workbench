"""项目管理路由：将项目资料/知识库、对话记录、数字员工团队、任务与交付物历史版本统一为完整工作流（Batch 3 · #1）。"""
from __future__ import annotations

from collections import Counter
from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, require_feature, require_perm

from app.store.pack_demo_sync import demo_task_summaries

router = APIRouter(prefix="/api/projects", tags=["项目管理与交付物"])


class CreateProjectBody(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    color: str = "#6366F1"
    kb_space_id: str = ""
    member_ids: list[str] = Field(default_factory=list)
    bot_ids: list[str] = Field(default_factory=list)


class UpdateProjectBody(BaseModel):
    name: str | None = None
    description: str | None = None
    status: str | None = None
    color: str | None = None
    kb_space_id: str | None = None
    member_ids: list[str] | None = None
    bot_ids: list[str] | None = None


class CreateDeliverableBody(BaseModel):
    title: str = Field(..., min_length=1, max_length=190)
    kind: str = "report"
    content: str = Field(..., min_length=1, max_length=100000)
    task_id: str = ""
    session_id: str = ""
    file_path: str = ""
    post_to_session: bool = False


class CreateProjectSessionBody(BaseModel):
    title: str = ""
    runner: str | None = None
    model_key: str = ""


def _project_demo_tasks(ctn, principal, project_id=""):
    return demo_task_summaries(
        ctn.store, principal, status="", q="", project_id=project_id,
        im_enabled=ctn.is_feature_enabled(principal.tenant_id, "im_group_chat"),
    )


@router.get("")
def list_projects(
    status: str | None = None,
    q: str = "",
    principal: Principal = Depends(require_perm("task.read")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_projects(principal.tenant_id, status=status, q=q)
    demo_counts = Counter(t["project_id"] for t in _project_demo_tasks(ctn, principal) if t["project_id"])
    for p in items:
        pid = p["id"]
        p["sessions_count"] = len(ctn.store.list_sessions(tenant_id=principal.tenant_id, project_id=pid, limit=200))
        p["tasks_count"] = demo_counts[pid] + len(ctn.store.list_tasks(tenant_id=principal.tenant_id, project_id=pid, limit=200))
        p["deliverables_count"] = len(ctn.store.list_project_deliverables(pid, principal.tenant_id, limit=200))
        p["team_runs_count"] = len(ctn.store.list_agent_team_runs(principal.tenant_id, project_id=pid, limit=50))
    return {"items": items, "total": len(items)}


@router.post("")
def create_project(
    body: CreateProjectBody,
    request: Request,
    principal: Principal = Depends(require_perm("task.write")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    project = ctn.store.create_project(principal.tenant_id, principal.username, body.model_dump())
    ctn.record_audit(
        principal,
        action="project.create",
        target_type="project",
        target_id=project["id"],
        summary=f"创建项目：{project['name']}",
        ip=get_client_ip(request),
    )
    return {"project": project}


@router.put("/{project_id}")
def update_project(
    project_id: str,
    body: UpdateProjectBody,
    principal: Principal = Depends(require_perm("task.write")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    updated = ctn.store.update_project(project_id, principal.tenant_id, body.model_dump(exclude_none=True))
    if not updated:
        raise err("NOT_FOUND", "项目不存在")
    return {"project": updated}


@router.delete("/{project_id}")
def delete_project(
    project_id: str,
    principal: Principal = Depends(require_perm("task.delete")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    if not ctn.store.delete_project(project_id, principal.tenant_id):
        raise err("NOT_FOUND", "项目不存在")
    return {"id": project_id, "deleted": True}


@router.get("/{project_id}/workspace")
def get_project_workspace(
    project_id: str,
    principal: Principal = Depends(require_perm("task.read")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    """返回完整项目工作区树：资料知识库 / 对话记录 / 数字员工团队 / 任务与审批 / 交付物历史版本 / 多智能体协作记录。"""
    project = ctn.store.get_project(project_id, tenant_id=principal.tenant_id)
    if not project:
        raise err("NOT_FOUND", "项目不存在")

    sessions = ctn.store.list_sessions(tenant_id=principal.tenant_id, project_id=project_id, limit=100)
    tasks = ctn.store.list_tasks(tenant_id=principal.tenant_id, project_id=project_id, limit=100)
    for t in tasks:
        runs = ctn.store.list_runs(task_id=t["id"], tenant_id=principal.tenant_id, limit=1)
        t["latest_run"] = runs[0] if runs else None
        t["artifacts_count"] = len(ctn.store.list_artifacts(task_id=t["id"], tenant_id=principal.tenant_id))

    deliverables = ctn.store.list_project_deliverables(project_id, principal.tenant_id, limit=100)
    team_runs = ctn.store.list_agent_team_runs(principal.tenant_id, project_id=project_id, limit=50)

    all_bots = ctn.store.list_im_bots(tenant_id=principal.tenant_id, enabled_only=True)
    bound_bot_ids = set(project.get("bot_ids") or [])
    assigned_bots = [b for b in all_bots if b["id"] in bound_bot_ids] if bound_bot_ids else all_bots[:4]

    kb_space = None
    kb_docs: list[dict[str, Any]] = []
    if project.get("kb_space_id"):
        try:
            kb_space = ctn.store.get_kb_space(project["kb_space_id"])
            if kb_space:
                kb_docs = ctn.store.list_kb_documents(space_id=project["kb_space_id"], limit=50)
        except Exception:
            kb_space = None

    approvals = [
        a for a in ctn.store.list_confirmations(tenant_id=principal.tenant_id, limit=100)
        if a.get("task_id") in {t["id"] for t in tasks} or a.get("session_id") in {s["id"] for s in sessions}
    ]

    return {
        "project": project,
        "sessions": sessions,
        "tasks": tasks,
        "pack_tasks": _project_demo_tasks(ctn, principal, project_id),
        "deliverables": deliverables,
        "team_runs": team_runs,
        "assigned_bots": assigned_bots,
        "available_bots": all_bots,
        "kb_space": kb_space,
        "kb_documents": kb_docs,
        "approvals": approvals,
    }


@router.post("/{project_id}/sessions")
def create_project_session(
    project_id: str,
    body: CreateProjectSessionBody | None = None,
    principal: Principal = Depends(require_perm("session.write")),
    ctn: Container = Depends(get_container),
):
    project = ctn.store.get_project(project_id, tenant_id=principal.tenant_id)
    if not project:
        raise err("NOT_FOUND", "项目不存在")
    payload = body or CreateProjectSessionBody()
    title = (payload.title or f"{project['name']} · 新对话").strip()
    sess = ctn.store.create_session(
        title=title,
        runner=payload.runner or ctn.default_runner(principal.tenant_id),
        tenant_id=principal.tenant_id,
        owner_id=principal.username,
        model_key=payload.model_key,
        project_id=project_id,
    )
    return {"session": sess}


@router.post("/{project_id}/deliverables")
def add_project_deliverable(
    project_id: str,
    body: CreateDeliverableBody,
    principal: Principal = Depends(require_perm("task.write")),
    ctn: Container = Depends(get_container),
):
    project = ctn.store.get_project(project_id, tenant_id=principal.tenant_id)
    if not project:
        raise err("NOT_FOUND", "项目不存在")
    item = ctn.store.create_project_deliverable(
        project_id,
        principal.tenant_id,
        {
            "title": body.title,
            "kind": body.kind,
            "content": body.content,
            "task_id": body.task_id,
            "session_id": body.session_id,
            "file_path": body.file_path,
            "created_by": principal.username,
        },
    )
    if body.post_to_session and body.session_id and ctn.store.get_session(body.session_id, tenant_id=principal.tenant_id):
        ctn.store.add_message(
            session_id=body.session_id,
            task_id=body.task_id,
            run_id="",
            role="assistant",
            content=f"📦 **项目交付物已归档（v{item['version']}）**：{item['title']}\n\n{body.content[:2000]}",
            tenant_id=principal.tenant_id,
        )
    return {"deliverable": item}
