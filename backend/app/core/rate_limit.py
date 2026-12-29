"""ArgiAI 高并发分级限流、防登录爆破锁定与请求安全防护中间件（模块 3）。

特性：
- 线程安全滑动窗口限流（按真实客户端 IP 分级：认证 / LLM 推理 / 社区与 IM 写入 / 通用 API）
- 登录连续失败防撞库锁定（5 分钟内连续 6 次失败临时锁定 180 秒，登录成功自动清零，支持超管后台一键解锁）
- 非上传接口请求体大小保护（默认 2MB，文件/媒体上传白名单放行至 50MB）
- 统一安全响应头（X-Content-Type-Options / X-Frame-Options: SAMEORIGIN / Referrer-Policy）
- 实时防护计数与最近拦截事件环缓冲（供 /admin/「系统与 MySQL 运维」面板可视化观测）
"""
from __future__ import annotations

import os
import threading
import time
from collections import deque
from datetime import UTC, datetime
from typing import Any

from starlette.responses import JSONResponse

_AUTH_PATHS = frozenset({
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/sms/send",
    "/api/auth/login-phone",
})

_UPLOAD_PATH_MARKERS = (
    "/files/upload",
    "/media",
    "/avatar",
    "/kb-documents",
    "/kb/documents",
    "/deliverables",
    "/map-preview",
    "/csv",
    "/import",
)


def _utcnow() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def extract_client_ip(request) -> str:
    xff = (request.headers.get("x-forwarded-for") or "").strip()
    if xff:
        first = xff.split(",")[0].strip()
        if first:
            return first[:64]
    xri = (request.headers.get("x-real-ip") or "").strip()
    if xri:
        return xri[:64]
    if request.client and request.client.host:
        return str(request.client.host)[:64]
    return "127.0.0.1"


