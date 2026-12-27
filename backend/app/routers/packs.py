"""行业包平台目录及工作台。商业授权只能由平台发放，连接权限由所属租户单独授予。"""

from __future__ import annotations

from typing import Annotated, Literal, Self

from fastapi import APIRouter, Depends, Request
from pydantic import Field, model_validator

from app.core.container import Container
from app.core.errors import err
from app.core.pack_manifest import Connector, Identifier, Label, PackManifest, PackModel, Version
from app.core.rbac import Principal
from app.routers.deps import (
    get_client_ip,
    get_container,
    require_feature,
    require_perm,
    resolve_admin_scope_tenant,
)

router = APIRouter(tags=["行业包"])
admin = APIRouter(prefix="/api/admin/packs")
workbench = APIRouter(prefix="/api/packs", dependencies=[Depends(require_feature("tasks"))])
Store = Annotated[Container, Depends(get_container)]


class NewVersion(PackModel):
    version: Version
    manifest: PackManifest


class NewPack(NewVersion):
    slug: str = Field(pattern=r"^[a-z][a-z0-9-]{0,62}$")
    name: Label
    description: str = Field(default="", max_length=500)


class Publish(PackModel):
    version: Version
    listed: bool


class Grant(PackModel):
    tenant_id: Identifier
    pack_id: Identifier
    version: Version
    kind: Literal["trial", "contract"]
    days: int | None = Field(default=None, ge=0, le=36500)
    preserve_expiry: bool = False

    @model_validator(mode="after")
    def check_duration(self) -> Self:
        if self.preserve_expiry:
            if self.days is not None:
                raise ValueError("沿用到期时间时请勿指定天数")
        elif self.days is None or self.kind == "trial" and not 1 <= self.days <= 90:
            raise ValueError("试用天数须为 1 到 90，合同天数为 0 到 36500")
        return self


class NewWorkspace(PackModel):
    name: Label
    member_ids: list[Identifier] = Field(default_factory=list, max_length=500)


class Mapping(PackModel):
    input: str = Field(min_length=1, max_length=100, pattern=r"^[^\x00-\x1f]+$")


class Installation(PackModel):
    workspace_id: Identifier
    entitlement_id: Identifier
    market: str = Field(min_length=1, max_length=60, pattern=r"^[^\x00-\x1f]+$")
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    connectors: list[Connector] = Field(min_length=1, max_length=2)
    mapping: Mapping
    workflow_id: Identifier
    approver_id: Identifier

    @model_validator(mode="after")
    def check_sources(self) -> Self:
        if len(set(self.connectors)) != len(self.connectors):
            raise ValueError("连接器不可重复")
        if "csv" not in self.connectors and self.mapping.input != "input":
            raise ValueError("手工输入的映射字段必须为 input")
        return self


def _platform(p: Annotated[Principal, Depends(require_perm("tenant.manage"))]) -> Principal:
    if not p.is_super_admin:
        raise err("AUTH_FORBIDDEN", "仅平台超级管理员可管理行业包目录与授权")
    return p


def _can_manage(p: Principal) -> bool:
    return p.is_super_admin or (p.role_id == "tenant_admin" and p.has_perm("tenant.settings"))


def _manager(p: Annotated[Principal, Depends(require_perm("task.read"))]) -> Principal:
    if not _can_manage(p):
        raise err("AUTH_FORBIDDEN", "仅租户管理员可创建工作空间与授权连接")
    return p


Platform = Annotated[Principal, Depends(_platform)]
Manager = Annotated[Principal, Depends(_manager)]
Reader = Annotated[Principal, Depends(require_perm("task.read"))]


def _audit(ctn, request, p, event, target, summary, *, tenant_id=None, **detail):
    ctn.record_audit(
        p,
        action=f"pack.{event}",
        target_type="industry_pack",
        target_id=target,
        summary=summary,
        detail=detail,
        tenant_id=tenant_id,
        ip=get_client_ip(request),
    )


@admin.get("")
def admin_catalog(request: Request, p: Platform, ctn: Store):
    return ctn.store.admin_packs(resolve_admin_scope_tenant(request, p))


@admin.post("")
def create_pack(body: NewPack, request: Request, p: Platform, ctn: Store):
    ctn.store.register_pack(
        slug=body.slug, name=body.name, description=body.description, version=body.version, manifest=body.manifest
    )
    _audit(ctn, request, p, "create", body.slug, "创建行业包草稿", version=body.version)
    return {"id": body.slug, "version": body.version, "listed": False}


@admin.post("/{pack_id}/versions")
def add_version(pack_id: Identifier, body: NewVersion, request: Request, p: Platform, ctn: Store):
    ctn.store.add_pack_version(pack_id, body.version, body.manifest)
    _audit(ctn, request, p, "version", pack_id, "新增行业包版本", version=body.version)
    return {"id": pack_id, "version": body.version}


