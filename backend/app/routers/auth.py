"""多租户账户认证：密码登录、C 端自助注册（含邀请码开关）、手机号短信验证码登录、登出与改密。"""
from __future__ import annotations

import re
import secrets
import threading
import time
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rate_limit import extract_client_ip
from app.core.rbac import DEFAULT_TENANT_ID, Principal
from app.core.security import extract_token, hash_password, is_auth_disabled
from app.routers.deps import get_client_ip, get_container, get_principal
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/auth", tags=["账户认证"])

_PHONE_RE = re.compile(r"^1[3-9]\d{9}$")
_USERNAME_RE = re.compile(r"^[a-zA-Z0-9_.-]{3,32}$")

DEFAULT_AUTH_CONFIG: dict[str, Any] = {
    "allow_self_register": False,
    "require_invite_code": True,
    "allow_phone_login": False,
    "auto_create_on_phone_login": True,
    "default_tenant_id": DEFAULT_TENANT_ID,
    "default_role_id": "member",
    "sms_provider": "debug",  # debug | webhook | aliyun | tencent
    "sms_webhook_url": "",
    "sms_api_key": "",
    "sms_sign_name": "ArgiAI",
    "sms_template_code": "",
}


def get_platform_auth_config(ctn: Container) -> dict[str, Any]:
    saved = ctn.store.get_settings("platform_auth") or {}
    cfg = {**DEFAULT_AUTH_CONFIG, **saved}
    glob_feat = ctn.store.get_settings("platform_features") or {}
    if "self_register" in glob_feat:
        cfg["allow_self_register"] = bool(glob_feat["self_register"])
    if "phone_sms_login" in glob_feat:
        cfg["allow_phone_login"] = bool(glob_feat["phone_sms_login"])
    return cfg


class LoginBody(BaseModel):
    account: str | None = None
    username: str | None = None
    password: str
    remember: bool = True


class RegisterBody(BaseModel):
    username: str = Field(..., min_length=3, max_length=32)
    password: str = Field(..., min_length=6, max_length=128)
    display_name: str = ""
    phone: str = ""
    sms_code: str = ""
    invite_code: str = ""
    remember: bool = True


class SendSmsBody(BaseModel):
    phone: str = Field(..., min_length=11, max_length=16)
    purpose: str = "login"  # login | register


class PhoneLoginBody(BaseModel):
    phone: str = Field(..., min_length=11, max_length=16)
    code: str = Field(..., min_length=4, max_length=8)
    invite_code: str = ""
    display_name: str = ""
    remember: bool = True


class ChangePasswordBody(BaseModel):
    old_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6)


