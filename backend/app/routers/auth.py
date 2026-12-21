"""多租户账户认证：登录、登出、密码修改与当前主体/权限/能力开关查询。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.core.security import extract_token, hash_password, is_auth_disabled
from app.routers.deps import get_client_ip, get_container, get_principal

router = APIRouter(prefix="/api/auth", tags=["账户认证"])


class LoginBody(BaseModel):
    account: str | None = None
    username: str | None = None
    password: str
    remember: bool = True


class ChangePasswordBody(BaseModel):
    old_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6)


@router.post("/login")
def login(body: LoginBody, request: Request, ctn: Container = Depends(get_container)):
    acc = (body.account or body.username or "owner").strip()
    res, err_code = ctn.auth.authenticate(acc, body.password, remember=bool(body.remember))
    if not res:
        raise err(err_code or "AUTH_DENIED")
    user = res.get("user") or {}
    tenant = res.get("tenant") or {}
    principal: Principal | None = res.get("principal")
    subject = str(user.get("username") or ctn.auth.username)
    tenant_id = str(user.get("tenant_id") or "default")
    prof = ctn.user_profile(subject)
    features = ctn.effective_features(tenant_id)

    ctn.record_audit(
        principal,
        action="auth.login",
        target_type="user",
        target_id=str(user.get("id") or subject),
        summary=f"账号 {subject} 登录成功（记住登录={'是' if body.remember else '否'}）",
        detail={"remember": bool(body.remember), "ttl_hours": res["ttl_hours"]},
        tenant_id=tenant_id,
        ip=get_client_ip(request),
    )

    return {
        "token": res["token"],
        "token_type": "Bearer",
        "jwt": True,
        "remember": bool(body.remember),
        "user_id": prof["id"],
        "subject": subject,
        "tenant_id": tenant_id,
        "tenant_name": str(tenant.get("name") or prof["tenant_name"]),
        "role_id": principal.role_id if principal else prof["role_id"],
        "role_name": principal.role_name if principal else prof["role_name"],
        "permissions": sorted(principal.permissions) if principal else ["*"],
        "is_super_admin": principal.is_super_admin if principal else True,
        "can_access_admin": principal.can_access_admin() if principal else True,
        "can_auto_approve": principal.can_auto_approve() if principal else True,
        "display_name": prof["display_name"],
        "avatar_color": prof["avatar_color"],
        "avatar_url": prof.get("avatar_url") or "",
        "role_title": prof["role_title"],
        "features": features,
        "expires_at": res["expires_at"],
        "ttl_hours": res["ttl_hours"],
    }


@router.post("/logout")
def logout(request: Request, ctn: Container = Depends(get_container)):
    token = extract_token(request)
    if token:
        ctn.auth.revoke(token, reason="logout")
    return {"ok": True}


@router.get("/me")
def me(request: Request, ctn: Container = Depends(get_container)):
    if is_auth_disabled(ctn.config.get("auth.enabled", True)):
        principal = ctn.auth.bootstrap_principal()
        prof = ctn.user_profile(principal.username)
        return {
            "authenticated": True,
            "user_id": principal.user_id,
            "subject": principal.username,
            "tenant_id": principal.tenant_id,
            "tenant_name": prof["tenant_name"],
            "role_id": principal.role_id,
            "role_name": principal.role_name,
            "permissions": sorted(principal.permissions),
            "is_super_admin": principal.is_super_admin,
            "can_access_admin": principal.can_access_admin(),
            "can_auto_approve": principal.can_auto_approve(),
            "display_name": prof["display_name"],
            "avatar_color": prof["avatar_color"],
            "avatar_url": prof.get("avatar_url") or "",
            "role_title": prof["role_title"],
            "features": ctn.effective_features(principal.tenant_id),
            "auth_enabled": False,
        }
    token = extract_token(request)
    claims = ctn.auth.verify(token)
    principal, err_code = ctn.auth.resolve_principal(claims)
    if not principal:
        raise err(err_code or "AUTH_REQUIRED")
    prof = ctn.user_profile(principal.username)
    return {
        "authenticated": True,
        "user_id": principal.user_id,
        "subject": principal.username,
        "tenant_id": principal.tenant_id,
        "tenant_name": prof["tenant_name"],
        "role_id": principal.role_id,
        "role_name": principal.role_name,
        "permissions": sorted(principal.permissions),
        "is_super_admin": principal.is_super_admin,
        "can_access_admin": principal.can_access_admin(),
        "can_auto_approve": principal.can_auto_approve(),
        "display_name": prof["display_name"],
        "avatar_color": prof["avatar_color"],
        "avatar_url": prof.get("avatar_url") or "",
        "role_title": prof["role_title"],
        "features": ctn.effective_features(principal.tenant_id),
        "auth_enabled": True,
    }


@router.post("/password")
def change_password(
    body: ChangePasswordBody,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    if not ctn.auth.check_password(body.old_password, username=principal.username):
        raise err("AUTH_DENIED", "当前密码不正确")
    new_pwd = body.new_password.strip()
    if len(new_pwd) < 6:
        raise err("CONFIG_INVALID", "新密码长度不能少于 6 位")
    encoded = hash_password(new_pwd)
    ctn.auth.set_password_hash(encoded, username=principal.username)
    if principal.username == ctn.auth.username:
        ctn.store.set_setting("auth", "password_hash", encoded)
    ctn.record_audit(
        principal,
        action="auth.change_password",
        target_type="user",
        target_id=principal.user_id,
        summary=f"账号 {principal.username} 自助修改了登录密码",
        ip=get_client_ip(request),
    )
    return {"ok": True, "subject": principal.username}
