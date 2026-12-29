"""项目实时上下文聚合引擎：让助理对话与异步任务实时感知所属项目的目标、任务、审批、交付物版本与专属知识库。"""
from __future__ import annotations

from typing import Any

from app.core.rag import html_to_readable_text


def build_project_context(
    ctn: Any,
    *,
    project_id: str,
    tenant_id: str,
    username: str,
    query: str = "",
    max_chars: int = 4800,
) -> tuple[str, dict[str, Any]]:
    pid = (project_id or "").strip()
    if not pid:
        return "", {}
    project = ctn.store.get_project(pid, tenant_id=tenant_id)
    if not project:
        return "", {}

    tasks = ctn.store.list_tasks(tenant_id=tenant_id, project_id=pid, limit=20)
    deliverables = ctn.store.list_project_deliverables(pid, tenant_id, limit=8)
    sessions = ctn.store.list_sessions(tenant_id=tenant_id, project_id=pid, limit=10)
    team_runs = ctn.store.list_agent_team_runs(tenant_id, project_id=pid, limit=5)

    task_ids = {t["id"] for t in tasks}
    sess_ids = {s["id"] for s in sessions}
    pending_approvals = [
        a
        for a in ctn.store.list_confirmations(tenant_id=tenant_id, status="PENDING", limit=50)
        if a.get("task_id") in task_ids or a.get("session_id") in sess_ids
    ]

    all_bots = ctn.store.list_im_bots(tenant_id=tenant_id, enabled_only=True)
    bound_bot_ids = set(project.get("bot_ids") or [])
    assigned_bots = [b for b in all_bots if b["id"] in bound_bot_ids] if bound_bot_ids else all_bots[:4]

    kb_space_id = str(project.get("kb_space_id") or "").strip()
    kb_space = None
    kb_docs: list[dict[str, Any]] = []
    if kb_space_id:
        try:
            kb_space = ctn.store.get_kb_space(kb_space_id)
            if kb_space:
                kb_docs = ctn.store.list_kb_documents(space_id=kb_space_id, limit=8)
        except Exception:
            kb_space = None
            kb_docs = []

    status_label = {
        "todo": "待开始",
        "queued": "排队中",
        "running": "执行中",
        "waiting_approval": "待审批",
        "done": "已完成",
        "succeeded": "已完成",
        "failed": "失败",
        "cancelled": "已取消",
    }

    lines: list[str] = [
        f"【当前所属项目实时上下文 · {project['name']}】",
        "你正在该项目工作流内协助用户。以下任务进度、审批状态、历史交付物版本与专属资料均为系统数据库最新实时状态；请直接基于这些事实回答进展、拆解下一步或迭代既有交付物（不要要求用户重复粘贴已归档的交付物内容）。",
        f"- 项目编号：{project['id']} | 状态：{project.get('status') or 'active'}",
    ]
    if project.get("description"):
        lines.append(f"- 项目目标与背景：{str(project['description']).strip()[:500]}")
    if assigned_bots:
        bot_str = "、".join(f"{b['name']}（{b.get('role_title') or b.get('handle') or '数字员工'}）" for b in assigned_bots[:6])
        lines.append(f"- 项目数字员工团队：{bot_str}")

    if tasks:
        done_cnt = sum(1 for t in tasks if t.get("status") in ("done", "succeeded"))
        lines.append(f"\n### 项目任务清单（共 {len(tasks)} 项，已完成 {done_cnt} 项）")
        for t in tasks[:10]:
            st = status_label.get(str(t.get("status") or ""), str(t.get("status") or ""))
            desc = str(t.get("description") or "").replace("\n", " ").strip()[:120]
            lines.append(f"- [{st}] {t['title']}（{t['id']}）" + (f"：{desc}" if desc else ""))
    else:
        lines.append("\n### 项目任务清单\n- 暂无已创建的正式任务（如需落地执行，可建议用户将关键步骤一键「转为任务」）。")

    if pending_approvals:
        lines.append(f"\n### 待人工确认事项（{len(pending_approvals)} 项）")
        for ap in pending_approvals[:5]:
            lines.append(f"- {ap.get('title') or ap.get('tool_name') or ap['id']}（状态：待确认）")

    if deliverables:
        lines.append(f"\n### 已归档交付物与历史版本（共 {len(deliverables)} 份，展示最新 3 份摘要）")
        for d in deliverables[:3]:
            excerpt = html_to_readable_text(str(d.get("content") or ""), max_len=650)
            lines.append(
                f"- **《{d['title']}》v{d.get('version', 1)}**（{d.get('created_by') or '系统'} · {d.get('created_at') or ''}）\n"
                f"  摘要内容：{excerpt}"
            )

    if kb_space:
        lines.append(f"\n### 项目专属知识库：{kb_space.get('name')}（共 {len(kb_docs)} 篇文档）")
        for doc in kb_docs[:4]:
            snippet = html_to_readable_text(str(doc.get("content") or doc.get("summary") or ""), max_len=450)
            lines.append(f"- 《{doc.get('title') or '未命名资料'}》：{snippet}")

    if team_runs:
        lines.append(f"\n### 近期多智能体团队协作结论（最近 {min(2, len(team_runs))} 次）")
        for tr in team_runs[:2]:
            summary_txt = str(tr.get("review_output") or tr.get("final_output") or "").replace("\n", " ").strip()[:240]
            lines.append(f"- 目标：{tr.get('goal') or ''} | 结论：{summary_txt}")

    block = "\n".join(lines)
    if len(block) > max_chars:
        block = block[: max_chars - 24] + "\n…（其余项目记录已省略）"

    meta = {
        "project_id": project["id"],
        "project_name": project["name"],
        "tasks_count": len(tasks),
        "done_tasks_count": sum(1 for t in tasks if t.get("status") in ("done", "succeeded")),
        "deliverables_count": len(deliverables),
        "pending_approvals_count": len(pending_approvals),
        "kb_space_id": kb_space_id,
        "kb_space_name": kb_space.get("name") if kb_space else "",
        "kb_docs_count": len(kb_docs),
        "sessions_count": len(sessions),
        "summary": (
            f"已自动装载项目「{project['name']}」上下文："
            f"{len(tasks)} 项任务、{len(deliverables)} 份交付物"
            + (f"、专属知识库《{kb_space['name']}》({len(kb_docs)} 篇)" if kb_space else "")
        ),
    }
    return block, meta