def _issue_auth_response(ctn: Container, user: dict[str, Any], *, remember: bool, request: Request, action: str, detail: dict[str, Any] | None = None) -> dict[str, Any]:
    ttl_h = 24 * 30 if remember else max(1, ctn.auth.ttl_s // 3600)
    ctn.store.update_user(user["id"], {"last_login_at": utcnow()})
    token, exp = ctn.auth.issue(
        user["username"],
        ttl_hours=ttl_h,
        user_id=user["id"],
        tenant_id=user["tenant_id"],
        role_id=user["role_id"],
    )
    principal, _ = ctn.auth.resolve_principal({
        "sub": user["username"],
        "uid": user["id"],
        "tid": user["tenant_id"],
        "role": user["role_id"],
        "iat": int(datetime.now(UTC).timestamp()),
    })
    tenant = ctn.store.get_tenant(user["tenant_id"]) or {}
    prof = ctn.user_profile(user["username"])
    features = ctn.effective_features(user["tenant_id"])

    ctn.record_audit(
        principal,
        action=action,
        target_type="user",
        target_id=user["id"],
        summary=f"账号 {user['username']} 认证成功（{action}）",
        detail={"remember": bool(remember), "ttl_hours": ttl_h, **(detail or {})},
        tenant_id=user["tenant_id"],
        ip=get_client_ip(request),
    )

    return {
        "token": token,
        "token_type": "Bearer",
        "jwt": True,
        "remember": bool(remember),
        "user_id": prof["id"],
        "subject": user["username"],
        "tenant_id": user["tenant_id"],
        "tenant_name": str(tenant.get("name") or prof["tenant_name"]),
        "role_id": principal.role_id if principal else prof["role_id"],
        "role_name": principal.role_name if principal else prof["role_name"],
        "permissions": sorted(principal.permissions) if principal else ["*"],
        "is_super_admin": principal.is_super_admin if principal else False,
        "can_access_admin": principal.can_access_admin() if principal else False,
        "can_auto_approve": principal.can_auto_approve(tenant) if principal else False,
        "can_use_host_hermes": principal.can_use_host_hermes() if principal else False,
        "display_name": prof["display_name"],
        "avatar_color": prof["avatar_color"],
        "avatar_url": prof.get("avatar_url") or "",
        "role_title": prof["role_title"],
        "phone": user.get("phone") or "",
        "argi_id": prof.get("argi_id") or "",
        "department": prof.get("department") or "",
        "job_title": prof.get("job_title") or "",
        "real_name_status": prof.get("real_name_status") or "unverified",
        "im_status": prof.get("im_status") or "active",
        "credits_balance": prof.get("credits_balance", 0.0),
        "billing_enabled": prof.get("billing_enabled", True),
        "credits_exempt": prof.get("credits_exempt", False),
        "features": features,
        "expires_at": exp,
        "ttl_hours": ttl_h,
    }


@router.get("/public-config")
def public_auth_config(ctn: Container = Depends(get_container)):
    """公开免登录接口：供登录弹窗/登录页查询当前已开启的注册、邀请码与手机号登录方式。"""
    cfg = get_platform_auth_config(ctn)
    allow_reg = bool(cfg.get("allow_self_register"))
    allow_phone = bool(cfg.get("allow_phone_login"))
    return {
        "allow_self_register": allow_reg,
        "self_register": allow_reg,
        "require_invite_code": bool(cfg.get("require_invite_code")),
        "allow_phone_login": allow_phone,
        "phone_sms_login": allow_phone,
        "demo_login_enabled": bool(cfg.get("demo_login_enabled", False)),
        "sms_provider": str(cfg.get("sms_provider") or "debug"),
        "sms_debug_mode": (cfg.get("sms_provider") == "debug"),
    }


@router.post("/login")
def login(body: LoginBody, request: Request, ctn: Container = Depends(get_container)):
    acc = (body.account or body.username or "owner").strip()
    client_ip = extract_client_ip(request)
    guard = getattr(ctn, "security_guard", None)
    if guard and guard.is_enforced(request):
        lock_rem = guard.check_login_lock(ip=client_ip, account=acc)
        if lock_rem > 0:
            raise err(
                "RATE_LIMITED",
                f"登录失败次数过多，已临时锁定 {lock_rem} 秒，请稍后再试",
                status=429,
                detail={"retry_after": lock_rem, "reason": "brute_force_lock"},
            )
    res, err_code = ctn.auth.authenticate(acc, body.password, remember=bool(body.remember))
    if not res:
        if guard and guard.is_enforced(request):
            locked_s = guard.record_login_failure(ip=client_ip, account=acc)
            if locked_s > 0:
                raise err(
                    "RATE_LIMITED",
                    f"连续登录失败次数过多，已临时锁定 {locked_s} 秒，请稍后再试",
                    status=429,
                    detail={"retry_after": locked_s, "reason": "brute_force_lock"},
                )
        raise err(err_code or "AUTH_DENIED")
    if guard:
        guard.clear_login_failure(ip=client_ip, account=acc)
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
        "can_auto_approve": principal.can_auto_approve(tenant) if principal else True,
        "can_use_host_hermes": principal.can_use_host_hermes() if principal else True,
        "display_name": prof["display_name"],
        "avatar_color": prof["avatar_color"],
        "avatar_url": prof.get("avatar_url") or "",
        "role_title": prof["role_title"],
        "phone": user.get("phone") or "",
        "argi_id": prof.get("argi_id") or "",
        "department": prof.get("department") or "",
        "job_title": prof.get("job_title") or "",
        "real_name_status": prof.get("real_name_status") or "unverified",
        "im_status": prof.get("im_status") or "active",
        "credits_balance": prof.get("credits_balance", 0.0),
        "billing_enabled": prof.get("billing_enabled", True),
        "credits_exempt": prof.get("credits_exempt", False),
        "features": features,
        "expires_at": res["expires_at"],
        "ttl_hours": res["ttl_hours"],
    }


