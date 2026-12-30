"""独立沙箱「进化实验室」V2 REST 路由（严格锁定超级管理员权限，前台三端零入口）。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse, PlainTextResponse
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.evo_sandbox import EvoSandboxService
from app.core.rbac import Principal
from app.core.security import extract_token
from app.routers.deps import get_client_ip, get_container, get_principal, require_feature
from app.store.evo_lab_ext import (
    create_evo_rule,
    delete_evo_rule,
    delete_evo_run,
    ensure_default_evo_rules,
    get_evo_rule,
    get_evo_run,
    list_evo_runs,
    update_evo_rule,
)

router = APIRouter(prefix="/api/evo-lab", tags=["独立沙箱进化实验室 V2"])


def _require_super_admin(
    principal: Principal = Depends(get_principal),
    _: Principal = Depends(require_feature("evolution_lab")),
) -> Principal:
    if not principal.is_super_admin:
        raise err("AUTH_FORBIDDEN", "独立沙箱研发实验室涉及源码框架与安全隔离，仅平台超级管理员可访问")
    return principal


def _svc(ctn: Container) -> EvoSandboxService:
    svc = getattr(ctn, "_evo_sandbox_svc", None)
    if svc is None:
        svc = EvoSandboxService(ctn)
        setattr(ctn, "_evo_sandbox_svc", svc)
    return svc


class SaveLabConfigBody(BaseModel):
    repo_mode: str | None = None
    git_repo_url: str | None = None
    git_branch: str | None = None
    git_token: str | None = None
    model_source: str | None = None
    external_protocol: str | None = None
    external_base_url: str | None = None
    external_api_key: str | None = None
    external_model: str | None = None
    max_steps: int | None = None
    auto_run_checks: bool | None = None
    default_scope_paths: list[str] | None = None


class ProbeLabModelBody(BaseModel):
    model_source: str | None = None
    external_protocol: str | None = None
    external_base_url: str | None = None
    external_api_key: str | None = None
    external_model: str | None = None


class CreateRuleBody(BaseModel):
    category: str = Field(default="coding", max_length=32)
    title: str = Field(..., min_length=1, max_length=180)
    content: str = Field(..., min_length=1, max_length=20000)
    priority: int = Field(default=80, ge=0, le=999)
    enabled: bool = True


class UpdateRuleBody(BaseModel):
    category: str | None = None
    title: str | None = None
    content: str | None = None
    priority: int | None = None
    enabled: bool | None = None


class StartLabRunBody(BaseModel):
    title: str = Field(..., min_length=1, max_length=180)
    goal: str = Field(..., min_length=1, max_length=12000)
    scope_paths: list[str] | None = None
    model_source: str = ""
    model_name: str = ""


class ReviewLabRunBody(BaseModel):
    decision: str = Field(..., description="approve | discard")


class BuildPreviewBody(BaseModel):
    portal: str = Field(default="workbench", description="workbench | im | community | admin")


class ContinueLabRunBody(BaseModel):
    message: str = Field(..., min_length=1, max_length=12000)
    scope_paths: list[str] | None = None
    model_source: str = ""
    model_name: str = ""


class RollbackLabRunBody(BaseModel):
    commit_sha: str = Field(default="", max_length=64)


def _enrich_run(svc: EvoSandboxService, item: dict) -> dict:
    item = svc.reconcile_if_orphan(item)
    out = dict(item)
    out["preview_info"] = svc.get_run_previews(item)
    out.update(svc.get_run_thread_info(item))
    return out


@router.get("/overview")
def get_evo_lab_overview(
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    svc = _svc(ctn)
    rules = ensure_default_evo_rules(ctn.store, tenant_id="*")
    runs = list_evo_runs(ctn.store, tenant_id="*", limit=30)
    return {
        "config": svc.get_config(mask=True),
        "baseline": svc.baseline_info(),
        "rules_count": len(rules),
        "enabled_rules_count": sum(1 for r in rules if r.get("enabled")),
        "runs_count": len(runs),
        "ready_reviews_count": sum(1 for r in runs if r.get("status") == "ready_for_review"),
        "guardrails": [
            "物理目录与独立 Git 副本隔离，严禁直接修改生产代码或生产数据库",
            "仅支持导出 Unified Git Diff / .patch 补丁供人工审阅后合并上线",
            "自动扫描拦截：前台泄露 /admin、硬编码 API Key、破坏性指令与越界写入",
            "支持外接任意 OpenAI / Anthropic 兼容大模型直连，绝不锁死单一中转站",
        ],
    }


@router.get("/config")
def get_lab_config(
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    return {"config": _svc(ctn).get_config(mask=True)}


@router.put("/config")
def save_lab_config(
    body: SaveLabConfigBody,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    updated = _svc(ctn).save_config(body.model_dump(exclude_none=True))
    ctn.record_audit(
        principal,
        action="evo_lab.config.save",
        target_type="evo_lab",
        target_id="global",
        summary=f"更新沙箱研发实验室配置（模型来源：{updated.get('model_source')}，基线：{updated.get('repo_mode')}）",
        ip=get_client_ip(request),
    )
    return {"config": updated}


@router.post("/config/probe")
def probe_lab_model(
    body: ProbeLabModelBody | None = None,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    res = _svc(ctn).probe_model(body.model_dump(exclude_none=True) if body else None, tenant_id=principal.tenant_id)
    return res


@router.post("/baseline/sync")
def sync_lab_baseline(
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    info = _svc(ctn).sync_baseline()
    ctn.record_audit(
        principal,
        action="evo_lab.baseline.sync",
        target_type="evo_lab",
        target_id="baseline",
        summary=f"同步沙箱源码基线：{info.get('source')} ({info.get('base_commit')})",
        ip=get_client_ip(request),
    )
    return {"baseline": info}


@router.get("/repo/tree")
def get_lab_repo_tree(
    path: str = "",
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    return _svc(ctn).browse_tree(path)


@router.get("/repo/file")
def get_lab_repo_file(
    path: str,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    return _svc(ctn).read_baseline_file(path)


@router.get("/rules")
def list_lab_rules(
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    items = ensure_default_evo_rules(ctn.store, tenant_id="*")
    return {"items": items, "total": len(items)}


@router.post("/rules")
def create_lab_rule(
    body: CreateRuleBody,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    item = create_evo_rule(
        ctn.store,
        tenant_id="*",
        category=body.category,
        title=body.title.strip(),
        content=body.content.strip(),
        priority=body.priority,
        enabled=body.enabled,
        created_by=principal.username,
    )
    ctn.record_audit(
        principal,
        action="evo_lab.rule.create",
        target_type="evo_lab_rule",
        target_id=item["id"],
        summary=f"固化开发规范/记忆：{item['title']}",
        ip=get_client_ip(request),
    )
    return {"item": item}


@router.put("/rules/{rule_id}")
def edit_lab_rule(
    rule_id: str,
    body: UpdateRuleBody,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    updated = update_evo_rule(ctn.store, rule_id, body.model_dump(exclude_none=True))
    if not updated:
        raise err("NOT_FOUND", "规范记忆条目不存在")
    ctn.record_audit(
        principal,
        action="evo_lab.rule.update",
        target_type="evo_lab_rule",
        target_id=rule_id,
        summary=f"更新固化规范：{updated['title']}",
        ip=get_client_ip(request),
    )
    return {"item": _enrich_run(_svc(ctn), updated)}


@router.delete("/rules/{rule_id}")
def remove_lab_rule(
    rule_id: str,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    old = get_evo_rule(ctn.store, rule_id)
    if not old:
        raise err("NOT_FOUND", "规范记忆条目不存在")
    delete_evo_rule(ctn.store, rule_id)
    ctn.record_audit(
        principal,
        action="evo_lab.rule.delete",
        target_type="evo_lab_rule",
        target_id=rule_id,
        summary=f"删除固化规范：{old['title']}",
        ip=get_client_ip(request),
    )
    return {"id": rule_id, "deleted": True}


@router.get("/runs")
def get_lab_runs(
    status: str | None = None,
    limit: int = 30,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    svc = _svc(ctn)
    items = [_enrich_run(svc, x) for x in list_evo_runs(ctn.store, tenant_id="*", status=status, limit=limit)]
    return {"items": items, "total": len(items)}


@router.get("/runs/{run_id}")
def get_lab_run_detail(
    run_id: str,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    item = get_evo_run(ctn.store, run_id)
    if not item:
        raise err("NOT_FOUND", "沙箱演进记录不存在")
    return {"item": _enrich_run(_svc(ctn), item)}


@router.post("/runs")
def start_lab_run(
    body: StartLabRunBody,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    run = _svc(ctn).start_run(
        tenant_id=principal.tenant_id,
        title=body.title,
        goal=body.goal,
        scope_paths=body.scope_paths,
        model_source=body.model_source,
        model_name=body.model_name,
        created_by=principal.username,
        sync=False,
    )
    ctn.record_audit(
        principal,
        action="evo_lab.run.start",
        target_type="evo_lab_run",
        target_id=run["id"],
        summary=f"发起隔离沙箱研发演进：{run['title']}",
        ip=get_client_ip(request),
    )
    return {"item": _enrich_run(_svc(ctn), run)}


@router.post("/runs/{run_id}/continue")
def continue_lab_run(
    run_id: str,
    body: ContinueLabRunBody,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    """在同一沙箱对话中发送下一轮修改指令（复用同一个隔离代码目录与完整多轮上下文，绝不新建重复历史）。"""
    svc = _svc(ctn)
    run = svc.continue_run(
        run_id,
        tenant_id=principal.tenant_id,
        message=body.message,
        scope_paths=body.scope_paths,
        model_source=body.model_source,
        model_name=body.model_name,
        sync=False,
    )
    ctn.record_audit(
        principal,
        action="evo_lab.run.continue",
        target_type="evo_lab_run",
        target_id=run_id,
        summary=f"同沙箱多轮续改（{run['title']}）：{body.message.splitlines()[0][:60]}",
        ip=get_client_ip(request),
    )
    return {"item": _enrich_run(svc, run)}


@router.post("/runs/{run_id}/rollback")
def rollback_lab_run(
    run_id: str,
    request: Request,
    body: RollbackLabRunBody | None = None,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    """回退当前沙箱至上一个检查点（或指定 commit_sha），自动重算累计 Diff 并刷新已编译预览。"""
    svc = _svc(ctn)
    updated = svc.rollback_run(run_id, commit_sha=(body.commit_sha if body else ""))
    ctn.record_audit(
        principal,
        action="evo_lab.run.rollback",
        target_type="evo_lab_run",
        target_id=run_id,
        summary=f"沙箱撤回检查点：{updated['title']}",
        ip=get_client_ip(request),
    )
    return {"item": _enrich_run(svc, updated)}


@router.post("/runs/{run_id}/cancel")
def cancel_lab_run(
    run_id: str,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    """手动中止执行中或卡死的沙箱轮次，立即释放当前会话输入框。"""
    svc = _svc(ctn)
    updated = svc.cancel_run(run_id)
    ctn.record_audit(
        principal,
        action="evo_lab.run.cancel",
        target_type="evo_lab_run",
        target_id=run_id,
        summary=f"手动中止沙箱执行：{updated['title']}",
        ip=get_client_ip(request),
    )
    return {"item": _enrich_run(svc, updated)}


@router.get("/runs/{run_id}/patch")
def download_lab_run_patch(
    run_id: str,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    run = get_evo_run(ctn.store, run_id)
    if not run:
        raise err("NOT_FOUND", "沙箱演进记录不存在")
    diff = str(run.get("diff_text") or "")
    header = (
        f"# ArgiAI Isolated Evolution Sandbox Patch\n"
        f"# Run: {run['id']} | Title: {run['title']}\n"
        f"# Base: {run.get('base_commit') or 'snapshot'} | RedlinePassed: {run.get('redline_passed')}\n"
        f"# Apply manually after code review: git apply argiai-evo-{run['id']}.patch\n\n"
    )
    return PlainTextResponse(
        content=header + (diff or "# (No file diff produced)\n"),
        media_type="text/x-diff; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="argiai-evo-{run_id}.patch"'},
    )


@router.post("/runs/{run_id}/review")
def review_lab_run(
    run_id: str,
    body: ReviewLabRunBody,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    updated = _svc(ctn).review_run(run_id, decision=body.decision, reviewer=principal.username)
    ctn.record_audit(
        principal,
        action=f"evo_lab.run.{body.decision}",
        target_type="evo_lab_run",
        target_id=run_id,
        summary=f"人工审阅沙箱补丁：{updated['title']} → {updated['status']}",
        ip=get_client_ip(request),
    )
    return {"item": _enrich_run(_svc(ctn), updated)}


@router.delete("/runs/{run_id}")
def remove_lab_run(
    run_id: str,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    old = get_evo_run(ctn.store, run_id)
    if not old:
        raise err("NOT_FOUND", "沙箱演进记录不存在")
    _svc(ctn).cleanup_sandbox_dir(old)
    delete_evo_run(ctn.store, run_id)
    ctn.record_audit(
        principal,
        action="evo_lab.run.delete",
        target_type="evo_lab_run",
        target_id=run_id,
        summary=f"删除沙箱演进记录并清理隔离目录：{old['title']}",
        ip=get_client_ip(request),
    )
    return {"id": run_id, "deleted": True}


@router.post("/runs/{run_id}/preview/build")
def build_lab_run_preview(
    run_id: str,
    body: BuildPreviewBody,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    """在隔离沙箱内对指定前端执行真实 vite build，供右侧 iframe 立即预览新界面（零生产影响）。"""
    svc = _svc(ctn)
    res = svc.build_preview(run_id, portal=body.portal)
    run = get_evo_run(ctn.store, run_id)
    ctn.record_audit(
        principal,
        action="evo_lab.preview.build",
        target_type="evo_lab_run",
        target_id=run_id,
        summary=f"构建沙箱实时预览（{body.portal}）：{'成功' if res.get('ok') else '失败'}",
        ip=get_client_ip(request),
    )
    return {"preview": res, "item": _enrich_run(svc, run) if run else None}


def _serve_preview_response(request: Request, file_path, run_id: str):
    resp = FileResponse(
        path=str(file_path),
        headers={"Cache-Control": "no-store, no-cache, must-revalidate"},
    )
    tok = extract_token(request)
    if tok and request.query_params.get("token"):
        resp.set_cookie(
            key="argi_evo_preview",
            value=tok,
            path="/api/evo-lab/runs/",
            httponly=True,
            samesite="lax",
            max_age=3600,
        )
    return resp


@router.get("/runs/{run_id}/preview/{portal}")
def serve_lab_preview_root(
    run_id: str,
    portal: str,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    fp = _svc(ctn).resolve_preview_file(run_id, portal, "")
    return _serve_preview_response(request, fp, run_id)


@router.get("/runs/{run_id}/preview/{portal}/{subpath:path}")
def serve_lab_preview_asset(
    run_id: str,
    portal: str,
    subpath: str,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    fp = _svc(ctn).resolve_preview_file(run_id, portal, subpath)
    return _serve_preview_response(request, fp, run_id)


@router.get("/runs/{run_id}/preview-html")
def serve_lab_standalone_html(
    run_id: str,
    path: str,
    request: Request,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    fp = _svc(ctn).resolve_sandbox_html(run_id, path)
    return _serve_preview_response(request, fp, run_id)


# ==================== 进化实验室 L02/L03 · 引擎与模型同题对照评测台 ====================
class BenchmarkTarget(BaseModel):
    runner: str = "direct"        # hermes | octop | direct
    model_key: str = ""
    label: str = ""


class RunBenchmarkBody(BaseModel):
    prompt: str = Field(..., min_length=2, max_length=6000)
    targets: list[BenchmarkTarget] = Field(default_factory=list)
    file_refs: list[str] = Field(default_factory=list)
    use_memory: bool = True


@router.get("/benchmarks")
def list_lab_benchmarks(
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    saved = ctn.store.get_settings("evo_benchmarks") or {}
    items = saved.get("items") if isinstance(saved.get("items"), list) else []
    return {"items": items[:20], "default_runner": ctn.default_runner(principal.tenant_id)}


@router.post("/benchmark")
def run_lab_benchmark(
    body: RunBenchmarkBody,
    principal: Principal = Depends(_require_super_admin),
    ctn: Container = Depends(get_container),
):
    """同题并行实测多个引擎/模型组合（Hermes vs Octop vs Direct 或多模型 A/B），记录真实耗时、Token、记忆命中与回复效果。"""
    import time as _time
    import uuid as _uuid
    from concurrent.futures import ThreadPoolExecutor

    from app.core.file_parser import extract_file_for_ai, format_files_prompt_block
    from app.core.runtime import RunRequest
    from app.store.sqlite_store import utcnow

    targets = body.targets or [
        BenchmarkTarget(runner="hermes", label="Hermes Agent"),
        BenchmarkTarget(runner="octop", label="Octop Harness"),
        BenchmarkTarget(runner="direct", label="Direct 直连"),
    ]
    targets = targets[:4]

    mem_block = ""
    mem_hits: list[dict] = []
    if body.use_memory and ctn.memory:
        try:
            mem_block, mem_hits = ctn.memory.retrieve_for_prompt(
                body.prompt,
                tenant_id=principal.tenant_id,
                owner_id=principal.username,
                limit=6,
            )
        except Exception:
            mem_block, mem_hits = "", []

    file_block = ""
    if body.file_refs:
        fs = ctn.files_for_tenant(principal.tenant_id)
        parsed = [extract_file_for_ai(fs, rel, max_chars=8000, include_image_data=False) for rel in body.file_refs[:4]]
        file_block = format_files_prompt_block(parsed)

    def _eval_one(t: BenchmarkTarget) -> dict[str, Any]:
        rname = t.runner.strip().lower()
        if rname not in ("hermes", "octop", "direct"):
            rname = "direct"
        label = t.label.strip() or (
            "Hermes Agent" if rname == "hermes" else "Octop Harness" if rname == "octop" else "Direct 直连"
        )
        t0 = _time.time()
        try:
            sess = ctn.store.create_session(
                title=f"[评测] {label}",
                runner=rname,
                tenant_id=principal.tenant_id,
                owner_id=principal.username,
                model_key=t.model_key,
                approval_mode="high_risk",
            )
            run = ctn.runs.start(
                RunRequest(
                    prompt=body.prompt,
                    subject=principal.username,
                    user_id=principal.user_id,
                    tenant_id=principal.tenant_id,
                    session_id=sess["id"],
                    kind="benchmark",
                    runner=rname,
                    model_key=t.model_key,
                    approval_mode="high_risk",
                    subject_is_admin=True,
                    file_refs=body.file_refs,
                    system=file_block,
                    memory_context=mem_block,
                )
            )
            done = ctn.runs.wait(run["id"], timeout=75.0) or {}
            msgs = ctn.store.list_messages(session_id=sess["id"], tenant_id=principal.tenant_id)
            reply_txt = next((m["content"] for m in reversed(msgs) if m.get("role") == "assistant"), "")
            # 清理评测临时会话，不污染工作台左侧会话栏
            ctn.store.update_session(sess["id"], {"deleted_at": utcnow()})
            ms = int((_time.time() - t0) * 1000)
            return {
                "label": label,
                "runner": done.get("runner") or rname,
                "requested_runner": rname,
                "model": done.get("model") or t.model_key or ctn.active_model_name(tenant_id=principal.tenant_id),
                "status": done.get("status") or "timeout",
                "latency_ms": ms,
                "prompt_tokens": int(done.get("prompt_tokens") or 0),
                "completion_tokens": int(done.get("completion_tokens") or 0),
                "total_tokens": int(done.get("total_tokens") or 0),
                "memory_hits": len(mem_hits),
                "reply": reply_txt[:4000],
                "error": done.get("error") or "",
            }
        except Exception as exc:
            return {
                "label": label,
                "runner": rname,
                "requested_runner": rname,
                "model": t.model_key or "",
                "status": "failed",
                "latency_ms": int((_time.time() - t0) * 1000),
                "prompt_tokens": 0,
                "completion_tokens": 0,
                "total_tokens": 0,
                "memory_hits": len(mem_hits),
                "reply": "",
                "error": str(exc)[:240],
            }

    with ThreadPoolExecutor(max_workers=min(4, len(targets))) as ex:
        results = list(ex.map(_eval_one, targets))

    record = {
        "id": f"BM-{_uuid.uuid4().hex[:8]}",
        "created_at": utcnow(),
        "prompt": body.prompt,
        "file_refs": body.file_refs,
        "memory_hits": len(mem_hits),
        "results": results,
    }
    saved = ctn.store.get_settings("evo_benchmarks") or {}
    history = saved.get("items") if isinstance(saved.get("items"), list) else []
    history = [record, *history][:20]
    ctn.store.set_settings_bulk("evo_benchmarks", {"items": history})
    return record
