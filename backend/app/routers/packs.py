"""行业包平台目录及工作台。商业授权只能由平台发放，连接权限由所属租户单独授予。"""

from __future__ import annotations

from typing import Annotated, Literal, Self

from fastapi import APIRouter, Depends, Request
from pydantic import Field, model_validator

from app.core.container import Container
from app.core.errors import err
from app.core.pack_manifest import Connector, Identifier, Label, PackManifest, PackModel, Version
from app.core.rbac import Principal
from app.store.pack_demo_sync import can_reset, conflict, demo_tx, demo_view, groups_for, require_editor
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
        self_service=True,
    )
    _audit(ctn, request, p, "self_trial", row["id"], "一键开通行业包试用", **row)
    return {"entitlement": row}


@workbench.post("/request-access")
def request_access(body: RequestAccessBody, request: Request, p: Reader, ctn: Store):
    """普通成员向本租户管理员发起行业包开通申请通知。"""
    catalog = ctn.store.pack_catalog(p, False)
    pack = next((v for v in catalog["packs"] if v["id"] == body.pack_id and v["listed"]), None)
    if not pack:
        raise err("NOT_FOUND", "未找到已上架的行业包")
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
            title=f"成员 {p.display_name or p.username} 申请开通行业包「{pack['name']}」",
            body=body.note.strip() or "请前往管理后台「行业包与授权」或工作台目录为本空间一键开通。",
            link=f"/workbench/?pack_slug={pack['slug']}",
        )
        notified += 1
    _audit(ctn, request, p, "request_access", body.pack_id, "发起行业包授权申请", notified=notified, note=body.note)
    return {"ok": notified > 0, "pack_id": body.pack_id, "notified": notified}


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


# ============================================================
# 电商与工程行业包「一键体验 Demo」（免 6 步配置，显式标注体验样例）
# ============================================================
class DemoRunBody(PackModel):
    workflow_id: str = Field(default="sales_drop_diagnosis", min_length=2, max_length=64)
    sku_id: str = Field(default="SKU-AM-X1", min_length=1, max_length=64)
    custom_note: str = Field(default="", max_length=1000)
    use_live_ai: bool = False
    project_id: str = Field(default="", max_length=64)


class DemoReviseBody(PackModel):
    payload_hash: str = Field(default="", max_length=64)
    content: str = Field(..., min_length=10, max_length=50000)
    reason: str = Field(default="", max_length=300)


class DemoDecideBody(PackModel):
    decision: Literal["approve", "reject"]
    payload_hash: str = Field(default="", max_length=64)
    note: str = Field(default="", max_length=500)


class DemoPushImBody(PackModel):
    payload_hash: str = Field(default="", max_length=64)
    channel_id: str = Field(default="", max_length=64)


class DemoFactCardBody(PackModel):
    version: int | None = Field(default=None, ge=1)
    verified_claims: list[str] = Field(default_factory=list, max_length=20)
    forbidden_claims: list[str] = Field(default_factory=list, max_length=20)


def _get_or_init_demo_state(ctn: Container, tenant_id: str, pack_slug: str) -> dict:
    with demo_tx(ctn.store, tenant_id, pack_slug) as sync:
        return sync.state


@workbench.get("/demo/{pack_slug}")
def get_pack_demo(pack_slug: Identifier, p: Reader, ctn: Store):
    """只列出本人可推送的活跃群和租户内未归档的项目。"""
    state = _get_or_init_demo_state(ctn, p.tenant_id, pack_slug)
    groups = groups_for(ctn.store, p) if ctn.is_feature_enabled(p.tenant_id, "im_group_chat") else []
    projects = [
        {"id": pr["id"], "name": pr["name"]}
        for pr in ctn.store.list_projects(p.tenant_id, status="active", limit=30)
    ]
    return {"demo": demo_view(ctn, p, state, groups), "im_groups": groups, "projects": projects}


@workbench.post("/demo/{pack_slug}/run")
def run_pack_demo_workflow(pack_slug: Identifier, body: DemoRunBody, request: Request, p: Reader, ctn: Store):
    from app.core.pack_demo import generate_demo_deliverable, supports_live_advice, validate_demo_request
    from app.core.pack_demo_model import request_demo_advice

    if not p.has_perm("task.write"):
        raise err("AUTH_FORBIDDEN")
    state = _get_or_init_demo_state(ctn, p.tenant_id, pack_slug)
    sku = validate_demo_request(state, body.workflow_id, body.sku_id, body.custom_note)
    if body.project_id:
        project = ctn.store.get_project(body.project_id, tenant_id=p.tenant_id)
        if not project or project["status"] != "active":
            raise err("NOT_FOUND", "项目不存在或已归档，请重新选择")
    live_text, generation, settle = "", {}, None
    if body.use_live_ai:
        if not supports_live_advice(body.workflow_id):
            raise err("CONFIG_INVALID", "当前流程仅提供样例模板")
        live_text, generation, settle = request_demo_advice(ctn, p, state, body.workflow_id, sku, body.custom_note)

    wf_obj = next((w for w in state.get("workflows", []) if w["id"] == body.workflow_id), None)
    actor = (wf_obj or {}).get("owner_role") or "行业包数字员工"
    item = generate_demo_deliverable(
        state=state,
        workflow_id=body.workflow_id,
        sku_id=body.sku_id,
        custom_note=body.custom_note,
        actor_name=actor,
        live_ai_content=live_text,
    )
    item["initiator_id"] = p.user_id
    item["generation"] = generation
    with demo_tx(ctn.store, p.tenant_id, pack_slug) as sync:
        sync.add(state, item, body.project_id)
        if settle:
            item["generation"].update(settle(sync.conn))
    _audit(ctn, request, p, "demo.run", item["id"], f"运行行业包 Demo 流程：{body.workflow_id}", sku_id=body.sku_id)
    return {"deliverable": item, "demo": demo_view(ctn, p, sync.state)}


