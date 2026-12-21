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


class UpsertMcpBody(BaseModel):
    name: str = Field(..., min_length=1)
    transport: str = "http"          # http | stdio
    url: str = ""
    command: str = ""
    args: list[str] = Field(default_factory=list)
    headers: dict[str, str] = Field(default_factory=dict)
    env: dict[str, str] = Field(default_factory=dict)
    enabled: bool = True
    description: str = ""


# ---------------- 模型与中转站 ----------------
@router.get("/models/available")
def list_available_models(
    principal: Principal = Depends(require_perm("session.read", "capability.read")),
    ctn: Container = Depends(get_container),
):
    """前台工作台与社区助理抽屉拉取当前已启用的模型列表（按供应商分组，含开源品牌图标标识）。"""
    return ctn.available_models_catalog(tenant_id=principal.tenant_id)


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
    if body.default_runner in ("hermes", "direct"):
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


# ---------------- MCP 服务管理 ----------------
@router.get("/mcp/servers")
def list_mcp_servers(
    _: Principal = Depends(require_perm("capability.read")),
    __: Principal = Depends(require_feature("mcp")),
    ctn: Container = Depends(get_container),
):
    rows = []
    for s in ctn.mcp.all_servers():
        row = dict(s)
        if row.get("env"):
            row["env"] = {k: "••••••" for k in row["env"]}
        if row.get("headers"):
            row["headers"] = {k: ("••••••" if "auth" in k.lower() or "key" in k.lower() else v) for k, v in row["headers"].items()}
        rows.append(row)
    return {"items": rows, "total": len(rows)}


@router.post("/mcp/servers")
def upsert_mcp_server(
    body: UpsertMcpBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    try:
        rows = ctn.mcp.upsert_server(body.model_dump())
    except ValueError as exc:
        raise err("CONFIG_INVALID", str(exc))
    hermes_sync = ctn.hermes.sync_mcp_servers(rows)
    ctn.record_audit(
        principal,
        action="mcp.upsert",
        target_type="mcp",
        target_id=body.name,
        summary=f"保存 MCP 服务配置：{body.name} ({body.transport})",
        ip=get_client_ip(request),
    )
    return {"name": body.name, "total": len(rows), "hermes_sync": hermes_sync}


@router.post("/mcp/servers/{name}/toggle")
def toggle_mcp_server(
    name: str,
    body: ToggleBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    try:
        rows = ctn.mcp.set_enabled(name, body.enabled)
    except KeyError:
        raise err("NOT_FOUND", f"MCP 服务不存在：{name}")
    hermes_sync = ctn.hermes.sync_mcp_servers(rows)
    ctn.record_audit(
        principal,
        action="mcp.toggle",
        target_type="mcp",
        target_id=name,
        summary=f"{'启用' if body.enabled else '停用'} MCP 服务：{name}",
        detail={"enabled": body.enabled},
        ip=get_client_ip(request),
    )
    return {"name": name, "enabled": body.enabled, "hermes_sync": hermes_sync}


@router.delete("/mcp/servers/{name}")
def delete_mcp_server(
    name: str,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    rows = ctn.mcp.remove_server(name)
    hermes_sync = ctn.hermes.sync_mcp_servers(rows)
    ctn.record_audit(
        principal,
        action="mcp.delete",
        target_type="mcp",
        target_id=name,
        summary=f"删除 MCP 服务：{name}",
        ip=get_client_ip(request),
    )
    return {"name": name, "deleted": True, "hermes_sync": hermes_sync}


@router.post("/mcp/servers/{name}/test")
def test_mcp_server(
    name: str,
    _: Principal = Depends(require_perm("capability.manage", "capability.read")),
    ctn: Container = Depends(get_container),
):
    return ctn.mcp.test_server(name)


@router.get("/mcp/tools")
def list_mcp_tools(
    _: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    items = ctn.mcp.list_tools()
    return {"items": items, "total": len(items)}
