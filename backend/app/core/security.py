"""账户认证（标准 RFC 7519 HS256 JWT + SQLite 持久化吊销）与默认拒绝鉴权中间件。"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import threading
import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

WHITELIST = frozenset({
    "/healthz",
    "/health",
    "/api/auth/login",
    "/api/auth/me",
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
        self.username = username
        self.password = password
        self._password_hash = password_hash
        self.ttl_s = max(1, int(ttl_hours)) * 3600
        self.store = store
        self._revoked: set[str] = set()
        self._lock = threading.Lock()

    def check_password(self, raw_password: str) -> bool:
        if self._password_hash:
            return verify_password_hash(raw_password, self._password_hash)
        return hmac.compare_digest(raw_password, self.password)

    def set_password_hash(self, encoded: str) -> None:
        with self._lock:
            self._password_hash = encoded

    def _sign_input(self, signing_input: str) -> str:
        digest = hmac.new(self._secret, signing_input.encode("utf-8"), hashlib.sha256).digest()
        return _b64url_encode(digest)

    def issue(self, subject: str = "owner", *, ttl_hours: int | None = None) -> tuple[str, int]:
        now = int(time.time())
        ttl_s = max(1, int(ttl_hours)) * 3600 if ttl_hours is not None else self.ttl_s
        exp = now + ttl_s
        payload = {
            "sub": subject,
            "iat": now,
            "exp": exp,
            "jti": uuid.uuid4().hex[:16],
        }
        payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
        signing_input = f"{_JWT_HEADER_B64}.{payload_b64}"
        sig = self._sign_input(signing_input)
        return f"{signing_input}.{sig}", exp

    def login(self, account: str, password: str, *, remember: bool = False) -> tuple[str, str, int, int] | None:
        acc = account.strip()
        allowed_accounts = {self.username, "owner", "admin"}
        if acc in allowed_accounts and self.check_password(password):
            ttl_h = 24 * 30 if remember else max(1, self.ttl_s // 3600)
            token, exp = self.issue(self.username, ttl_hours=ttl_h)
            return token, self.username, exp, ttl_h
        return None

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

    def revoke(self, token: str) -> None:
        if not token:
            return
        claims = self.verify(token)
        jti = str(claims.get("jti") or "") if claims else ""
        exp = int(claims.get("exp") or (int(time.time()) + self.ttl_s)) if claims else (int(time.time()) + self.ttl_s)
        with self._lock:
            self._revoked.add(token)
            if jti:
                self._revoked.add(jti)
        if jti and self.store is not None:
            try:
                self.store.revoke_jti(jti, exp)
            except Exception:
                pass

    def verify(self, token: str) -> dict | None:
        if not token:
            return None
        try:
            parts = token.split(".")
            if len(parts) == 3:
                # 标准 RFC 7519 HS256 JWT
                header_b64, payload_b64, sig = parts
                header = json.loads(_b64url_decode(header_b64))
                if header.get("alg") != "HS256":
                    return None
                if not hmac.compare_digest(self._sign_input(f"{header_b64}.{payload_b64}"), sig):
                    return None
                data = json.loads(_b64url_decode(payload_b64))
            elif len(parts) == 2:
                # 兼容旧 2 段令牌平滑过渡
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
    return q_tok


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
        if not path.startswith("/api/") or path in WHITELIST:
            return await call_next(request)
        if is_auth_disabled(self.container.config.get("auth.enabled", True)):
            request.state.subject = self.container.auth.username
            return await call_next(request)
        token = extract_token(request)
        claims = self.container.auth.verify(token)
        if not claims:
            return JSONResponse(
                {"code": "AUTH_REQUIRED", "message": "需要登录后才能访问该接口", "detail": {"path": path}},
                status_code=401,
            )
        request.state.subject = str(claims.get("sub") or self.container.auth.username)
        return await call_next(request)
