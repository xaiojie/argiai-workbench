"""安全确认门（高危操作人工审批）路由（多租户隔离 + RBAC + 审计记录）。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, require_perm

router = APIRouter(prefix="/api/approvals", tags=["安全确认门"])


class DecideBody(BaseModel):
    decision: str          # approve | reject
    note: str = ""


@router.get("")
def list_approvals(
    status: str | None = None,
    run_id: str | None = None,
    session_id: str | None = None,
    principal: Principal = Depends(require_perm("approval.read")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_confirmations(
        status=status,
        run_id=run_id,
        session_id=session_id,
        tenant_id=principal.tenant_id,
    )
    pending = sum(1 for i in items if i["status"] == "PENDING")
    return {"items": items, "total": len(items), "pending": pending}


@router.get("/{approval_id}")
def get_approval(
    approval_id: str,
    principal: Principal = Depends(require_perm("approval.read")),
    ctn: Container = Depends(get_container),
):
    tid = None if principal.is_super_admin else principal.tenant_id
    rec = ctn.store.get_confirmation(approval_id, tenant_id=tid)
    if not rec:
        raise err("APPROVAL_NOT_FOUND")
    return rec


@router.post("/{approval_id}/decide")
def decide_approval(
    approval_id: str,
    body: DecideBody,
    request: Request,
    principal: Principal = Depends(require_perm("approval.decide")),
    ctn: Container = Depends(get_container),
):
    decision = body.decision.strip().lower()
    if decision not in ("approve", "reject"):
        raise err("CONFIG_INVALID", "decision 仅支持 approve 或 reject")
    tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_confirmation(approval_id, tenant_id=tid)
    if not existing:
        raise err("APPROVAL_NOT_FOUND")
    # 严格校验点击审批操作归属：非管理员仅可审批自己发起的操作，防止普通成员越权代点他人审批单
    if not principal.can_access_admin() and existing.get("subject") != principal.username:
        raise err("AUTH_FORBIDDEN", "仅审批发起人本人或管理员可点击处理该高危审批单")
    if existing["status"] != "PENDING":
        raise err("APPROVAL_ALREADY_DECIDED")

    updated = ctn.approvals.resolve(approval_id, decision, principal.username, body.note.strip())
    if not updated:
        raise err("APPROVAL_ALREADY_DECIDED")

    hermes_forwarded = False
    if updated.get("hermes_run_id"):
        runner = ctn.make_hermes_runner(tenant_id=existing.get("tenant_id"))
        args = updated.get("args") if isinstance(updated.get("args"), dict) else {}
        exec_gen = args.get("execution_generation")
        hermes_forwarded = runner.submit_approval(
            updated["hermes_run_id"],
            updated.get("hermes_approval_id") or "",
            decision == "approve",
            body.note.strip(),
            execution_generation=exec_gen if isinstance(exec_gen, int) else None,
        )
        if hermes_forwarded and updated.get("run_id"):
            ctn.store.update_run(updated["run_id"], {"status": "running"})
            if updated.get("task_id"):
                ctn.store.update_task(updated["task_id"], {"status": "running"})

    ctn.record_audit(
        principal,
        action=f"approval.{decision}",
        target_type="approval",
        target_id=approval_id,
        summary=f"{'批准' if decision == 'approve' else '拒绝'}高危审批单：{existing.get('title') or approval_id}",
        detail={
            "note": body.note.strip(),
            "tool_name": existing.get("tool_name"),
            "approval_subject": existing.get("subject"),
            "user_clicked": True,
            "hermes_forwarded": hermes_forwarded,
        },
        tenant_id=existing.get("tenant_id") or principal.tenant_id,
        ip=get_client_ip(request),
    )
    return {"approval": updated, "hermes_forwarded": hermes_forwarded}
