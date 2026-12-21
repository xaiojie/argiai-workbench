"""登录、登出、密码修改与当前会话认证查询。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.security import extract_token, hash_password, is_auth_disabled
from app.routers.deps import get_container, get_subject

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
def login(body: LoginBody, ctn: Container = Depends(get_container)):
    acc = (body.account or body.username or "owner").strip()
    res = ctn.auth.login(acc, body.password, remember=bool(body.remember))
    if not res:
        raise err("AUTH_DENIED")
    token, subject, exp, ttl_hours = res
    prof = ctn.user_profile(subject)
    return {
        "token": token,
        "token_type": "Bearer",
        "jwt": True,
        "remember": bool(body.remember),
        "subject": subject,
        "display_name": prof["display_name"],
        "avatar_color": prof["avatar_color"],
        "role_title": prof["role_title"],
        "expires_at": exp,
        "ttl_hours": ttl_hours,
    }


@router.post("/logout")
def logout(request: Request, ctn: Container = Depends(get_container)):
    token = extract_token(request)
    if token:
        ctn.auth.revoke(token)
    return {"ok": True}


@router.get("/me")
def me(request: Request, ctn: Container = Depends(get_container)):
    if is_auth_disabled(ctn.config.get("auth.enabled", True)):
        prof = ctn.user_profile(ctn.auth.username)
        return {
            "authenticated": True,
            "subject": ctn.auth.username,
            "display_name": prof["display_name"],
            "avatar_color": prof["avatar_color"],
            "role_title": prof["role_title"],
            "auth_enabled": False,
        }
    token = extract_token(request)
    claims = ctn.auth.verify(token)
    if not claims:
        raise err("AUTH_REQUIRED")
    sub = str(claims.get("sub", ctn.auth.username))
    prof = ctn.user_profile(sub)
    return {
        "authenticated": True,
        "subject": sub,
        "display_name": prof["display_name"],
        "avatar_color": prof["avatar_color"],
        "role_title": prof["role_title"],
        "auth_enabled": True,
    }


@router.post("/password")
def change_password(
    body: ChangePasswordBody,
    subject: str = Depends(get_subject),
    ctn: Container = Depends(get_container),
):
    if not ctn.auth.check_password(body.old_password):
        raise err("AUTH_DENIED", "当前密码不正确")
    new_pwd = body.new_password.strip()
    if len(new_pwd) < 6:
        raise err("CONFIG_INVALID", "新密码长度不能少于 6 位")
    encoded = hash_password(new_pwd)
    ctn.store.set_setting("auth", "password_hash", encoded)
    ctn.auth.set_password_hash(encoded)
    return {"ok": True, "subject": subject}