class SecurityGuard:
    """进程内高并发限流与防恶意攻击守卫。"""

    def __init__(self):
        self._lock = threading.Lock()
        self._buckets: dict[tuple[str, str], deque[float]] = {}
        self._login_fails: dict[tuple[str, str], deque[float]] = {}
        self._login_locks: dict[tuple[str, str], float] = {}
        self._recent_blocks: deque[dict[str, Any]] = deque(maxlen=40)
        self._stats: dict[str, int] = {
            "total_checked": 0,
            "rate_limited": 0,
            "brute_force_locked": 0,
            "payload_too_large": 0,
        }
        self._last_prune = time.monotonic()

        # 分级阈值（60 秒滑动窗口）
        self.rules: dict[str, tuple[int, int]] = {
            "auth": (int(os.environ.get("ARGI_RL_AUTH_PER_MIN", "15") or 15), 60),
            "llm": (int(os.environ.get("ARGI_RL_LLM_PER_MIN", "30") or 30), 60),
            "write": (int(os.environ.get("ARGI_RL_WRITE_PER_MIN", "60") or 60), 60),
            "api": (int(os.environ.get("ARGI_RL_API_PER_MIN", "300") or 300), 60),
        }
        self.max_login_failures = int(os.environ.get("ARGI_LOGIN_MAX_FAILS", "6") or 6)
        self.login_fail_window_s = int(os.environ.get("ARGI_LOGIN_FAIL_WINDOW_S", "300") or 300)
        self.login_lock_seconds = int(os.environ.get("ARGI_LOGIN_LOCK_S", "180") or 180)
        self.max_json_body_bytes = int(os.environ.get("ARGI_MAX_JSON_BYTES", str(2 * 1024 * 1024)) or (2 * 1024 * 1024))
        self.max_upload_body_bytes = int(os.environ.get("ARGI_MAX_UPLOAD_BYTES", str(50 * 1024 * 1024)) or (50 * 1024 * 1024))

    def is_enforced(self, request=None) -> bool:
        flag = (os.environ.get("ARGI_RATE_LIMIT") or "").strip().lower()
        if flag in ("off", "0", "false", "no"):
            return False
        if flag in ("on", "1", "true", "yes"):
            return True
        # 默认生产环境开启；本地 pytest TestClient(host="testclient") 避免误伤常规回归
        if request is not None and request.client and str(request.client.host) == "testclient":
            return False
        return True

    def classify_request(self, method: str, path: str) -> str | None:
        if not path.startswith("/api/"):
            return None
        # 沙箱预览静态资源不计入 API 限流，避免一次加载 20 个 JS/CSS 资源触发误拦
        if path.startswith("/api/evo-lab/runs/") and "/preview" in path and method == "GET":
            return None
        if path in _AUTH_PATHS and method == "POST":
            return "auth"
        if method == "POST" and (
            (path.startswith("/api/sessions/") and path.endswith("/messages"))
            or path == "/api/teams/collaborate"
            or path == "/api/evo-lab/runs"
        ):
            return "llm"
        if method in ("POST", "PUT", "PATCH", "DELETE") and (
            path.startswith("/api/community/") or path.startswith("/api/im/")
        ):
            return "write"
        return "api"

    def _prune_locked(self, now: float) -> None:
        if now - self._last_prune < 60.0:
            return
        self._last_prune = now
        stale_b = [k for k, dq in self._buckets.items() if not dq or (now - dq[-1]) > 180.0]
        for k in stale_b:
            self._buckets.pop(k, None)
        stale_l = [k for k, until in self._login_locks.items() if until <= now]
        for k in stale_l:
            self._login_locks.pop(k, None)

    def _record_block_locked(self, *, kind: str, ip: str, path: str, detail: str) -> None:
        self._recent_blocks.appendleft({
            "at": _utcnow(),
            "kind": kind,
            "ip": ip,
            "path": path[:160],
            "detail": detail[:220],
        })

    def check_rate_limit(self, *, tier: str, ip: str, path: str) -> tuple[bool, int, int, int]:
        """返回 (allowed, limit, remaining, retry_after_s)。"""
        limit, window_s = self.rules.get(tier, (300, 60))
        now = time.monotonic()
        cutoff = now - window_s
        key = (tier, ip)
        with self._lock:
            self._stats["total_checked"] += 1
            self._prune_locked(now)
            dq = self._buckets.get(key)
            if dq is None:
                dq = deque()
                self._buckets[key] = dq
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= limit:
                retry_after = max(1, int(window_s - (now - dq[0])) + 1)
                self._stats["rate_limited"] += 1
                self._record_block_locked(
                    kind=f"rate_limit:{tier}",
                    ip=ip,
                    path=path,
                    detail=f"触发 {tier} 级限流（{limit} 次/{window_s}秒），请 {retry_after} 秒后重试",
                )
                return False, limit, 0, retry_after
            dq.append(now)
            return True, limit, max(0, limit - len(dq)), 0

    def check_login_lock(self, *, ip: str, account: str) -> int:
        """若当前 (ip, account) 处于防爆破锁定中，返回剩余锁定秒数，否则返回 0。"""
        now = time.monotonic()
        key = (ip, (account or "").strip().lower())
        with self._lock:
            until = self._login_locks.get(key, 0.0)
            if until > now:
                rem = max(1, int(until - now) + 1)
                self._stats["brute_force_locked"] += 1
                self._record_block_locked(
                    kind="brute_force_lock",
                    ip=ip,
                    path="/api/auth/login",
                    detail=f"账号 {key[1]} 处于防爆破锁定中（剩余 {rem}s）",
                )
                return rem
            if key in self._login_locks:
                self._login_locks.pop(key, None)
            return 0

    def record_login_failure(self, *, ip: str, account: str) -> int:
        """记录一次登录失败，若触发锁定返回锁定秒数，否则返回 0。"""
        now = time.monotonic()
        key = (ip, (account or "").strip().lower())
        cutoff = now - self.login_fail_window_s
        with self._lock:
            dq = self._login_fails.get(key)
            if dq is None:
                dq = deque()
                self._login_fails[key] = dq
            while dq and dq[0] <= cutoff:
                dq.popleft()
            dq.append(now)
            if len(dq) >= self.max_login_failures:
                self._login_locks[key] = now + self.login_lock_seconds
                dq.clear()
                self._stats["brute_force_locked"] += 1
                self._record_block_locked(
                    kind="brute_force_lock",
                    ip=ip,
                    path="/api/auth/login",
                    detail=f"账号 {key[1]} 连续失败 {self.max_login_failures} 次，临时锁定 {self.login_lock_seconds}s",
                )
                return self.login_lock_seconds
            return 0

    def clear_login_failure(self, *, ip: str, account: str) -> None:
        key = (ip, (account or "").strip().lower())
        with self._lock:
            self._login_fails.pop(key, None)
            self._login_locks.pop(key, None)

    def unlock_all(self) -> int:
        with self._lock:
            cnt = len(self._login_locks)
            self._login_locks.clear()
            self._login_fails.clear()
            return cnt

    def record_payload_block(self, *, ip: str, path: str, size: int, limit: int) -> None:
        with self._lock:
            self._stats["payload_too_large"] += 1
            self._record_block_locked(
                kind="payload_too_large",
                ip=ip,
                path=path,
                detail=f"请求体 {size} 字节超过上限 {limit} 字节",
            )

    def metrics_snapshot(self) -> dict[str, Any]:
        now = time.monotonic()
        with self._lock:
            active_locks = [
                {
                    "ip": k[0],
                    "account": k[1],
                    "remaining_seconds": max(1, int(until - now)),
                }
                for k, until in self._login_locks.items()
                if until > now
            ]
            return {
                "enforced": self.is_enforced(),
                "rules": {
                    tier: {"limit": lim, "window_seconds": win}
                    for tier, (lim, win) in self.rules.items()
                },
                "brute_force": {
                    "max_failures": self.max_login_failures,
                    "window_seconds": self.login_fail_window_s,
                    "lock_seconds": self.login_lock_seconds,
                    "active_locks": active_locks,
                },
                "max_json_body_mb": round(self.max_json_body_bytes / (1024 * 1024), 2),
                "max_upload_body_mb": round(self.max_upload_body_bytes / (1024 * 1024), 2),
                "stats": dict(self._stats),
                "recent_blocks": list(self._recent_blocks),
            }