@workbench.post("/demo/{pack_slug}/deliverables/{deliverable_id}/revise")
def revise_pack_demo(pack_slug: Identifier, deliverable_id: str, body: DemoReviseBody, p: Reader, ctn: Store):
    from app.core.pack_demo import revise_demo_deliverable

    with demo_tx(ctn.store, p.tenant_id, pack_slug) as sync:
        item = sync.item(deliverable_id, body.payload_hash)
        require_editor(p, item)
        revise_demo_deliverable(item, body.content, body.reason, state=sync.state)
        item.update(im_message_id="", im_channel_id="", project_deliverable_id="", project_version=None, decided_by_id="")
        if not item.get("initiator_id"):
            item["initiator_id"] = p.user_id
    return {"deliverable": item, "demo": demo_view(ctn, p, sync.state)}


@workbench.post("/demo/{pack_slug}/deliverables/{deliverable_id}/decide")
def decide_pack_demo(pack_slug: Identifier, deliverable_id: str, body: DemoDecideBody, request: Request, p: Reader, ctn: Store):
    from app.core.im_moderation import assert_user_can_speak_im

    with demo_tx(ctn.store, p.tenant_id, pack_slug) as sync:
        if sync.item(deliverable_id).get("im_channel_id"):
            if not ctn.is_feature_enabled(p.tenant_id, "im_group_chat"):
                raise err("FEATURE_DISABLED", "当前租户已关闭群聊审批")
            assert_user_can_speak_im(ctn, p)
        item = sync.decide(p, deliverable_id, body)
    _audit(ctn, request, p, "demo.decide", deliverable_id, f"行业包 Demo 审批：{body.decision}", note=body.note)
    return {"deliverable": item, "demo": demo_view(ctn, p, sync.state)}


@workbench.post("/demo/{pack_slug}/deliverables/{deliverable_id}/push-im", dependencies=[Depends(require_feature("im_group_chat"))])
def push_pack_demo_to_im(pack_slug: Identifier, deliverable_id: str, body: DemoPushImBody, p: Reader, ctn: Store):
    from app.core.im_demo_seed import seed_im_demo_organization
    from app.core.im_moderation import assert_user_can_speak_im

    assert_user_can_speak_im(ctn, p)
    cid = body.channel_id.strip()
    if pack_slug == "engineering" and not cid:
        # 旧版电商演示的自动建群会创建电商项目和样例卡，工程包只允许明确选择审批群。
        raise err("CONFIG_INVALID", "请先在 IM 加入或创建工程审批群，再选择接收群聊")
    if not cid:
        groups = groups_for(ctn.store, p)
        if len(groups) > 1:
            raise err("CONFIG_INVALID", "请选择接收审批的群聊")
        if groups:
            cid = groups[0]["id"]
        else:
            # 初始化演示群会另开写事务，须提前校验权限，并在推送前重新检查当前版本。
            with demo_tx(ctn.store, p.tenant_id, pack_slug) as check:
                pending = check.item(deliverable_id, body.payload_hash)
                require_editor(p, pending)
                if pending["status"] != "WAITING_APPROVAL":
                    raise conflict("仅待审批版本可推送至 IM")
            cid = seed_im_demo_organization(ctn, p.tenant_id, p.user_id, p.username)["group_channel_id"]
    with demo_tx(ctn.store, p.tenant_id, pack_slug) as sync:
        item = sync.item(deliverable_id, body.payload_hash)
        require_editor(p, item)
        ch = sync.push(item, cid, p.user_id, p.username)
    return {
        "ok": True, "channel_id": cid, "channel_name": ch["name"], "message_id": item["im_message_id"],
        "deliverable": item, "demo": demo_view(ctn, p, sync.state),
    }


@workbench.post("/demo/{pack_slug}/skus/{sku_id}/fact-card")
def update_demo_fact_card(pack_slug: Identifier, sku_id: str, body: DemoFactCardBody, p: Reader, ctn: Store):
    from app.core.pack_demo import invalidate_demo_deliverables, update_demo_fact_card as apply_fact_card

    if not p.has_perm("task.write"):
        raise err("AUTH_FORBIDDEN", "当前角色不能修改商品事实卡")
    with demo_tx(ctn.store, p.tenant_id, pack_slug) as sync:
        sku = next((s for s in sync.state["skus"] if s["sku_id"] == sku_id), None)
        if not sku:
            raise err("NOT_FOUND", "样例 SKU 不存在")
        if body.version is not None and body.version != sku["fact_card"]["version"]:
            raise conflict("商品事实卡已更新，请刷新后再编辑")
        apply_fact_card(sku, body.verified_claims, body.forbidden_claims, source=f"用户编辑 · {p.username}")
        invalidated = invalidate_demo_deliverables(sync.state, sku_id)
    return {"sku": sku, "demo": demo_view(ctn, p, sync.state), "invalidated_count": len(invalidated)}


@workbench.post("/demo/{pack_slug}/reset")
def reset_pack_demo(pack_slug: Identifier, p: Reader, ctn: Store):
    if not can_reset(p):
        raise err("AUTH_FORBIDDEN", "仅管理员可重置租户共享体验数据")
    with demo_tx(ctn.store, p.tenant_id, pack_slug) as sync:
        sync.reset()
    return {"demo": demo_view(ctn, p, sync.state)}


router.include_router(admin)
router.include_router(workbench)