@router.post("/register")
def self_register(body: RegisterBody, request: Request, ctn: Container = Depends(get_container)):
    cfg = get_platform_auth_config(ctn)
    if not cfg.get("allow_self_register"):
        raise err("FEATURE_DISABLED", "平台当前未开启自助注册，请联系管理员开通账号")

    uname = body.username.strip()
    if not _USERNAME_RE.match(uname):
        raise err("CONFIG_INVALID", "用户名仅支持 3–32 位字母、数字、下划线或连字符")
    if ctn.store.get_user_by_username(uname):
        raise err("CONFIG_INVALID", "该用户名已被注册，请更换")

    phone = body.phone.strip()
    if phone:
        if not _PHONE_RE.match(phone):
            raise err("CONFIG_INVALID", "手机号格式不正确")
        if ctn.store.get_user_by_phone(phone):
            raise err("CONFIG_INVALID", "该手机号已绑定其他账号")
        if cfg.get("allow_phone_login") and body.sms_code.strip():
            if not ctn.store.verify_and_consume_sms_code(phone, body.sms_code.strip(), purpose="register"):
                raise err("AUTH_DENIED", "短信验证码无效或已过期")

    target_tid = str(cfg.get("default_tenant_id") or DEFAULT_TENANT_ID)
    target_role = str(cfg.get("default_role_id") or "member")

    inv_code = body.invite_code.strip().upper()
    if cfg.get("require_invite_code") and not inv_code:
        raise err("CONFIG_INVALID", "当前开启了邀请码注册模式，请输入有效邀请码")
    if inv_code:
        inv = ctn.store.consume_invite_code(inv_code)
        if not inv:
            raise err("CONFIG_INVALID", "邀请码不存在、已失效或使用次数已达上限")
        target_tid = str(inv.get("tenant_id") or target_tid)
        target_role = str(inv.get("role_id") or target_role)
        # 安全兜底：邀请码最高不允许直接授超管
        if target_role == "super_admin":
            target_role = "member"

    tenant = ctn.store.get_tenant(target_tid)
    if not tenant or tenant.get("status") != "active":
        raise err("TENANT_SUSPENDED", "目标租户不可用，请联系管理员")
    max_users = int((tenant.get("quota") or {}).get("max_users") or 50)
    if ctn.store.count_users(tenant_id=target_tid) >= max_users:
        raise err("QUOTA_EXCEEDED", "该空间成员配额已满，请联系管理员扩容")

    user = ctn.store.create_user(
        username=uname,
        password_hash=hash_password(body.password),
        tenant_id=target_tid,
        role_id=target_role,
        display_name=(body.display_name.strip() or uname),
        role_title="ArgiAI 社区成员",
        phone=phone,
        status="active",
    )
    ctn.store.create_notification(
        tenant_id=target_tid,
        user_id=user["id"],
        kind="system",
        title="欢迎加入 ArgiAI！",
        body="你的账号已自助注册成功，可直接体验阿吉社区与智能工作台。",
        link="/workbench/",
    )
    return _issue_auth_response(ctn, user, remember=bool(body.remember), request=request, action="auth.register", detail={"invite_code": inv_code})


