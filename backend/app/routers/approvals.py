"""安全确认门（高危操作人工审批）路由（多租户隔离 + RBAC + 审计记录）。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, get_principal, require_perm

router = APIRouter(prefix="/api/approvals", tags=["安全确认门"])


class DecideBody(BaseModel):
    decision: str          # approve | reject
    note: str = ""
    session_auto_approve: bool = False  # 本会话后续自动放行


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
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    decision = body.decision.strip().lower()
    if decision not in ("approve", "reject"):
        raise err("CONFIG_INVALID", "decision 仅支持 approve 或 reject")
    tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_confirmation(approval_id, tenant_id=tid)
    if not existing:
        raise err("APPROVAL_NOT_FOUND")
    # 权限与点击归属双重校验：
    # 1) 发起人本人（非只读角色）可随时裁决自己的待审批单；
    # 2) 管理员/运维专员（具备 admin.access + approval.decide）可裁决本租户内审批单；
    # 3) 禁止普通成员越权代点他人的审批单。
    is_owner = existing.get("subject") == principal.username and principal.has_any_perm("session.write", "task.write", "approval.decide")
    is_governance_approver = principal.can_access_admin() and principal.has_perm("approval.decide")
    if not is_owner and not is_governance_approver:
        raise err("AUTH_FORBIDDEN", "仅审批发起人本人或具备审批权限的管理员可处理该审批单")
    if existing["status"] != "PENDING":
        raise err("APPROVAL_ALREADY_DECIDED")

    updated = ctn.approvals.resolve(approval_id, decision, principal.username, body.note.strip())
    if not updated:
        raise err("APPROVAL_ALREADY_DECIDED")

    # 用户点击「本会话自动放行」时，同步将当前会话及在途运行上下文切为 auto 模式
    session_upgraded = False
    if decision == "approve" and body.session_auto_approve and updated.get("session_id"):
        tenant = ctn.store.get_tenant(existing.get("tenant_id") or principal.tenant_id)
        if principal.can_auto_approve(tenant):
            ctn.store.update_session(updated["session_id"], {"approval_mode": "auto"})
            ctn.runs.set_session_auto_approve(updated["session_id"])
            session_upgraded = True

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
            choice_override="session" if session_upgraded else "",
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
        summary=f"{'批准' if decision == 'approve' else '拒绝'}确认单：{existing.get('title') or approval_id}" + ("（已切为本会话自动放行）" if session_upgraded else ""),
        detail={
            "note": body.note.strip(),
            "tool_name": existing.get("tool_name"),
            "approval_subject": existing.get("subject"),
            "user_clicked": True,
            "session_auto_approve": session_upgraded,
            "hermes_forwarded": hermes_forwarded,
        },
        tenant_id=existing.get("tenant_id") or principal.tenant_id,
        ip=get_client_ip(request),
    )
    return {"approval": updated, "hermes_forwarded": hermes_forwarded, "session_auto_approve": session_upgraded}
