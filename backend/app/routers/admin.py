"""ArgiAI 企业级后台管理系统全量接口（/api/admin/*）。

支持：
- 多租户严格隔离（超管支持全平台视角/切换任意租户，租户管理员严格限定本租户）
- 24 项细粒度 RBAC 权限校验与自定义角色管理
- 10 项全局/租户级能力开关与 ThinPolicy 安全规则实时热更新
- 全量记录与数据资产管理（会话/消息/任务/运行/回执/产物/高危审批/记忆/租户文件/社区收藏报名）
- 系统设置、已吊销 JWT 运维、MySQL 16 表健康监控与全量操作审计日志
"""
from __future__ import annotations

import re
import time
import uuid
from typing import Any

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile
from pydantic import BaseModel, Field

from app.core.cms_catalog import (
    CMS_MODULES_CATALOG,
    VALID_CMS_MODULES,
    sanitize_rich_html,
    sync_community_catalog,
)
from app.core.container import Container
from app.core.errors import err
from app.core.model_catalog import (
    ICON_CATALOG,
    PROVIDER_PRESETS,
    infer_model_capabilities,
    infer_model_group,
    infer_model_icon,
    is_likely_non_chat_model,
    prettify_model_name,
)
from app.core.rbac import (
    ALL_PERMISSION_CODES,
    DEFAULT_FEATURES,
    DEFAULT_QUOTAS,
    DEFAULT_TENANT_ID,
    FEATURE_CATALOG,
    PERMISSION_CATALOG,
    Principal,
)
from app.core.security import hash_password
from app.routers.deps import get_client_ip, get_container, require_perm, resolve_admin_scope_tenant
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/admin", tags=["后台管理系统 (/admin)"])

_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,48}$")
_USERNAME_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{1,48}$")


# -------------------- Request Schemas --------------------
class CreateTenantBody(BaseModel):
    slug: str = Field(..., min_length=2, max_length=48)
    name: str = Field(..., min_length=1, max_length=100)
    plan: str = "pro"
    notes: str = ""
    quota: dict[str, int] | None = None
    features: dict[str, bool] | None = None
    config: dict[str, Any] | None = None
    init_admin_username: str | None = None
    init_admin_password: str | None = None
    init_admin_display_name: str | None = None


class UpdateTenantBody(BaseModel):
    name: str | None = None
    status: str | None = None          # active | suspended
    plan: str | None = None            # starter | pro | enterprise
    notes: str | None = None
    quota: dict[str, int] | None = None
    features: dict[str, bool] | None = None
    config: dict[str, Any] | None = None


class CreateUserBody(BaseModel):
    username: str = Field(..., min_length=2, max_length=48)
    password: str = Field(..., min_length=6, max_length=128)
    tenant_id: str | None = None
    role_id: str = "member"
    display_name: str = ""
    role_title: str = ""
    email: str = ""
    bio: str = ""
    avatar_color: str = "#7C3AED"


class UpdateUserBody(BaseModel):
    tenant_id: str | None = None
    role_id: str | None = None
    display_name: str | None = None
    role_title: str | None = None
    email: str | None = None
    bio: str | None = None
    avatar_color: str | None = None
    status: str | None = None          # active | disabled


class ResetPasswordBody(BaseModel):
    new_password: str = Field(..., min_length=6, max_length=128)


class CreateRoleBody(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=64)
    description: str = ""
    tenant_id: str | None = None
    permissions: list[str] = Field(default_factory=list)


class UpdateRoleBody(BaseModel):
    name: str | None = None
    description: str | None = None
    permissions: list[str] | None = None


class FeaturesPatchBody(BaseModel):
    features: dict[str, bool] = Field(default_factory=dict)
    reset: bool = False


class SecurityPolicyBody(BaseModel):
    require_approval_on_overwrite: bool | None = None
    tools: list[str] | None = None
    dangerous_shell_patterns: list[str] | None = None
    require_approval_on_mcp_write_keywords: list[str] | None = None


class AdminCreateMemoryBody(BaseModel):
    tenant_id: str | None = None
    scope: str = "personal"
    content: str = Field(..., min_length=1)
    candidate: bool = False


class AdminUpdateMemoryBody(BaseModel):
    scope: str | None = None
    content: str | None = None


class AdminWriteFileBody(BaseModel):
    tenant_id: str | None = None
    path: str = Field(..., min_length=1)
    content: str = ""


class AdminMkdirBody(BaseModel):
    tenant_id: str | None = None
    path: str = Field(..., min_length=1)


class SystemSettingsBody(BaseModel):
    max_parallel: int | None = None
    extra_group: str | None = None
    extra_key: str | None = None
    extra_value: Any = None


class TenantModelConfigBody(BaseModel):
    enabled: bool = True
    provider_id: str = "deepseek"
    base_url: str = ""
    model: str = ""
    api_key: str = ""
    reset: bool = False


class TenantModelProbeBody(BaseModel):
    base_url: str | None = None
    model: str | None = None
    api_key: str | None = None