@router.post("/sms/send")
def send_sms_otp(body: SendSmsBody, request: Request, ctn: Container = Depends(get_container)):
    cfg = get_platform_auth_config(ctn)
    if not cfg.get("allow_phone_login"):
        raise err("FEATURE_DISABLED", "平台当前未开启手机号验证码登录功能")
    phone = body.phone.strip()
    if not _PHONE_RE.match(phone):
        raise err("CONFIG_INVALID", "请输入有效的 11 位中国大陆手机号")
    purpose = body.purpose if body.purpose in ("login", "register") else "login"

    # 60 秒发送频控
    latest = ctn.store.latest_sms_code(phone, purpose=purpose)
    if latest and latest.get("created_at"):
        try:
            prev_dt = datetime.fromisoformat(str(latest["created_at"]).replace("Z", "+00:00"))
            elapsed = (datetime.now(UTC) - prev_dt).total_seconds()
            if elapsed < 60:
                raise err("RATE_LIMITED", f"发送过于频繁，请 {max(1, int(60 - elapsed))} 秒后再试")
        except ValueError:
            pass

    code = f"{secrets.randbelow(900000) + 100000}"
    ctn.store.create_sms_code(phone=phone, code=code, purpose=purpose, ttl_s=300, ip=get_client_ip(request))
    provider = str(cfg.get("sms_provider") or "debug").strip().lower()

    if provider == "webhook":
        wh = str(cfg.get("sms_webhook_url") or "").strip()
        if not wh:
            raise err("CONFIG_INVALID", "短信 Webhook 地址未配置")
        try:
            hdrs = {"Content-Type": "application/json"}
            if cfg.get("sms_api_key"):
                hdrs["Authorization"] = f"Bearer {cfg['sms_api_key']}"
            with httpx.Client(timeout=10.0) as client:
                r = client.post(wh, json={"phone": phone, "code": code, "purpose": purpose, "sign_name": cfg.get("sms_sign_name"), "template_code": cfg.get("sms_template_code")}, headers=hdrs)
            if r.status_code >= 400:
                raise err("INTERNAL_ERROR", f"短信通道返回 HTTP {r.status_code}")
        except Exception as exc:
            if hasattr(exc, "code"):
                raise
            raise err("INTERNAL_ERROR", f"短信发送失败：{exc}")
        return {"ok": True, "provider": "webhook", "ttl_seconds": 300}

    if provider in ("aliyun", "tencent"):
        if not cfg.get("sms_api_key") or not cfg.get("sms_template_code"):
            raise err("CONFIG_INVALID", f"{provider} 短信通道尚未配置完密钥与模板 ID，请先在后台完善配置或切换为调试模式")
        # 若配了自定义网关地址可透传
        wh = str(cfg.get("sms_webhook_url") or "").strip()
        if wh:
            with httpx.Client(timeout=10.0) as client:
                client.post(wh, json={"provider": provider, "phone": phone, "code": code, "sign_name": cfg.get("sms_sign_name"), "template_code": cfg.get("sms_template_code")})
        return {"ok": True, "provider": provider, "ttl_seconds": 300}

    # 调试/体验模式：验证码直接回显，便于无短信网关时完成全流程验证
    return {"ok": True, "provider": "debug", "ttl_seconds": 300, "debug_code": code, "tip": "当前为调试演示短信通道，验证码已直接返回"}


