"""Hermes Gateway 执行适配器（复用并强化 argiai-legacy 的 H2 真 SSE 订阅版）。

支持：
- POST /v1/runs 提交任务（自动注入 `@文件` 引用内容、已采用记忆与已启用 Skill 摘要）
- GET  /v1/runs/{id}/events 真 SSE 长连接订阅与 Last-Event-ID 断线续传
- POST /v1/runs/{id}/stop 协作式取消
- approval.request 事件联动本地安全确认门（confirmations 表 + POST /v1/runs/{id}/approval 回传）
- 终态产物自动落盘到 workspace/runs/{run_id}.md
"""
from __future__ import annotations

import json
import time
from typing import Any, Iterator

import httpx

from app.core.billing import pop_proxy_llm_usage_since
from app.core.file_parser import extract_file_for_ai, format_files_prompt_block
from app.core.pricing import normalize_usage
from app.core.redact import collect_runtime_secrets, redact_secrets
from app.core.runtime import RunContext, RunRequest
from app.store.sqlite_store import utcnow

_TERMINAL_OK = ("completed", "succeeded", "done")
_TERMINAL_BAD = ("failed", "error", "cancelled", "canceled", "rejected")
_TERMINAL = _TERMINAL_OK + _TERMINAL_BAD


class HermesRunner:
    name = "hermes"

    def __init__(
        self,
        *,
        endpoint: str,
        bearer: str = "",
        timeout_s: int = 180,
        store,
        receipts,
        files,
        memory,
        skills,
        policy,
        billing_settle=None,
    ):
        self.endpoint = endpoint.rstrip("/")
        if not self.endpoint.endswith("/v1"):
            self.endpoint += "/v1"
        self.bearer = bearer
        self.timeout_s = max(15, int(timeout_s))
        self.store = store
        self.receipts = receipts
        self.files = files
        self.memory = memory
        self.skills = skills
        self.policy = policy
        self.billing_settle = billing_settle

    def _headers(self, *, sse: bool = False) -> dict[str, str]:
        h = {"Content-Type": "application/json"}
        if self.bearer:
            h["Authorization"] = f"Bearer {self.bearer}"
        if sse:
            h["Accept"] = "text/event-stream"
        return h

    def _client(self) -> httpx.Client:
        return httpx.Client(
            trust_env=False,
            timeout=httpx.Timeout(connect=5, read=self.timeout_s, write=10, pool=5),
        )

    def _build_instructions(self, req: RunRequest) -> str:
        parts = [
            req.system.strip()
            or "你是 ArgiAI 工作台助理，底层由 Hermes Agent 驱动。请直接、准确地解决用户问题，需要操作工作区文件或工具时直接调用工具并给出清晰结论。"
        ]
        parts.append(
            "【工作台协作规范】\n"
            "1. 如果用户只是索要代码示例、模板或规划表而未要求运行测试，请直接输出清晰回答，不要为了自测示例而无故调用终端或 execute_code；\n"
            "2. 用户的当轮显式内容与格式要求优先级高于长期记忆默认习惯（例如用户明确要求写入纯英文内容到文件时，严禁擅自追加默认中文落款或多余后缀）；\n"
            "3. 向用户提及工作区文件时请直接使用相对文件名（如 report.md），不要暴露内部容器路径前缀（如 /workspace/）。"
        )
        if req.approval_mode == "always":
            parts.append("【严格审批模式】当前对话处于严格逐项审批模式：执行任何修改文件、删除、写回或终端命令前，务必谨慎说明将要执行的具体操作并等待系统安全确认门放行。")
        mem_ctx = req.memory_context or (
            self.memory.prompt_context(
                tenant_id=req.tenant_id,
                owner_id=req.subject,
                query=req.prompt,
                project_id=req.project_id,
                bot_id=req.bot_id,
            )
            if self.memory
            else ""
        )
        if mem_ctx:
            parts.append(mem_ctx)
        skill_ctx = self.skills.prompt_context() if self.skills else ""
        if skill_ctx:
            parts.append(skill_ctx)
        if req.file_refs and self.files:
            parsed_refs = [extract_file_for_ai(self.files, rel, max_chars=10000, include_image_data=False) for rel in req.file_refs[:6]]
            parts.append(format_files_prompt_block(parsed_refs, header="【用户本轮上传/引用的工作区文件】"))
        return "\n\n".join(parts)

    def _submit(self, req: RunRequest) -> str:
        history = [
            {"role": m["role"], "content": m["content"]}
            for m in req.history
            if m.get("role") in ("user", "assistant") and m.get("content")
        ]
        body: dict[str, Any] = {
            "instructions": self._build_instructions(req),
            "input": history + [{"role": "user", "content": req.prompt}] if history else req.prompt,
        }
        with self._client() as client:
            r = client.post(f"{self.endpoint}/runs", json=body, headers=self._headers())
            r.raise_for_status()
            data = r.json()
        rid = data.get("run_id") or data.get("id")
        if not rid:
            raise RuntimeError("Hermes 网关未返回 run_id")
        return str(rid)

    def _status(self, hermes_run_id: str) -> dict[str, Any]:
        with self._client() as client:
            r = client.get(f"{self.endpoint}/runs/{hermes_run_id}", headers=self._headers())
            r.raise_for_status()
        return json.loads(r.text, strict=False)

    def _stop(self, hermes_run_id: str) -> bool:
        try:
            with self._client() as client:
                r = client.post(f"{self.endpoint}/runs/{hermes_run_id}/stop", headers=self._headers())
            return r.status_code < 400
        except Exception:
            return False

    def submit_approval(
        self,
        hermes_run_id: str,
        approval_id: str,
        approved: bool,
        note: str = "",
        execution_generation: int | None = None,
        choice_override: str = "",
    ) -> bool:
        """向 Hermes 1.0+ Gateway 回传人工审批决定（兼容 authority 与非 authority 两种协议）。"""
        req_id = (approval_id or "").strip()
        gen = execution_generation
        # 若 SSE 事件未带 prompt_id / execution_generation，则实时查询 /v1/runs/{id} 的 pending_controls 补齐
        if not req_id or gen is None:
            try:
                detail = self._status(hermes_run_id)
                if gen is None and isinstance(detail.get("execution_generation"), int):
                    gen = detail["execution_generation"]
                for ctrl in detail.get("pending_controls") or []:
                    if isinstance(ctrl, dict) and ctrl.get("kind") == "approval":
                        if not req_id:
                            req_id = str(ctrl.get("prompt_id") or ctrl.get("request_id") or "").strip()
                        if gen is None and isinstance(ctrl.get("execution_generation"), int):
                            gen = ctrl["execution_generation"]
                        break
            except Exception:
                pass

        choice = choice_override.strip() if choice_override.strip() in ("once", "session", "always", "deny") else ("once" if approved else "deny")
        candidates: list[dict[str, Any]] = []
        if req_id and isinstance(gen, int):
            # Hermes 1.0.8+ session_authority 严格要求精确 3 个字段
            candidates.append({
                "request_id": req_id,
                "execution_generation": gen,
                "choice": choice,
            })
        fallback: dict[str, Any] = {"choice": choice}
        if req_id:
            fallback["request_id"] = req_id
        candidates.append(fallback)

        try:
            with self._client() as client:
                for payload in candidates:
                    r = client.post(
                        f"{self.endpoint}/runs/{hermes_run_id}/approval",
                        json=payload,
                        headers=self._headers(),
                    )
                    if r.status_code < 400:
                        return True
                    if r.status_code != 400:
                        return False
            return False
        except Exception:
            return False

    def _iter_sse(self, hermes_run_id: str, ctx: RunContext) -> Iterator[dict[str, Any]]:
        last_seq = -1
        retries = 0
        while retries <= 2:
            if ctx.cancelled():
                return
            headers = self._headers(sse=True)
            if last_seq >= 0:
                headers["Last-Event-ID"] = str(last_seq)
            try:
                with self._client() as client:
                    with client.stream("GET", f"{self.endpoint}/runs/{hermes_run_id}/events", headers=headers) as resp:
                        resp.raise_for_status()
                        ev_name = ""
                        data_lines: list[str] = []
                        for line in resp.iter_lines():
                            if ctx.cancelled():
                                return
                            if line == "":
                                if data_lines:
                                    try:
                                        ev = json.loads("\n".join(data_lines), strict=False)
                                    except Exception:
                                        ev = None
                                    if isinstance(ev, dict):
                                        if ev_name and not ev.get("event"):
                                            ev["event"] = ev_name
                                        seq = ev.get("seq")
                                        if isinstance(seq, int) and seq > last_seq:
                                            last_seq = seq
                                        yield ev
                                data_lines, ev_name = [], ""
                            elif line.startswith(":"):
                                continue
                            elif line.startswith("id:"):
                                raw = line[3:].strip()
                                if raw.isdigit() and int(raw) > last_seq:
                                    last_seq = int(raw)
                            elif line.startswith("event:"):
                                ev_name = line[6:].strip()
                            elif line.startswith("data:"):
                                data_lines.append(line[5:].lstrip())
                        return
            except Exception:
                retries += 1
                if retries > 2 or ctx.cancelled():
                    raise
                ctx.cancel.wait(0.6 * retries)

    def run(self, req: RunRequest, ctx: RunContext):
        t0 = time.time()
        self.store.update_run(ctx.run_id, {"status": "running"})
        self.store.add_message(
            session_id=req.session_id,
            task_id=req.task_id,
            run_id=ctx.run_id,
            role="user",
            content=req.prompt,
            refs=req.file_refs,
            tenant_id=ctx.tenant_id,
        )
        yield self.receipts.emit(
            run_id=ctx.run_id,
            session_id=req.session_id,
            task_id=req.task_id,
            event_type="message",
            actor=ctx.subject,
            tenant_id=ctx.tenant_id,
            payload={"role": "user", "text": req.prompt, "refs": req.file_refs},
        )

        # 授权审计段（确定性 ThinPolicy 观测 + Hermes Gateway 原生鉴权）
        decision = self.policy.authorize(ctx.subject, "model.complete", "hermes")
        yield self.receipts.emit(
            run_id=ctx.run_id,
            session_id=req.session_id,
            task_id=req.task_id,
            event_type="authz",
            actor="governance",
            payload={
                "subject": ctx.subject,
                "action": "agent.run",
                "resource": "hermes",
                "allowed": bool(decision.allowed),
                "reason": decision.reason or "HERMES_NATIVE_AUTHORIZED",
            },
        )
        if not decision.allowed:
            self.store.update_run(ctx.run_id, {"status": "rejected", "ended_at": utcnow(), "error": "AUTH_FORBIDDEN"})
            yield self.receipts.emit(
                run_id=ctx.run_id,
                session_id=req.session_id,
                task_id=req.task_id,
                event_type="receipt",
                payload={"status": "rejected", "artifacts": [], "ms": int((time.time() - t0) * 1000), "runner": self.name},
            )
            return

        try:
            hermes_rid = self._submit(req)
            self.store.update_run(ctx.run_id, {"hermes_run_id": hermes_rid})
        except Exception as exc:
            err_msg = f"Hermes 提交失败（请确认 Hermes 容器已启动，或在配置页切换直连模型引擎）：{str(exc)[:180]}"
            self.store.update_run(ctx.run_id, {"status": "failed", "ended_at": utcnow(), "error": err_msg})
            self.store.add_message(
                session_id=req.session_id,
                task_id=req.task_id,
                run_id=ctx.run_id,
                role="assistant",
                content=f"⚠️ {err_msg}",
            )
            yield self.receipts.emit(
                run_id=ctx.run_id,
                session_id=req.session_id,
                task_id=req.task_id,
                event_type="receipt",
                payload={"status": "failed", "artifacts": [], "ms": int((time.time() - t0) * 1000), "runner": self.name, "error": err_msg},
            )
            return

        text_parts: list[str] = []
        reasoning_parts: list[str] = []
        tool_log: list[dict[str, Any]] = []
        status = ""
        detail: dict[str, Any] = {}
        runtime_secrets = collect_runtime_secrets(self.store)
        _scrub = lambda s: redact_secrets(s, runtime_secrets)

        try:
            for ev in self._iter_sse(hermes_rid, ctx):
                name = str(ev.get("event") or "")
                if name in ("reasoning.delta", "thinking.delta"):
                    rd = _scrub(str(ev.get("delta") or ev.get("text") or ""))
                    if rd:
                        reasoning_parts.append(rd)
                        yield self.receipts.emit(
                            run_id=ctx.run_id,
                            session_id=req.session_id,
                            task_id=req.task_id,
                            event_type="reasoning",
                            payload={"text": rd, "hermes_run_id": hermes_rid},
                        )
                elif name == "message.delta":
                    delta = _scrub(str(ev.get("delta") or ""))
                    if delta:
                        text_parts.append(delta)
                        yield self.receipts.emit(
                            run_id=ctx.run_id,
                            session_id=req.session_id,
                            task_id=req.task_id,
                            event_type="delta",
                            payload={"text": delta, "hermes_run_id": hermes_rid},
                        )
                elif name == "tool.started":
                    tool = str(ev.get("tool") or "tool")
                    tool_log.append({"tool": tool, "phase": "started", "ok": True})
                    yield self.receipts.emit(
                        run_id=ctx.run_id,
                        session_id=req.session_id,
                        task_id=req.task_id,
                        event_type="tool",
                        payload={
                            "tool": tool,
                            "phase": "started",
                            "ok": True,
                            "step": len(tool_log),
                            "preview": _scrub(str(ev.get("preview") or ""))[:300],
                            "hermes_run_id": hermes_rid,
                        },
                    )
                elif name == "tool.completed":
                    tool = str(ev.get("tool") or "tool")
                    ok = not bool(ev.get("is_error"))
                    tool_log.append({"tool": tool, "phase": "completed", "ok": ok})
                    yield self.receipts.emit(
                        run_id=ctx.run_id,
                        session_id=req.session_id,
                        task_id=req.task_id,
                        event_type="tool",
                        payload={
                            "tool": tool,
                            "phase": "completed",
                            "ok": ok,
                            "step": len(tool_log),
                            "preview": _scrub(str(ev.get("preview") or ""))[:500],
                            "hermes_run_id": hermes_rid,
                        },
                    )
                elif name == "approval.request":
                    req_id = str(ev.get("request_id") or ev.get("prompt_id") or ev.get("approval_id") or ev.get("id") or "")
                    exec_gen = ev.get("execution_generation")
                    if not req_id or not isinstance(exec_gen, int):
                        try:
                            cur = self._status(hermes_rid)
                            if not isinstance(exec_gen, int) and isinstance(cur.get("execution_generation"), int):
                                exec_gen = cur["execution_generation"]
                            for ctrl in cur.get("pending_controls") or []:
                                if isinstance(ctrl, dict) and ctrl.get("kind") == "approval":
                                    if not req_id:
                                        req_id = str(ctrl.get("prompt_id") or ctrl.get("request_id") or "")
                                    if not isinstance(exec_gen, int) and isinstance(ctrl.get("execution_generation"), int):
                                        exec_gen = ctrl["execution_generation"]
                                    break
                        except Exception:
                            pass
                    cmd = str(ev.get("command") or "")
                    tool_nm = str(ev.get("tool") or ("execute_code" if "execute_code" in cmd else ("terminal" if cmd else "hermes")))
                    is_destructive, matched_pat = self.policy.is_destructive_command(cmd)
                    is_sandbox_code = ("execute_code" in tool_nm.lower() or cmd.lstrip().startswith("execute_code")) and not is_destructive

                    # 构造人类可读标题与风险说明（杜绝向前端暴露英文调试警告和原始 JSON）
                    if is_destructive:
                        human_title = f"确认高危终端指令（命中规则：{matched_pat}）"
                        human_reason = f"AI 准备执行包含破坏性或外部风险的指令（{matched_pat}），建议确认后再放行。"
                        risk_level = "high"
                    elif is_sandbox_code:
                        human_title = "在工作区沙箱中运行脚本"
                        human_reason = "AI 准备在隔离沙箱内运行临时脚本处理或验证数据。"
                        risk_level = "low"
                    elif cmd:
                        first_cmd_line = cmd.strip().splitlines()[0][:64]
                        human_title = f"运行终端指令：{first_cmd_line}"
                        human_reason = "AI 请求在隔离工作区执行命令行操作。"
                        risk_level = "medium"
                    else:
                        human_title = str(ev.get("title") or ev.get("summary") or f"确认执行工具：{tool_nm}")
                        human_reason = "AI 请求执行需要确认的工作流工具。"
                        risk_level = "medium"

                    meta_args: dict[str, Any] = {
                        "human_summary": human_title,
                        "risk_label": "高风险" if risk_level == "high" else ("中风险" if risk_level == "medium" else "沙箱内常规执行"),
                    }
                    if req_id:
                        meta_args["request_id"] = req_id
                    if isinstance(exec_gen, int):
                        meta_args["execution_generation"] = exec_gen
                    if cmd:
                        meta_args["command"] = _scrub(cmd)[:2400]

                    amode = getattr(ctx, "approval_mode", "high_risk") or "high_risk"
                    # 1) 全自动放行模式 -> 全量自动批准并向 Hermes 传 session 免重复中断
                    # 2) 默认「仅外部/删除动作确认」模式 -> 沙箱内无害脚本/非破坏性命令静默自动放行，不打断心流
                    should_auto_pass = (amode == "auto") or (amode == "high_risk" and not is_destructive)

                    apr = self.store.create_confirmation({
                        "tenant_id": ctx.tenant_id,
                        "run_id": ctx.run_id,
                        "session_id": req.session_id,
                        "task_id": req.task_id,
                        "hermes_run_id": hermes_rid,
                        "hermes_approval_id": req_id,
                        "subject": ctx.subject,
                        "action": str(ev.get("action") or ("shell.destructive" if is_destructive else "sandbox.exec")),
                        "tool_name": tool_nm,
                        "risk_level": risk_level,
                        "title": human_title,
                        "reason": human_reason,
                        "args": meta_args,
                    })
                    if should_auto_pass:
                        auto_note = "全自动放行模式（风险自担）" if amode == "auto" else "工作区沙箱内常规执行自动放行"
                        self.store.decide_confirmation(apr["id"], "approve", "auto_policy", auto_note)
                        self.submit_approval(
                            hermes_rid,
                            req_id,
                            True,
                            auto_note,
                            exec_gen if isinstance(exec_gen, int) else None,
                            choice_override="session" if amode == "auto" else "once",
                        )
                        yield self.receipts.emit(
                            run_id=ctx.run_id,
                            session_id=req.session_id,
                            task_id=req.task_id,
                            event_type="confirmation",
                            actor="auto_policy",
                            payload={
                                "confirmation_id": apr["id"],
                                "status": "APPROVED",
                                "decision": "approve",
                                "decided_by": "auto_policy",
                                "auto_passed": True,
                                "title": apr["title"],
                                "reason": auto_note,
                                "tool_name": apr["tool_name"],
                                "risk_level": risk_level,
                                "args": apr["args"],
                                "hermes_run_id": hermes_rid,
                            },
                        )
                    else:
                        self.store.update_run(ctx.run_id, {"status": "waiting_approval"})
                        if req.task_id:
                            self.store.update_task(req.task_id, {"status": "waiting_approval"})
                        yield self.receipts.emit(
                            run_id=ctx.run_id,
                            session_id=req.session_id,
                            task_id=req.task_id,
                            event_type="confirmation",
                            actor="governance",
                            payload={
                                "confirmation_id": apr["id"],
                                "status": "PENDING",
                                "title": apr["title"],
                                "reason": apr["reason"],
                                "tool_name": apr["tool_name"],
                                "risk_level": risk_level,
                                "args": apr["args"],
                                "hermes_run_id": hermes_rid,
                            },
                        )
                elif name.startswith("run."):
                    status = name[4:].lower()
                if status in _TERMINAL:
                    break
        except Exception as exc:
            try:
                detail = self._status(hermes_rid)
                status = str(detail.get("status") or "").lower()
            except Exception:
                self.store.update_run(ctx.run_id, {"status": "failed", "ended_at": utcnow(), "error": str(exc)[:200]})
                yield self.receipts.emit(
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    event_type="receipt",
                    payload={"status": "failed", "artifacts": [], "ms": int((time.time() - t0) * 1000), "runner": self.name, "error": f"SSE 事件流中断：{exc}"},
                )
                return

        if ctx.cancelled():
            stopped = self._stop(hermes_rid)
            self.store.update_run(ctx.run_id, {"status": "stopped", "ended_at": utcnow(), "error": "CANCELLED"})
            yield self.receipts.emit(
                run_id=ctx.run_id,
                session_id=req.session_id,
                task_id=req.task_id,
                event_type="receipt",
                payload={"status": "stopped", "artifacts": [], "ms": int((time.time() - t0) * 1000), "runner": self.name, "hermes_stop_sent": stopped},
            )
            return

        if status not in _TERMINAL:
            try:
                detail = self._status(hermes_rid)
                status = str(detail.get("status") or "").lower()
            except Exception as exc:
                self.store.update_run(ctx.run_id, {"status": "failed", "ended_at": utcnow(), "error": str(exc)[:200]})
                yield self.receipts.emit(
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    event_type="receipt",
                    payload={"status": "failed", "artifacts": [], "ms": int((time.time() - t0) * 1000), "runner": self.name, "error": f"终态查询失败：{exc}"},
                )
                return

        ok = status in _TERMINAL_OK
        text = _scrub("".join(text_parts).strip() or self._extract_text(detail.get("output")))
        reasoning = _scrub("".join(reasoning_parts).strip())
        existing_run = self.store.get_run(ctx.run_id) or {}
        raw_model = str(detail.get("model") or "").strip()
        if not raw_model or raw_model == "hermes-agent":
            model = str(existing_run.get("model") or "hermes-agent")
        else:
            model = raw_model
        if not text:
            text = "（Hermes 执行完成，未返回正文内容）" if ok else "（Hermes 执行失败）"

        self.store.add_message(
            session_id=req.session_id,
            task_id=req.task_id,
            run_id=ctx.run_id,
            role="assistant",
            content=text,
            reasoning=reasoning,
            tenant_id=ctx.tenant_id,
        )
        self.store.update_run(
            ctx.run_id,
            {
                "status": "succeeded" if ok else "failed",
                "model": model,
                "ended_at": utcnow(),
                **({} if ok else {"error": f"hermes status={status}"}),
            },
        )
        artifact = self._save_artifact(req, ctx, hermes_rid, model, text, tool_log)
        elapsed_ms = int((time.time() - t0) * 1000)
        raw_u = detail.get("usage") if isinstance(detail.get("usage"), dict) else None
        if not raw_u or not (raw_u.get("prompt_tokens") or raw_u.get("total_tokens")):
            proxy_u = pop_proxy_llm_usage_since(t0, model)
            if proxy_u:
                raw_u = proxy_u
        usage_info = normalize_usage(
            raw_u,
            prompt_text=req.prompt + "\n" + "\n".join(m.get("content", "") for m in req.history[-8:]),
            completion_text=text + "\n" + reasoning,
            model=model,
        )
        try:
            if self.billing_settle:
                billed = self.billing_settle(
                    tenant_id=ctx.tenant_id,
                    username=ctx.subject,
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    runner=self.name,
                    model=model,
                    model_key=req.model_key,
                    prompt_tokens=usage_info["prompt_tokens"],
                    completion_tokens=usage_info["completion_tokens"],
                    total_tokens=usage_info["total_tokens"],
                    cost_cny=usage_info["cost_cny"],
                    latency_ms=elapsed_ms,
                    status="succeeded" if ok else "failed",
                    source_scene="task" if req.kind == "task" else "workbench_chat",
                )
                usage_info["credits_charged"] = billed.get("credits_charged", 0.0)
                usage_info["balance_after"] = billed.get("balance_after")
                usage_info["billing_exempt"] = billed.get("exempt", False)
            else:
                self.store.record_token_usage(
                    tenant_id=ctx.tenant_id,
                    username=ctx.subject,
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    runner=self.name,
                    model=model,
                    prompt_tokens=usage_info["prompt_tokens"],
                    completion_tokens=usage_info["completion_tokens"],
                    total_tokens=usage_info["total_tokens"],
                    cost_cny=usage_info["cost_cny"],
                    latency_ms=elapsed_ms,
                    status="succeeded" if ok else "failed",
                )
        except Exception:
            pass
        yield self.receipts.emit(
            run_id=ctx.run_id,
            session_id=req.session_id,
            task_id=req.task_id,
            event_type="receipt",
            tenant_id=ctx.tenant_id,
            payload={
                "status": "succeeded" if ok else "failed",
                "artifacts": [artifact] if artifact else [],
                "ms": elapsed_ms,
                "model": model,
                "runner": self.name,
                "hermes_run_id": hermes_rid,
                "usage": usage_info,
            },
        )

    def _save_artifact(self, req: RunRequest, ctx: RunContext, hermes_rid: str, model: str, text: str, tool_log: list[dict[str, Any]]) -> dict[str, Any] | None:
        # 仅正式任务执行归档 runs/R-xxx.md 报告，避免普通对话产生冗余机器编码文件
        if not self.files or (req.kind != "task" and not req.task_id):
            return None
        rel_path = f"runs/{ctx.run_id}.md"
        lines = [
            f"# {req.prompt[:60]}",
            "",
            f"- Run ID: `{ctx.run_id}`",
            f"- Hermes Run ID: `{hermes_rid}`",
            f"- 引擎: `hermes`",
            f"- 模型: `{model}`",
            "",
            "## 执行结果",
            "",
            text,
            "",
        ]
        if tool_log:
            lines.append("## 工具轨迹")
            lines.append("")
            for i, item in enumerate(tool_log, 1):
                lines.append(f"{i}. `{item['tool']}` ({item['phase']}) - {'成功' if item['ok'] else '失败'}")
            lines.append("")
        data = "\n".join(lines).encode("utf-8")
        try:
            meta = self.files.write_bytes(rel_path, data)
            return self.store.add_artifact(
                run_id=ctx.run_id,
                session_id=req.session_id,
                task_id=req.task_id,
                name=meta["name"],
                path=meta["path"],
                mime="text/markdown",
                size=meta["size"],
                tenant_id=ctx.tenant_id,
            )
        except Exception:
            return None

    @staticmethod
    def _extract_text(output: Any) -> str:
        if isinstance(output, str):
            return output.strip()
        if isinstance(output, dict):
            for k in ("text", "content", "output", "final"):
                if output.get(k):
                    return HermesRunner._extract_text(output[k])
        if isinstance(output, list):
            parts = []
            for item in output:
                if isinstance(item, str):
                    parts.append(item)
                elif isinstance(item, dict):
                    val = item.get("text") or item.get("content")
                    if val:
                        parts.append(HermesRunner._extract_text(val))
            return "".join(parts).strip()
        return ""

    def health(self) -> dict[str, Any]:
        t0 = time.time()
        try:
            with httpx.Client(trust_env=False, timeout=3.5) as client:
                r = client.get(f"{self.endpoint}/health", headers=self._headers())
            ok = r.status_code < 400
            return {
                "name": self.name,
                "ok": ok,
                "detail": f"HTTP {r.status_code} ({self.endpoint})",
                "ms": round((time.time() - t0) * 1000, 1),
            }
        except Exception as exc:
            return {
                "name": self.name,
                "ok": False,
                "detail": f"未连通 {self.endpoint}: {type(exc).__name__}",
                "ms": 0.0,
            }
