"""直连 OpenAI 兼容中转站多步执行器（无 Hermes 容器时的真实备选引擎）。

完整实现：
- 真 SSE 流式思考过程（reasoning）与回复内容（delta）
- 内置工作区工具（list_dir / read_text_file / search_files / write_file / delete_file）+ 已连接 MCP 工具
- ThinPolicy 权限校验 + 真实高危确认门挂起审批（批准放行 / 拒绝中止并留痕）
- 自动产出物落盘与四段审计回执
"""
from __future__ import annotations

import json
import time
from typing import Any

from app.core.file_parser import build_multimodal_user_content, extract_file_for_ai, format_files_prompt_block
from app.core.pricing import normalize_usage
from app.core.redact import collect_runtime_secrets, redact_secrets
from app.core.runtime import RunContext, RunRequest
from app.store.sqlite_store import utcnow

BUILTIN_TOOL_SCHEMAS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "list_dir",
            "description": "列出工作区指定目录下的文件和子目录（只读）。",
            "parameters": {
                "type": "object",
                "properties": {"path": {"type": "string", "description": "相对工作区的路径，留空表示根目录"}},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_text_file",
            "description": "读取工作区中的文本文件内容（只读）。",
            "parameters": {
                "type": "object",
                "required": ["path"],
                "properties": {"path": {"type": "string", "description": "文件相对路径"}},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_files",
            "description": "按关键词搜索工作区文件名和文本内容（只读）。",
            "parameters": {
                "type": "object",
                "required": ["q"],
                "properties": {"q": {"type": "string", "description": "搜索关键词"}},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "write_file",
            "description": "在工作区新建或更新文本文件。覆写已有文件将触发人工安全确认门。",
            "parameters": {
                "type": "object",
                "required": ["path", "content"],
                "properties": {
                    "path": {"type": "string", "description": "目标文件相对路径"},
                    "content": {"type": "string", "description": "完整文本内容"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_file",
            "description": "删除工作区中的指定文件或目录（高危操作，必须经过人工确认门审批）。",
            "parameters": {
                "type": "object",
                "required": ["path"],
                "properties": {"path": {"type": "string", "description": "要删除的相对路径"}},
            },
        },
    },
]


class DirectAgentRunner:
    name = "direct"

    def __init__(
        self,
        *,
        model_client,
        store,
        receipts,
        files,
        memory,
        skills,
        mcp,
        policy,
        max_steps: int = 8,
        billing_settle=None,
    ):
        self.model = model_client
        self.store = store
        self.receipts = receipts
        self.files = files
        self.memory = memory
        self.skills = skills
        self.mcp = mcp
        self.policy = policy
        self.max_steps = max(2, int(max_steps))
        self.billing_settle = billing_settle

    def _parse_refs(self, req: RunRequest) -> list[Any]:
        if not req.file_refs or not self.files:
            return []
        return [extract_file_for_ai(self.files, rel, max_chars=10000, include_image_data=True) for rel in req.file_refs[:6]]

    def _build_system_prompt(self, req: RunRequest, parsed_refs: list[Any] | None = None) -> str:
        parts = [
            req.system.strip()
            or "你是 ArgiAI 工作台助理。请基于工作区真实文件与工具结果作答，不编造不存在的数据。需要读写文件或调用外部工具时直接使用函数工具。"
        ]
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
        refs = parsed_refs if parsed_refs is not None else self._parse_refs(req)
        if refs:
            parts.append(format_files_prompt_block(refs, header="【本轮上传/引用的工作区文件】"))
        return "\n\n".join(parts)

    def _available_tools(self) -> list[dict[str, Any]]:
        tools = list(BUILTIN_TOOL_SCHEMAS)
        if self.mcp:
            for mt in self.mcp.list_tools():
                tools.append({
                    "type": "function",
                    "function": {
                        "name": mt["name"],
                        "description": mt["description"],
                        "parameters": mt["schema"] or {"type": "object", "properties": {}},
                    },
                })
        return tools

    def _execute_tool(self, tool_name: str, args: dict[str, Any], ctx: RunContext) -> tuple[bool, Any, str | None]:
        # 1. 权限矩阵校验
        authz = self.policy.authorize(ctx.subject, "tool.invoke", tool_name)
        if not authz.allowed:
            return False, None, f"权限被拒绝：{authz.reason}"

        # 2. 安全确认门风险判定（遵循当前对话审批模式：high_risk | always | auto）
        file_exists = False
        if tool_name == "write_file" and args.get("path"):
            file_exists = self.files.exists(str(args["path"]))
        risk = self.policy.assess_tool_risk(tool_name, args, file_exists=file_exists)
        # 外部 MCP 写回工具即使未被静态规则命中，也始终按高危操作进入人工确认门
        if tool_name.startswith("mcp_") and self.mcp and hasattr(self.mcp, "is_write_safe_tool") and self.mcp.is_write_safe_tool(tool_name):
            risk = type(risk)(
                requires_approval=True,
                risk_level="high",
                action=f"mcp.write.{tool_name}",
                title=f"外部 MCP 写回审批：{tool_name}",
                reason="检测到对外部行业 MCP 工具执行数据写回/提交操作，须经人工确认后放行",
            )
        amode = getattr(ctx, "approval_mode", "high_risk") or "high_risk"
        need_approval = False
        if amode == "always":
            need_approval = True
        elif amode == "auto":
            need_approval = False
        else:
            need_approval = risk.requires_approval

        if need_approval:
            if ctx.approvals is None:
                return False, None, "高危操作被拦截：当前未启用审批协调器"
            decision = ctx.approvals.request_and_wait(
                ctx=ctx,
                action=risk.action if risk.requires_approval else f"tool.{tool_name}",
                tool_name=tool_name,
                title=risk.title if risk.requires_approval else f"严格审批模式：确认执行工具 {tool_name}",
                reason=risk.reason if risk.requires_approval else "当前对话已开启「严格逐项审批」模式，每次工具调用需人工放行",
                args=args,
                risk_level=risk.risk_level if risk.requires_approval else "medium",
            )
            if not decision.get("approved"):
                return False, None, f"人工审批拒绝了该高危操作（status={decision.get('status')}）"

        # 3. 真正执行工具
        try:
            if tool_name == "list_dir":
                return True, self.files.list(str(args.get("path") or "")), None
            if tool_name == "read_text_file":
                return True, self.files.read_text(str(args.get("path") or "")), None
            if tool_name == "search_files":
                return True, self.files.search(str(args.get("q") or "")), None
            if tool_name == "write_file":
                rel = str(args.get("path") or "")
                content = str(args.get("content") or "")
                meta = self.files.write_bytes(rel, content.encode("utf-8"))
                return True, meta, None
            if tool_name == "delete_file":
                return True, self.files.delete(str(args.get("path") or "")), None
            if tool_name.startswith("mcp_") and self.mcp:
                return self.mcp.invoke(tool_name, args)
            return False, None, f"未知工具：{tool_name}"
        except Exception as exc:
            return False, None, str(exc)[:300]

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

        decision = self.policy.authorize(ctx.subject, "model.complete", "direct")
        yield self.receipts.emit(
            run_id=ctx.run_id,
            session_id=req.session_id,
            task_id=req.task_id,
            event_type="authz",
            actor="governance",
            payload={
                "subject": ctx.subject,
                "action": "agent.run",
                "resource": "direct",
                "allowed": bool(decision.allowed),
                "reason": decision.reason or "THIN_POLICY_ALLOWED",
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

        if not self.model or not self.model.base_url:
            err_msg = "尚未配置可用的大模型 API Key 或中转站地址，请前往「能力与配置 → 模型与中转站」完成配置并测试连通性。"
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

        parsed_refs = self._parse_refs(req)
        messages: list[dict[str, Any]] = [{"role": "system", "content": self._build_system_prompt(req, parsed_refs)}]
        for h in req.history[-16:]:
            if h.get("role") in ("user", "assistant") and h.get("content"):
                messages.append({"role": h["role"], "content": h["content"]})
        user_content = build_multimodal_user_content(req.prompt, parsed_refs)
        messages.append({"role": "user", "content": user_content})

        tools = self._available_tools()
        all_text: list[str] = []
        all_reasoning: list[str] = []
        tool_log: list[dict[str, Any]] = []
        model_used = self.model.default_model
        raw_usage: dict[str, int] = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
        vision_fallback_used = False

        for step in range(1, self.max_steps + 1):
            if ctx.cancelled():
                break
            step_text: list[str] = []
            step_reasoning: list[str] = []
            pending_calls: list[dict[str, Any]] = []

            def _iter_model_step():
                nonlocal vision_fallback_used
                try:
                    yield from self.model.stream_chat(messages, tools=tools)
                except Exception as exc:
                    # 若当前模型不支持多模态 image_url（常见于纯文本模型返回 HTTP 400），自动降级为纯文本重试并温馨提示切换视觉模型
                    if (
                        not vision_fallback_used
                        and isinstance(messages[-1].get("content"), list)
                        and ("400" in str(exc) or "image" in str(exc).lower() or "vision" in str(exc).lower() or "multimodal" in str(exc).lower())
                    ):
                        vision_fallback_used = True
                        messages[-1] = {
                            "role": "user",
                            "content": f"{req.prompt}\n\n（注：用户附带了图片文件，但当前模型不支持视觉识别，请告知用户切换带「视觉」标签的模型即可看图分析）",
                        }
                        yield from self.model.stream_chat(messages, tools=tools)
                    else:
                        raise

            try:
                for chunk in _iter_model_step():
                    if ctx.cancelled():
                        break
                    ctype = chunk["type"]
                    if ctype == "reasoning":
                        step_reasoning.append(chunk["text"])
                        all_reasoning.append(chunk["text"])
                        yield self.receipts.emit(
                            run_id=ctx.run_id,
                            session_id=req.session_id,
                            task_id=req.task_id,
                            event_type="reasoning",
                            payload={"text": chunk["text"], "step": step},
                        )
                    elif ctype == "content":
                        step_text.append(chunk["text"])
                        all_text.append(chunk["text"])
                        yield self.receipts.emit(
                            run_id=ctx.run_id,
                            session_id=req.session_id,
                            task_id=req.task_id,
                            event_type="delta",
                            payload={"text": chunk["text"], "step": step},
                        )
                    elif ctype == "tool_calls":
                        pending_calls = chunk["tool_calls"]
                    elif ctype == "usage" and isinstance(chunk.get("usage"), dict):
                        u = chunk["usage"]
                        raw_usage["prompt_tokens"] += int(u.get("prompt_tokens") or u.get("input_tokens") or 0)
                        raw_usage["completion_tokens"] += int(u.get("completion_tokens") or u.get("output_tokens") or 0)
                        raw_usage["total_tokens"] += int(u.get("total_tokens") or 0)
            except Exception as exc:
                from app.core.model_routing import format_byok_failure_message

                err_msg = format_byok_failure_message(ctx.billing_source, str(exc)[:220])
                self.store.update_run(ctx.run_id, {"status": "failed", "ended_at": utcnow(), "error": err_msg[:300]})
                self.store.add_message(
                    session_id=req.session_id,
                    task_id=req.task_id,
                    run_id=ctx.run_id,
                    role="assistant",
                    content=f"⚠️ 执行失败：{err_msg}",
                )
                yield self.receipts.emit(
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    event_type="receipt",
                    payload={
                        "status": "failed",
                        "artifacts": [],
                        "ms": int((time.time() - t0) * 1000),
                        "model": model_used,
                        "runner": self.name,
                        "billing_source": ctx.billing_source,
                        "error": err_msg,
                    },
                )
                return

            if ctx.cancelled():
                break

            if not pending_calls:
                break

            assistant_msg: dict[str, Any] = {
                "role": "assistant",
                "content": "".join(step_text) or None,
                "tool_calls": [
                    {
                        "id": tc["id"],
                        "type": "function",
                        "function": {
                            "name": tc["name"],
                            "arguments": json.dumps(tc["arguments"], ensure_ascii=False),
                        },
                    }
                    for tc in pending_calls
                ],
            }
            messages.append(assistant_msg)

            for tc in pending_calls:
                if ctx.cancelled():
                    break
                tname = tc["name"]
                targs = tc["arguments"]
                tool_log.append({"tool": tname, "phase": "started", "ok": True})
                yield self.receipts.emit(
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    event_type="tool",
                    payload={
                        "tool": tname,
                        "phase": "started",
                        "ok": True,
                        "step": len(tool_log),
                        "args": targs,
                    },
                )
                ok, val, err_text = self._execute_tool(tname, targs, ctx)
                secrets = collect_runtime_secrets(self.store)
                preview_raw = redact_secrets(json.dumps(val, ensure_ascii=False) if ok else (err_text or "failed"), secrets)
                tool_log.append({"tool": tname, "phase": "completed", "ok": ok})
                yield self.receipts.emit(
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    event_type="tool",
                    payload={
                        "tool": tname,
                        "phase": "completed",
                        "ok": ok,
                        "step": len(tool_log),
                        "preview": preview_raw[:500],
                    },
                )
                messages.append({
                    "role": "tool",
                    "tool_call_id": tc["id"],
                    "content": preview_raw[:6000],
                })

        if ctx.cancelled():
            self.store.update_run(ctx.run_id, {"status": "stopped", "ended_at": utcnow(), "error": "CANCELLED"})
            yield self.receipts.emit(
                run_id=ctx.run_id,
                session_id=req.session_id,
                task_id=req.task_id,
                event_type="receipt",
                payload={"status": "stopped", "artifacts": [], "ms": int((time.time() - t0) * 1000), "model": model_used, "runner": self.name},
            )
            return

        final_text = "".join(all_text).strip() or "已完成执行。"
        final_reasoning = "".join(all_reasoning).strip()
        self.store.add_message(
            session_id=req.session_id,
            task_id=req.task_id,
            run_id=ctx.run_id,
            role="assistant",
            content=final_text,
            reasoning=final_reasoning,
            tenant_id=ctx.tenant_id,
        )
        self.store.update_run(ctx.run_id, {"status": "succeeded", "model": model_used, "ended_at": utcnow()})

        artifact = self._save_artifact(req, ctx, model_used, final_text, tool_log)
        elapsed_ms = int((time.time() - t0) * 1000)
        usage_info = normalize_usage(
            raw_usage if raw_usage["total_tokens"] or raw_usage["prompt_tokens"] else None,
            prompt_text=req.prompt + "\n" + "\n".join(h.get("content", "") for h in req.history[-8:]),
            completion_text=final_text + "\n" + final_reasoning,
            model=model_used,
        )
        try:
            if self.billing_settle:
                billed = self.billing_settle(
                    tenant_id=ctx.tenant_id,
                    user_id=ctx.user_id,
                    username=ctx.subject,
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    runner=self.name,
                    model=model_used,
                    model_key=req.model_key,
                    prompt_tokens=usage_info["prompt_tokens"],
                    completion_tokens=usage_info["completion_tokens"],
                    total_tokens=usage_info["total_tokens"],
                    cost_cny=usage_info["cost_cny"],
                    latency_ms=elapsed_ms,
                    status="succeeded",
                    source_scene="task" if req.kind == "task" else "workbench_chat",
                    billing_source=ctx.billing_source,
                )
                usage_info["credits_charged"] = billed.get("credits_charged", 0.0)
                usage_info["balance_after"] = billed.get("balance_after")
                usage_info["billing_exempt"] = billed.get("exempt", False)
                usage_info["billing_source"] = ctx.billing_source
            else:
                self.store.record_token_usage(
                    tenant_id=ctx.tenant_id,
                    username=ctx.subject,
                    run_id=ctx.run_id,
                    session_id=req.session_id,
                    task_id=req.task_id,
                    runner=self.name,
                    model=model_used,
                    prompt_tokens=usage_info["prompt_tokens"],
                    completion_tokens=usage_info["completion_tokens"],
                    total_tokens=usage_info["total_tokens"],
                    cost_cny=usage_info["cost_cny"],
                    latency_ms=elapsed_ms,
                    status="succeeded",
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
                "status": "succeeded",
                "artifacts": [artifact] if artifact else [],
                "ms": elapsed_ms,
                "model": model_used,
                "runner": self.name,
                "usage": usage_info,
            },
        )

    def _save_artifact(self, req: RunRequest, ctx: RunContext, model: str, text: str, tool_log: list[dict[str, Any]]) -> dict[str, Any] | None:
        # 仅正式任务执行归档 runs/R-xxx.md 报告，避免普通对话产生冗余机器编码文件
        if not self.files or (req.kind != "task" and not req.task_id):
            return None
        rel_path = f"runs/{ctx.run_id}.md"
        lines = [
            f"# {req.prompt[:60]}",
            "",
            f"- Run ID: `{ctx.run_id}`",
            f"- 引擎: `direct` (OpenAI 兼容直连多步代理)",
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
            for i, t in enumerate(tool_log, 1):
                lines.append(f"{i}. `{t['tool']}` ({t['phase']}) - {'成功' if t['ok'] else '失败'}")
            lines.append("")
        try:
            meta = self.files.write_bytes(rel_path, "\n".join(lines).encode("utf-8"))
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

    def health(self) -> dict[str, Any]:
        configured = bool(self.model and self.model.base_url and (self.model.api_key or "127.0.0.1" in self.model.base_url or "localhost" in self.model.base_url))
        return {
            "name": self.name,
            "ok": configured,
            "detail": f"{self.model.default_model} @ {self.model.base_url}" if configured else "未配置模型中转站 API Key",
            "ms": 0.0,
        }