@router.post("/login-phone")
def login_by_phone(body: PhoneLoginBody, request: Request, ctn: Container = Depends(get_container)):
    cfg = get_platform_auth_config(ctn)
    if not cfg.get("allow_phone_login"):
        raise err("FEATURE_DISABLED", "平台当前未开启手机号验证码登录功能")
    phone = body.phone.strip()
    if not _PHONE_RE.match(phone):
        raise err("CONFIG_INVALID", "手机号格式不正确")
    if not ctn.store.verify_and_consume_sms_code(phone, body.code.strip(), purpose="login"):
        raise err("AUTH_DENIED", "验证码不正确或已过期")

    user = ctn.store.get_user_by_phone(phone, include_secret=True)
    if user:
        if user.get("status") != "active":
            raise err("ACCOUNT_DISABLED")
        tenant = ctn.store.get_tenant(user["tenant_id"])
        if not tenant or tenant.get("status") != "active":
            raise err("TENANT_SUSPENDED")
        if user.get("real_name_status") != "verified":
            ctn.store.update_user(user["id"], {"real_name_status": "verified"})
            user = ctn.store.get_user(user["id"], include_secret=True) or user
        return _issue_auth_response(ctn, user, remember=bool(body.remember), request=request, action="auth.login_phone", detail={"phone": phone})

    if not cfg.get("auto_create_on_phone_login"):
        raise err("AUTH_DENIED", "该手机号尚未绑定账号，请联系管理员开通")

    target_tid = str(cfg.get("default_tenant_id") or DEFAULT_TENANT_ID)
    target_role = str(cfg.get("default_role_id") or "member")
    inv_code = body.invite_code.strip().upper()
    if cfg.get("require_invite_code") and not inv_code:
        raise err("CONFIG_INVALID", "首次手机号登录需要填写有效邀请码")
    if inv_code:
        inv = ctn.store.consume_invite_code(inv_code)
        if not inv:
            raise err("CONFIG_INVALID", "邀请码无效或已用完")
        target_tid = str(inv.get("tenant_id") or target_tid)
        target_role = str(inv.get("role_id") or target_role)
        if target_role == "super_admin":
            target_role = "member"

    uname = f"u_{phone[-4:]}_{secrets.token_hex(2)}"
    user = ctn.store.create_user(
        username=uname,
        password_hash=hash_password(secrets.token_urlsafe(16)),
        tenant_id=target_tid,
        role_id=target_role,
        display_name=(body.display_name.strip() or f"用户{phone[-4:]}"),
        role_title="ArgiAI 社区成员",
        phone=phone,
        status="active",
    )
    return _issue_auth_response(ctn, user, remember=bool(body.remember), request=request, action="auth.login_phone_auto_register", detail={"phone": phone})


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
        tenant = ctn.store.get_tenant(principal.tenant_id)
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
            "can_auto_approve": principal.can_auto_approve(tenant),
            "can_use_host_hermes": principal.can_use_host_hermes(),
            "display_name": prof["display_name"],
            "avatar_color": prof["avatar_color"],
            "avatar_url": prof.get("avatar_url") or "",
            "role_title": prof["role_title"],
            "argi_id": prof.get("argi_id") or "",
            "department": prof.get("department") or "",
            "job_title": prof.get("job_title") or "",
            "real_name_status": prof.get("real_name_status") or "unverified",
            "im_status": prof.get("im_status") or "active",
            "credits_balance": prof.get("credits_balance", 0.0),
            "billing_enabled": prof.get("billing_enabled", True),
            "credits_exempt": prof.get("credits_exempt", False),
            "features": ctn.effective_features(principal.tenant_id),
            "auth_enabled": False,
        }
    token = extract_token(request)
    claims = ctn.auth.verify(token)
    principal, err_code = ctn.auth.resolve_principal(claims)
    if not principal:
        raise err(err_code or "AUTH_REQUIRED")
    prof = ctn.user_profile(principal.username)
    tenant = ctn.store.get_tenant(principal.tenant_id)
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
        "can_auto_approve": principal.can_auto_approve(tenant),
        "can_use_host_hermes": principal.can_use_host_hermes(),
        "display_name": prof["display_name"],
        "avatar_color": prof["avatar_color"],
        "avatar_url": prof.get("avatar_url") or "",
        "role_title": prof["role_title"],
        "argi_id": prof.get("argi_id") or "",
        "department": prof.get("department") or "",
        "job_title": prof.get("job_title") or "",
        "real_name_status": prof.get("real_name_status") or "unverified",
        "im_status": prof.get("im_status") or "active",
        "credits_balance": prof.get("credits_balance", 0.0),
        "billing_enabled": prof.get("billing_enabled", True),
        "credits_exempt": prof.get("credits_exempt", False),
        "aud": str((claims or {}).get("aud") or "all"),
        "features": ctn.effective_features(principal.tenant_id),
        "auth_enabled": True,
    }


class TokenExchangeBody(BaseModel):
    target_audience: str = Field(..., min_length=2, max_length=32)


_SSO_LOCK = threading.Lock()
_SSO_TICKETS: dict[str, dict[str, Any]] = {}
_SSO_TICKET_TTL_S = 60
_ALLOWED_SSO_ROOT_DOMAINS = (
    "argiai.com",
    "argiagent.com",
    "ailanyun.com",
    "papaclaoud.top",
)
_ALLOWED_SSO_EXACT_HOSTS = frozenset({
    "localhost",
    "127.0.0.1",
    "119.29.206.75",
})


def _normalize_sso_host(raw: str) -> str:
    host = (raw or "").strip().lower()
    if "://" in host:
        host = host.split("://", 1)[1]
    host = host.split("/", 1)[0].split(":", 1)[0].strip(".")
    return host


def _is_allowed_sso_host(host: str, current_host: str = "") -> bool:
    if not host:
        return True
    if host == current_host or host in _ALLOWED_SSO_EXACT_HOSTS:
        return True
    return any(host == d or host.endswith(f".{d}") for d in _ALLOWED_SSO_ROOT_DOMAINS)


