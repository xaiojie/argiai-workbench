"""统一错误码与 FastAPI 异常处理。"""
from __future__ import annotations

from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.i18n import extract_request_lang, localize_error_message


class ArgiError(Exception):
    def __init__(self, code: str, message: str, status: int = 400, detail: dict[str, Any] | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.detail = detail or {}

    def body(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "detail": self.detail}


ERROR_TABLE: dict[str, tuple[str, int]] = {
    "AUTH_REQUIRED": ("需要登录后才能访问该接口", 401),
    "AUTH_DENIED": ("账号或密码错误", 401),
    "AUTH_FORBIDDEN": ("当前角色无权执行该操作", 403),
    "ACCOUNT_DISABLED": ("当前账号已被管理员禁用，请联系管理员", 403),
    "TENANT_SUSPENDED": ("所属租户已暂停服务，请联系平台管理员", 403),
    "TENANT_NOT_FOUND": ("租户不存在", 404),
    "TENANT_CONFLICT": ("租户标识已存在或不允许删除", 409),
    "USER_NOT_FOUND": ("用户不存在", 404),
    "USER_CONFLICT": ("用户名已存在或不允许该操作", 409),
    "ROLE_NOT_FOUND": ("角色不存在", 404),
    "ROLE_CONFLICT": ("角色标识已存在或系统内置角色不可删除", 409),
    "FEATURE_DISABLED": ("当前租户未开启此能力开关，请联系管理员在后台开启", 403),
    "QUOTA_EXCEEDED": ("已达到当前租户配额上限", 429),
    "RATE_LIMITED": ("请求过于频繁，请稍后再试", 429),
    "INTERNAL_ERROR": ("操作执行失败，请检查配置或稍后重试", 500),
    "NOT_FOUND": ("请求的资源不存在", 404),
    "SESSION_NOT_FOUND": ("会话不存在", 404),
    "TASK_NOT_FOUND": ("任务不存在", 404),
    "RUN_NOT_FOUND": ("执行记录不存在", 404),
    "APPROVAL_NOT_FOUND": ("审批单不存在", 404),
    "APPROVAL_ALREADY_DECIDED": ("该审批单已处理，无法重复操作", 409),
    "FILE_NOT_FOUND": ("文件或目录不存在", 404),
    "FILE_OUT_OF_ROOT": ("路径越界，仅允许访问工作区目录内文件", 403),
    "FILE_TOO_LARGE": ("文件体积超过限制", 413),
    "MEMORY_NOT_FOUND": ("记忆条目不存在", 404),
    "MEMORY_STATE_INVALID": ("当前记忆状态不允许该操作", 409),
    "CONFIG_INVALID": ("参数或配置不合法", 422),
    "CONCURRENCY_LIMIT": ("并发执行任务已达上限，请稍后再试", 429),
    "HERMES_UNAVAILABLE": ("Hermes Agent 服务未连通或容器未运行", 503),
    "HERMES_WRITE_FAILED": ("写入 Hermes 配置失败", 502),
    "MODEL_UNAVAILABLE": ("大模型通道不可用或未配置有效 API Key", 502),
    "TOOL_FAILED": ("工具执行失败", 502),
    "TOKEN_AUDIENCE_FORBIDDEN": ("当前应用令牌作用域不允许访问该接口", 403),
    "IM_EMERGENCY_MUTED": ("平台或空间已开启 IM 应急静默保护", 403),
    "IM_USER_MUTED": ("当前账号已被禁言，暂不可发送消息", 403),
    "IM_USER_BANNED": ("当前账号已被限制使用 Argi IM", 403),
    "IM_CHANNEL_MUTED": ("该群聊已开启全员禁言/封停保护", 403),
    "IM_CHANNEL_DISSOLVED": ("该群聊已解散", 403),
    "REAL_NAME_REQUIRED": ("当前已开启实名发言要求，请先绑定手机号完成核验", 403),
    "GREETING_LIMIT_REACHED": ("未加好友最多发送 3 条招呼消息，请等待对方通过好友申请", 403),
    "CONTENT_BLOCKED": ("内容命中平台合规安全策略，已被拦截", 422),
    "INSUFFICIENT_CREDITS": ("积分余额不足，请先充值或使用兑换码", 402),
    "PAYMENT_CHANNEL_DISABLED": ("该支付方式当前未开启，请选择其他支付方式", 422),
    "ORDER_NOT_FOUND": ("充值订单不存在", 404),
    "REDEEM_CODE_INVALID": ("兑换码无效、已过期或已被使用", 422),
}


def err(code: str, message: str | None = None, status: int | None = None, detail: dict[str, Any] | None = None) -> ArgiError:
    default_msg, default_status = ERROR_TABLE.get(code, (code, 400))
    return ArgiError(code, message or default_msg, status or default_status, detail)


async def argi_error_handler(request: Request, exc: ArgiError) -> JSONResponse:
    lang = extract_request_lang(request)
    body = exc.body()
    if lang != "zh":
        body["message"] = localize_error_message(exc.code, exc.message, lang)
    return JSONResponse(body, status_code=exc.status)


async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
    lang = extract_request_lang(request)
    msg = localize_error_message("INTERNAL_ERROR", "服务内部异常", lang)
    return JSONResponse(
        {"code": "INTERNAL_ERROR", "message": msg, "detail": {"reason": str(exc)[:240]}},
        status_code=500,
    )