@admin.post("/{pack_id}/publish")
def publish(pack_id: Identifier, body: Publish, request: Request, p: Platform, ctn: Store):
    ctn.store.publish_pack(pack_id, body.version, body.listed)
    _audit(
        ctn, request, p, "publish", pack_id, "更新目录版本" if body.listed else "下架行业包", **body.model_dump()
    )
    return {"id": pack_id, "active_version": body.version, "listed": body.listed}


@admin.post("/grants")
def grant(body: Grant, request: Request, p: Platform, ctn: Store):
    scope = resolve_admin_scope_tenant(request, p)
    if scope and scope != body.tenant_id:
        raise err("AUTH_FORBIDDEN", "请切换至目标租户后再发放授权")
    row = ctn.store.give_pack_entitlement(**body.model_dump())
    _audit(ctn, request, p, "grant", row["id"], "发放行业包授权", **row)
    return {"entitlement": row}


@admin.post("/grants/{entitlement_id}/revoke")
def revoke(entitlement_id: Identifier, request: Request, p: Platform, ctn: Store):
    row = ctn.store.revoke_pack_entitlement(entitlement_id, resolve_admin_scope_tenant(request, p))
    _audit(ctn, request, p, "revoke", row["id"], "撤销行业包授权", **row)
    return {"entitlement": row}


class SelfTrialBody(PackModel):
    pack_id: Identifier
    version: Version
    days: int = Field(default=14, ge=1, le=90)


class RequestAccessBody(PackModel):
    pack_id: Identifier
    note: str = Field(default="", max_length=240)


@workbench.get("")
def catalog(p: Reader, ctn: Store):
    return ctn.store.pack_catalog(p, _can_manage(p))


@workbench.post("/self-trial")
def self_trial(body: SelfTrialBody, request: Request, p: Manager, ctn: Store):
    """管理员（平台超管或租户管理员）在工作台目录一键为本租户开通短期试用，避免卡死在静态提示文案。"""
    row = ctn.store.give_pack_entitlement(
        tenant_id=p.tenant_id,
        pack_id=body.pack_id,
        version=body.version,
        kind="trial",
        days=body.days,
        preserve_expiry=False,
    )
    _audit(ctn, request, p, "self_trial", row["id"], "一键开通行业包试用", **row)
    return {"entitlement": row}


@workbench.post("/request-access")
def request_access(body: RequestAccessBody, request: Request, p: Reader, ctn: Store):
    """普通成员向本租户管理员发起行业包开通申请通知。"""
    admins = [
        u for u in ctn.store.list_users(tenant_id=p.tenant_id, status="active")
        if u.get("role_id") in ("super_admin", "tenant_admin")
    ]
    notified = 0
    for adm in admins[:10]:
        ctn.store.create_notification(
            tenant_id=p.tenant_id,
            user_id=adm["id"],
            kind="pack_request",
            title=f"成员 {p.display_name or p.username} 申请开通行业包「{body.pack_id}」",
            body=body.note.strip() or "请前往管理后台「行业包与授权」或工作台目录为本空间一键开通。",
            link="/workbench/",
        )
        notified += 1
    _audit(ctn, request, p, "request_access", body.pack_id, "发起行业包授权申请", notified=notified, note=body.note)
    return {"ok": True, "pack_id": body.pack_id, "notified": notified}


@workbench.post("/workspaces")
def create_workspace(body: NewWorkspace, request: Request, p: Manager, ctn: Store):
    row = ctn.store.create_pack_workspace(p, body.name, body.member_ids)
    _audit(ctn, request, p, "workspace", row["id"], "创建工作空间", member_count=len(row["member_ids"]))
    return {"workspace": row}


@workbench.post("/instances")
def install(body: Installation, request: Request, p: Manager, ctn: Store):
    row = ctn.store.install_pack(p, **body.model_dump())
    _audit(
        ctn,
        request,
        p,
        "install",
        row["id"],
        "绑定行业包与工作空间",
        workspace_id=body.workspace_id,
        version=row["version"],
        pack_id=row["pack_id"],
        approver_id=body.approver_id,
        connectors=body.connectors,
    )
    return {"instance": row}


@workbench.get("/instances/{instance_id}")
def context(instance_id: Identifier, request: Request, p: Reader, ctn: Store):
    with ctn.store.pack_task_tx() as conn:
        row = ctn.store.require_pack_instance(conn, p, instance_id, allow_inactive=True)
    _audit(ctn, request, p, "switch", instance_id, "查看行业包实例", version=row["version"], status=row["status"])
    return {"instance": row}


router.include_router(admin)
router.include_router(workbench)
