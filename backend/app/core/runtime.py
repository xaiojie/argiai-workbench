"""线程池执行管理器与安全确认门阻塞协调器。"""
from __future__ import annotations

import logging
import threading
import time
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any

from app.store.sqlite_store import utcnow

log = logging.getLogger("argiai.runtime")

POOL_MAX_WORKERS = 16


@dataclass
class RunRequest:
    prompt: str
    subject: str = "owner"
    user_id: str = ""
    tenant_id: str = "default"
    session_id: str = ""
    task_id: str = ""
    project_id: str = ""
    bot_id: str = ""
    kind: str = "chat"           # chat | task
    runner: str = "hermes"       # hermes | octop | direct
    model_tier: str = "default"
    model_key: str = ""          # 可选："provider_id::model_id" / "user::..." / "tenant::..."
    billing_source: str = ""     # platform_credits | tenant_byok | user_byok
    approval_mode: str = "high_risk"  # high_risk | always | auto
    subject_is_admin: bool = True
    file_refs: list[str] = field(default_factory=list)
    history: list[dict[str, str]] = field(default_factory=list)
    system: str = ""
    memory_context: str = ""     # 已由统一记忆中枢精准召回的上下文（跨引擎一致）


@dataclass
class RunContext:
    run_id: str
    subject: str
    user_id: str = ""
    tenant_id: str = "default"
    session_id: str = ""
    task_id: str = ""
    billing_source: str = "platform_credits"
    approval_mode: str = "high_risk"
    cancel: threading.Event = field(default_factory=threading.Event, repr=False)
    approvals: ApprovalBroker | None = field(default=None, repr=False)

    def cancelled(self) -> bool:
        return self.cancel.is_set()


class ApprovalBroker:
    """管理需要人工审批的高危操作：挂起执行线程，直到人工批准/拒绝、取消或超时。"""

    def __init__(self, store, receipts, default_timeout_s: int = 300):
        self.store = store
        self.receipts = receipts
        self.default_timeout_s = max(10, int(default_timeout_s))
        self._lock = threading.Lock()
        self._waiters: dict[str, threading.Event] = {}
        self._results: dict[str, dict[str, Any]] = {}

    def request_and_wait(
        self,
        *,
        ctx: RunContext,
        action: str,
        tool_name: str,
        title: str,
        reason: str,
        args: dict[str, Any],
        risk_level: str = "high",
        timeout_s: int | None = None,
    ) -> dict[str, Any]:
        rec = self.store.create_confirmation({
            "tenant_id": ctx.tenant_id,
            "run_id": ctx.run_id,
            "session_id": ctx.session_id,
            "task_id": ctx.task_id,
            "subject": ctx.subject,
            "action": action,
            "tool_name": tool_name,
            "risk_level": risk_level,
            "title": title,
            "reason": reason,
            "args": args,
        })
        cid = rec["id"]
        waiter = threading.Event()
        with self._lock:
            self._waiters[cid] = waiter

        self.store.update_run(ctx.run_id, {"status": "waiting_approval"})
        if ctx.task_id:
            self.store.update_task(ctx.task_id, {"status": "waiting_approval"})

        self.receipts.emit(
            run_id=ctx.run_id,
            session_id=ctx.session_id,
            task_id=ctx.task_id,
            event_type="confirmation",
            actor="governance",
            payload={
                "confirmation_id": cid,
                "status": "PENDING",
                "action": action,
                "tool_name": tool_name,
                "risk_level": risk_level,
                "title": title,
                "reason": reason,
                "args": args,
            },
        )

        deadline = time.time() + float(timeout_s or self.default_timeout_s)
        try:
            while not waiter.is_set():
                if ctx.cancelled():
                    self.store.decide_confirmation(cid, "reject", "system", "任务已取消")
                    self.receipts.emit(
                        run_id=ctx.run_id,
                        session_id=ctx.session_id,
                        task_id=ctx.task_id,
                        event_type="confirmation",
                        actor="system",
                        payload={"confirmation_id": cid, "status": "REJECTED", "decision": "reject", "reason": "CANCELLED"},
                    )
                    return {"id": cid, "approved": False, "status": "REJECTED", "reason": "CANCELLED"}
                if time.time() >= deadline:
                    self.store.decide_confirmation(cid, "reject", "system", "审批等待超时，自动拒绝")
                    self.receipts.emit(
                        run_id=ctx.run_id,
                        session_id=ctx.session_id,
                        task_id=ctx.task_id,
                        event_type="confirmation",
                        actor="system",
                        payload={"confirmation_id": cid, "status": "REJECTED", "decision": "reject", "reason": "TIMEOUT"},
                    )
                    return {"id": cid, "approved": False, "status": "REJECTED", "reason": "TIMEOUT"}
                waiter.wait(timeout=0.25)

            with self._lock:
                res = self._results.pop(cid, None)
            if res is None:
                latest = self.store.get_confirmation(cid) or {}
                approved = latest.get("status") == "APPROVED"
                res = {"id": cid, "approved": approved, "status": latest.get("status", "REJECTED"), "note": latest.get("decided_note", "")}
            return res
        finally:
            with self._lock:
                self._waiters.pop(cid, None)
                self._results.pop(cid, None)
            if not ctx.cancelled():
                self.store.update_run(ctx.run_id, {"status": "running"})
                if ctx.task_id:
                    self.store.update_task(ctx.task_id, {"status": "running"})

    def resolve(self, cid: str, decision: str, decided_by: str, note: str = "") -> dict[str, Any] | None:
        updated = self.store.decide_confirmation(cid, decision, decided_by, note)
        if not updated:
            return None
        approved = updated["status"] == "APPROVED"
        if updated.get("run_id"):
            self.receipts.emit(
                run_id=updated["run_id"],
                session_id=updated.get("session_id", ""),
                task_id=updated.get("task_id", ""),
                event_type="confirmation",
                actor=decided_by,
                payload={
                    "confirmation_id": cid,
                    "status": updated["status"],
                    "decision": decision,
                    "decided_by": decided_by,
                    "note": note,
                    "title": updated.get("title", ""),
                },
            )
        with self._lock:
            self._results[cid] = {
                "id": cid,
                "approved": approved,
                "status": updated["status"],
                "decided_by": decided_by,
                "note": note,
            }
            ev = self._waiters.get(cid)
            if ev is not None:
                ev.set()
        return updated


