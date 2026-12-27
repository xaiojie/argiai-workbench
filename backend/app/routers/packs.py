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


# ============================================================
# Batch 1 · 跨境电商行业包「一键体验 Demo」（免 6 步配置，显式标注体验样例）
# ============================================================
class DemoRunBody(PackModel):
    workflow_id: str = Field(default="sales_drop_diagnosis", min_length=2, max_length=64)
    sku_id: str = Field(default="SKU-AM-X1", min_length=1, max_length=64)
    custom_note: str = Field(default="", max_length=1000)
    use_live_ai: bool = False
    project_id: str = Field(default="", max_length=64)


class DemoReviseBody(PackModel):
    content: str = Field(..., min_length=10, max_length=50000)
    reason: str = Field(default="", max_length=300)


class DemoDecideBody(PackModel):
    decision: Literal["approve", "reject"]
    payload_hash: str = Field(default="", max_length=64)
    note: str = Field(default="", max_length=500)


class DemoPushImBody(PackModel):
    channel_id: str = Field(default="", max_length=64)


class DemoFactCardBody(PackModel):
    verified_claims: list[str] = Field(default_factory=list, max_length=20)
    forbidden_claims: list[str] = Field(default_factory=list, max_length=20)


def _get_or_init_demo_state(ctn: Container, tenant_id: str, pack_slug: str) -> dict:
    from app.core.pack_demo import build_initial_demo_state

    state = ctn.store.get_pack_demo_state(tenant_id, pack_slug)
    if not state:
        state = build_initial_demo_state()
        ctn.store.save_pack_demo_state(tenant_id, pack_slug, state)
    return state


@workbench.get("/demo/{pack_slug}")
def get_pack_demo(pack_slug: Identifier, p: Reader, ctn: Store):
    """零配置一键进入行业包体验 Demo，显式返回体验样例 KPI、SKU、订单、数字员工、工作流与待审交付物。"""
    state = _get_or_init_demo_state(ctn, p.tenant_id, pack_slug)
    channels = [
        {"id": c["id"], "name": c["name"], "kind": c.get("kind", "group")}
        for c in ctn.store.list_im_channels(tenant_id=p.tenant_id)
        if (c.get("kind") or "group") == "group"
    ]
    projects = [{"id": pr["id"], "name": pr["name"]} for pr in ctn.store.list_projects(p.tenant_id, limit=30)]
    return {"demo": state, "im_groups": channels, "projects": projects}


