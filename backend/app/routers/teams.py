"""数字员工团队（多智能体协作）路由（Batch 4 · #2）。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.core.team_orchestrator import run_agent_team_collaboration
from app.routers.deps import get_client_ip, get_container, require_feature, require_perm

router = APIRouter(prefix="/api/teams", tags=["数字员工团队 · 多智能体协作"])


class CollaborateBody(BaseModel):
    goal: str = Field(..., min_length=2, max_length=4000)
    lead_bot_id: str = ""
    member_bot_ids: list[str] = Field(default_factory=list, max_length=6)
    project_id: str = ""
    session_id: str = ""
    channel_id: str = ""
    model_key: str = ""
    create_task: bool = True
    save_deliverable: bool = True


@router.get("/runs")
def list_team_runs(
    project_id: str = "",
    session_id: str = "",
    channel_id: str = "",
    limit: int = 30,
    principal: Principal = Depends(require_perm("session.read")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_agent_team_runs(
        principal.tenant_id,
        project_id=project_id,
        session_id=session_id,
        channel_id=channel_id,
        limit=limit,
    )
    return {"items": items, "total": len(items)}


@router.get("/runs/{run_id}")
def get_team_run(
    run_id: str,
    principal: Principal = Depends(require_perm("session.read")),
    ctn: Container = Depends(get_container),
):
    item = ctn.store.get_agent_team_run(run_id, tenant_id=principal.tenant_id)
    if not item:
        raise err("NOT_FOUND", "协作记录不存在")
    return {"run": item}


@router.post("/collaborate")
def start_team_collaboration(
    body: CollaborateBody,
    request: Request,
    principal: Principal = Depends(require_perm("session.write")),
    _: Principal = Depends(require_feature("tasks")),
    ctn: Container = Depends(get_container),
):
    """发起一次真实 3 阶段多智能体协作（主控拆解 → N 专家并行执行 → 审核汇总交付）。"""
    result = run_agent_team_collaboration(
        ctn,
        principal=principal,
        goal=body.goal.strip(),
        lead_bot_id=body.lead_bot_id.strip(),
        member_bot_ids=body.member_bot_ids,
        project_id=body.project_id.strip(),
        session_id=body.session_id.strip(),
        channel_id=body.channel_id.strip(),
        model_key=body.model_key.strip(),
        create_task=body.create_task,
        save_deliverable=body.save_deliverable,
    )
    ctn.record_audit(
        principal,
        action="team.collaborate",
        target_type="agent_team_run",
        target_id=result["id"],
        summary=f"发起数字员工团队协作：{body.goal[:60]}",
        detail={
            "project_id": body.project_id,
            "member_count": len(result.get("member_bot_ids") or []),
            "status": result.get("status"),
            "billing_source": result.get("billing_source"),
        },
        ip=get_client_ip(request),
    )
    return {"run": result}