class CreateCmsContentBody(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    module: str = "community"
    section_route: str = ""
    source_route: str = ""
    kind: str = "资讯"
    summary: str = ""
    body: str = ""
    body_format: str = "html"
    cover_url: str = ""
    link_url: str = ""
    tags: list[str] = Field(default_factory=list)
    status: str = "published"
    status_label: str = ""
    pinned: bool = False
    sort_order: int = 0
    author: str = ""


class UpdateCmsContentBody(BaseModel):
    title: str | None = None
    module: str | None = None
    section_route: str | None = None
    source_route: str | None = None
    kind: str | None = None
    summary: str | None = None
    body: str | None = None
    body_format: str | None = None
    cover_url: str | None = None
    link_url: str | None = None
    tags: list[str] | None = None
    status: str | None = None
    status_label: str | None = None
    pinned: bool | None = None
    sort_order: int | None = None
    author: str | None = None


class SyncCmsCatalogBody(BaseModel):
    restore_deleted: bool = False


# -------------------- Helpers --------------------
def _mask_setting_value(group: str, key: str, value: Any) -> Any:
    k_low = key.lower()
    # 精确匹配敏感凭证键名，避免误伤 base_credits_per_1k_tokens / max_tokens 等计费与配额参数
    is_secret_key = (
        any(w in k_low for w in ("password", "passwd", "secret", "api_key", "apikey", "private_key", "access_key", "auth_token", "access_token", "refresh_token", "bearer_token", "bot_token", "webhook_token"))
        or k_low == "token"
        or (k_low.endswith("_token") and not k_low.endswith("_tokens"))
    )
    if is_secret_key:
        return "••••••••"
    if group == "mcp" and isinstance(value, list):
        masked = []
        for item in value:
            if isinstance(item, dict):
                cp = dict(item)
                if cp.get("env"):
                    cp["env"] = {ek: "••••••" for ek in cp["env"]}
                if cp.get("headers"):
                    cp["headers"] = {hk: ("••••••" if ("auth" in hk.lower() or "key" in hk.lower()) else hv) for hk, hv in cp["headers"].items()}
                masked.append(cp)
            else:
                masked.append(item)
        return masked
    return value


def _effective_tenant_for_write(request: Request, principal: Principal, requested: str | None) -> str:
    scoped = resolve_admin_scope_tenant(request, principal, requested)
    return scoped or principal.tenant_id or DEFAULT_TENANT_ID


# -------------------- 1. 总览仪表盘与健康诊断 --------------------
@router.get("/overview")
def admin_overview(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    health = ctn.health_summary(tenant_id=scope_tid)
    tenants = ctn.store.list_tenants() if principal.is_super_admin else [t for t in [ctn.store.get_tenant(principal.tenant_id)] if t]

    tenant_summaries = []
    for t in tenants:
        st = ctn.store.stats(tenant_id=t["id"])
        tenant_summaries.append({
            "id": t["id"],
            "slug": t["slug"],
            "name": t["name"],
            "status": t["status"],
            "plan": t["plan"],
            "users": st["users"],
            "sessions": st["sessions"],
            "tasks": st["tasks"],
            "pending_approvals": st["pending_approvals"],
        })

    pending_approvals = ctn.store.list_confirmations(status="PENDING", tenant_id=scope_tid, limit=8)
    recent_audits = ctn.store.list_audit_logs(tenant_id=scope_tid, limit=12)
    recent_runs = ctn.store.list_runs(tenant_id=scope_tid, limit=8)
    usage = ctn.store.usage_analytics(tenant_id=scope_tid, days=14)

    return {
        "principal": principal.to_dict(),
        "scope_tenant_id": scope_tid or "*",
        "stats": health["stats"],
        "usage": usage,
        "db_info": health["db_info"],
        "table_counts": ctn.store.table_counts() if principal.is_super_admin else {},
        "health": {
            "db": health["db"],
            "files": health["files"],
            "hermes": health["hermes"],
            "direct": health["direct"],
            "skills": health["skills"],
            "mcp": health["mcp"],
            "default_runner": health["default_runner"],
        },
        "tenants": tenant_summaries,
        "pending_approvals": pending_approvals,
        "recent_runs": recent_runs,
        "recent_audits": recent_audits,
    }


# -------------------- 2. 租户管理 --------------------
@router.get("/tenants")
def list_tenants(
    status: str | None = None,
    q: str = "",
    principal: Principal = Depends(require_perm("tenant.read", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    if principal.is_super_admin:
        items = ctn.store.list_tenants(status=status, q=q)
    else:
        own = ctn.store.get_tenant(principal.tenant_id)
        items = [own] if own else []
    enriched = []
    for t in items:
        row = dict(t)
        row["stats"] = ctn.store.stats(tenant_id=t["id"])
        row["effective_features"] = ctn.effective_features(t["id"])
        enriched.append(row)
    return {"items": enriched, "total": len(enriched), "default_quotas": DEFAULT_QUOTAS}


@router.post("/tenants")
def create_tenant(
    body: CreateTenantBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.manage")),
    ctn: Container = Depends(get_container),
):
    slug = body.slug.strip().lower()
    if not _SLUG_RE.match(slug):
        raise err("CONFIG_INVALID", "租户标识仅允许 2-48 位小写字母、数字、连字符或下划线")
    if ctn.store.get_tenant(slug):
        raise err("TENANT_CONFLICT", f"租户标识 {slug} 已存在")
    if body.plan not in ("starter", "pro", "enterprise"):
        raise err("CONFIG_INVALID", "套餐仅支持 starter / pro / enterprise")

    tenant = ctn.store.create_tenant(
        slug=slug,
        name=body.name.strip(),
        plan=body.plan,
        quota=body.quota,
        features=body.features,
        config=body.config,
        notes=body.notes.strip(),
    )
    # 立即初始化租户隔离文件目录
    ctn.files_for_tenant(tenant["id"])

    init_user = None
    if body.init_admin_username and body.init_admin_username.strip():
        uname = body.init_admin_username.strip()
        if not _USERNAME_RE.match(uname):
            raise err("CONFIG_INVALID", "初始管理员用户名格式不合法")
        if ctn.store.get_user_by_username(uname):
            raise err("USER_CONFLICT", f"用户名 {uname} 已被占用")
        pwd = (body.init_admin_password or "").strip()
        if len(pwd) < 6:
            raise err("CONFIG_INVALID", "初始管理员密码长度不能少于 6 位")
        init_user = ctn.store.create_user(
            username=uname,
            password_hash=hash_password(pwd),
            tenant_id=tenant["id"],
            role_id="tenant_admin",
            display_name=(body.init_admin_display_name or f"{body.name.strip()} 管理员").strip(),
            role_title="租户管理员",
        )

    ctn.record_audit(
        principal,
        action="tenant.create",
        target_type="tenant",
        target_id=tenant["id"],
        summary=f"新建租户：{tenant['name']} ({tenant['slug']})",
        detail={"plan": tenant["plan"], "init_admin": init_user["username"] if init_user else None},
        tenant_id=tenant["id"],
        ip=get_client_ip(request),
    )
    return {"tenant": tenant, "init_admin": init_user}


@router.patch("/tenants/{tid}")
def update_tenant(
    tid: str,
    body: UpdateTenantBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.manage", "tenant.settings")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_tenant(tid)
    if not existing:
        raise err("TENANT_NOT_FOUND")
    if not principal.is_super_admin and existing["id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权修改其他租户配置")

    patch: dict[str, Any] = {}
    if body.name is not None and body.name.strip():
        patch["name"] = body.name.strip()
    if body.notes is not None:
        patch["notes"] = body.notes.strip()
    if body.config is not None:
        patch["config"] = body.config
    if body.features is not None:
        patch["features"] = body.features

    # 仅平台超管可修改租户启停状态、套餐与配额
    if body.status is not None:
        if not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "仅平台超级管理员可启停租户")
        if body.status not in ("active", "suspended"):
            raise err("CONFIG_INVALID", "租户状态仅支持 active 或 suspended")
        if existing["id"] == DEFAULT_TENANT_ID and body.status == "suspended":
            raise err("TENANT_CONFLICT", "默认主租户不允许暂停服务")
        patch["status"] = body.status
    if body.plan is not None:
        if not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "仅平台超级管理员可调整租户套餐")
        if body.plan not in ("starter", "pro", "enterprise"):
            raise err("CONFIG_INVALID", "套餐仅支持 starter / pro / enterprise")
        patch["plan"] = body.plan
    if body.quota is not None:
        if not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "仅平台超级管理员可调整租户配额")
        patch["quota"] = {k: max(1, int(v)) for k, v in body.quota.items() if k in DEFAULT_QUOTAS}

    updated = ctn.store.update_tenant(existing["id"], patch)
    ctn.record_audit(
        principal,
        action="tenant.update",
        target_type="tenant",
        target_id=existing["id"],
        summary=f"更新租户配置：{existing['name']} ({', '.join(patch.keys()) or '无变更'})",
        detail={"fields": list(patch.keys()), "status": patch.get("status"), "plan": patch.get("plan")},
        tenant_id=existing["id"],
        ip=get_client_ip(request),
    )
    return {"tenant": updated}


@router.delete("/tenants/{tid}")
def delete_tenant(
    tid: str,
    request: Request,
    force: bool = False,
    principal: Principal = Depends(require_perm("tenant.manage")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_tenant(tid)
    if not existing:
        raise err("TENANT_NOT_FOUND")
    if existing["id"] == DEFAULT_TENANT_ID:
        raise err("TENANT_CONFLICT", "默认主租户不允许删除")
    user_cnt = ctn.store.count_users(tenant_id=existing["id"])
    if user_cnt > 0 and not force:
        raise err("TENANT_CONFLICT", f"该租户下仍有 {user_cnt} 名用户，请先清理用户或使用强制删除")
    if force:
        for u in ctn.store.list_users(tenant_id=existing["id"]):
            ctn.store.delete_user(u["id"])
        for s in ctn.store.list_sessions(tenant_id=existing["id"], include_deleted=True):
            ctn.store.hard_delete_session(s["id"])
        for t in ctn.store.list_tasks(tenant_id=existing["id"], include_deleted=True):
            ctn.store.hard_delete_task(t["id"])
        for m in ctn.store.list_memories(tenant_id=existing["id"]):
            ctn.store.delete_memory(m["id"])
    ctn.store.delete_tenant(existing["id"])
    ctn.record_audit(
        principal,
        action="tenant.delete",
        target_type="tenant",
        target_id=existing["id"],
        summary=f"删除租户：{existing['name']} (force={force})",
        tenant_id=DEFAULT_TENANT_ID,
        ip=get_client_ip(request),
    )
    return {"id": existing["id"], "deleted": True}


# -------------------- 3. 用户与账号管理 --------------------
@router.get("/users")
def list_users(
    request: Request,
    tenant_id: str | None = None,
    role_id: str | None = None,
    status: str | None = None,
    q: str = "",
    principal: Principal = Depends(require_perm("user.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    users = ctn.store.list_users(tenant_id=scope_tid, role_id=role_id, status=status, q=q)
    role_map = {r["id"]: r["name"] for r in ctn.store.list_roles()}
    tenant_map = {t["id"]: t["name"] for t in ctn.store.list_tenants()}
    for u in users:
        u["role_name"] = role_map.get(u["role_id"], u["role_id"])
        u["tenant_name"] = tenant_map.get(u["tenant_id"], u["tenant_id"])
    return {"items": users, "total": len(users)}


@router.post("/users")
def create_user(
    body: CreateUserBody,
    request: Request,
    principal: Principal = Depends(require_perm("user.write")),
    ctn: Container = Depends(get_container),
):
    uname = body.username.strip()
    if not _USERNAME_RE.match(uname):
        raise err("CONFIG_INVALID", "用户名仅允许 2-48 位字母、数字、点、下划线或连字符")
    if ctn.store.get_user_by_username(uname):
        raise err("USER_CONFLICT", f"用户名 {uname} 已存在")

    target_tid = _effective_tenant_for_write(request, principal, body.tenant_id)
    tenant = ctn.store.get_tenant(target_tid)
    if not tenant:
        raise err("TENANT_NOT_FOUND")
    max_users = int((tenant.get("quota") or {}).get("max_users") or 0)
    if max_users > 0 and ctn.store.count_users(tenant_id=target_tid) >= max_users:
        raise err("QUOTA_EXCEEDED", f"租户「{tenant['name']}」用户数已达上限（{max_users}）")

    role = ctn.store.get_role(body.role_id)
    if not role:
        raise err("ROLE_NOT_FOUND")
    if not principal.is_super_admin:
        if role["id"] == "super_admin" or "*" in role["permissions"] or "tenant.manage" in role["permissions"]:
            raise err("AUTH_FORBIDDEN", "租户管理员无权分配平台超级管理员或跨租户权限角色")

    user = ctn.store.create_user(
        username=uname,
        password_hash=hash_password(body.password.strip()),
        tenant_id=target_tid,
        role_id=role["id"],
        display_name=(body.display_name or uname).strip(),
        role_title=(body.role_title or role["name"]).strip(),
        email=body.email.strip(),
        bio=body.bio.strip() or "ArgiAI 平台成员",
        avatar_color=body.avatar_color.strip() or "#7C3AED",
    )
    ctn.record_audit(
        principal,
        action="user.create",
        target_type="user",
        target_id=user["id"],
        summary=f"新建用户：{user['username']}（角色：{role['name']}，租户：{tenant['name']}）",
        detail={"username": user["username"], "role_id": role["id"], "tenant_id": target_tid},
        tenant_id=target_tid,
        ip=get_client_ip(request),
    )
    return {"user": user}


@router.patch("/users/{uid}")
def update_user(
    uid: str,
    body: UpdateUserBody,
    request: Request,
    principal: Principal = Depends(require_perm("user.write")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_user(uid, tenant_id=scope_tid)
    if not existing:
        raise err("USER_NOT_FOUND")

    patch: dict[str, Any] = {}
    if body.display_name is not None and body.display_name.strip():
        patch["display_name"] = body.display_name.strip()[:48]
    if body.role_title is not None:
        patch["role_title"] = body.role_title.strip()[:48]
    if body.email is not None:
        patch["email"] = body.email.strip()[:120]
    if body.bio is not None:
        patch["bio"] = body.bio.strip()[:200]
    if body.avatar_color is not None and body.avatar_color.strip().startswith("#"):
        patch["avatar_color"] = body.avatar_color.strip()[:16]

    if body.tenant_id is not None and body.tenant_id != existing["tenant_id"]:
        if not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "仅平台超级管理员可迁移用户所属租户")
        if not ctn.store.get_tenant(body.tenant_id):
            raise err("TENANT_NOT_FOUND")
        patch["tenant_id"] = body.tenant_id

    if body.role_id is not None and body.role_id != existing["role_id"]:
        role = ctn.store.get_role(body.role_id)
        if not role:
            raise err("ROLE_NOT_FOUND")
        if not principal.is_super_admin and (role["id"] == "super_admin" or "*" in role["permissions"] or "tenant.manage" in role["permissions"]):
            raise err("AUTH_FORBIDDEN", "无权提升用户为平台超管角色")
        if existing["role_id"] == "super_admin" and body.role_id != "super_admin":
            if ctn.store.count_users(role_id="super_admin", status="active") <= 1:
                raise err("USER_CONFLICT", "至少需保留一名启用状态的平台超级管理员")
        patch["role_id"] = role["id"]

    if body.status is not None and body.status != existing["status"]:
        if body.status not in ("active", "disabled"):
            raise err("CONFIG_INVALID", "用户状态仅支持 active 或 disabled")
        if existing["id"] == principal.user_id and body.status == "disabled":
            raise err("USER_CONFLICT", "不能禁用当前正在操作的自身账号")
        if existing["role_id"] == "super_admin" and body.status == "disabled":
            if ctn.store.count_users(role_id="super_admin", status="active") <= 1:
                raise err("USER_CONFLICT", "不能禁用最后一名平台超级管理员")
        patch["status"] = body.status

    updated = ctn.store.update_user(existing["id"], patch)
    ctn.record_audit(
        principal,
        action="user.update",
        target_type="user",
        target_id=existing["id"],
        summary=f"更新用户 {existing['username']}（{', '.join(patch.keys()) or '无变更'}）",
        detail=patch,
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"user": updated}


@router.post("/users/{uid}/reset-password")
def admin_reset_password(
    uid: str,
    body: ResetPasswordBody,
    request: Request,
    principal: Principal = Depends(require_perm("user.write")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_user(uid, tenant_id=scope_tid)
    if not existing:
        raise err("USER_NOT_FOUND")
    if not principal.is_super_admin and existing["role_id"] == "super_admin":
        raise err("AUTH_FORBIDDEN", "无权重置平台超级管理员密码")
    encoded = hash_password(body.new_password.strip())
    ctn.auth.set_password_hash(encoded, username=existing["username"])
    if existing["username"] == ctn.auth.username:
        ctn.store.set_setting("auth", "password_hash", encoded)
    ctn.record_audit(
        principal,
        action="user.reset_password",
        target_type="user",
        target_id=existing["id"],
        summary=f"管理员重置用户 {existing['username']} 的登录密码",
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"ok": True, "user_id": existing["id"]}


@router.post("/users/{uid}/force-logout")
def admin_force_logout(
    uid: str,
    request: Request,
    principal: Principal = Depends(require_perm("user.write")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_user(uid, tenant_id=scope_tid)
    if not existing:
        raise err("USER_NOT_FOUND")
    nbf = int(time.time()) + 1
    ctn.store.update_user(existing["id"], {"preferences": {"token_not_before": nbf}})
    ctn.record_audit(
        principal,
        action="user.force_logout",
        target_type="user",
        target_id=existing["id"],
        summary=f"强制用户 {existing['username']} 全终端下线（既有 JWT 立即失效）",
        detail={"token_not_before": nbf},
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"ok": True, "user_id": existing["id"], "token_not_before": nbf}


@router.delete("/users/{uid}")
def delete_user(
    uid: str,
    request: Request,
    principal: Principal = Depends(require_perm("user.write")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_user(uid, tenant_id=scope_tid)
    if not existing:
        raise err("USER_NOT_FOUND")
    if existing["id"] == principal.user_id:
        raise err("USER_CONFLICT", "不能删除当前登录账号自身")
    if existing["role_id"] == "super_admin":
        if not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "无权删除平台超级管理员")
        if ctn.store.count_users(role_id="super_admin") <= 1:
            raise err("USER_CONFLICT", "不能删除最后一名平台超级管理员")
    ctn.store.delete_user(existing["id"])
    ctn.record_audit(
        principal,
        action="user.delete",
        target_type="user",
        target_id=existing["id"],
        summary=f"删除用户账号：{existing['username']}",
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"id": existing["id"], "deleted": True}


# -------------------- 4. RBAC 角色与权限矩阵 --------------------
@router.get("/roles")
def list_roles(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("role.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    roles = ctn.store.list_roles(tenant_id=scope_tid)
    for r in roles:
        r["user_count"] = ctn.store.count_users(tenant_id=scope_tid, role_id=r["id"])
    return {
        "items": roles,
        "total": len(roles),
        "permission_catalog": PERMISSION_CATALOG,
    }


@router.post("/roles")
def create_role(
    body: CreateRoleBody,
    request: Request,
    principal: Principal = Depends(require_perm("role.write")),
    ctn: Container = Depends(get_container),
):
    valid_set = set(ALL_PERMISSION_CODES) | {"*"}
    perms = [p for p in body.permissions if p in valid_set]
    if not principal.is_super_admin:
        if "*" in perms or "tenant.manage" in perms or "capability.manage" in perms:
            raise err("AUTH_FORBIDDEN", "租户角色不允许授予平台级超管权限")
    target_tid = "*" if (principal.is_super_admin and (not body.tenant_id or body.tenant_id == "*")) else _effective_tenant_for_write(request, principal, body.tenant_id)
    rid = body.id.strip() if body.id and body.id.strip() else None
    if rid and ctn.store.get_role(rid):
        raise err("ROLE_CONFLICT", f"角色 ID {rid} 已存在")
    role = ctn.store.create_role(
        role_id=rid,
        name=body.name.strip(),
        description=body.description.strip(),
        tenant_id=target_tid,
        permissions=perms,
    )
    ctn.record_audit(
        principal,
        action="role.create",
        target_type="role",
        target_id=role["id"],
        summary=f"新建角色：{role['name']}（{len(perms)} 项权限）",
        detail={"permissions": perms, "tenant_id": target_tid},
        tenant_id=DEFAULT_TENANT_ID if target_tid == "*" else target_tid,
        ip=get_client_ip(request),
    )
    return {"role": role}


@router.patch("/roles/{rid}")
def update_role(
    rid: str,
    body: UpdateRoleBody,
    request: Request,
    principal: Principal = Depends(require_perm("role.write")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_role(rid)
    if not existing:
        raise err("ROLE_NOT_FOUND")
    if not principal.is_super_admin and existing["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权修改系统内置角色或其他租户角色")
    if existing["id"] == "super_admin" and body.permissions is not None and "*" not in body.permissions:
        raise err("ROLE_CONFLICT", "平台超级管理员角色必须保留全部通配权限 (*)")
    patch: dict[str, Any] = {}
    if body.name is not None and body.name.strip():
        patch["name"] = body.name.strip()
    if body.description is not None:
        patch["description"] = body.description.strip()
    if body.permissions is not None:
        valid_set = set(ALL_PERMISSION_CODES) | {"*"}
        perms = [p for p in body.permissions if p in valid_set]
        if not principal.is_super_admin and ("*" in perms or "tenant.manage" in perms or "capability.manage" in perms):
            raise err("AUTH_FORBIDDEN", "无权为角色授予平台级超管权限")
        patch["permissions"] = perms
    updated = ctn.store.update_role(rid, patch)
    ctn.record_audit(
        principal,
        action="role.update",
        target_type="role",
        target_id=rid,
        summary=f"更新角色权限：{existing['name']}",
        detail=patch,
        tenant_id=principal.tenant_id,
        ip=get_client_ip(request),
    )
    return {"role": updated}


@router.delete("/roles/{rid}")
def delete_role(
    rid: str,
    request: Request,
    principal: Principal = Depends(require_perm("role.write")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_role(rid)
    if not existing:
        raise err("ROLE_NOT_FOUND")
    if existing["is_system"]:
        raise err("ROLE_CONFLICT", "系统内置角色不可删除")
    if not principal.is_super_admin and existing["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权删除其他租户角色")
    if ctn.store.count_users(role_id=rid) > 0:
        raise err("ROLE_CONFLICT", "该角色下仍有绑定用户，请先调整用户角色后再删除")
    ctn.store.delete_role(rid)
    ctn.record_audit(
        principal,
        action="role.delete",
        target_type="role",
        target_id=rid,
        summary=f"删除自定义角色：{existing['name']}",
        tenant_id=principal.tenant_id,
        ip=get_client_ip(request),
    )
    return {"id": rid, "deleted": True}


# -------------------- 5. 能力开关与 ThinPolicy 安全策略治理 --------------------
@router.get("/features")
def get_features_and_policy(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("tenant.read", "tenant.settings", "capability.read")),
    ctn: Container = Depends(get_container),
):
    target_tid = _effective_tenant_for_write(request, principal, tenant_id)
    tenant = ctn.store.get_tenant(target_tid)
    if not tenant:
        raise err("TENANT_NOT_FOUND")
    return {
        "catalog": FEATURE_CATALOG,
        "global_features": ctn.global_features(),
        "tenant_id": tenant["id"],
        "tenant_name": tenant["name"],
        "tenant_overrides": tenant.get("raw_features") or {},
        "effective_features": ctn.effective_features(tenant["id"]),
        "security_policy": ctn.policy.high_risk,
    }


@router.put("/features/global")
def update_global_features(
    body: FeaturesPatchBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    clean = {k: bool(v) for k, v in body.features.items() if k in DEFAULT_FEATURES}
    if clean:
        ctn.store.set_settings_bulk("platform_features", clean)
    ctn.record_audit(
        principal,
        action="feature.global.update",
        target_type="feature",
        target_id="platform",
        summary=f"更新平台全局能力开关：{clean}",
        detail=clean,
        ip=get_client_ip(request),
    )
    return {"global_features": ctn.global_features()}


@router.put("/features/tenant/{tid}")
def update_tenant_features(
    tid: str,
    body: FeaturesPatchBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_tenant(tid)
    if not existing:
        raise err("TENANT_NOT_FOUND")
    if not principal.is_super_admin and existing["id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权修改其他租户能力开关")
    if body.reset:
        ctn.store.update_tenant(existing["id"], {"replace_features": {}})
        summary = f"重置租户「{existing['name']}」能力开关为平台全局默认"
    else:
        clean = {k: bool(v) for k, v in body.features.items() if k in DEFAULT_FEATURES}
        ctn.store.update_tenant(existing["id"], {"features": clean})
        summary = f"更新租户「{existing['name']}」能力开关：{clean}"
    ctn.record_audit(
        principal,
        action="feature.tenant.update",
        target_type="feature",
        target_id=existing["id"],
        summary=summary,
        detail={"reset": body.reset, "features": body.features},
        tenant_id=existing["id"],
        ip=get_client_ip(request),
    )
    updated = ctn.store.get_tenant(existing["id"]) or existing
    return {
        "tenant_id": updated["id"],
        "tenant_overrides": updated.get("raw_features") or {},
        "effective_features": ctn.effective_features(updated["id"]),
    }


@router.put("/policy")
def update_security_policy(
    body: SecurityPolicyBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    patch: dict[str, Any] = {}
    if body.require_approval_on_overwrite is not None:
        patch["require_approval_on_overwrite"] = bool(body.require_approval_on_overwrite)
    if body.tools is not None:
        patch["tools"] = [str(x).strip() for x in body.tools if str(x).strip()]
    if body.dangerous_shell_patterns is not None:
        patch["dangerous_shell_patterns"] = [str(x) for x in body.dangerous_shell_patterns if str(x).strip()]
    if body.require_approval_on_mcp_write_keywords is not None:
        patch["require_approval_on_mcp_write_keywords"] = [str(x).strip().lower() for x in body.require_approval_on_mcp_write_keywords if str(x).strip()]
    if patch:
        ctn.store.set_settings_bulk("security_policy", patch)
        ctn.reload_policy()
    ctn.record_audit(
        principal,
        action="policy.update",
        target_type="system",
        target_id="thin_policy",
        summary="更新高危安全确认门拦截规则并热加载生效",
        detail=patch,
        ip=get_client_ip(request),
    )
    return {"security_policy": ctn.policy.high_risk}


# -------------------- 6. 全量业务记录中心（会话/消息/任务/运行/回执/产物/审批） --------------------
@router.get("/records/sessions")
def admin_list_sessions(
    request: Request,
    tenant_id: str | None = None,
    q: str = "",
    include_deleted: bool = True,
    limit: int = 100,
    principal: Principal = Depends(require_perm("session.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_sessions(q=q, tenant_id=scope_tid, include_deleted=include_deleted, limit=limit)
    for it in items:
        it["messages_count"] = len(ctn.store.list_messages(session_id=it["id"]))
        it["runs_count"] = len(ctn.store.list_runs(session_id=it["id"], limit=50))
    return {"items": items, "total": len(items)}


@router.get("/records/sessions/{sid}")
def admin_get_session(
    sid: str,
    request: Request,
    principal: Principal = Depends(require_perm("session.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    session = ctn.store.get_session(sid, tenant_id=scope_tid, include_deleted=True)
    if not session:
        raise err("SESSION_NOT_FOUND")
    return {
        "session": session,
        "messages": ctn.store.list_messages(session_id=sid),
        "runs": ctn.store.list_runs(session_id=sid, limit=30),
        "artifacts": ctn.store.list_artifacts(session_id=sid),
        "approvals": ctn.store.list_confirmations(session_id=sid),
    }


@router.post("/records/sessions/{sid}/restore")
def admin_restore_session(
    sid: str,
    request: Request,
    principal: Principal = Depends(require_perm("session.delete")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_session(sid, tenant_id=scope_tid, include_deleted=True)
    if not existing:
        raise err("SESSION_NOT_FOUND")
    updated = ctn.store.update_session(sid, {"deleted_at": None})
    ctn.record_audit(
        principal,
        action="session.restore",
        target_type="session",
        target_id=sid,
        summary=f"恢复已软删会话：{existing['title']}",
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"session": updated}


@router.delete("/records/sessions/{sid}")
def admin_delete_session(
    sid: str,
    request: Request,
    hard: bool = False,
    principal: Principal = Depends(require_perm("session.delete")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_session(sid, tenant_id=scope_tid, include_deleted=True)
    if not existing:
        raise err("SESSION_NOT_FOUND")
    if hard:
        ctn.store.hard_delete_session(sid)
    else:
        ctn.store.update_session(sid, {"deleted_at": utcnow()})
    ctn.record_audit(
        principal,
        action="session.hard_delete" if hard else "session.soft_delete",
        target_type="session",
        target_id=sid,
        summary=f"{'彻底清除' if hard else '软删除'}会话：{existing['title']}",
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"id": sid, "deleted": True, "hard": hard}


@router.get("/records/tasks")
def admin_list_tasks(
    request: Request,
    tenant_id: str | None = None,
    status: str | None = None,
    q: str = "",
    include_deleted: bool = True,
    limit: int = 100,
    principal: Principal = Depends(require_perm("task.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_tasks(status=status, q=q, tenant_id=scope_tid, include_deleted=include_deleted, limit=limit)
    for it in items:
        runs = ctn.store.list_runs(task_id=it["id"], limit=1)
        it["latest_run"] = runs[0] if runs else None
        it["artifacts_count"] = len(ctn.store.list_artifacts(task_id=it["id"]))
    return {"items": items, "total": len(items)}


@router.post("/records/tasks/{tid}/restore")
def admin_restore_task(
    tid: str,
    request: Request,
    principal: Principal = Depends(require_perm("task.delete")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_task(tid, tenant_id=scope_tid, include_deleted=True)
    if not existing:
        raise err("TASK_NOT_FOUND")
    updated = ctn.store.update_task(tid, {"deleted_at": None})
    ctn.record_audit(
        principal,
        action="task.restore",
        target_type="task",
        target_id=tid,
        summary=f"恢复已软删任务：{existing['title']}",
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"task": updated}


@router.delete("/records/tasks/{tid}")
def admin_delete_task(
    tid: str,
    request: Request,
    hard: bool = False,
    principal: Principal = Depends(require_perm("task.delete")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_task(tid, tenant_id=scope_tid, include_deleted=True)
    if not existing:
        raise err("TASK_NOT_FOUND")
    if hard:
        ctn.store.hard_delete_task(tid)
    else:
        ctn.store.update_task(tid, {"deleted_at": utcnow()})
    ctn.record_audit(
        principal,
        action="task.hard_delete" if hard else "task.soft_delete",
        target_type="task",
        target_id=tid,
        summary=f"{'彻底清除' if hard else '软删除'}任务：{existing['title']}",
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"id": tid, "deleted": True, "hard": hard}


@router.get("/records/runs")
def admin_list_runs(
    request: Request,
    tenant_id: str | None = None,
    status: str | None = None,
    limit: int = 100,
    principal: Principal = Depends(require_perm("task.read", "session.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_runs(tenant_id=scope_tid, status=status, limit=limit)
    return {"items": items, "total": len(items)}


@router.get("/records/runs/{rid}/events")
def admin_get_run_events(
    rid: str,
    principal: Principal = Depends(require_perm("task.read", "audit.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    run = ctn.store.get_run(rid, tenant_id=scope_tid)
    if not run:
        raise err("RUN_NOT_FOUND")
    return {"run": run, "events": ctn.store.list_events(rid)}


@router.post("/records/runs/{rid}/stop")
def admin_stop_run(
    rid: str,
    request: Request,
    principal: Principal = Depends(require_perm("task.write")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    run = ctn.store.get_run(rid, tenant_id=scope_tid)
    if not run:
        raise err("RUN_NOT_FOUND")
    stopped = ctn.runs.stop(rid)
    ctn.record_audit(
        principal,
        action="run.stop",
        target_type="run",
        target_id=rid,
        summary=f"管理员强制停止执行记录 {rid}",
        tenant_id=run["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"run_id": rid, "stopped": stopped}


@router.get("/records/artifacts")
def admin_list_artifacts(
    request: Request,
    tenant_id: str | None = None,
    limit: int = 150,
    principal: Principal = Depends(require_perm("task.read", "file.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_artifacts(tenant_id=scope_tid, limit=limit)
    return {"items": items, "total": len(items)}


@router.delete("/records/artifacts/{aid}")
def admin_delete_artifact(
    aid: str,
    request: Request,
    principal: Principal = Depends(require_perm("task.delete", "file.delete")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    deleted = ctn.store.delete_artifact(aid, tenant_id=scope_tid)
    if not deleted:
        raise err("NOT_FOUND", "产物记录不存在")
    ctn.record_audit(
        principal,
        action="artifact.delete",
        target_type="artifact",
        target_id=aid,
        summary=f"清理产物记录：{aid}",
        tenant_id=principal.tenant_id,
        ip=get_client_ip(request),
    )
    return {"id": aid, "deleted": True}


@router.get("/approvals")
def admin_list_approvals(
    request: Request,
    tenant_id: str | None = None,
    status: str | None = None,
    limit: int = 150,
    principal: Principal = Depends(require_perm("approval.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_confirmations(status=status, tenant_id=scope_tid, limit=limit)
    pending = sum(1 for i in items if i["status"] == "PENDING")
    return {"items": items, "total": len(items), "pending": pending}


# -------------------- 7. 数据资产管理（记忆、租户隔离文件、社区收藏与报名） --------------------
@router.get("/memories")
def admin_list_memories(
    request: Request,
    tenant_id: str | None = None,
    scope: str | None = None,
    state: str | None = None,
    q: str = "",
    principal: Principal = Depends(require_perm("memory.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.memory.list(scope=scope, state=state, q=q, tenant_id=scope_tid)
    return {"items": items, "total": len(items), "scopes": ctn.memory.scopes}


@router.post("/memories")
def admin_create_memory(
    body: AdminCreateMemoryBody,
    request: Request,
    principal: Principal = Depends(require_perm("memory.write")),
    ctn: Container = Depends(get_container),
):
    target_tid = _effective_tenant_for_write(request, principal, body.tenant_id)
    m = ctn.memory.create(
        content=body.content,
        scope=body.scope,
        candidate=body.candidate,
        source_ref="admin",
        tenant_id=target_tid,
        owner_id=principal.username,
    )
    ctn.record_audit(
        principal,
        action="memory.create",
        target_type="memory",
        target_id=m["id"],
        summary=f"后台新增记忆（{body.scope}）：{body.content[:40]}",
        tenant_id=target_tid,
        ip=get_client_ip(request),
    )
    return {"memory": m}


@router.patch("/memories/{mid}")
def admin_update_memory(
    mid: str,
    body: AdminUpdateMemoryBody,
    request: Request,
    principal: Principal = Depends(require_perm("memory.write")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    updated = ctn.memory.update(mid, content=body.content, scope=body.scope, tenant_id=scope_tid)
    ctn.record_audit(
        principal,
        action="memory.update",
        target_type="memory",
        target_id=mid,
        summary=f"后台修改记忆 {mid}",
        tenant_id=updated.get("tenant_id") or principal.tenant_id,
        ip=get_client_ip(request),
    )
    return {"memory": updated}


@router.post("/memories/{mid}/{action}")
def admin_memory_transition(
    mid: str,
    action: str,
    request: Request,
    principal: Principal = Depends(require_perm("memory.write")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    if action == "adopt":
        updated = ctn.memory.adopt(mid, tenant_id=scope_tid)
    elif action == "revoke":
        updated = ctn.memory.revoke(mid, tenant_id=scope_tid)
    elif action == "restore":
        updated = ctn.memory.restore(mid, tenant_id=scope_tid)
    else:
        raise err("CONFIG_INVALID", "仅支持 adopt / revoke / restore")
    ctn.record_audit(
        principal,
        action=f"memory.{action}",
        target_type="memory",
        target_id=mid,
        summary=f"后台执行记忆操作 {action}：{mid}",
        tenant_id=updated.get("tenant_id") or principal.tenant_id,
        ip=get_client_ip(request),
    )
    return {"memory": updated}


@router.delete("/memories/{mid}")
def admin_delete_memory(
    mid: str,
    request: Request,
    principal: Principal = Depends(require_perm("memory.write")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    existing = ctn.store.get_memory(mid, tenant_id=scope_tid)
    if not existing:
        raise err("MEMORY_NOT_FOUND")
    ctn.memory.delete(mid, tenant_id=scope_tid)
    ctn.record_audit(
        principal,
        action="memory.delete",
        target_type="memory",
        target_id=mid,
        summary=f"后台永久删除记忆：{existing['content'][:40]}",
        tenant_id=existing["tenant_id"],
        ip=get_client_ip(request),
    )
    return {"id": mid, "deleted": True}


@router.get("/files")
def admin_list_files(
    request: Request,
    tenant_id: str | None = None,
    path: str = "",
    principal: Principal = Depends(require_perm("file.read")),
    ctn: Container = Depends(get_container),
):
    target_tid = _effective_tenant_for_write(request, principal, tenant_id)
    fs = ctn.files_for_tenant(target_tid)
    items = fs.list(path)
    return {"tenant_id": target_tid, "root": str(fs.root), "path": path, "items": items, "total": len(items)}


@router.get("/files/read")
def admin_read_file(
    request: Request,
    path: str = Query(..., min_length=1),
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("file.read")),
    ctn: Container = Depends(get_container),
):
    target_tid = _effective_tenant_for_write(request, principal, tenant_id)
    return ctn.files_for_tenant(target_tid).read_text(path)


@router.post("/files/write")
def admin_write_file(
    body: AdminWriteFileBody,
    request: Request,
    principal: Principal = Depends(require_perm("file.write")),
    ctn: Container = Depends(get_container),
):
    target_tid = _effective_tenant_for_write(request, principal, body.tenant_id)
    meta = ctn.files_for_tenant(target_tid).write_bytes(body.path.strip(), body.content.encode("utf-8"))
    ctn.record_audit(
        principal,
        action="file.write",
        target_type="file",
        target_id=body.path.strip(),
        summary=f"后台写入租户 {target_tid} 工作区文件：{body.path.strip()}",
        tenant_id=target_tid,
        ip=get_client_ip(request),
    )
    return {"file": meta, "tenant_id": target_tid}


@router.post("/files/mkdir")
def admin_mkdir(
    body: AdminMkdirBody,
    request: Request,
    principal: Principal = Depends(require_perm("file.write")),
    ctn: Container = Depends(get_container),
):
    target_tid = _effective_tenant_for_write(request, principal, body.tenant_id)
    res = ctn.files_for_tenant(target_tid).mkdir(body.path.strip())
    return {"dir": res, "tenant_id": target_tid}


@router.delete("/files")
def admin_delete_file(
    request: Request,
    path: str = Query(..., min_length=1),
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("file.delete")),
    ctn: Container = Depends(get_container),
):
    target_tid = _effective_tenant_for_write(request, principal, tenant_id)
    res = ctn.files_for_tenant(target_tid).delete(path)
    ctn.record_audit(
        principal,
        action="file.delete",
        target_type="file",
        target_id=path,
        summary=f"后台删除租户 {target_tid} 工作区文件：{path}",
        tenant_id=target_tid,
        ip=get_client_ip(request),
    )
    return res


@router.get("/community/records")
def admin_community_records(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("user.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    rows = ctn.store.list_settings_rows()
    user_map = {u["id"]: u for u in ctn.store.list_users()}
    bookmarks: list[dict[str, Any]] = []
    enrollments: list[dict[str, Any]] = []

    for r in rows:
        grp = r["group"]
        if r["key"] != "items" or not isinstance(r["value"], list):
            continue
        if grp.startswith("user_bookmarks:") or grp == "community_bookmarks":
            parts = grp.split(":")
            rec_tid = parts[1] if len(parts) >= 3 else DEFAULT_TENANT_ID
            rec_uid = parts[2] if len(parts) >= 3 else f"U-{ctn.auth.username}"
            if scope_tid and rec_tid != scope_tid:
                continue
            u = user_map.get(rec_uid) or {}
            for it in r["value"]:
                bookmarks.append({**it, "tenant_id": rec_tid, "user_id": rec_uid, "username": u.get("username", "owner"), "group": grp})
        elif grp.startswith("user_enrollments:") or grp == "community_enrollments":
            parts = grp.split(":")
            rec_tid = parts[1] if len(parts) >= 3 else DEFAULT_TENANT_ID
            rec_uid = parts[2] if len(parts) >= 3 else f"U-{ctn.auth.username}"
            if scope_tid and rec_tid != scope_tid:
                continue
            u = user_map.get(rec_uid) or {}
            for it in r["value"]:
                enrollments.append({**it, "tenant_id": rec_tid, "user_id": rec_uid, "username": u.get("username", "owner"), "group": grp})

    return {"bookmarks": bookmarks, "enrollments": enrollments}


# -------------------- 8. 系统配置、吊销令牌与全量审计日志 --------------------
@router.get("/system/settings")
def admin_get_system_settings(
    request: Request,
    principal: Principal = Depends(require_perm("capability.read", "audit.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = None if principal.is_super_admin else principal.tenant_id
    raw_rows = ctn.store.list_settings_rows() if principal.is_super_admin else []
    safe_rows = [
        {
            "group": r["group"],
            "key": r["key"],
            "value": _mask_setting_value(r["group"], r["key"], r["value"]),
            "updated_at": r["updated_at"],
        }
        for r in raw_rows
    ]
    return {
        "db_info": ctn.store.db_info(),
        "table_counts": ctn.store.table_counts() if principal.is_super_admin else {},
        "max_parallel": ctn.max_parallel(),
        "active_runs": ctn.runs.active_count(),
        "settings": safe_rows,
        "revoked_tokens": ctn.store.list_revoked_tokens(tenant_id=scope_tid, limit=100),
    }


@router.put("/system/settings")
def admin_update_system_settings(
    body: SystemSettingsBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    changed: dict[str, Any] = {}
    if body.max_parallel is not None:
        val = max(1, min(32, int(body.max_parallel)))
        ctn.store.set_setting("system", "max_parallel", val)
        changed["max_parallel"] = val
    if body.extra_group and body.extra_key:
        grp = body.extra_group.strip()
        key = body.extra_key.strip()
        if grp == "auth":
            raise err("AUTH_FORBIDDEN", "禁止通过通用配置接口直接篡改鉴权哈希")
        ctn.store.set_setting(grp, key, body.extra_value)
        changed[f"{grp}.{key}"] = body.extra_value
    ctn.record_audit(
        principal,
        action="system.settings.update",
        target_type="system",
        target_id="settings",
        summary=f"更新系统运行配置：{list(changed.keys())}",
        detail=changed,
        ip=get_client_ip(request),
    )
    return {"ok": True, "changed": changed, "max_parallel": ctn.max_parallel()}


@router.post("/system/tokens/purge")
def admin_purge_revoked_tokens(
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    purged = ctn.store.purge_expired_revoked_tokens()
    ctn.record_audit(
        principal,
        action="token.purge",
        target_type="system",
        target_id="revoked_tokens",
        summary=f"清理 {purged} 条已过期的吊销 JWT 记录",
        ip=get_client_ip(request),
    )
    return {"purged": purged}


@router.get("/audit-logs")
def admin_list_audit_logs(
    request: Request,
    tenant_id: str | None = None,
    action: str | None = None,
    target_type: str | None = None,
    actor: str | None = None,
    q: str = "",
    limit: int = 50,
    offset: int = 0,
    principal: Principal = Depends(require_perm("audit.read")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_audit_logs(
        tenant_id=scope_tid,
        action=action,
        target_type=target_type,
        actor=actor,
        q=q,
        limit=limit,
        offset=offset,
    )
    total = ctn.store.count_audit_logs(
        tenant_id=scope_tid,
        action=action,
        target_type=target_type,
        actor=actor,
        q=q,
    )
    return {"items": items, "total": total, "limit": limit, "offset": offset}


# -------------------- 9. Token 用量与成本趋势统计 --------------------
@router.get("/analytics/usage")
def admin_usage_analytics(
    request: Request,
    tenant_id: str | None = None,
    days: int = 14,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    return ctn.store.usage_analytics(tenant_id=scope_tid, days=days)


# -------------------- 10. 租户级独立大模型 Key 与中转站覆写 --------------------
@router.get("/tenants/{tid}/model-config")
def admin_get_tenant_model_config(
    tid: str,
    principal: Principal = Depends(require_perm("tenant.read", "tenant.settings", "capability.read")),
    ctn: Container = Depends(get_container),
):
    tenant = ctn.store.get_tenant(tid)
    if not tenant:
        raise err("TENANT_NOT_FOUND")
    if not principal.is_super_admin and tenant["id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权查看其他租户的模型通道配置")
    eff = ctn.model_config(tenant_id=tenant["id"])
    raw = ctn.tenant_model_override_raw(tenant["id"])
    safe_eff = {k: v for k, v in eff.items() if k != "api_key"}
    return {
        "tenant_id": tenant["id"],
        "tenant_name": tenant["name"],
        "feature_enabled": ctn.is_feature_enabled(tenant["id"], "model_override"),
        "override_enabled": bool(raw.get("enabled")),
        "config": safe_eff,
        "presets": ctn.provider_presets(),
    }


@router.put("/tenants/{tid}/model-config")
def admin_save_tenant_model_config(
    tid: str,
    body: TenantModelConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.settings", "tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    tenant = ctn.store.get_tenant(tid)
    if not tenant:
        raise err("TENANT_NOT_FOUND")
    if not principal.is_super_admin and tenant["id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权修改其他租户的模型通道配置")
    if not ctn.is_feature_enabled(tenant["id"], "model_override") and not body.reset and body.enabled:
        raise err("FEATURE_DISABLED", "该租户未开启【自定义模型与中转站】能力开关")

    grp = f"model_channel:{tenant['id']}"
    if body.reset or not body.enabled:
        ctn.store.set_setting(grp, "enabled", False)
        summary = f"租户「{tenant['name']}」恢复继承平台默认模型通道"
    else:
        patch: dict[str, Any] = {
            "enabled": True,
            "provider_id": body.provider_id.strip() or "deepseek",
            "base_url": body.base_url.strip(),
            "model": body.model.strip(),
            "default_runner": "direct",
        }
        raw_key = body.api_key.strip()
        if raw_key and not raw_key.startswith("••"):
            patch["api_key"] = raw_key
        ctn.store.set_settings_bulk(grp, patch)
        summary = f"配置租户「{tenant['name']}」独立模型通道：{patch['provider_id']} / {patch['model']}"

    ctn.record_audit(
        principal,
        action="tenant.model.update",
        target_type="tenant",
        target_id=tenant["id"],
        summary=summary,
        detail={"enabled": bool(body.enabled and not body.reset), "provider_id": body.provider_id, "model": body.model},
        tenant_id=tenant["id"],
        ip=get_client_ip(request),
    )
    eff = ctn.model_config(tenant_id=tenant["id"])
    return {
        "tenant_id": tenant["id"],
        "override_enabled": not eff["inherited"],
        "config": {k: v for k, v in eff.items() if k != "api_key"},
    }


@router.post("/tenants/{tid}/model-probe")
def admin_probe_tenant_model(
    tid: str,
    body: TenantModelProbeBody | None = None,
    principal: Principal = Depends(require_perm("tenant.settings", "tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    tenant = ctn.store.get_tenant(tid)
    if not tenant:
        raise err("TENANT_NOT_FOUND")
    if not principal.is_super_admin and tenant["id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权探测其他租户的模型通道")
    override = body.model_dump(exclude_none=True) if body else {}
    client = ctn.make_model_client(override, tenant_id=tenant["id"])
    result = client.probe()
    return {**result, "base_url": client.base_url}


# -------------------- 11. 阿吉社区 CMS 全板块内容管理与富文本媒体上传 --------------------
_CMS_MEDIA_MAX_BYTES = 8 * 1024 * 1024


def _detect_cms_image_ext(raw: bytes) -> str | None:
    if len(raw) < 12:
        return None
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if raw.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if raw[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "webp"
    return None


@router.get("/community/contents")
def admin_list_cms_contents(
    module: str | None = None,
    section_route: str | None = None,
    kind: str | None = None,
    status: str | None = None,
    q: str = "",
    limit: int = 50,
    offset: int = 0,
    lite: bool = True,
    _: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_community_contents(
        module=module,
        section_route=section_route,
        kind=kind,
        status=status,
        q=q,
        limit=max(1, min(500, limit)),
        offset=max(0, offset),
        include_body=not lite,
    )
    total = ctn.store.count_community_contents(
        module=module,
        section_route=section_route,
        kind=kind,
        status=status,
        q=q,
    )
    counts = ctn.store.cms_summary_counts()
    return {
        "items": items,
        "total": total,
        "counts_by_module": counts["by_module"],
        "counts_by_status": counts["by_status"],
        "modules_catalog": CMS_MODULES_CATALOG,
    }


@router.get("/community/contents/{cid}")
def admin_get_cms_content(
    cid: str,
    _: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    item = ctn.store.get_community_content(cid)
    if not item or item.get("status") == "deleted":
        raise err("NOT_FOUND", "内容不存在")
    return {"item": item}


@router.post("/community/contents")
def admin_create_cms_content(
    body: CreateCmsContentBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.settings", "capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    if body.module not in VALID_CMS_MODULES:
        raise err("CONFIG_INVALID", "板块仅支持 community / learning / capabilities / hardware / creation")
    if body.status not in ("published", "draft", "archived"):
        raise err("CONFIG_INVALID", "状态仅支持 published / draft / archived")
    clean_body = sanitize_rich_html(body.body) if (body.body_format or "html") == "html" else body.body
    item = ctn.store.create_community_content(
        title=body.title,
        module=body.module,
        section_route=body.section_route,
        source_route=body.source_route,
        kind=body.kind,
        summary=body.summary,
        body=clean_body,
        body_format=body.body_format or "html",
        cover_url=body.cover_url,
        link_url=body.link_url,
        tags=body.tags,
        status=body.status,
        status_label=body.status_label,
        pinned=body.pinned,
        sort_order=body.sort_order,
        author=body.author or principal.display_name or principal.username,
        tenant_id="*" if principal.is_super_admin else principal.tenant_id,
    )
    ctn.rag.invalidate_cache()
    ctn.record_audit(
        principal,
        action="cms.create",
        target_type="cms",
        target_id=item["id"],
        summary=f"发布社区 CMS 内容：{item['title']}（{item['module']} / {item['status']}）",
        detail={"module": item["module"], "section_route": item["section_route"], "kind": item["kind"], "status": item["status"]},
        ip=get_client_ip(request),
    )
    return {"item": item}


@router.patch("/community/contents/{cid}")
def admin_update_cms_content(
    cid: str,
    body: UpdateCmsContentBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.settings", "capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_community_content(cid)
    if not existing:
        raise err("NOT_FOUND", "内容不存在")
    if body.module is not None and body.module not in VALID_CMS_MODULES:
        raise err("CONFIG_INVALID", "板块仅支持 community / learning / capabilities / hardware / creation")
    if body.status is not None and body.status not in ("published", "draft", "archived"):
        raise err("CONFIG_INVALID", "状态仅支持 published / draft / archived")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if "body" in patch:
        fmt = patch.get("body_format") or existing.get("body_format") or "html"
        if fmt == "html":
            patch["body"] = sanitize_rich_html(str(patch["body"]))
    updated = ctn.store.update_community_content(cid, patch)
    ctn.rag.invalidate_cache()
    ctn.record_audit(
        principal,
        action="cms.update",
        target_type="cms",
        target_id=cid,
        summary=f"更新社区 CMS 内容：{existing['title']}",
        detail={"fields": list(patch.keys())},
        ip=get_client_ip(request),
    )
    return {"item": updated}


@router.delete("/community/contents/{cid}")
def admin_delete_cms_content(
    cid: str,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.settings", "capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_community_content(cid)
    if not existing:
        raise err("NOT_FOUND", "内容不存在")
    ctn.store.delete_community_content(cid)
    ctn.rag.invalidate_cache()
    ctn.record_audit(
        principal,
        action="cms.delete",
        target_type="cms",
        target_id=cid,
        summary=f"删除社区 CMS 内容：{existing['title']}",
        ip=get_client_ip(request),
    )
    return {"id": cid, "deleted": True}


@router.post("/community/sync-catalog")
def admin_sync_cms_catalog(
    body: SyncCmsCatalogBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.settings", "capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    """手动将全站 5 大板块存量文章同步到 MySQL（可选恢复此前删除的存量条目）。"""
    res = sync_community_catalog(ctn.store, restore_deleted=body.restore_deleted)
    ctn.store.set_setting("cms", "catalog_seeded_v1", True)
    ctn.rag.invalidate_cache()
    ctn.record_audit(
        principal,
        action="cms.sync_catalog",
        target_type="cms",
        target_id="catalog",
        summary=f"同步全站板块存量文章（新增 {res['inserted']}，恢复 {res['restored']}，跳过 {res['skipped']}）",
        detail=res,
        ip=get_client_ip(request),
    )
    return {"ok": True, **res}


@router.post("/community/media")
async def admin_upload_cms_media(
    file: UploadFile = File(...),
    principal: Principal = Depends(require_perm("tenant.settings", "capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    """富文本编辑器插图与封面图上传（PNG/JPG/WebP/GIF，最大 8MB，返回公开可访问 URL）。"""
    raw = await file.read(_CMS_MEDIA_MAX_BYTES + 1)
    if not raw:
        raise err("CONFIG_INVALID", "上传的图片文件为空")
    if len(raw) > _CMS_MEDIA_MAX_BYTES:
        raise err("CONFIG_INVALID", "单张图片大小不能超过 8MB")
    ext = _detect_cms_image_ext(raw)
    if not ext:
        raise err("CONFIG_INVALID", "仅支持 PNG、JPG、WebP、GIF 格式图片")
    fname = f"cms_{int(time.time() * 1000)}_{uuid.uuid4().hex[:8]}.{ext}"
    media_map = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp", "gif": "image/gif"}
    try:
        saved = ctn.storage.upload_media(
            category="cms_media",
            filename=fname,
            raw=raw,
            content_type=media_map.get(ext, "application/octet-stream"),
        )
    except Exception as exc:
        raise err("INTERNAL_ERROR", f"图片上传失败：{exc}")
    return {"url": saved["url"], "filename": fname, "size": len(raw), "storage": saved.get("storage", "local")}


# ==============================================================================
# 13. 模型供应商管理与模型目录管理（可配置开源图标 + 真实 /v1/models 一键拉取）
# ==============================================================================
class CreateProviderBody(BaseModel):
    id: str = ""
    name: str = Field(..., min_length=1, max_length=120)
    provider_type: str = "openai"
    icon: str = "openai"
    base_url: str = ""
    api_key: str = ""
    enabled: bool = True
    is_default: bool = False
    sync_hermes: bool = False
    sort_order: int = 0
    description: str = ""


class UpdateProviderBody(BaseModel):
    name: str | None = None
    provider_type: str | None = None
    icon: str | None = None
    base_url: str | None = None
    api_key: str | None = None
    enabled: bool | None = None
    is_default: bool | None = None
    sync_hermes: bool | None = None
    sort_order: int | None = None
    description: str | None = None


class ProviderActionOverrideBody(BaseModel):
    base_url: str | None = None
    api_key: str | None = None
    model: str | None = None
    auto_enable: bool = False
    chat_only: bool = True


class CreateProviderModelBody(BaseModel):
    provider_id: str = Field(..., min_length=1)
    model_id: str = Field(..., min_length=1, max_length=180)
    display_name: str = ""
    icon: str = ""
    group_name: str = ""
    capabilities: list[str] | None = None
    context_length: int = 128000
    enabled: bool = True
    is_default: bool = False
    sort_order: int = 0
    billing_mode: str | None = None
    input_multiplier: float | None = None
    output_multiplier: float | None = None
    fixed_credits: float | None = None


class UpdateProviderModelBody(BaseModel):
    display_name: str | None = None
    icon: str | None = None
    group_name: str | None = None
    capabilities: list[str] | None = None
    context_length: int | None = None
    enabled: bool | None = None
    is_default: bool | None = None
    sort_order: int | None = None
    billing_mode: str | None = None
    input_multiplier: float | None = None
    output_multiplier: float | None = None
    fixed_credits: float | None = None


class BatchProviderModelsBody(BaseModel):
    ids: list[str] = Field(default_factory=list)
    enabled: bool | None = None
    delete: bool = False


@router.get("/model-providers")
def admin_list_model_providers(
    _: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    provs = ctn.store.list_model_providers(include_secret=False)
    models = ctn.store.list_provider_models()
    by_prov: dict[str, list[dict[str, Any]]] = {}
    for m in models:
        by_prov.setdefault(m["provider_id"], []).append(m)
    items = []
    for p in provs:
        p_models = by_prov.get(p["id"], [])
        items.append({
            **p,
            "model_count": len(p_models),
            "enabled_model_count": sum(1 for m in p_models if m["enabled"]),
            "default_model_id": next((m["model_id"] for m in p_models if m["is_default"]), ""),
        })
    return {
        "items": items,
        "total": len(items),
        "presets": PROVIDER_PRESETS,
        "icons": ICON_CATALOG,
    }


@router.post("/model-providers")
def admin_create_model_provider(
    body: CreateProviderBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    raw_id = re.sub(r"[^a-zA-Z0-9_-]", "-", (body.id or body.provider_type or "provider").strip().lower()).strip("-")
    if not raw_id:
        raw_id = f"prov-{int(time.time())}"
    pid = raw_id
    if ctn.store.get_model_provider(pid):
        pid = f"{raw_id}-{int(time.time()) % 10000}"

    prov = ctn.store.create_model_provider(
        provider_id=pid,
        name=body.name.strip(),
        provider_type=body.provider_type.strip() or "openai",
        icon=body.icon.strip() or infer_model_icon(body.provider_type, "openai"),
        base_url=body.base_url.strip(),
        api_key=body.api_key.strip(),
        enabled=body.enabled,
        is_default=body.is_default,
        sync_hermes=body.sync_hermes,
        sort_order=body.sort_order,
        description=body.description.strip(),
    )
    if prov["is_default"]:
        ctn.sync_default_to_legacy_channel()
    ctn.record_audit(
        principal,
        action="model_provider.create",
        target_type="model_provider",
        target_id=prov["id"],
        summary=f"新增模型供应商：{prov['name']}（{prov['base_url'] or '未填地址'}）",
        detail={"provider_type": prov["provider_type"], "icon": prov["icon"]},
        ip=get_client_ip(request),
    )
    return {"item": prov}


@router.patch("/model-providers/{pid}")
def admin_update_model_provider(
    pid: str,
    body: UpdateProviderBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_model_provider(pid)
    if not existing:
        raise err("NOT_FOUND", f"模型供应商不存在：{pid}")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    updated = ctn.store.update_model_provider(pid, patch)
    hermes_sync = None
    if updated and (updated["is_default"] or updated["sync_hermes"]):
        hermes_sync = ctn.sync_default_to_legacy_channel(sync_hermes=updated["sync_hermes"])
    ctn.record_audit(
        principal,
        action="model_provider.update",
        target_type="model_provider",
        target_id=pid,
        summary=f"更新模型供应商：{existing['name']}",
        detail={"fields": [k for k in patch.keys() if k != "api_key"]},
        ip=get_client_ip(request),
    )
    return {"item": updated, "hermes_sync": hermes_sync}


@router.delete("/model-providers/{pid}")
def admin_delete_model_provider(
    pid: str,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_model_provider(pid)
    if not existing:
        raise err("NOT_FOUND", f"模型供应商不存在：{pid}")
    ctn.store.delete_model_provider(pid)
    ctn.record_audit(
        principal,
        action="model_provider.delete",
        target_type="model_provider",
        target_id=pid,
        summary=f"删除模型供应商及其模型：{existing['name']}",
        ip=get_client_ip(request),
    )
    return {"id": pid, "deleted": True}


@router.post("/model-providers/{pid}/probe")
def admin_probe_model_provider(
    pid: str,
    body: ProviderActionOverrideBody | None = None,
    _: Principal = Depends(require_perm("capability.manage", "capability.read")),
    ctn: Container = Depends(get_container),
):
    prov = ctn.store.get_model_provider(pid, include_secret=True)
    if not prov:
        raise err("NOT_FOUND", f"模型供应商不存在：{pid}")
    ov = body or ProviderActionOverrideBody()
    base_url = (ov.base_url or prov["base_url"] or "").strip()
    raw_key = (ov.api_key or "").strip()
    api_key = prov.get("api_key") or "" if (not raw_key or raw_key.startswith("••")) else raw_key
    p_models = ctn.store.list_provider_models(provider_id=pid)
    probe_model = (ov.model or "").strip() or next((m["model_id"] for m in p_models if m["is_default"]), "") or next((m["model_id"] for m in p_models if m["enabled"]), "") or (p_models[0]["model_id"] if p_models else "deepseek-chat")
    client = ctn.make_model_client({"base_url": base_url, "api_key": api_key, "model": probe_model})
    res = client.probe(model=probe_model)
    ctn.store.update_model_provider(
        pid,
        {
            "last_status": "ok" if res.get("ok") else "error",
            "last_latency_ms": int(res.get("ms") or 0),
            "last_checked_at": utcnow(),
        },
    )
    return {**res, "provider_id": pid, "base_url": base_url}


@router.post("/model-providers/{pid}/fetch-models")
def admin_fetch_provider_models(
    pid: str,
    request: Request,
    body: ProviderActionOverrideBody | None = None,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    """向模型供应商真实发起 GET /v1/models 一键拉取模型列表并写入模型库（自动推断开源品牌图标与能力标签）。"""
    prov = ctn.store.get_model_provider(pid, include_secret=True)
    if not prov:
        raise err("NOT_FOUND", f"模型供应商不存在：{pid}")
    ov = body or ProviderActionOverrideBody()
    base_url = (ov.base_url or prov["base_url"] or "").strip()
    raw_key = (ov.api_key or "").strip()
    api_key = prov.get("api_key") or "" if (not raw_key or raw_key.startswith("••")) else raw_key

    # 若表单中提供了新地址或新 Key，先落库以便后续一致
    save_patch: dict[str, Any] = {}
    if ov.base_url and ov.base_url.strip() != prov["base_url"]:
        save_patch["base_url"] = ov.base_url.strip()
    if raw_key and not raw_key.startswith("••"):
        save_patch["api_key"] = raw_key
    if save_patch:
        ctn.store.update_model_provider(pid, save_patch)

    client = ctn.make_model_client({"base_url": base_url, "api_key": api_key, "model": "probe"})
    res = client.list_models()
    ctn.store.update_model_provider(
        pid,
        {
            "last_status": "ok" if res.get("ok") else "error",
            "last_latency_ms": int(res.get("ms") or 0),
            "last_checked_at": utcnow(),
        },
    )
    if not res.get("ok"):
        return {
            "ok": False,
            "provider_id": pid,
            "fetched_count": 0,
            "added_count": 0,
            "ms": res.get("ms", 0),
            "error": res.get("error", "拉取模型失败"),
            "items": [],
        }

    existing_ids = {m["model_id"] for m in ctn.store.list_provider_models(provider_id=pid)}
    has_any_enabled = any(m["enabled"] for m in ctn.store.list_provider_models(provider_id=pid))
    has_global_default = any(m["is_default"] for m in ctn.store.list_provider_models())

    fetched_raw = res.get("models") or []
    added_count = 0
    skipped_non_chat = 0
    for idx, entry in enumerate(fetched_raw):
        mid = str(entry.get("id") or "").strip()
        if not mid:
            continue
        if ov.chat_only and is_likely_non_chat_model(mid):
            skipped_non_chat += 1
            continue
        is_new = mid not in existing_ids
        if is_new:
            added_count += 1
        # 若该供应商此前没有任何已启用模型且拉取总数 <= 12，默认全部启用方便立即使用；否则按 auto_enable 或保留前 3 个
        auto_on = bool(ov.auto_enable) or (not has_any_enabled and (len(fetched_raw) <= 12 or idx < 3))
        make_def = (not has_global_default) and idx == 0 and prov.get("is_default", False)
        if make_def:
            has_global_default = True
        ctn.store.upsert_provider_model(
            provider_id=pid,
            model_id=mid,
            display_name=prettify_model_name(mid),
            icon=infer_model_icon(mid, prov["icon"]),
            group_name=infer_model_group(mid, prov["name"]),
            capabilities=infer_model_capabilities(mid),
            context_length=int(entry.get("context_length") or 128000),
            enabled=auto_on,
            is_default=make_def,
            sort_order=idx,
            source="fetched",
            preserve_existing_config=True,
        )

    items = ctn.store.list_provider_models(provider_id=pid)
    ctn.record_audit(
        principal,
        action="model_provider.fetch_models",
        target_type="model_provider",
        target_id=pid,
        summary=f"从供应商「{prov['name']}」拉取模型：共 {len(fetched_raw)} 个，新增 {added_count} 个",
        detail={"fetched": len(fetched_raw), "added": added_count, "skipped_non_chat": skipped_non_chat, "ms": res.get("ms", 0)},
        ip=get_client_ip(request),
    )
    return {
        "ok": True,
        "provider_id": pid,
        "fetched_count": len(fetched_raw),
        "added_count": added_count,
        "skipped_non_chat": skipped_non_chat,
        "ms": res.get("ms", 0),
        "items": items,
    }


@router.get("/models")
def admin_list_provider_models(
    provider_id: str = "",
    enabled: str = "",
    q: str = "",
    _: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    provs = {p["id"]: p for p in ctn.store.list_model_providers(include_secret=False)}
    rows = ctn.store.list_provider_models(
        provider_id=provider_id or None,
        enabled_only=(enabled == "true"),
        q=q,
    )
    if enabled == "false":
        rows = [r for r in rows if not r["enabled"]]
    items = []
    for r in rows:
        p = provs.get(r["provider_id"]) or {}
        items.append({
            **r,
            "provider_name": p.get("name") or r["provider_id"],
            "provider_icon": p.get("icon") or "openai",
            "provider_enabled": bool(p.get("enabled", True)),
        })
    return {"items": items, "total": len(items), "icons": ICON_CATALOG}


@router.post("/models")
def admin_create_provider_model(
    body: CreateProviderModelBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    prov = ctn.store.get_model_provider(body.provider_id)
    if not prov:
        raise err("NOT_FOUND", f"模型供应商不存在：{body.provider_id}")
    item = ctn.store.upsert_provider_model(
        provider_id=prov["id"],
        model_id=body.model_id.strip(),
        display_name=body.display_name.strip() or prettify_model_name(body.model_id),
        icon=body.icon.strip() or infer_model_icon(body.model_id, prov["icon"]),
        group_name=body.group_name.strip() or infer_model_group(body.model_id, prov["name"]),
        capabilities=body.capabilities or infer_model_capabilities(body.model_id),
        context_length=body.context_length,
        enabled=body.enabled,
        is_default=body.is_default,
        sort_order=body.sort_order,
        source="manual",
        preserve_existing_config=False,
        billing_mode=body.billing_mode,
        input_multiplier=body.input_multiplier,
        output_multiplier=body.output_multiplier,
        fixed_credits=body.fixed_credits,
    )
    hermes_sync = None
    if item["is_default"]:
        ctn.store.update_model_provider(prov["id"], {"is_default": True})
        hermes_sync = ctn.sync_default_to_legacy_channel()
    ctn.record_audit(
        principal,
        action="provider_model.create",
        target_type="model",
        target_id=item["id"],
        summary=f"手动添加模型：{item['display_name']}（{item['model_id']}）",
        ip=get_client_ip(request),
    )
    return {"item": item, "hermes_sync": hermes_sync}


@router.post("/models/batch")
def admin_batch_provider_models(
    body: BatchProviderModelsBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    affected = ctn.store.batch_update_provider_models(body.ids, enabled=body.enabled, delete=body.delete)
    ctn.record_audit(
        principal,
        action="provider_model.batch",
        target_type="model",
        target_id="batch",
        summary=f"批量{'删除' if body.delete else ('启用' if body.enabled else '停用')} {affected} 个模型",
        detail={"count": affected, "delete": body.delete, "enabled": body.enabled},
        ip=get_client_ip(request),
    )
    return {"ok": True, "affected": affected}


@router.patch("/models/{mid:path}")
def admin_update_provider_model(
    mid: str,
    body: UpdateProviderModelBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_provider_model(mid)
    if not existing:
        raise err("NOT_FOUND", f"模型不存在：{mid}")
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    updated = ctn.store.update_provider_model(mid, patch)
    hermes_sync = None
    if updated and updated["is_default"]:
        ctn.store.update_model_provider(updated["provider_id"], {"is_default": True})
        hermes_sync = ctn.sync_default_to_legacy_channel()
    ctn.record_audit(
        principal,
        action="provider_model.update",
        target_type="model",
        target_id=mid,
        summary=f"更新模型配置：{existing['display_name']}（{', '.join(patch.keys())}）",
        detail=patch,
        ip=get_client_ip(request),
    )
    return {"item": updated, "hermes_sync": hermes_sync}


@router.delete("/models/{mid:path}")
def admin_delete_provider_model(
    mid: str,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    existing = ctn.store.get_provider_model(mid)
    if not existing:
        raise err("NOT_FOUND", f"模型不存在：{mid}")
    ctn.store.delete_provider_model(mid)
    ctn.record_audit(
        principal,
        action="provider_model.delete",
        target_type="model",
        target_id=mid,
        summary=f"删除模型：{existing['display_name']}（{existing['model_id']}）",
        ip=get_client_ip(request),
    )
    return {"id": mid, "deleted": True}


@router.get("/security/metrics")
def admin_security_metrics(
    principal: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    if not principal.is_super_admin:
        raise err("AUTH_FORBIDDEN", "仅平台超级管理员可查看实时防攻击限流指标")
    return ctn.security_guard.metrics_snapshot()


@router.post("/security/unlock")
def admin_security_unlock(
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    if not principal.is_super_admin:
        raise err("AUTH_FORBIDDEN", "仅平台超级管理员可手动解除登录防爆破锁定")
    unlocked = ctn.security_guard.unlock_all()
    ctn.record_audit(
        principal,
        action="security.unlock_all",
        target_type="security",
        target_id="login_locks",
        summary=f"手动解除全部登录防爆破锁定（共 {unlocked} 条）",
        ip=get_client_ip(request),
    )
    return {"unlocked": unlocked, "metrics": ctn.security_guard.metrics_snapshot()}
