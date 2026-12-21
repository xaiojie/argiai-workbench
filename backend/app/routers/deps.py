"""FastAPI 路由依赖：容器、当前多租户 RBAC Principal、权限守卫、能力开关守卫与租户视角解析。"""
from __future__ import annotations

from fastapi import Depends, Request

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import DEFAULT_TENANT_ID, FEATURE_CATALOG, Principal

_FEATURE_LABELS = {item["key"]: item["label"] for item in FEATURE_CATALOG}


def get_container(request: Request) -> Container:
    return request.app.state.container


def get_principal(request: Request) -> Principal:
    p = getattr(request.state, "principal", None)
    if isinstance(p, Principal):
        return p
    ctn = get_container(request)
    return ctn.auth.bootstrap_principal()


def get_subject(request: Request) -> str:
    p = getattr(request.state, "principal", None)
    if isinstance(p, Principal):
        return p.username
    return str(getattr(request.state, "subject", "") or "owner")


def get_tenant_id(request: Request) -> str:
    p = getattr(request.state, "principal", None)
    if isinstance(p, Principal):
        return p.tenant_id
    return str(getattr(request.state, "tenant_id", "") or DEFAULT_TENANT_ID)


def get_client_ip(request: Request) -> str:
    fwd = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    if fwd:
        return fwd
    real = (request.headers.get("x-real-ip") or "").strip()
    if real:
        return real
    return str(request.client.host) if request.client else ""


def require_perm(*perms: str):
    """要求当前登录主体至少具备指定 RBAC 权限码之一。"""

    def _dep(principal: Principal = Depends(get_principal)) -> Principal:
        if not principal.has_any_perm(*perms):
            raise err(
                "AUTH_FORBIDDEN",
                f"当前角色「{principal.role_name or principal.role_id}」无权执行该操作",
                detail={"required": list(perms), "role": principal.role_id},
            )
        return principal

    return _dep


def require_feature(feature_key: str):
    """要求当前所属租户已开启对应的能力开关。"""

    def _dep(
        principal: Principal = Depends(get_principal),
        ctn: Container = Depends(get_container),
    ) -> Principal:
        if not ctn.is_feature_enabled(principal.tenant_id, feature_key):
            label = _FEATURE_LABELS.get(feature_key, feature_key)
            raise err(
                "FEATURE_DISABLED",
                f"当前租户未开启【{label}】能力，请联系管理员在管理后台开启",
                detail={"feature": feature_key, "tenant_id": principal.tenant_id},
            )
        return principal

    return _dep


def resolve_admin_scope_tenant(
    request: Request,
    principal: Principal,
    requested_tenant_id: str | None = None,
) -> str | None:
    """解析后台管理查询的租户范围：
    - 平台超管可传 tenant_id 或 X-Tenant-Id（'*' / 空 表示平台全租户视角）；
    - 非超管严格锁定在其所属 tenant_id，传其他租户直接拒绝 403。
    """
    req_tid = (requested_tenant_id or request.headers.get("x-tenant-id") or "").strip()
    if principal.is_super_admin:
        if not req_tid or req_tid in ("*", "all"):
            return None
        return req_tid
    if req_tid and req_tid not in ("*", "all", principal.tenant_id):
        raise err("AUTH_FORBIDDEN", "当前角色仅允许管理本租户数据，无权跨租户访问")
    return principal.tenant_id