@workbench.post("/demo/{pack_slug}/run")
def run_pack_demo_workflow(pack_slug: Identifier, body: DemoRunBody, request: Request, p: Reader, ctn: Store):
    from app.core.pack_demo import generate_demo_deliverable

    state = _get_or_init_demo_state(ctn, p.tenant_id, pack_slug)
    live_text = ""
    if body.use_live_ai:
        try:
            from app.core.billing import assert_sufficient_credits, settle_simple_chat_call
            from app.core.model_routing import resolve_effective_model

            route = resolve_effective_model(
                ctn,
                tenant_id=p.tenant_id,
                user_id=p.user_id,
                username=p.username,
                modality="text_chat",
                prompt_hint=f"{body.workflow_id} {body.sku_id} {body.custom_note}",
                strict_personal=True,
            )
            assert_sufficient_credits(
                ctn,
                tenant_id=p.tenant_id,
                user_id=p.user_id,
                username=p.username,
                is_super_admin=p.is_super_admin,
                model_key=route["model_key"],
                billing_source=route["billing_source"],
            )
            client = ctn.make_model_client(
                {"base_url": route["base_url"], "api_key": route["api_key"], "model": route["model"]},
                tenant_id=p.tenant_id,
            )
            if client and client.base_url and (client.api_key or "127.0.0.1" in client.base_url or "localhost" in client.base_url):
                sku = next((s for s in state.get("skus", []) if s["sku_id"] == body.sku_id), {})
                res = client.chat(
                    [
                        {
                            "role": "system",
                            "content": (
                                "你是跨境电商 AI 硬件行业包数字员工团队。请严格遵守商品事实卡，绝不编造未经验证的宣称，"
                                "输出结构化中文 Markdown 交付稿，并在开头标注「体验样例数据」。"
                            ),
                        },
                        {
                            "role": "user",
                            "content": (
                                f"流程：{body.workflow_id}\n商品：{sku}\n补充要求：{body.custom_note or '无'}"
                            ),
                        },
                    ],
                    model=route["model"],
                    temperature=0.4,
                )
                live_text = str(res.get("content") or "").strip()
                settle_simple_chat_call(
                    ctn,
                    tenant_id=p.tenant_id,
                    user_id=p.user_id,
                    username=p.username,
                    is_super_admin=p.is_super_admin,
                    runner="pack_demo",
                    provider=route.get("provider_id") or "",
                    model=route["model"],
                    model_key=route.get("model_key") or "",
                    usage=res.get("usage") or {},
                    source_scene="pack_demo",
                    billing_source=route.get("billing_source") or "platform_credits",
                )
        except Exception:
            live_text = ""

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
    state["deliverables"] = [item, *(state.get("deliverables") or [])][:30]
    saved = ctn.store.save_pack_demo_state(p.tenant_id, pack_slug, state)

    if body.project_id and ctn.store.get_project(body.project_id, tenant_id=p.tenant_id):
        ctn.store.create_project_deliverable(
            body.project_id,
            p.tenant_id,
            {
                "title": item["title"],
                "kind": "pack_output",
                "content": item["content"],
                "created_by": p.username,
            },
        )
    _audit(ctn, request, p, "demo.run", item["id"], f"运行行业包 Demo 流程：{body.workflow_id}", sku_id=body.sku_id)
    return {"deliverable": item, "demo": saved}


@workbench.post("/demo/{pack_slug}/deliverables/{deliverable_id}/revise")
def revise_pack_demo(pack_slug: Identifier, deliverable_id: str, body: DemoReviseBody, p: Reader, ctn: Store):
    from app.core.pack_demo import revise_demo_deliverable

    state = _get_or_init_demo_state(ctn, p.tenant_id, pack_slug)
    item = next((d for d in state.get("deliverables", []) if d["id"] == deliverable_id), None)
    if not item:
        raise err("NOT_FOUND", "体验交付物不存在")
    revise_demo_deliverable(item, body.content, body.reason)
    saved = ctn.store.save_pack_demo_state(p.tenant_id, pack_slug, state)
    return {"deliverable": item, "demo": saved}


@workbench.post("/demo/{pack_slug}/deliverables/{deliverable_id}/decide")
def decide_pack_demo(pack_slug: Identifier, deliverable_id: str, body: DemoDecideBody, request: Request, p: Reader, ctn: Store):
    from app.core.pack_demo import decide_demo_deliverable

    state = _get_or_init_demo_state(ctn, p.tenant_id, pack_slug)
    item = next((d for d in state.get("deliverables", []) if d["id"] == deliverable_id), None)
    if not item:
        raise err("NOT_FOUND", "体验交付物不存在")
    ok, msg = decide_demo_deliverable(
        item,
        decision=body.decision,
        decided_by=p.display_name or p.username,
        payload_hash=body.payload_hash,
        note=body.note,
    )
    if not ok:
        raise err("PACK_STATE_CONFLICT", msg, status=409)
    saved = ctn.store.save_pack_demo_state(p.tenant_id, pack_slug, state)
    # 若曾推送到 Argi IM，同步在群内回发审批结论
    if item.get("im_channel_id") and ctn.store.get_im_channel(item["im_channel_id"]):
        verb = "✅ 已批准交付" if body.decision == "approve" else "❌ 已驳回修改"
        ctn.store.add_im_message(
            tenant_id=p.tenant_id,
            channel_id=item["im_channel_id"],
            sender_type="bot",
            sender_id="pack-approver",
            sender_name="行业包审批官",
            sender_avatar="#10B981",
            msg_type="text",
            content=f"{verb}：**{item['title']}**（v{item['revision']}）\n审批人：{p.display_name or p.username}｜意见：{item.get('note') or '无'}",
        )
    _audit(ctn, request, p, "demo.decide", deliverable_id, f"行业包 Demo 审批：{body.decision}", note=body.note)
    return {"deliverable": item, "demo": saved}


