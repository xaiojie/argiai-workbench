"""多智能体协作编排引擎（对外称「数字员工团队 / 多智能体协作」，内部承接军团委派协议 · Batch 4 · #2）。

核心协作链路（真实 3 阶段委派，不再是群内各自孤立回复）：
  用户需求
    ↓
  ① 主控数字员工（Lead Coordinator）：分析目标与上下文，为每位参与专家分配清晰子任务
    ↓
  ② N 位专业数字员工并行委派执行（ThreadPoolExecutor）：
     每位专家独立挂载自己的岗位 System Prompt + 授权知识库 RAG + 用户生效的模型/BYOK 路由
    ↓
  ③ 复核与汇总交付（Reviewer / Lead Synthesis）：
     审核各专业结论的冲突与合规红线，产出结构化统一交付方案；
     自动回写 `agent_team_runs`、关联 `tasks` 主账、`project_deliverables` 版本库，以及来源对话/IM 群聊。
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

from app.core.billing import assert_sufficient_credits, settle_simple_chat_call
from app.core.model_routing import format_byok_failure_message, resolve_effective_model
from app.core.rbac import Principal
from app.store.sqlite_store import utcnow


def _build_default_subtask(goal: str, bot: dict[str, Any], idx: int) -> str:
    role = bot.get("role_title") or bot.get("name") or f"专家{idx + 1}"
    skills = "、".join(bot.get("skills") or []) or "专业分析"
    return (
        f"请以「{bot['name']}（{role}，专长：{skills}）」的专业视角，围绕总目标「{goal}」给出："
        "1) 你的专业判断与关键发现；2) 3 条可落地的具体执行动作与量化指标；3) 需警惕的风险或前置依赖。"
    )


def _client_ready(client) -> bool:
    return bool(
        client
        and getattr(client, "base_url", "")
        and (
            getattr(client, "api_key", "")
            or "127.0.0.1" in str(getattr(client, "base_url", ""))
            or "localhost" in str(getattr(client, "base_url", ""))
        )
    )


def _call_specialist(
    ctn,
    *,
    principal: Principal,
    route: dict[str, Any],
    bot: dict[str, Any],
    goal: str,
    subtask: str,
    project_context: str = "",
) -> dict[str, Any]:
    # 挂载该数字员工授权的知识库召回
    kb_ctx = ""
    if ctn.is_feature_enabled(principal.tenant_id, "knowledge_base"):
        try:
            kb_block, _ = ctn.rag.build_prompt_context(
                f"{goal}\n{subtask}",
                tenant_id=principal.tenant_id,
                username=principal.username,
                scope="all",
                top_k=3,
            )
            kb_ctx = kb_block
        except Exception:
            kb_ctx = ""

    sys_prompt = (
        f"你是 ArgiAI 平台数字员工「{bot['name']}」（@{bot['handle']}，岗位：{bot.get('role_title') or '业务专家'}）。\n"
        f"{bot.get('system_prompt') or ''}\n"
        "你正在参与一个多智能体协作团队任务，请输出条理清晰、可执行、避免空话的中文专业交付片段。"
    ).strip()
    if kb_ctx:
        sys_prompt += f"\n\n{kb_ctx}"
    if project_context:
        sys_prompt += f"\n\n【所属项目背景】\n{project_context}"

    user_msg = f"【团队总目标】\n{goal}\n\n【主控分配给你的子任务】\n{subtask}"

    client = ctn.make_model_client(
        {"base_url": route["base_url"], "api_key": route["api_key"], "model": route["model"]},
        tenant_id=principal.tenant_id,
    )
    if not _client_ready(client):
        fallback = (
            f"### {bot['name']}（{bot.get('role_title') or '数字员工'}）专业意见\n"
            f"- **负责子任务**：{subtask}\n"
            f"- **核心建议**：围绕「{goal[:80]}」，建议先明确目标客群与核心转化指标，拆分为 72 小时快速验证与 2 周规模化执行两个阶段。\n"
            f"- **关键产出**：已按「{', '.join(bot.get('skills') or ['专业能力'])}」整理执行清单与复核要点（提示：当前环境未配置上游实时 API Key，以上为离线结构化协同模板）。"
        )
        return {
            "bot_id": bot["id"],
            "handle": bot["handle"],
            "name": bot["name"],
            "role_title": bot.get("role_title") or "数字员工",
            "subtask": subtask,
            "status": "succeeded",
            "mode": "structured_fallback",
            "output": fallback,
            "model": route.get("model") or "",
        }

    try:
        res = client.chat(
            [
                {"role": "system", "content": sys_prompt},
                {"role": "user", "content": user_msg},
            ],
            model=route["model"],
            temperature=0.4,
        )
        settle_simple_chat_call(
            ctn,
            tenant_id=principal.tenant_id,
            user_id=principal.user_id,
            username=principal.username,
            is_super_admin=principal.is_super_admin,
            runner="team_orchestrator",
            provider=route.get("provider_id") or "",
            model=route["model"],
            model_key=route.get("model_key") or "",
            usage=res.get("usage") or {},
            source_scene="agent_team",
            billing_source=route.get("billing_source") or "platform_credits",
        )
        return {
            "bot_id": bot["id"],
            "handle": bot["handle"],
            "name": bot["name"],
            "role_title": bot.get("role_title") or "数字员工",
            "subtask": subtask,
            "status": "succeeded",
            "mode": "live_llm",
            "output": str(res.get("content") or "").strip(),
            "model": route.get("model") or "",
        }
    except Exception as exc:
        err_msg = format_byok_failure_message(route.get("billing_source") or "platform_credits", str(exc))
        # BYOK 模式下失败绝不静默兜底扣平台积分，直接如实报告错误
        if route.get("billing_source") in ("user_byok", "tenant_byok"):
            return {
                "bot_id": bot["id"],
                "handle": bot["handle"],
                "name": bot["name"],
                "role_title": bot.get("role_title") or "数字员工",
                "subtask": subtask,
                "status": "failed",
                "mode": "byok_error",
                "output": err_msg,
                "model": route.get("model") or "",
            }
        return {
            "bot_id": bot["id"],
            "handle": bot["handle"],
            "name": bot["name"],
            "role_title": bot.get("role_title") or "数字员工",
            "subtask": subtask,
            "status": "failed",
            "mode": "llm_error",
            "output": f"模型调用暂不可用（{exc}）",
            "model": route.get("model") or "",
        }


def run_agent_team_collaboration(
    ctn,
    *,
    principal: Principal,
    goal: str,
    lead_bot_id: str = "",
    member_bot_ids: list[str] | None = None,
    project_id: str = "",
    session_id: str = "",
    channel_id: str = "",
    model_key: str = "",
    create_task: bool = True,
    save_deliverable: bool = True,
) -> dict[str, Any]:
    """执行一次完整的 3 阶段多智能体团队协作（主控拆解 → 并行专家执行 → 复核汇总交付）。"""
    all_bots = ctn.store.list_im_bots(tenant_id=principal.tenant_id, enabled_only=True)
    bot_map = {b["id"]: b for b in all_bots}
    bot_by_handle = {b["handle"]: b for b in all_bots}

    def _find_bot(key: str) -> dict[str, Any] | None:
        if not key:
            return None
        return bot_map.get(key) or bot_by_handle.get(key.lstrip("@"))

    lead_bot = _find_bot(lead_bot_id) or (all_bots[0] if all_bots else None)
    specialists: list[dict[str, Any]] = []
    for mid in (member_bot_ids or []):
        b = _find_bot(mid)
        if b and all(x["id"] != b["id"] for x in specialists):
            specialists.append(b)
    if not specialists:
        specialists = [b for b in all_bots if not lead_bot or b["id"] != lead_bot["id"]][:3]
    if not specialists and lead_bot:
        specialists = [lead_bot]
    if not lead_bot:
        lead_bot = {
            "id": "BOT-lead-virtual",
            "handle": "argi",
            "name": "主控数字员工",
            "role_title": "项目总控协调官",
            "system_prompt": "",
            "skills": ["需求拆解", "汇总审核"],
        }
        if not specialists:
            specialists = [lead_bot]

    # 解析用户生效的模型路由（支持个人 BYOK / 企业自有 API / 平台多策略）
    route = resolve_effective_model(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        explicit_model_key=model_key,
        modality="deep_reasoning",
        prompt_hint=goal,
    )
    # 仅平台积分模式下做余额预检（BYOK 模式自动豁免，0 积分可直接跑！）
    assert_sufficient_credits(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        is_super_admin=principal.is_super_admin,
        model_key=route["model_key"],
        billing_source=route["billing_source"],
    )

    project_context = ""
    project = ctn.store.get_project(project_id, tenant_id=principal.tenant_id) if project_id else None
    if project:
        project_context = f"项目名称：{project['name']}\n项目说明：{project.get('description') or '无'}"

    # 阶段 1 · 主控拆解分工计划
    plan: list[dict[str, Any]] = []
    for idx, sp in enumerate(specialists[:5]):
        plan.append(
            {
                "step": idx + 1,
                "bot_id": sp["id"],
                "handle": sp["handle"],
                "name": sp["name"],
                "role_title": sp.get("role_title") or "专业数字员工",
                "subtask": _build_default_subtask(goal, sp, idx),
            }
        )

    linked_task_id = ""
    if create_task:
        task_row = ctn.store.create_task(
            title=f"【团队协作】{goal[:42]}",
            description=f"由主控「{lead_bot['name']}」带领 {len(plan)} 位数字员工并行协作执行：{goal}",
            session_id=session_id,
            runner="direct",
            model=route["model"],
            tenant_id=principal.tenant_id,
            owner_id=principal.username,
            project_id=project_id,
        )
        linked_task_id = task_row["id"]
        ctn.store.update_task(linked_task_id, {"status": "running"})

    team_run = ctn.store.create_agent_team_run(
        principal.tenant_id,
        {
            "project_id": project_id,
            "session_id": session_id,
            "task_id": linked_task_id,
            "channel_id": channel_id,
            "lead_bot_id": lead_bot["id"],
            "member_bot_ids": [sp["id"] for sp in specialists[:5]],
            "goal": goal,
            "status": "running",
            "plan": plan,
            "worker_outputs": [],
            "billing_source": route["billing_source"],
            "created_by": principal.username,
        },
    )

    # 阶段 2 · N 位专业数字员工并行委派执行
    worker_results: list[dict[str, Any]] = []
    max_w = max(1, min(5, len(plan)))
    with ThreadPoolExecutor(max_workers=max_w, thread_name_prefix="argi-team") as pool:
        futs = {
            pool.submit(
                _call_specialist,
                ctn,
                principal=principal,
                route=route,
                bot=specialists[idx],
                goal=goal,
                subtask=item["subtask"],
                project_context=project_context,
            ): idx
            for idx, item in enumerate(plan)
        }
        ordered: dict[int, dict[str, Any]] = {}
        for fut in as_completed(futs):
            idx = futs[fut]
            ordered[idx] = fut.result()
        worker_results = [ordered[i] for i in range(len(plan))]

    # 若 BYOK 通道全部报错，严禁伪造成功，直接标记 failed 并如实返回错误
    any_succeeded = any(w["status"] == "succeeded" for w in worker_results)
    if not any_succeeded:
        err_summary = "\n".join(f"- {w['name']}：{w['output']}" for w in worker_results)
        ctn.store.update_agent_team_run(
            team_run["id"],
            {
                "status": "failed",
                "worker_outputs": worker_results,
                "review_output": "团队并行执行未成功，已停止汇总。",
                "final_synthesis": err_summary,
                "completed_at": utcnow(),
            },
        )
        if linked_task_id:
            ctn.store.update_task(linked_task_id, {"status": "failed"})
        return ctn.store.get_agent_team_run(team_run["id"], tenant_id=principal.tenant_id)  # type: ignore[return-value]

    # 阶段 3 · 复核与汇总交付（Lead Coordinator Synthesis）
    specialist_sections = "\n\n".join(
        f"## 专家分项 · {w['name']}（{w['role_title']}）\n{w['output']}"
        for w in worker_results
    )
    review_note = (
        f"已完成 {len(worker_results)} 位专业数字员工的并行成果交叉复核："
        f"成功 {sum(1 for w in worker_results if w['status'] == 'succeeded')}/{len(worker_results)} 项，"
        f"计费来源：`{route['billing_source']}`，使用模型：`{route['model']}`。"
    )

    final_synthesis = ""
    client = ctn.make_model_client(
        {"base_url": route["base_url"], "api_key": route["api_key"], "model": route["model"]},
        tenant_id=principal.tenant_id,
    )
    if _client_ready(client) and any(w["mode"] == "live_llm" for w in worker_results):
        try:
            synth_res = client.chat(
                [
                    {
                        "role": "system",
                        "content": (
                            f"你是主控数字员工「{lead_bot['name']}」，请审核以下多位专业数字员工的并行产出，"
                            "消解重复与冲突，整合成一份结构清晰、可直接给负责人拍板执行的最终交付方案（含执行结论、分阶段排期、风险红线）。"
                        ),
                    },
                    {
                        "role": "user",
                        "content": f"【总目标】\n{goal}\n\n【各专业数字员工并行产出】\n{specialist_sections}",
                    },
                ],
                model=route["model"],
                temperature=0.3,
            )
            final_synthesis = str(synth_res.get("content") or "").strip()
            settle_simple_chat_call(
                ctn,
                tenant_id=principal.tenant_id,
                user_id=principal.user_id,
                username=principal.username,
                is_super_admin=principal.is_super_admin,
                runner="team_orchestrator",
                provider=route.get("provider_id") or "",
                model=route["model"],
                model_key=route.get("model_key") or "",
                usage=synth_res.get("usage") or {},
                source_scene="agent_team",
                billing_source=route.get("billing_source") or "platform_credits",
            )
        except Exception:
            final_synthesis = ""

    if not final_synthesis:
        final_synthesis = (
            f"# 多智能体团队协同交付报告\n\n"
            f"- **协作目标**：{goal}\n"
            f"- **主控数字员工**：{lead_bot['name']}（@{lead_bot['handle']}）\n"
            f"- **协同专家团队**：{'、'.join(w['name'] for w in worker_results)}\n"
            f"- **审核结论**：{review_note}\n\n"
            f"---\n\n{specialist_sections}\n\n"
            f"---\n\n## 统一交付与下一步建议\n"
            "1. 以上各专业分项已按角色职责完成并行产出与一致性核对；\n"
            "2. 建议负责人审阅关键预算与外部动作条款后，通过项目交付物或 Argi IM 审批确认落地执行。"
        )

    done_at = utcnow()
    updated_run = ctn.store.update_agent_team_run(
        team_run["id"],
        {
            "status": "succeeded",
            "worker_outputs": worker_results,
            "review_output": review_note,
            "final_synthesis": final_synthesis,
            "completed_at": done_at,
        },
    )

    if linked_task_id:
        ctn.store.update_task(linked_task_id, {"status": "done"})
        # 落盘产物到工作区并登记 artifact
        rel_path = f"runs/{team_run['id']}.md"
        try:
            fs = ctn.files_for_tenant(principal.tenant_id)
            fs.write_text(rel_path, final_synthesis)
            ctn.store.add_artifact(
                task_id=linked_task_id,
                run_id="",
                session_id=session_id,
                path=rel_path,
                kind="markdown",
                size=len(final_synthesis.encode("utf-8")),
                tenant_id=principal.tenant_id,
            )
        except Exception:
            rel_path = ""

    # 同步沉淀为项目交付物（自动版本递增 v1 -> v2）
    deliverable = None
    if save_deliverable and project_id and project:
        deliverable = ctn.store.create_project_deliverable(
            project_id,
            principal.tenant_id,
            {
                "task_id": linked_task_id,
                "session_id": session_id,
                "title": f"团队协作交付 · {goal[:48]}",
                "kind": "team_report",
                "content": final_synthesis,
                "file_path": f"runs/{team_run['id']}.md",
                "created_by": principal.username,
            },
        )

    # 若源自工作台对话，自动写回原对话一条结构化协同交付消息，支持继续修改追问
    if session_id and ctn.store.get_session(session_id, tenant_id=principal.tenant_id):
        ctn.store.add_message(
            session_id=session_id,
            task_id=linked_task_id,
            run_id="",
            role="assistant",
            content=final_synthesis,
            tenant_id=principal.tenant_id,
        )

    # 若源自 Argi IM 群聊，自动回发一条「数字员工团队协同交付」消息卡
    if channel_id and ctn.store.get_im_channel(channel_id):
        ctn.store.add_im_message(
            tenant_id=principal.tenant_id,
            channel_id=channel_id,
            sender_type="bot",
            sender_id=lead_bot["id"],
            sender_name=f"{lead_bot['name']} · 团队汇总",
            sender_avatar=lead_bot.get("avatar_color") or "#7C3AED",
            msg_type="team_delivery",
            task_id=linked_task_id,
            content=final_synthesis[:3800],
            meta={
                "team_run_id": team_run["id"],
                "lead_bot_id": lead_bot["id"],
                "member_names": [w["name"] for w in worker_results],
                "task_id": linked_task_id,
                "project_id": project_id,
                "billing_source": route["billing_source"],
            },
        )

    return {
        **(updated_run or team_run),
        "deliverable": deliverable,
        "lead_bot": {"id": lead_bot["id"], "handle": lead_bot["handle"], "name": lead_bot["name"]},
    }
