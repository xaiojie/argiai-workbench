"""登录、登出与当前会话认证查询。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.core.container import Container
from app.core.errors import err
from app.core.security import extract_token, is_auth_disabled
from app.routers.deps import get_container

router = APIRouter(prefix="/api/auth", tags=["账户认证"])


class LoginBody(BaseModel):
    account: str = "owner"
    password: str


@router.post("/login")
def login(body: LoginBody, ctn: Container = Depends(get_container)):
    res = ctn.auth.login(body.account, body.password)
    if not res:
        raise err("AUTH_DENIED")
    token, subject, exp = res
    return {
        "token": token,
        "subject": subject,
        "expires_at": exp,
        "ttl_hours": int(ctn.config.get("auth.token_ttl_hours", 24) or 24),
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
        return {"authenticated": True, "subject": ctn.auth.username, "auth_enabled": False}
    token = extract_token(request)
    claims = ctn.auth.verify(token)
    if not claims:
        raise err("AUTH_REQUIRED")
    return {"authenticated": True, "subject": claims.get("sub", ctn.auth.username), "auth_enabled": True}