def _prune_sso_tickets(now_ts: float) -> None:
    expired = [k for k, v in _SSO_TICKETS.items() if float(v.get("exp") or 0) <= now_ts]
    for k in expired:
        _SSO_TICKETS.pop(k, None)


class SsoTicketBody(BaseModel):
    target_host: str = Field("", max_length=128)


class SsoExchangeBody(BaseModel):
    ticket: str = Field(..., min_length=16, max_length=256)


@router.post("/sso-ticket")
def issue_sso_ticket(
    body: SsoTicketBody,
    request: Request,
    principal: Principal = Depends(get_principal),
):
    """签发 60 秒一次性跨域名免登票据（供 argiai.com / argiagent.com / ailanyun.com 之间安全跳转）。"""
    req_host = _normalize_sso_host(request.headers.get("host") or (request.url.hostname or ""))
    target_host = _normalize_sso_host(body.target_host)
    if target_host and not _is_allowed_sso_host(target_host, req_host):
        raise err("CONFIG_INVALID", f"不支持的跨域名跳转目标：{target_host}")

    ticket = secrets.token_urlsafe(32)
    now_ts = time.time()
    with _SSO_LOCK:
        _prune_sso_tickets(now_ts)
        # 限制单进程票据缓存上限防止内存滥用
        if len(_SSO_TICKETS) > 4096:
            oldest = sorted(_SSO_TICKETS.items(), key=lambda kv: float(kv[1].get("exp") or 0))[:1024]
            for k, _ in oldest:
                _SSO_TICKETS.pop(k, None)
        _SSO_TICKETS[ticket] = {
            "user_id": principal.user_id,
            "username": principal.username,
            "tenant_id": principal.tenant_id,
            "role_id": principal.role_id,
            "target_host": target_host,
            "exp": now_ts + _SSO_TICKET_TTL_S,
        }
    return {
        "ticket": ticket,
        "expires_in": _SSO_TICKET_TTL_S,
        "target_host": target_host,
    }


@router.post("/sso-exchange")
def exchange_sso_ticket(
    body: SsoExchangeBody,
    request: Request,
    ctn: Container = Depends(get_container),
):
    """一次性兑换跨域名免登票据为当前域名可用的正式 JWT 登录态（用后即焚）。"""
    raw_ticket = (body.ticket or "").strip()
    now_ts = time.time()
    with _SSO_LOCK:
        _prune_sso_tickets(now_ts)
        entry = _SSO_TICKETS.pop(raw_ticket, None)
    if not entry or float(entry.get("exp") or 0) <= now_ts:
        raise err("AUTH_INVALID", "跨域名免登票据无效或已过期，请重新跳转或登录")

    user = ctn.store.get_user(str(entry["user_id"]), include_secret=True)
    if not user and entry.get("username"):
        user = ctn.store.get_user_by_username(str(entry["username"]), include_secret=True)
    if not user:
        raise err("AUTH_INVALID", "对应账号不存在")
    if str(user.get("status") or "active") != "active":
        raise err("AUTH_DENIED", "该账号已被停用，无法跨域名登录")

    resp = _issue_auth_response(
        ctn,
        user,
        remember=True,
        request=request,
        action="auth.sso_exchange",
        detail={"target_host": entry.get("target_host") or ""},
    )
    resp["authenticated"] = True
    return resp


@router.post("/token/exchange")
def exchange_scoped_token(
    body: TokenExchangeBody,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    """签发指定应用作用域（community / im / workbench）的受限短效 JWT，实现多端同根身份隔离。"""
    aud = body.target_audience.strip().lower()
    scope_map = {
        "community": ["community:read", "community:engage"],
        "im": ["im:chat", "im:contacts", "im:tasks"],
        "workbench": ["workbench:chat", "workbench:tasks", "workbench:files"],
    }
    if aud not in scope_map:
        raise err("CONFIG_INVALID", "不支持的目标应用域，仅支持 community / im / workbench")
    tok, exp = ctn.auth.issue(
        principal.username,
        ttl_hours=12,
        user_id=principal.user_id,
        tenant_id=principal.tenant_id,
        role_id=principal.role_id,
        audience=aud,
        scopes=scope_map[aud],
    )
    return {"token": tok, "token_type": "Bearer", "aud": aud, "scopes": scope_map[aud], "expires_at": exp}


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
