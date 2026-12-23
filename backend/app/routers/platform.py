"""P1 平台基础设施开关与治理接口（/api/admin/platform/*）：
1. C 端自助注册 / 邀请码 / 手机号短信登录配置与邀请码池管理
2. 对象存储（本地 / 阿里云 OSS / Cloudflare R2 / 腾讯云 COS / S3 / MinIO）开关、配置与连通探活
3. 安全方案 B（每用户独立短生命周期沙箱容器）开关、配额配置与实例全生命周期管理
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import DEFAULT_TENANT_ID, Principal
from app.routers.auth import get_platform_auth_config
from app.routers.deps import get_client_ip, get_container, require_perm, resolve_admin_scope_tenant

router = APIRouter(prefix="/api/admin/platform", tags=["平台基础设施开关"])


# -------------------- 1. C 端注册 / 邀请码 / 手机号登录配置 --------------------
class UpdateAuthConfigBody(BaseModel):
    allow_self_register: bool | None = None
    require_invite_code: bool | None = None
    allow_phone_login: bool | None = None
    auto_create_on_phone_login: bool | None = None
    default_tenant_id: str | None = None
    default_role_id: str | None = None
    sms_provider: str | None = None
    sms_webhook_url: str | None = None
    sms_api_key: str | None = None
    sms_sign_name: str | None = None
    sms_template_code: str | None = None


class CreateInviteCodeBody(BaseModel):
    tenant_id: str = DEFAULT_TENANT_ID
    role_id: str = "member"
    max_uses: int = 10
    expires_days: int = 30
    note: str = ""
    code: str = ""


class UpdateInviteCodeBody(BaseModel):
    status: str = Field(..., pattern="^(active|revoked)$")


@router.get("/auth-config")
def get_auth_config(
    _: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    cfg = get_platform_auth_config(ctn)
    masked = dict(cfg)
    raw_k = str(cfg.get("sms_api_key") or "")
    masked["has_sms_key"] = bool(raw_k)
    masked["sms_api_key"] = f"{raw_k[:4]}••••{raw_k[-4:]}" if len(raw_k) >= 10 else ("••••••" if raw_k else "")
    return {"config": masked}


@router.put("/auth-config")
def update_auth_config(
    body: UpdateAuthConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    patch: dict[str, Any] = {}
    for k, v in body.model_dump().items():
        if v is None:
            continue
        if k == "sms_api_key" and "••" in str(v):
            continue
        if k == "default_role_id" and v == "super_admin":
            raise err("CONFIG_INVALID", "自助注册默认角色不允许设为平台超级管理员")
        patch[k] = v
    if "allow_self_register" in patch:
        ctn.store.set_setting("platform_features", "self_register", bool(patch["allow_self_register"]))
    if "allow_phone_login" in patch:
        ctn.store.set_setting("platform_features", "phone_sms_login", bool(patch["allow_phone_login"]))
    if patch:
        ctn.store.set_settings_bulk("platform_auth", patch)
    ctn.record_audit(
        principal,
        action="platform.auth_config.update",
        target_type="platform",
        target_id="auth_config",
        summary=f"更新注册与手机号登录开关配置（自助注册={patch.get('allow_self_register')}, 手机登录={patch.get('allow_phone_login')}）",
        detail={"fields": list(patch.keys())},
        ip=get_client_ip(request),
    )
    return get_auth_config(principal, ctn)


@router.get("/invite-codes")
def list_invite_codes(
    request: Request,
    tenant_id: str | None = None,
    status: str | None = None,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_invite_codes(tenant_id=scope, status=status)
    return {"items": items, "total": len(items)}


@router.post("/invite-codes")
def create_invite_code(
    body: CreateInviteCodeBody,
    request: Request,
    principal: Principal = Depends(require_perm("user.write", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    tid = body.tenant_id if principal.is_super_admin else principal.tenant_id
    role_id = body.role_id if body.role_id != "super_admin" else "member"
    item = ctn.store.create_invite_code(
        tenant_id=tid,
        role_id=role_id,
        max_uses=body.max_uses,
        expires_days=body.expires_days,
        note=body.note,
        code=body.code,
        created_by=principal.username,
    )
    ctn.record_audit(
        principal,
        action="platform.invite.create",
        target_type="invite_code",
        target_id=item["id"],
        summary=f"签发邀请码 {item['code']}（租户 {tid}，限用 {item['max_uses']} 次）",
        tenant_id=tid,
        ip=get_client_ip(request),
    )
    return {"item": item}


@router.patch("/invite-codes/{iid}")
def update_invite_code(
    iid: str,
    body: UpdateInviteCodeBody,
    request: Request,
    principal: Principal = Depends(require_perm("user.write", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    item = ctn.store.update_invite_code_status(iid, body.status)
    if not item:
        raise err("NOT_FOUND", "邀请码不存在")
    ctn.record_audit(
        principal,
        action="platform.invite.update",
        target_type="invite_code",
        target_id=iid,
        summary=f"邀请码 {item['code']} 状态变更为 {body.status}",
        ip=get_client_ip(request),
    )
    return {"item": item}


@router.delete("/invite-codes/{iid}")
def delete_invite_code(
    iid: str,
    request: Request,
    principal: Principal = Depends(require_perm("user.write", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    ok = ctn.store.delete_invite_code(iid)
    if not ok:
        raise err("NOT_FOUND", "邀请码不存在")
    ctn.record_audit(
        principal,
        action="platform.invite.delete",
        target_type="invite_code",
        target_id=iid,
        summary=f"删除邀请码 {iid}",
        ip=get_client_ip(request),
    )
    return {"id": iid, "deleted": True}


# -------------------- 2. 对象存储 OSS / R2 / S3 / COS / MinIO --------------------
class UpdateStorageConfigBody(BaseModel):
    enabled: bool | None = None
    provider: str | None = None
    endpoint: str | None = None
    region: str | None = None
    bucket: str | None = None
    access_key_id: str | None = None
    secret_access_key: str | None = None
    public_base_url: str | None = None
    key_prefix: str | None = None
    path_style: bool | None = None


@router.get("/storage-config")
def get_storage_config(
    _: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    return {"config": ctn.storage.get_config(mask_secret=True)}


@router.put("/storage-config")
def save_storage_config(
    body: UpdateStorageConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    cfg = ctn.storage.save_config(body.model_dump())
    ctn.record_audit(
        principal,
        action="platform.storage.update",
        target_type="storage",
        target_id=str(cfg.get("provider") or "local"),
        summary=f"更新对象存储配置（启用={cfg.get('enabled')}, 驱动={cfg.get('provider')}）",
        ip=get_client_ip(request),
    )
    return {"config": cfg}


@router.post("/storage-test")
def test_storage_connection(
    body: UpdateStorageConfigBody | None = None,
    _: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    return ctn.storage.test_connection(body.model_dump() if body else None)


# -------------------- 3. 安全方案 B：每用户独立短生命周期沙箱容器 --------------------
class UpdateSandboxBConfigBody(BaseModel):
    enabled: bool | None = None
    image: str | None = None
    cpus: str | None = None
    mem_limit: str | None = None
    pids_limit: int | None = None
    ttl_minutes: int | None = None
    max_concurrent_containers: int | None = None
    network_mode: str | None = None
    allow_roles: list[str] | None = None


class ProvisionSandboxBody(BaseModel):
    tenant_id: str = DEFAULT_TENANT_ID
    user_id: str = ""
    username: str = "demo_member"


@router.get("/sandbox-config")
def get_sandbox_b_config(
    _: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    return {
        "config": ctn.sandbox_b.get_config(),
        "runtime": ctn.sandbox_b.docker_runtime_status(),
    }


@router.put("/sandbox-config")
def save_sandbox_b_config(
    body: UpdateSandboxBConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    cfg = ctn.sandbox_b.save_config(body.model_dump())
    ctn.record_audit(
        principal,
        action="platform.sandbox_b.update",
        target_type="sandbox",
        target_id="sandbox_b",
        summary=f"更新方案 B 独立沙箱配置（启用={cfg.get('enabled')}, 镜像={cfg.get('image')}, 上限={cfg.get('max_concurrent_containers')}）",
        ip=get_client_ip(request),
    )
    return {"config": cfg, "runtime": ctn.sandbox_b.docker_runtime_status()}


@router.get("/sandbox-instances")
def list_sandbox_instances(
    request: Request,
    tenant_id: str | None = None,
    status: str | None = None,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_sandbox_instances(tenant_id=scope, status=status)
    return {"items": items, "total": len(items), "runtime": ctn.sandbox_b.docker_runtime_status()}


@router.post("/sandbox-instances/provision")
def provision_sandbox_instance(
    body: ProvisionSandboxBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    try:
        inst = ctn.sandbox_b.provision_for_user(
            tenant_id=body.tenant_id if principal.is_super_admin else principal.tenant_id,
            user_id=body.user_id or f"U-{body.username}",
            username=body.username.strip() or "member",
        )
    except Exception as exc:
        raise err("CONFIG_INVALID", str(exc))
    ctn.record_audit(
        principal,
        action="platform.sandbox_b.provision",
        target_type="sandbox",
        target_id=inst["id"],
        summary=f"为用户 {inst['username']} 创建短生命周期沙箱实例 {inst['container_name']}（{inst['status']}）",
        ip=get_client_ip(request),
    )
    return {"item": inst}


@router.post("/sandbox-instances/{sid}/stop")
def stop_sandbox_instance(
    sid: str,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    inst = ctn.sandbox_b.stop_instance(sid)
    if not inst:
        raise err("NOT_FOUND", "沙箱实例不存在")
    ctn.record_audit(
        principal,
        action="platform.sandbox_b.stop",
        target_type="sandbox",
        target_id=sid,
        summary=f"停止并回收沙箱实例 {inst['container_name']}",
        ip=get_client_ip(request),
    )
    return {"item": inst}


@router.post("/sandbox-instances/reap")
def reap_sandbox_instances(
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    reaped = ctn.sandbox_b.reap_expired()
    ctn.record_audit(
        principal,
        action="platform.sandbox_b.reap",
        target_type="sandbox",
        target_id="reap",
        summary=f"清理过期沙箱实例：{reaped} 个",
        ip=get_client_ip(request),
    )
    return {"ok": True, "reaped": reaped}