def _headers_from_scope(scope: dict[str, Any]) -> dict[str, str]:
    out: dict[str, str] = {}
    for k, v in scope.get("headers") or ():
        key = k.decode("latin-1").lower()
        val = v.decode("latin-1")
        if key not in out:
            out[key] = val
    return out


def _client_ip_from_scope(scope: dict[str, Any], headers: dict[str, str]) -> str:
    xff = (headers.get("x-forwarded-for") or "").strip()
    if xff:
        first = xff.split(",")[0].strip()
        if first:
            return first[:64]
    xri = (headers.get("x-real-ip") or "").strip()
    if xri:
        return xri[:64]
    client = scope.get("client")
    if client and len(client) >= 1 and client[0]:
        return str(client[0])[:64]
    return "127.0.0.1"


def _is_enforced_scope(guard: SecurityGuard, scope: dict[str, Any]) -> bool:
    flag = (os.environ.get("ARGI_RATE_LIMIT") or "").strip().lower()
    if flag in ("off", "0", "false", "no"):
        return False
    if flag in ("on", "1", "true", "yes"):
        return True
    client = scope.get("client")
    if client and len(client) >= 1 and str(client[0]) == "testclient":
        return False
    return True


def _apply_security_headers(response) -> None:
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")


class SecurityGuardMiddleware:
    """纯 ASGI 零缓冲入口级限流、异常大包拦截与安全响应头中间件（对 SSE 流式与 WebSocket 零干扰）。"""

    def __init__(self, app, guard: SecurityGuard):
        self.app = app
        self.guard = guard

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path") or ""
        method = (scope.get("method") or "GET").upper()
        extra_headers: list[tuple[bytes, bytes]] = []

        if method != "OPTIONS" and _is_enforced_scope(self.guard, scope):
            headers = _headers_from_scope(scope)
            ip = _client_ip_from_scope(scope, headers)

            # 1. 请求体大小前置保护（按 Content-Length 毫秒级拦截）
            cl_hdr = headers.get("content-length", "")
            if cl_hdr.isdigit():
                cl_val = int(cl_hdr)
                is_upload = any(m in path for m in _UPLOAD_PATH_MARKERS)
                max_bytes = self.guard.max_upload_body_bytes if is_upload else self.guard.max_json_body_bytes
                if cl_val > max_bytes:
                    self.guard.record_payload_block(ip=ip, path=path, size=cl_val, limit=max_bytes)
                    resp = JSONResponse(
                        {
                            "code": "PAYLOAD_TOO_LARGE",
                            "message": f"请求体过大，当前接口允许上限为 {max_bytes // (1024 * 1024)} MB",
                            "detail": {"size": cl_val, "limit": max_bytes},
                        },
                        status_code=413,
                    )
                    _apply_security_headers(resp)
                    await resp(scope, receive, send)
                    return

            # 2. 分级滑动窗口限流
            tier = self.guard.classify_request(method, path)
            if tier:
                ok, limit, remaining, retry_after = self.guard.check_rate_limit(tier=tier, ip=ip, path=path)
                if not ok:
                    resp = JSONResponse(
                        {
                            "code": "RATE_LIMITED",
                            "message": f"请求过于频繁，请 {retry_after} 秒后再试",
                            "detail": {"tier": tier, "limit": limit, "retry_after": retry_after},
                        },
                        status_code=429,
                        headers={
                            "Retry-After": str(retry_after),
                            "X-RateLimit-Limit": str(limit),
                            "X-RateLimit-Remaining": "0",
                        },
                    )
                    _apply_security_headers(resp)
                    await resp(scope, receive, send)
                    return
                extra_headers.append((b"x-ratelimit-limit", str(limit).encode("ascii")))
                extra_headers.append((b"x-ratelimit-remaining", str(remaining).encode("ascii")))

        async def send_with_headers(message):
            if message.get("type") == "http.response.start":
                raw_headers = list(message.get("headers") or [])
                existing = {k.lower() for k, _ in raw_headers}
                for k, v in extra_headers:
                    if k not in existing:
                        raw_headers.append((k, v))
                        existing.add(k)
                for k, v in (
                    (b"x-content-type-options", b"nosniff"),
                    (b"x-frame-options", b"SAMEORIGIN"),
                    (b"referrer-policy", b"strict-origin-when-cross-origin"),
                ):
                    if k not in existing:
                        raw_headers.append((k, v))
                        existing.add(k)
                message = {**message, "headers": raw_headers}
            await send(message)

        await self.app(scope, receive, send_with_headers)
