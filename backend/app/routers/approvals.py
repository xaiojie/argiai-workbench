"""安全确认门（高危操作人工审批）路由。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.container import Container
from app.core.errors import err
from app.routers.deps import get_container, get_subject

router = APIRouter(prefix="/api/approvals", tags=["安全确认门"])


class DecideBody(BaseModel):
    decision: str          # approve | reject
    note: str = ""


@router.get("")
def list_approvals(
    status: str | None = None,
    run_id: str | None = None,
    session_id: str | None = None,
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_confirmations(status=status, run_id=run_id, session_id=session_id)
    pending = sum(1 for i in items if i["status"] == "PENDING")
    return {"items": items, "total": len(items), "pending": pending}


@router.get("/{approval_id}")
def get_approval(approval_id: str, ctn: Container = Depends(get_container)):
    rec = ctn.store.get_confirmation(approval_id)
    if not rec:
        raise err("APPROVAL_NOT_FOUND")
    return rec


@router.post("/{approval_id}/decide")
def decide_approval(
    approval_id: str,
    body: DecideBody,
    subject: str = Depends(get_subject),
    ctn: Container = Depends(get_container),
):
    decision = body.decision.strip().lower()
    if decision not in ("approve", "reject"):
        raise err("CONFIG_INVALID", "decision 仅支持 approve 或 reject")
    existing = ctn.store.get_confirmation(approval_id)
    if not existing:
        raise err("APPROVAL_NOT_FOUND")
    if existing["status"] != "PENDING":
        raise err("APPROVAL_ALREADY_DECIDED")

    updated = ctn.approvals.resolve(approval_id, decision, subject, body.note.strip())
    if not updated:
        raise err("APPROVAL_ALREADY_DECIDED")

    # 若由 Hermes Gateway 发起的审批，同步回传给 Hermes
    hermes_forwarded = False
    if updated.get("hermes_run_id"):
        runner = ctn.make_hermes_runner()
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
    return {"approval": updated, "hermes_forwarded": hermes_forwarded}