class RunManager:
    def __init__(self, container, max_workers: int = POOL_MAX_WORKERS):
        self.container = container
        self.max_workers = max_workers
        self.pool = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="argi-run")
        self._lock = threading.Lock()
        self._futures: dict[str, Future] = {}
        self._cancels: dict[str, threading.Event] = {}
        self._contexts: dict[str, RunContext] = {}
        self._closed = False

    def _ensure_pool(self) -> None:
        if self._closed:
            self.pool = ThreadPoolExecutor(max_workers=self.max_workers, thread_name_prefix="argi-run")
            self._closed = False

    def active_count(self) -> int:
        with self._lock:
            return sum(1 for f in self._futures.values() if not f.done())

    def start(self, req: RunRequest) -> dict[str, Any]:
        self._ensure_pool()
        rid = f"R-{uuid.uuid4().hex[:10]}"
        from app.core.model_routing import resolve_effective_model

        resolved_route = resolve_effective_model(
            self.container,
            tenant_id=req.tenant_id,
            user_id=req.user_id,
            username=req.subject,
            explicit_model_key=req.model_key,
            prompt_hint=req.prompt,
            strict_personal=True,
        )
        req.billing_source = req.billing_source or resolved_route["billing_source"]
        if not req.model_key and resolved_route.get("model_key"):
            req.model_key = resolved_route["model_key"]

        from app.core.file_parser import is_image_path

        has_images = any(is_image_path(p) for p in (req.file_refs or []))
        runner_name = (req.runner or self.container.default_runner(req.tenant_id)).strip().lower()
        runner_obj = self.container.make_runner(
            runner_name,
            tenant_id=req.tenant_id,
            model_key=req.model_key,
            subject_is_admin=req.subject_is_admin,
            user_id=req.user_id,
            resolved_route=resolved_route,
            has_images=has_images,
        )
        run = self.container.store.create_run(
            run_id=rid,
            tenant_id=req.tenant_id,
            owner_id=req.subject,
            session_id=req.session_id,
            task_id=req.task_id,
            runner=runner_obj.name,
            model=resolved_route.get("model") or self.container.active_model_name(req.model_tier, tenant_id=req.tenant_id, model_key=req.model_key),
            kind=req.kind,
            prompt=req.prompt,
        )
        if req.task_id:
            self.container.store.update_task(req.task_id, {"status": "running", "runner": runner_obj.name})

        cancel_ev = threading.Event()
        ctx = RunContext(
            run_id=rid,
            subject=req.subject,
            user_id=req.user_id or resolved_route.get("user_id") or "",
            tenant_id=req.tenant_id,
            session_id=req.session_id,
            task_id=req.task_id,
            billing_source=req.billing_source or "platform_credits",
            approval_mode=req.approval_mode if req.approval_mode in ("high_risk", "always", "auto") else "high_risk",
            cancel=cancel_ev,
            approvals=self.container.approvals,
        )
        fut = self.pool.submit(self._drive, rid, runner_obj, req, ctx)
        with self._lock:
            self._cancels[rid] = cancel_ev
            self._contexts[rid] = ctx
            self._futures[rid] = fut
        return {**run, "billing_source": ctx.billing_source, "strategy": resolved_route.get("strategy", "auto")}

    def set_session_auto_approve(self, session_id: str) -> None:
        """实时将同一会话中正在运行的执行上下文升级为 auto 自动放行模式。"""
        if not session_id:
            return
        with self._lock:
            for c in self._contexts.values():
                if c.session_id == session_id:
                    c.approval_mode = "auto"

    def _drive(self, rid: str, runner_obj, req: RunRequest, ctx: RunContext) -> None:
        try:
            for _ in runner_obj.run(req, ctx):
                if ctx.cancelled():
                    break
        except Exception as exc:
            log.exception("run %s failed with unexpected exception", rid)
            try:
                self.container.store.update_run(rid, {"status": "failed", "error": str(exc)[:300], "ended_at": utcnow()})
                self.container.receipts.emit(
                    run_id=rid,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    event_type="receipt",
                    payload={"status": "failed", "artifacts": [], "error": str(exc)[:300], "runner": runner_obj.name},
                )
            except Exception:
                log.exception("failed to record failure receipt for %s", rid)
        finally:
            try:
                latest = self.container.store.get_run(rid)
                if latest and latest["status"] in ("queued", "running", "waiting_approval"):
                    final_status = "stopped" if ctx.cancelled() else "failed"
                    self.container.store.update_run(
                        rid,
                        {
                            "status": final_status,
                            "ended_at": utcnow(),
                            **({"error": "CANCELLED"} if final_status == "stopped" else {}),
                        },
                    )
                    self.container.receipts.emit(
                        run_id=rid,
                        session_id=req.session_id,
                        task_id=req.task_id,
                        event_type="receipt",
                        payload={
                            "status": final_status,
                            "artifacts": [],
                            "runner": runner_obj.name,
                            **({"reason": "CANCELLED"} if final_status == "stopped" else {}),
                        },
                    )
                latest = self.container.store.get_run(rid)
                # 成功完成对话后，异步从高价值轮次/上传文件中提炼长期记忆（完全不阻塞回复、跨引擎共享）
                if latest and latest["status"] == "succeeded" and req.kind == "chat" and self.container.is_feature_enabled(req.tenant_id, "memory"):
                    try:
                        msgs_for_mem = self.container.store.list_messages(session_id=req.session_id, tenant_id=req.tenant_id) if req.session_id else []
                        last_ai_txt = next((m["content"] for m in reversed(msgs_for_mem) if m.get("run_id") == rid and m.get("role") == "assistant"), "")
                        self.container.memory.distill_from_turn_async(
                            self.container,
                            tenant_id=req.tenant_id,
                            owner_id=req.subject,
                            prompt=req.prompt,
                            reply=last_ai_txt,
                            session_id=req.session_id,
                            project_id=req.project_id,
                            bot_id=req.bot_id,
                            file_refs=req.file_refs,
                        )
                    except Exception:
                        pass
                if req.task_id and latest:
                    st = latest["status"]
                    if st == "succeeded":
                        self.container.store.update_task(req.task_id, {"status": "done", "model": latest.get("model", "")})
                        # 任务完成自动归档项目交付物并回写原对话，串起「项目 → 对话 → 任务 → 交付物」闭环
                        try:
                            task_rec = self.container.store.get_task(req.task_id, tenant_id=req.tenant_id)
                            msgs_out = self.container.store.list_messages(task_id=req.task_id, tenant_id=req.tenant_id)
                            last_ai = next((m["content"] for m in reversed(msgs_out) if m["role"] == "assistant" and m.get("content")), "")
                            if task_rec and task_rec.get("project_id") and last_ai:
                                arts = self.container.store.list_artifacts(task_id=req.task_id, tenant_id=req.tenant_id)
                                dlv = self.container.store.create_project_deliverable(
                                    task_rec["project_id"],
                                    req.tenant_id,
                                    {
                                        "task_id": req.task_id,
                                        "session_id": task_rec.get("session_id") or req.session_id,
                                        "title": task_rec["title"],
                                        "kind": "task_output",
                                        "content": last_ai,
                                        "file_path": arts[0]["path"] if arts else "",
                                        "created_by": req.subject,
                                    },
                                )
                                if req.kind == "task" and (task_rec.get("session_id") or req.session_id):
                                    orig_sid = task_rec.get("session_id") or req.session_id
                                    self.container.store.add_message(
                                        session_id=orig_sid,
                                        task_id=req.task_id,
                                        run_id=rid,
                                        role="assistant",
                                        content=(
                                            f"✅ **任务已完成并沉淀交付物（v{dlv['version']}）**：{task_rec['title']}\n\n"
                                            f"{last_ai[:2400]}"
                                        ),
                                        tenant_id=req.tenant_id,
                                    )
                        except Exception:
                            log.exception("auto deliverable sync failed for task %s", req.task_id)
                    elif st == "stopped":
                        self.container.store.update_task(req.task_id, {"status": "cancelled"})
                    elif st in ("failed", "rejected"):
                        self.container.store.update_task(req.task_id, {"status": "failed"})
            except Exception:
                log.exception("failed finalizing run %s", rid)
            with self._lock:
                self._futures.pop(rid, None)
                self._cancels.pop(rid, None)
                self._contexts.pop(rid, None)

    def stop(self, rid: str) -> bool:
        with self._lock:
            cancel_ev = self._cancels.get(rid)
            fut = self._futures.get(rid)
        run = self.container.store.get_run(rid)
        hermes_rid = str((run or {}).get("hermes_run_id") or "").strip()

        if cancel_ev is not None and fut is not None and not fut.done():
            cancel_ev.set()
            # 若此 run 正在等待审批，立即唤醒拒绝并转发给 Hermes
            for pending in self.container.store.list_confirmations(status="PENDING", run_id=rid):
                self.container.approvals.resolve(pending["id"], "reject", "system", "运行已被用户取消")
            if hermes_rid:
                try:
                    self.container.make_hermes_runner()._stop(hermes_rid)
                except Exception:
                    pass
            return True
        if run and run["status"] in ("queued", "running", "waiting_approval"):
            if hermes_rid:
                try:
                    self.container.make_hermes_runner()._stop(hermes_rid)
                except Exception:
                    pass
            for pending in self.container.store.list_confirmations(status="PENDING", run_id=rid):
                self.container.approvals.resolve(pending["id"], "reject", "system", "运行已被用户取消")
            self.container.store.update_run(rid, {"status": "stopped", "ended_at": utcnow(), "error": "CANCELLED"})
            if run.get("task_id"):
                self.container.store.update_task(run["task_id"], {"status": "cancelled"})
            return True
        return False

    def wait(self, rid: str, timeout: float = 30.0) -> dict[str, Any] | None:
        deadline = time.time() + timeout
        while time.time() < deadline:
            run = self.container.store.get_run(rid)
            if run and run["status"] in ("succeeded", "failed", "rejected", "stopped"):
                return run
            with self._lock:
                fut = self._futures.get(rid)
            if fut is not None:
                try:
                    fut.result(timeout=min(0.2, max(0.02, deadline - time.time())))
                except Exception:
                    pass
            else:
                time.sleep(0.03)
        return self.container.store.get_run(rid)

    def shutdown(self, wait: bool = False) -> None:
        with self._lock:
            for ev in self._cancels.values():
                ev.set()
        self.pool.shutdown(wait=wait, cancel_futures=True)
        self._closed = True
