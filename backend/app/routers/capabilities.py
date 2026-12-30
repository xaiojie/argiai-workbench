"""能力与配置中心路由：模型中转站、标准 Skill、标准 MCP 服务（RBAC + 能力开关 + 审计记录）。"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, require_feature, require_perm

router = APIRouter(prefix="/api", tags=["能力与配置中心"])


class SaveModelConfigBody(BaseModel):
    provider_id: str = "deepseek"
    base_url: str = ""
    model: str = ""
    api_key: str = ""
    default_runner: str | None = None
    sync_hermes: bool = False


class ProbeModelBody(BaseModel):
    base_url: str | None = None
    model: str | None = None
    api_key: str | None = None


class ImportSkillBody(BaseModel):
    name: str | None = None
    url: str | None = None
    content: str | None = None


class ToggleBody(BaseModel):
    enabled: bool
    scope: str = ""


class UpsertMcpBody(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    transport: str = "http"          # http | sse | stdio
    url: str = ""
    command: str = ""
    args: list[str] = Field(default_factory=list)
    headers: dict[str, str] = Field(default_factory=dict)
    env: dict[str, str] = Field(default_factory=dict)
    enabled: bool = True
    description: str = ""
    scope: str = ""                  # platform | tenant（非超管强制 tenant）
    industry_scope: str = "all"      # all | ai-hardware | engineering | custom
    access_mode: str = "read_write_with_approval"  # read_only | read_write_with_approval
    allowed_tools: list[str] = Field(default_factory=list)
    write_tools: list[str] = Field(default_factory=list)


class InvokeMcpToolBody(BaseModel):
    tool_name: str = Field(..., min_length=1, max_length=160)
    arguments: dict[str, Any] = Field(default_factory=dict)
    mode: str = Field(default="auto", pattern="^(auto|read|write)$")
    reason: str = Field(default="", max_length=500)
    scope: str = ""


class McpWriteDecisionBody(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    note: str = Field(default="", max_length=500)


class UserProviderBody(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    provider_type: str = "openai"  # openai | deepseek | anthropic | openrouter | siliconflow | ollama | custom
    base_url: str = Field(..., min_length=4, max_length=512)
    api_key: str = ""
    default_model: str = ""
    models: list[str] = Field(default_factory=list)
    capabilities: list[str] = Field(default_factory=lambda: ["text_chat"])
    is_default: bool = False
    enabled: bool = True


class UpdateUserProviderBody(BaseModel):
    name: str | None = None
    provider_type: str | None = None
    base_url: str | None = None
    api_key: str | None = None
    default_model: str | None = None
    models: list[str] | None = None
    capabilities: list[str] | None = None
    is_default: bool | None = None
    enabled: bool | None = None


class UserModelPrefsBody(BaseModel):
    source_mode: str | None = None  # platform | tenant | personal
    strategy: str | None = None     # auto | cost | quality | speed | manual | custom
    manual_model_key: str | None = None
    allow_platform_fallback: bool | None = None
    multimodal_slots: dict[str, str] | None = None


class ProbeUserProviderBody(BaseModel):
    provider_id: str = ""
    base_url: str = ""
    api_key: str = ""
    model: str = ""
    fetch_models: bool = True


# ---------------- 模型与中转站 ----------------
@router.get("/models/available")
def list_available_models(
    principal: Principal = Depends(require_perm("session.read", "capability.read")),
    ctn: Container = Depends(get_container),
):
    """前台工作台与社区助理抽屉拉取当前已启用的模型列表（含平台模型、个人 BYOK 模型与多策略配置）。"""
    from app.core.model_routing import MULTIMODAL_SLOTS_META, STRATEGY_CATALOG

    cat = ctn.available_models_catalog(tenant_id=principal.tenant_id)
    prefs = ctn.store.get_user_model_preferences(principal.user_id, principal.tenant_id)
    personal_provs = ctn.store.list_user_model_providers(principal.user_id, enabled_only=False, include_secret=False)
    t_cfg = ctn.model_config(tenant_id=principal.tenant_id)
    tenant_byok_available = bool(t_cfg.get("scope") == "tenant" and t_cfg.get("base_url") and t_cfg.get("has_key"))
    cat["user_preferences"] = prefs
    cat["personal_providers"] = personal_provs
    cat["tenant_byok_available"] = tenant_byok_available
    cat["tenant_byok_model"] = t_cfg.get("model") if tenant_byok_available else ""
    cat["strategies"] = STRATEGY_CATALOG
    cat["multimodal_slots_meta"] = MULTIMODAL_SLOTS_META
    return cat


@router.get("/models/my-settings")
def get_my_model_settings(
    principal: Principal = Depends(require_perm("session.read")),
    ctn: Container = Depends(get_container),
):
    """获取当前用户的三层模型配置：来源（平台积分/企业API/个人BYOK）、调度策略、多模态分工与个人通道列表。"""
    from app.core.model_routing import MULTIMODAL_SLOTS_META, STRATEGY_CATALOG

    prefs = ctn.store.get_user_model_preferences(principal.user_id, principal.tenant_id)
    providers = ctn.store.list_user_model_providers(principal.user_id, include_secret=False)
    platform_cat = ctn.available_models_catalog(tenant_id=principal.tenant_id)
    t_cfg = ctn.model_config(tenant_id=principal.tenant_id)
    tenant_byok_available = bool(t_cfg.get("scope") == "tenant" and t_cfg.get("base_url") and t_cfg.get("has_key"))
    return {
        "preferences": prefs,
        "personal_providers": providers,
        "platform_models": platform_cat.get("items") or [],
        "tenant_byok": {
            "available": tenant_byok_available,
            "provider_id": t_cfg.get("provider_id") if tenant_byok_available else "",
            "model": t_cfg.get("model") if tenant_byok_available else "",
            "base_url": t_cfg.get("base_url") if tenant_byok_available else "",
        },
        "strategies": STRATEGY_CATALOG,
        "multimodal_slots_meta": MULTIMODAL_SLOTS_META,
        "presets": ctn.provider_presets(),
    }


@router.put("/models/my-preferences")
def update_my_model_preferences(
    body: UserModelPrefsBody,
    principal: Principal = Depends(require_perm("session.write")),
    ctn: Container = Depends(get_container),
):
    prefs = ctn.store.save_user_model_preferences(
        principal.user_id,
        principal.tenant_id,
        body.model_dump(exclude_none=True),
    )
    return {"preferences": prefs}


@router.post("/models/my-providers")
def create_my_model_provider(
    body: UserProviderBody,
    principal: Principal = Depends(require_perm("session.write")),
    ctn: Container = Depends(get_container),
):
    item = ctn.store.create_user_model_provider(principal.user_id, principal.tenant_id, body.model_dump())
    return {"provider": item}


@router.put("/models/my-providers/{provider_id}")
def update_my_model_provider(
    provider_id: str,
    body: UpdateUserProviderBody,
    principal: Principal = Depends(require_perm("session.write")),
    ctn: Container = Depends(get_container),
):
    item = ctn.store.update_user_model_provider(provider_id, principal.user_id, body.model_dump(exclude_none=True))
    if not item:
        raise err("NOT_FOUND", "个人 API 通道不存在")
    return {"provider": item}


@router.delete("/models/my-providers/{provider_id}")
def delete_my_model_provider(
    provider_id: str,
    principal: Principal = Depends(require_perm("session.write")),
    ctn: Container = Depends(get_container),
):
    if not ctn.store.delete_user_model_provider(provider_id, principal.user_id):
        raise err("NOT_FOUND", "个人 API 通道不存在")
    return {"id": provider_id, "deleted": True}


@router.post("/models/my-providers/probe")
def probe_my_model_provider(
    body: ProbeUserProviderBody,
    principal: Principal = Depends(require_perm("session.write")),
    ctn: Container = Depends(get_container),
):
    base_url = body.base_url.strip().rstrip("/")
    api_key = body.api_key.strip()
    model = body.model.strip()
    if body.provider_id:
        saved = ctn.store.get_user_model_provider(body.provider_id, user_id=principal.user_id, include_secret=True)
        if saved:
            base_url = base_url or saved["base_url"]
            if not api_key or api_key.startswith("••"):
                api_key = saved.get("api_key") or ""
            model = model or saved.get("default_model") or (saved.get("models") or [""])[0]
    if not base_url:
        raise err("CONFIG_INVALID", "请先填写 Base URL")

    discovered_models: list[str] = []
    if body.fetch_models:
        try:
            import httpx
            from app.adapters.openai_client import _pick_proxy

            hdrs = {"Authorization": f"Bearer {api_key}"} if api_key else {}
            with httpx.Client(timeout=10.0, trust_env=False, proxy=_pick_proxy(base_url)) as cli:
                r = cli.get(f"{base_url}/models", headers=hdrs)
                if r.status_code < 400:
                    data = r.json()
                    for m in data.get("data") or []:
                        if isinstance(m, dict) and m.get("id"):
                            discovered_models.append(str(m["id"]))
        except Exception:
            pass

    test_model = model or (discovered_models[0] if discovered_models else "gpt-4o-mini")
    client = ctn.make_model_client({"base_url": base_url, "api_key": api_key, "model": test_model})
    probe_res = client.probe()
    return {
        **probe_res,
        "base_url": base_url,
        "discovered_models": discovered_models[:80],
    }


@router.get("/models/config")
def get_model_config(
    principal: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    cfg = ctn.model_config(tenant_id=principal.tenant_id)
    safe_cfg = {k: v for k, v in cfg.items() if k != "api_key"}
    return {"config": safe_cfg, "presets": ctn.provider_presets()}


@router.put("/models/config")
def save_model_config(
    body: SaveModelConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    patch: dict[str, Any] = {
        "provider_id": body.provider_id.strip() or "deepseek",
        "base_url": body.base_url.strip(),
        "model": body.model.strip(),
    }
    if body.default_runner in ("hermes", "octop", "direct"):
        patch["default_runner"] = body.default_runner
    raw_key = body.api_key.strip()
    if raw_key and not raw_key.startswith("••"):
        patch["api_key"] = raw_key
    ctn.store.set_settings_bulk("model_channel", patch)

    updated = ctn.model_config()
    hermes_sync = None
    if body.sync_hermes:
        hermes_sync = ctn.hermes.sync_model_channel(
            provider=updated["provider_id"],
            base_url=updated["base_url"],
            model=updated["model"],
            api_key=updated["api_key"],
        )
    safe_cfg = {k: v for k, v in updated.items() if k != "api_key"}
    ctn.record_audit(
        principal,
        action="model.config.update",
        target_type="model",
        target_id=updated["provider_id"],
        summary=f"更新模型与中转站配置：{updated['provider_id']} / {updated['model']}",
        detail={"base_url": updated["base_url"], "default_runner": updated["default_runner"], "sync_hermes": body.sync_hermes},
        ip=get_client_ip(request),
    )
    return {"config": safe_cfg, "hermes_sync": hermes_sync}


@router.post("/models/probe")
def probe_model(
    body: ProbeModelBody | None = None,
    _: Principal = Depends(require_perm("capability.manage", "capability.read")),
    ctn: Container = Depends(get_container),
):
    override = body.model_dump(exclude_none=True) if body else {}
    client = ctn.make_model_client(override)
    result = client.probe()
    return {**result, "base_url": client.base_url}


class EngineConfigBody(BaseModel):
    default_runner: str | None = None       # hermes | octop | direct
    octop_endpoint: str | None = None       # 可选外部 Octop Harness Sidecar 地址，如 http://argiai-octop:8765
    octop_bearer: str | None = None
    octop_timeout_s: int | None = None


@router.get("/engines/config")
def get_engines_config(
    principal: Principal = Depends(require_perm("session.read", "capability.read")),
    ctn: Container = Depends(get_container),
):
    """查询三引擎实时状态（Hermes Agent / Octop Harness / Direct 直连）与当前默认执行引擎。"""
    health = ctn.health_summary(tenant_id=principal.tenant_id)
    oct_cfg = ctn.octop_config()
    return {
        "default_runner": ctn.default_runner(principal.tenant_id),
        "engines": [
            {
                "id": "hermes",
                "name": "Hermes Agent",
                "tagline": "自主执行 / 沙箱终端 / 技能自进化",
                "license": "MIT",
                "health": health.get("hermes") or {},
            },
            {
                "id": "octop",
                "name": "Octop Harness",
                "tagline": "状态图执行 / 多智能体协作 / 可接腾讯 Octop Sidecar",
                "license": "MIT",
                "health": health.get("octop") or {},
            },
            {
                "id": "direct",
                "name": "Direct 直连引擎",
                "tagline": "轻量多模态 / 租户隔离 / BYOK 零密钥透传",
                "license": "ArgiAI",
                "health": health.get("direct") or {},
            },
        ],
        "octop": {
            "endpoint": oct_cfg.get("endpoint") or "",
            "has_bearer": bool(oct_cfg.get("bearer")),
            "timeout_s": int(oct_cfg.get("timeout_s") or 180),
        },
        "memory_shared_across_engines": True,
    }


@router.put("/engines/config")
def save_engines_config(
    body: EngineConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings")),
    ctn: Container = Depends(get_container),
):
    if body.default_runner is not None:
        rname = body.default_runner.strip().lower()
        if rname not in ("hermes", "octop", "direct"):
            raise err("CONFIG_INVALID", f"不支持的执行引擎：{rname}")
        if principal.is_super_admin:
            ctn.store.set_settings_bulk("model_channel", {"default_runner": rname})
        else:
            ctn.store.set_settings_bulk(f"model_channel:{principal.tenant_id}", {"default_runner": rname})
    oct_patch: dict[str, Any] = {}
    if body.octop_endpoint is not None and principal.is_super_admin:
        oct_patch["endpoint"] = body.octop_endpoint.strip().rstrip("/")
    if body.octop_bearer is not None and principal.is_super_admin and not body.octop_bearer.startswith("••"):
        oct_patch["bearer"] = body.octop_bearer.strip()
    if body.octop_timeout_s is not None and principal.is_super_admin:
        oct_patch["timeout_s"] = max(15, min(600, int(body.octop_timeout_s)))
    if oct_patch:
        ctn.store.set_settings_bulk("octop_engine", oct_patch)
        if hasattr(ctn, "_octop_health_cache"):
            delattr(ctn, "_octop_health_cache")
    ctn.record_audit(
        principal,
        action="engine.config.update",
        target_type="engine",
        target_id=body.default_runner or "octop",
        summary=f"更新执行引擎配置（默认引擎={body.default_runner or '未变更'}）",
        detail={"default_runner": body.default_runner, "octop_endpoint": oct_patch.get("endpoint")},
        ip=get_client_ip(request),
    )
    return get_engines_config(principal=principal, ctn=ctn)


# ---------------- Skill 管理 ----------------
@router.get("/skills")
def list_skills(
    enabled_only: bool = False,
    _: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("skills")),
    ctn: Container = Depends(get_container),
):
    items = ctn.skills.list(only_enabled=enabled_only)
    return {"items": items, "total": len(items), "enabled": sum(1 for i in items if i["enabled"])}


@router.get("/skills/{name}")
def get_skill_detail(
    name: str,
    _: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    try:
        raw = ctn.skills.read_raw(name)
    except KeyError:
        raise err("NOT_FOUND", f"Skill 不存在：{name}")
    rec = ctn.skills.get(name)
    return {"name": name, "content": raw, "meta": rec.to_dict(True) if rec else {}}


@router.post("/skills/import")
def import_skill(
    body: ImportSkillBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    try:
        if body.url and body.url.strip():
            res = ctn.skills.install_from_url(body.url.strip(), name=body.name)
        elif body.content and body.content.strip():
            res = ctn.skills.import_text(name=body.name, content=body.content)
        else:
            raise ValueError("请提供 SKILL.md 链接（或 owner/repo），或直接粘贴 SKILL.md 文档内容")
    except ValueError as exc:
        raise err("CONFIG_INVALID", str(exc))
    ctn.record_audit(
        principal,
        action="skill.import",
        target_type="skill",
        target_id=str(res.get("name") or body.name or ""),
        summary=f"导入技能：{res.get('name') or body.name}",
        ip=get_client_ip(request),
    )
    return res


@router.post("/skills/{name}/toggle")
def toggle_skill(
    name: str,
    body: ToggleBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    if not ctn.skills.get(name):
        raise err("NOT_FOUND", f"Skill 不存在：{name}")
    res = ctn.skills.set_enabled(name, body.enabled)
    ctn.record_audit(
        principal,
        action="skill.toggle",
        target_type="skill",
        target_id=name,
        summary=f"{'启用' if body.enabled else '停用'}技能：{name}",
        detail={"enabled": body.enabled},
        ip=get_client_ip(request),
    )
    return res


@router.delete("/skills/{name}")
def uninstall_skill(
    name: str,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    try:
        res = ctn.skills.uninstall(name)
    except KeyError:
        raise err("NOT_FOUND", f"Skill 不存在或为只读内置技能：{name}")
    ctn.record_audit(
        principal,
        action="skill.uninstall",
        target_type="skill",
        target_id=name,
        summary=f"卸载自定义技能：{name}",
        ip=get_client_ip(request),
    )
    return res


# ---------------- MCP 服务管理（平台全局 + 租户级行业双向 MCP） ----------------
def _can_manage_tenant_mcp(p: Principal) -> bool:
    return p.is_super_admin or p.has_any_perm("capability.manage", "tenant.settings", "tenant.manage")


def _resolve_mcp_target_tenant(principal: Principal, requested_scope: str, transport: str = "") -> str | None:
    """确定操作目标作用域：返回 None 表示平台全局，返回 tenant_id 表示当前租户隔离空间。"""
    req = (requested_scope or "").strip().lower()
    if transport.strip().lower() == "stdio" and not principal.is_super_admin:
        raise err("AUTH_FORBIDDEN", "出于主机安全限制，仅平台超级管理员可配置本地 stdio MCP；企业租户请使用标准 HTTP / SSE MCP")
    if req == "platform":
        if not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "仅平台超级管理员可修改平台全局 MCP 服务")
        return None
    if req == "tenant":
        if not _can_manage_tenant_mcp(principal):
            raise err("AUTH_FORBIDDEN", "仅租户管理员或平台管理员可配置外部行业 MCP 服务")
        return principal.tenant_id
    # 未显式指定 scope 时：超管保持向后兼容默认写平台全局，租户管理员写自身租户隔离空间
    if principal.is_super_admin:
        return None
    if _can_manage_tenant_mcp(principal):
        return principal.tenant_id
    raise err("AUTH_FORBIDDEN", "仅管理员可配置外部 MCP 服务")


def _sync_hermes_mcp_if_applicable(ctn: Container, target_tenant: str | None) -> dict[str, Any]:
    """平台全局或默认租户的已启用 MCP 自动同步写入 Hermes config.yaml。"""
    if target_tenant not in (None, "default"):
        return {"synced": False, "count": 0, "reason": "租户隔离 MCP 通过租户直连工具链动态挂载"}
    merged = ctn.mcp.all_servers(tenant_id="default", include_platform=True)
    return ctn.hermes.sync_mcp_servers(merged)


@router.get("/mcp/servers")
def list_mcp_servers(
    principal: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    from app.adapters.mcp_adapter import MCP_INDUSTRY_PRESETS

    rows = [ctn.mcp.mask_server(s) for s in ctn.mcp.all_servers(tenant_id=principal.tenant_id, include_platform=True)]
    return {
        "items": rows,
        "total": len(rows),
        "can_manage_tenant": _can_manage_tenant_mcp(principal),
        "can_manage_platform": principal.is_super_admin,
        "presets": MCP_INDUSTRY_PRESETS,
    }


@router.post("/mcp/servers")
def upsert_mcp_server(
    body: UpsertMcpBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    target_tenant = _resolve_mcp_target_tenant(principal, body.scope, body.transport)
    try:
        rows = ctn.mcp.upsert_server(body.model_dump(), tenant_id=target_tenant)
    except ValueError as exc:
        raise err("CONFIG_INVALID", str(exc))
    hermes_sync = _sync_hermes_mcp_if_applicable(ctn, target_tenant)
    scope_label = "tenant" if target_tenant else "platform"
    ctn.record_audit(
        principal,
        action="mcp.upsert",
        target_type="mcp",
        target_id=body.name,
        summary=f"保存 MCP 服务配置：{body.name} ({body.transport} · {scope_label})",
        detail={"scope": scope_label, "industry_scope": body.industry_scope, "access_mode": body.access_mode},
        ip=get_client_ip(request),
    )
    return {"name": body.name, "scope": scope_label, "total": len(rows), "hermes_sync": hermes_sync}


@router.post("/mcp/servers/{name}/toggle")
def toggle_mcp_server(
    name: str,
    body: ToggleBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.mcp.get_server(name, tenant_id=principal.tenant_id, scope=body.scope)
    if not existing:
        raise err("NOT_FOUND", f"MCP 服务不存在：{name}")
    target_tenant = _resolve_mcp_target_tenant(principal, existing["scope"])
    try:
        rows = ctn.mcp.set_enabled(name, body.enabled, tenant_id=target_tenant)
    except KeyError:
        raise err("NOT_FOUND", f"MCP 服务不存在：{name}")
    hermes_sync = _sync_hermes_mcp_if_applicable(ctn, target_tenant)
    ctn.record_audit(
        principal,
        action="mcp.toggle",
        target_type="mcp",
        target_id=name,
        summary=f"{'启用' if body.enabled else '停用'} MCP 服务：{name}",
        detail={"enabled": body.enabled, "scope": existing["scope"]},
        ip=get_client_ip(request),
    )
    return {"name": name, "scope": existing["scope"], "enabled": body.enabled, "hermes_sync": hermes_sync}


@router.delete("/mcp/servers/{name}")
def delete_mcp_server(
    name: str,
    request: Request,
    scope: str = "",
    principal: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.mcp.get_server(name, tenant_id=principal.tenant_id, scope=scope)
    if not existing:
        return {"name": name, "deleted": True, "hermes_sync": {"synced": False, "count": 0}}
    target_tenant = _resolve_mcp_target_tenant(principal, existing["scope"])
    ctn.mcp.remove_server(name, tenant_id=target_tenant)
    hermes_sync = _sync_hermes_mcp_if_applicable(ctn, target_tenant)
    ctn.record_audit(
        principal,
        action="mcp.delete",
        target_type="mcp",
        target_id=name,
        summary=f"删除 MCP 服务：{name} ({existing['scope']})",
        ip=get_client_ip(request),
    )
    return {"name": name, "scope": existing["scope"], "deleted": True, "hermes_sync": hermes_sync}


@router.post("/mcp/servers/{name}/test")
def test_mcp_server(
    name: str,
    scope: str = "",
    principal: Principal = Depends(require_perm("capability.manage", "capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    return ctn.mcp.test_server(name, tenant_id=principal.tenant_id, scope=scope)


@router.get("/mcp/tools")
def list_mcp_tools(
    principal: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    items = ctn.mcp.list_tools(tenant_id=principal.tenant_id)
    return {"items": items, "total": len(items)}


@router.post("/mcp/servers/{name}/invoke")
def invoke_mcp_server_tool(
    name: str,
    body: InvokeMcpToolBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    """双向调用外部行业 MCP 工具：只读查询直出；写入/提交动作强制进入人工审批确认门。"""
    spec = ctn.mcp.get_server(name, tenant_id=principal.tenant_id, scope=body.scope)
    if not spec:
        raise err("NOT_FOUND", f"MCP 服务不存在：{name}")
    if not spec.get("enabled", True):
        raise err("CONFIG_INVALID", f"MCP 服务「{name}」已停用，请先启用后再调用")
    if not ctn.mcp._tool_allowed(spec, body.tool_name):
        raise err("AUTH_FORBIDDEN", f"工具 {body.tool_name} 不在服务「{name}」允许调用的白名单中")

    is_write = body.mode == "write" or (body.mode == "auto" and ctn.mcp.is_write_tool(spec, body.tool_name))
    if is_write:
        if spec.get("access_mode") == "read_only":
            raise err("AUTH_FORBIDDEN", f"MCP 服务「{name}」当前配置为只读模式，禁止执行写回工具 {body.tool_name}")
        if not principal.has_any_perm("task.write", "session.write", "capability.manage", "tenant.settings"):
            raise err("AUTH_FORBIDDEN", "只读角色无法提交外部 MCP 写回审批")
        apr = ctn.store.create_confirmation(
            {
                "run_id": "",
                "session_id": "",
                "task_id": "",
                "subject": principal.username,
                "action": "mcp.write",
                "tool_name": f"mcp.{name}.{body.tool_name}",
                "risk_level": "high",
                "title": f"外部 MCP 写回审批：{name} / {body.tool_name}",
                "reason": body.reason.strip() or f"通过外部行业 MCP「{name}」执行写回工具 {body.tool_name}，须人工复核参数后放行",
                "args": {
                    "server": name,
                    "scope": spec["scope"],
                    "tool_name": body.tool_name,
                    "arguments": body.arguments,
                },
                "tenant_id": principal.tenant_id,
            }
        )
        ctn.store.create_notification(
            tenant_id=principal.tenant_id,
            user_id="*",
            kind="approval",
            title=f"待审批外部 MCP 写回：{name} · {body.tool_name}",
            body=f"审批单 {apr['id']}，确认后将写入外部系统",
            link="/workbench/?tab=settings",
        )
        ctn.record_audit(
            principal,
            action="mcp.write.request",
            target_type="mcp",
            target_id=apr["id"],
            summary=f"提交 MCP 写回审批：{name}.{body.tool_name}",
            ip=get_client_ip(request),
        )
        return {"ok": True, "status": "PENDING", "requires_approval": True, "approval": apr}

    try:
        result = ctn.mcp.call_tool(name, body.tool_name, body.arguments, tenant_id=principal.tenant_id, scope=spec["scope"])
    except Exception as exc:
        raise err("INTERNAL_ERROR", f"调用外部 MCP 失败：{exc}")
    ctn.record_audit(
        principal,
        action="mcp.read.invoke",
        target_type="mcp",
        target_id=f"{name}:{body.tool_name}",
        summary=f"只读调用外部 MCP 工具：{name}.{body.tool_name}",
        ip=get_client_ip(request),
    )
    return {"ok": True, "status": "EXECUTED", "requires_approval": False, "server": name, "tool_name": body.tool_name, "result": result}


@router.get("/mcp/write-approvals")
def list_mcp_write_approvals(
    principal: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    all_aprs = ctn.store.list_confirmations(tenant_id=principal.tenant_id)
    items = [a for a in all_aprs if str(a.get("action") or "").startswith("mcp.")]
    return {"items": items, "total": len(items)}


@router.post("/mcp/write-approve/{approval_id}")
def decide_mcp_write_approval(
    approval_id: str,
    body: McpWriteDecisionBody,
    request: Request,
    principal: Principal = Depends(require_perm("approval.decide")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    apr = ctn.store.get_confirmation(approval_id)
    if not apr or not str(apr.get("action") or "").startswith("mcp."):
        raise err("NOT_FOUND", "MCP 写回审批单不存在")
    if not principal.is_super_admin and apr["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权审批其他租户的 MCP 写回单")
    if apr.get("status") != "PENDING":
        raise err("CONFIG_INVALID", "该审批单已处理")
    if not principal.can_access_admin() and apr.get("subject") != principal.username:
        raise err("AUTH_FORBIDDEN", "仅发起人本人或管理员可审批该 MCP 写回单")

    if body.decision == "reject":
        ctn.store.decide_confirmation(approval_id, decision="reject", decided_by=principal.username, note=body.note)
        ctn.record_audit(
            principal,
            action="mcp.write.reject",
            target_type="mcp",
            target_id=approval_id,
            summary=f"拒绝 MCP 写回单 {approval_id}",
            ip=get_client_ip(request),
        )
        return {"ok": True, "executed": False, "approval": ctn.store.get_confirmation(approval_id)}

    args = apr.get("args") or {}
    srv_name = str(args.get("server") or "")
    tool_name = str(args.get("tool_name") or "")
    scope = str(args.get("scope") or "")
    try:
        result = ctn.mcp.call_tool(
            srv_name,
            tool_name,
            dict(args.get("arguments") or {}),
            tenant_id=apr["tenant_id"],
            scope=scope,
        )
    except Exception as exc:
        raise err("INTERNAL_ERROR", f"外部 MCP 写回执行失败（审批单仍保持待审状态便于修正重跑）：{exc}")

    ctn.store.decide_confirmation(approval_id, decision="approve", decided_by=principal.username, note=body.note)
    ctn.record_audit(
        principal,
        action="mcp.write.approved",
        target_type="mcp",
        target_id=approval_id,
        summary=f"批准并执行 MCP 写回：{srv_name}.{tool_name}",
        detail={"result": str(result)[:300]},
        ip=get_client_ip(request),
    )
    return {"ok": True, "executed": True, "result": result, "approval": ctn.store.get_confirmation(approval_id)}
