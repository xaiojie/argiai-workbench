"""多租户账户认证（标准 RFC 7519 HS256 JWT + 数据库持久化吊销 + 实时用户/租户状态校验 + RBAC Principal）。"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import threading
import time
import uuid
from typing import Any

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.core.i18n import extract_request_lang, localize_error_message
from app.core.rbac import DEFAULT_TENANT_ID, Principal
from app.store.sqlite_store import utcnow

WHITELIST = frozenset({
    "/healthz",
    "/health",
    "/api/auth/login",
    "/api/auth/me",
    "/api/auth/public-config",
    "/api/auth/register",
    "/api/auth/sms/send",
    "/api/auth/login-phone",
    "/api/auth/sso-exchange",
    "/api/community/contents",
    "/api/community/pack-samples",
    "/api/community/events/counts",
    "/api/community/circles/counts",
    "/api/i18n/translate",
    "/api/docs",
    "/api/openapi.json",
})

_JWT_HEADER_B64 = base64.urlsafe_b64encode(
    json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8")
).decode("ascii").rstrip("=")


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64url_decode(val: str) -> bytes:
    return base64.urlsafe_b64decode(val + "=" * (-len(val) % 4))


def hash_password(password: str, salt: bytes | None = None) -> str:
    s = salt or os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), s, 120_000)
    return f"pbkdf2_sha256${base64.b64encode(s).decode('ascii')}${base64.b64encode(dk).decode('ascii')}"


def verify_password_hash(password: str, encoded: str) -> bool:
    try:
        scheme, salt_b64, dk_b64 = encoded.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        s = base64.b64decode(salt_b64)
        expected = base64.b64decode(dk_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), s, 120_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


class AuthService:
    def __init__(
        self,
        secret: str,
        username: str,
        password: str,
        ttl_hours: int = 24,
        password_hash: str = "",
        store=None,
    ):
        self._secret = secret.encode("utf-8")
        self.username = username.strip() or "owner"
        self.password = password
        self._password_hash = password_hash
        self.ttl_s = max(1, int(ttl_hours)) * 3600
        self.store = store
        self._revoked: set[str] = set()
        self._lock = threading.Lock()
        self.ensure_bootstrap_owner()

    def ensure_bootstrap_owner(self) -> None:
        """确保默认主租户的平台超级管理员账号在 users 表中存在，并平滑迁移旧单用户配置。"""
        if self.store is None:
            return
        existing = self.store.get_user_by_username(self.username, include_secret=True)
        if existing:
            return
        saved_auth = self.store.get_settings("auth")
        saved_prof = self.store.get_settings("user_profile")
        pw_hash = str(self._password_hash or saved_auth.get("password_hash") or "").strip()
        if not pw_hash:
            pw_hash = hash_password(self.password)
        display_name = str(saved_prof.get("display_name") or ("阿吉管理员" if self.username == "owner" else self.username))
        role_title = str(saved_prof.get("role_title") or "平台超级管理员")
        bio = str(saved_prof.get("bio") or "正在使用 ArgiAI 智能工作台与阿吉社区")
        avatar_color = str(saved_prof.get("avatar_color") or "#7C3AED")
        try:
            self.store.create_user(
                user_id=f"U-{self.username}",
                username=self.username,
                password_hash=pw_hash,
                tenant_id=DEFAULT_TENANT_ID,
                role_id="super_admin",
                display_name=display_name,
                role_title=role_title,
                bio=bio,
                avatar_color=avatar_color,
                status="active",
            )
        except Exception:
            # 并发启动容错
            pass

    def check_password(self, raw_password: str, username: str | None = None) -> bool:
        if self.store is not None:
            uname = (username or self.username).strip()
            u = self.store.get_user_by_username(uname, include_secret=True)
            if u is None and uname == "admin":
                u = self.store.get_user_by_username(self.username, include_secret=True)
            if u and u.get("password_hash"):
                return verify_password_hash(raw_password, str(u["password_hash"]))
        if self._password_hash:
            return verify_password_hash(raw_password, self._password_hash)
        return hmac.compare_digest(raw_password, self.password)

    def set_password_hash(self, encoded: str, username: str | None = None) -> None:
        uname = (username or self.username).strip()
        with self._lock:
            if uname == self.username:
                self._password_hash = encoded
        if self.store is not None:
            u = self.store.get_user_by_username(uname, include_secret=True)
            if u:
                self.store.update_user(u["id"], {"password_hash": encoded})

    def _sign_input(self, signing_input: str) -> str:
        digest = hmac.new(self._secret, signing_input.encode("utf-8"), hashlib.sha256).digest()
        return _b64url_encode(digest)

    def issue(
        self,
        subject: str = "owner",
        *,
        ttl_hours: int | None = None,
        user_id: str = "",
        tenant_id: str = DEFAULT_TENANT_ID,
        role_id: str = "super_admin",
        audience: str = "all",
        scopes: list[str] | None = None,
    ) -> tuple[str, int]:
        now = int(time.time())
        ttl_s = max(1, int(ttl_hours)) * 3600 if ttl_hours is not None else self.ttl_s
        exp = now + ttl_s
        payload = {
            "sub": subject,
            "uid": user_id or f"U-{subject}",
            "tid": tenant_id or DEFAULT_TENANT_ID,
            "role": role_id or "member",
            "aud": audience or "all",
            "scp": list(scopes) if scopes is not None else ["community", "im", "workbench"],
            "iat": now,
            "exp": exp,
            "jti": uuid.uuid4().hex[:16],
        }
        payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
        signing_input = f"{_JWT_HEADER_B64}.{payload_b64}"
        sig = self._sign_input(signing_input)
        return f"{signing_input}.{sig}", exp

    def authenticate(self, account: str, password: str, *, remember: bool = False) -> tuple[dict[str, Any] | None, str | None]:
        """校验账号密码、用户启停状态与所属租户状态，返回 (登录结果 dict, 错误码)。"""
        acc = account.strip()
        if not acc:
            return None, "AUTH_DENIED"
        ttl_h = 24 * 30 if remember else max(1, self.ttl_s // 3600)

        if self.store is not None:
            user = self.store.get_user_by_username(acc, include_secret=True)
            if user is None and acc == "admin":
                user = self.store.get_user_by_username(self.username, include_secret=True)
            if user is None:
                return None, "AUTH_DENIED"
            if not verify_password_hash(password, str(user.get("password_hash") or "")):
                return None, "AUTH_DENIED"
            if user.get("status") != "active":
                return None, "ACCOUNT_DISABLED"
            tenant = self.store.get_tenant(user["tenant_id"])
            if not tenant or tenant.get("status") != "active":
                return None, "TENANT_SUSPENDED"

            self.store.update_user(user["id"], {"last_login_at": utcnow()})
            token, exp = self.issue(
                user["username"],
                ttl_hours=ttl_h,
                user_id=user["id"],
                tenant_id=user["tenant_id"],
                role_id=user["role_id"],
            )
            principal, _ = self.resolve_principal({
                "sub": user["username"],
                "uid": user["id"],
                "tid": user["tenant_id"],
                "role": user["role_id"],
                "iat": int(time.time()),
            })
            return {
                "token": token,
                "expires_at": exp,
                "ttl_hours": ttl_h,
                "user": self.store.get_user(user["id"]),
                "tenant": tenant,
                "principal": principal,
            }, None

        # 无 store 时的降级兼容
        if acc in {self.username, "owner", "admin"} and self.check_password(password):
            token, exp = self.issue(self.username, ttl_hours=ttl_h)
            return {"token": token, "expires_at": exp, "ttl_hours": ttl_h, "user": None, "tenant": None, "principal": None}, None
        return None, "AUTH_DENIED"

    def login(self, account: str, password: str, *, remember: bool = False) -> tuple[str, str, int, int] | None:
        res, _ = self.authenticate(account, password, remember=remember)
        if not res:
            return None
        sub = (res.get("user") or {}).get("username") or self.username
        return str(res["token"]), str(sub), int(res["expires_at"]), int(res["ttl_hours"])

    def resolve_principal(self, claims: dict[str, Any] | None) -> tuple[Principal | None, str | None]:
        """根据 JWT claims 从数据库实时还原 Principal，确保禁用用户/暂停租户/强退即时生效。"""
        if not claims:
            return None, "AUTH_REQUIRED"
        sub = str(claims.get("sub") or self.username)
        uid = str(claims.get("uid") or "")
        iat = int(claims.get("iat") or 0)

        if self.store is None:
            return Principal(
                user_id=uid or f"U-{sub}",
                username=sub,
                tenant_id=str(claims.get("tid") or DEFAULT_TENANT_ID),
                role_id=str(claims.get("role") or "super_admin"),
                role_name="平台超级管理员",
                display_name=sub,
                permissions={"*"},
            ), None

        user = (self.store.get_user(uid) if uid else None) or self.store.get_user_by_username(sub)
        if not user:
            return None, "AUTH_REQUIRED"
        if user.get("status") != "active":
            return None, "ACCOUNT_DISABLED"

        # 管理员强制下线检查（token_not_before）
        nbf = int((user.get("preferences") or {}).get("token_not_before") or 0)
        if nbf and iat and iat < nbf:
            return None, "AUTH_REQUIRED"

        tenant = self.store.get_tenant(user["tenant_id"])
        if not tenant or tenant.get("status") != "active":
            return None, "TENANT_SUSPENDED"

        role = self.store.get_role(user["role_id"]) or {"id": user["role_id"], "name": user["role_id"], "permissions": []}
        perms = set(role.get("permissions") or [])
        return Principal(
            user_id=user["id"],
            username=user["username"],
            tenant_id=user["tenant_id"],
            role_id=user["role_id"],
            role_name=str(role.get("name") or user["role_id"]),
            display_name=str(user.get("display_name") or user["username"]),
            avatar_color=str(user.get("avatar_color") or "#7C3AED"),
            role_title=str(user.get("role_title") or role.get("name") or ""),
            permissions=perms,
        ), None

    def bootstrap_principal(self) -> Principal:
        """用于关闭鉴权模式（ARGI_AUTH=off）的默认超级管理员主体。"""
        p, _ = self.resolve_principal({"sub": self.username, "uid": f"U-{self.username}", "tid": DEFAULT_TENANT_ID})
        if p:
            return p
        return Principal(
            user_id=f"U-{self.username}",
            username=self.username,
            tenant_id=DEFAULT_TENANT_ID,
            role_id="super_admin",
            role_name="平台超级管理员",
            display_name="阿吉管理员",
            permissions={"*"},
        )

    def _is_revoked(self, token: str, jti: str = "") -> bool:
        with self._lock:
            if token in self._revoked or (jti and jti in self._revoked):
                return True
        if jti and self.store is not None:
            try:
                return bool(self.store.is_jti_revoked(jti))
            except Exception:
                return False
        return False

    def revoke(self, token: str, *, reason: str = "logout") -> None:
        if not token:
            return
        claims = self.verify(token)
        jti = str(claims.get("jti") or "") if claims else ""
        exp = int(claims.get("exp") or (int(time.time()) + self.ttl_s)) if claims else (int(time.time()) + self.ttl_s)
        uname = str(claims.get("sub") or "") if claims else ""
        tid = str(claims.get("tid") or "") if claims else ""
        with self._lock:
            self._revoked.add(token)
            if jti:
                self._revoked.add(jti)
        if jti and self.store is not None:
            try:
                self.store.revoke_jti(jti, exp, username=uname, tenant_id=tid, reason=reason)
            except Exception:
                pass

    def verify(self, token: str) -> dict | None:
        if not token:
            return None
        try:
            parts = token.split(".")
            if len(parts) == 3:
                header_b64, payload_b64, sig = parts
                header = json.loads(_b64url_decode(header_b64))
                if header.get("alg") != "HS256":
                    return None
                if not hmac.compare_digest(self._sign_input(f"{header_b64}.{payload_b64}"), sig):
                    return None
                data = json.loads(_b64url_decode(payload_b64))
            elif len(parts) == 2:
                payload_b64, sig = parts
                if not hmac.compare_digest(self._sign_input(payload_b64), sig):
                    return None
                data = json.loads(_b64url_decode(payload_b64))
            else:
                return None

            if int(data.get("exp", 0)) < int(time.time()):
                return None
            jti = str(data.get("jti") or "")
            if self._is_revoked(token, jti):
                return None
            return data
        except Exception:
            return None


def extract_token(request) -> str:
    hdr = (request.headers.get("x-argi-token") or "").strip()
    if hdr:
        return hdr
    auth = (request.headers.get("authorization") or "").strip()
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    q_tok = (request.query_params.get("token") or "").strip()
    if q_tok:
        return q_tok
    if request.url.path.startswith("/api/evo-lab/runs/") and "/preview" in request.url.path:
        return (request.cookies.get("argi_evo_preview") or "").strip()
    return ""


def is_auth_disabled(config_enabled: str | bool = True) -> bool:
    env_val = (os.environ.get("ARGI_AUTH") or "").strip().lower()
    if env_val in ("off", "0", "false", "no"):
        return True
    if env_val in ("on", "1", "true", "yes"):
        return False
    if isinstance(config_enabled, bool):
        return not config_enabled
    return str(config_enabled).strip().lower() in ("off", "0", "false", "no")


class AuthGateMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, container):
        super().__init__(app)
        self.container = container

    async def dispatch(self, request, call_next):
        path = request.url.path
        if request.method == "OPTIONS":
            return await call_next(request)
        if (
            not path.startswith("/api/")
            or path in WHITELIST
            or path.startswith("/api/billing/webhooks/")
            or (path.startswith("/api/im/connectors/") and path.endswith("/webhook"))
            or (
                request.method == "GET"
                and (
                    path.startswith("/api/community/contents")
                    or path.startswith("/api/avatars/")
                    or path.startswith("/api/cms-media/")
                )
            )
        ):
            return await call_next(request)
        if is_auth_disabled(self.container.config.get("auth.enabled", True)):
            principal = self.container.auth.bootstrap_principal()
            request.state.principal = principal
            request.state.subject = principal.username
            request.state.tenant_id = principal.tenant_id
            return await call_next(request)
        token = extract_token(request)
        claims = self.container.auth.verify(token)
        principal, err_code = self.container.auth.resolve_principal(claims)
        lang = extract_request_lang(request)
        if not principal:
            if err_code == "ACCOUNT_DISABLED":
                return JSONResponse(
                    {
                        "code": "ACCOUNT_DISABLED",
                        "message": localize_error_message("ACCOUNT_DISABLED", "当前账号已被管理员禁用，请联系管理员", lang),
                        "detail": {"path": path},
                    },
                    status_code=403,
                )
            if err_code == "TENANT_SUSPENDED":
                return JSONResponse(
                    {
                        "code": "TENANT_SUSPENDED",
                        "message": localize_error_message("TENANT_SUSPENDED", "所属租户已暂停服务，请联系平台管理员", lang),
                        "detail": {"path": path},
                    },
                    status_code=403,
                )
            return JSONResponse(
                {
                    "code": "AUTH_REQUIRED",
                    "message": localize_error_message("AUTH_REQUIRED", "需要登录后才能访问该接口", lang),
                    "detail": {"path": path},
                },
                status_code=401,
            )
        # 应用级 audience/scope 边界隔离：纯社区受限 Token 不允许直调执行引擎或管理后台接口
        aud = str((claims or {}).get("aud") or "all").strip().lower()
        if aud == "community":
            restricted_exec = (
                path.startswith("/api/hermes/")
                or path.startswith("/api/admin/")
                or path.startswith("/api/packs")
                or (path.startswith("/api/tasks") and request.method in ("POST", "PUT", "PATCH", "DELETE"))
            )
            if restricted_exec:
                return JSONResponse(
                    {
                        "code": "TOKEN_AUDIENCE_FORBIDDEN",
                        "message": localize_error_message(
                            "TOKEN_AUDIENCE_FORBIDDEN",
                            "当前社区受限令牌无权直接调用执行引擎或管理接口，请通过工作台或交换令牌访问",
                            lang,
                        ),
                        "detail": {"aud": aud, "path": path},
                    },
                    status_code=403,
                )
        request.state.token_claims = claims or {}
        request.state.principal = principal
        request.state.subject = principal.username
        request.state.tenant_id = principal.tenant_id
        return await call_next(request)