@workbench.post("/demo/{pack_slug}/deliverables/{deliverable_id}/push-im")
def push_pack_demo_to_im(pack_slug: Identifier, deliverable_id: str, body: DemoPushImBody, p: Reader, ctn: Store):
    from app.core.im_demo_seed import seed_im_demo_organization

    state = _get_or_init_demo_state(ctn, p.tenant_id, pack_slug)
    item = next((d for d in state.get("deliverables", []) if d["id"] == deliverable_id), None)
    if not item:
        raise err("NOT_FOUND", "体验交付物不存在")

    target_cid = body.channel_id.strip()
    if not target_cid:
        groups = [c for c in ctn.store.list_im_channels(tenant_id=p.tenant_id) if (c.get("kind") or "group") == "group"]
        if groups:
            target_cid = groups[0]["id"]
        else:
            seeded = seed_im_demo_organization(ctn, p.tenant_id, p.user_id, p.username)
            target_cid = seeded["group_channel_id"]

    ch = ctn.store.get_im_channel(target_cid)
    if not ch or ch["tenant_id"] != p.tenant_id:
        raise err("NOT_FOUND", "目标 Argi IM 群聊不存在")

    msg = ctn.store.add_im_message(
        tenant_id=p.tenant_id,
        channel_id=target_cid,
        sender_type="bot",
        sender_id="pack-approver",
        sender_name="行业包审批官",
        sender_avatar="#10B981",
        msg_type="pack_approval",
        content=(
            f"📋 **行业包待审批交付物**：{item['title']}\n"
            f"- 关联商品：{item.get('sku_name') or item.get('sku_id')}\n"
            f"- 版本哈希：`v{item['revision']} · {item['payload_hash'][:12]}...`\n"
            f"- 请负责人直接点击下方「批准交付」或「驳回修改」，审批结果将实时回写行业包。"
        ),
        meta={
            "pack_slug": pack_slug,
            "deliverable_id": item["id"],
            "title": item["title"],
            "sku_id": item.get("sku_id", ""),
            "revision": item["revision"],
            "payload_hash": item["payload_hash"],
            "status": item["status"],
            "is_demo_sample": True,
        },
    )
    item["im_channel_id"] = target_cid
    item["im_message_id"] = msg["id"]
    saved = ctn.store.save_pack_demo_state(p.tenant_id, pack_slug, state)
    return {"ok": True, "channel_id": target_cid, "channel_name": ch["name"], "message_id": msg["id"], "deliverable": item, "demo": saved}


@workbench.post("/demo/{pack_slug}/skus/{sku_id}/fact-card")
def update_demo_fact_card(pack_slug: Identifier, sku_id: str, body: DemoFactCardBody, p: Reader, ctn: Store):
    state = _get_or_init_demo_state(ctn, p.tenant_id, pack_slug)
    sku = next((s for s in state.get("skus", []) if s["sku_id"] == sku_id), None)
    if not sku:
        raise err("NOT_FOUND", "样例 SKU 不存在")
    fc = sku.setdefault("fact_card", {})
    fc["verified_claims"] = [x.strip() for x in body.verified_claims if x.strip()]
    fc["forbidden_claims"] = [x.strip() for x in body.forbidden_claims if x.strip()]
    saved = ctn.store.save_pack_demo_state(p.tenant_id, pack_slug, state)
    return {"sku": sku, "demo": saved}


@workbench.post("/demo/{pack_slug}/reset")
def reset_pack_demo(pack_slug: Identifier, p: Reader, ctn: Store):
    from app.core.pack_demo import build_initial_demo_state

    ctn.store.delete_pack_demo_state(p.tenant_id, pack_slug)
    state = build_initial_demo_state()
    saved = ctn.store.save_pack_demo_state(p.tenant_id, pack_slug, state)
    return {"demo": saved}


router.include_router(admin)
router.include_router(workbench)
