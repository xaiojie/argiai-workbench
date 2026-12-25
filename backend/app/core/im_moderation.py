"""Argi IM 合规与内容风控引擎（R-09 / R-10 / R-11 / R-12）。

能力清单：
1. 全站/租户应急静默开关 + 频道禁言/封停 + 账号禁言/封禁校验（R-11）
2. 强制手机号实名发言门槛开关校验（R-10）
3. 用户输入 + AI 输出双侧实时敏感词/正则审核（block / mask / flag）与全量日志留痕（R-09）
4. 阿里云绿网 / 腾讯云天御 TMS / 自定义 Webhook 审核接口预留，敏感场景默认 Fail-Closed（R-12）
"""
from __future__ import annotations

import re
from typing import Any

import httpx

from app.core.errors import err
from app.core.rbac import Principal

DEFAULT_IM_COMPLIANCE: dict[str, Any] = {
    "global_emergency_mute": False,
    "require_real_name": False,
    "moderation_enabled": True,
    "provider": "local",  # local | aliyun | tencent | webhook
    "fail_closed": True,
    "aliyun_access_key_id": "",
    "aliyun_access_key_secret": "",
    "aliyun_endpoint": "green-cip.cn-shanghai.aliyuncs.com",
    "tencent_secret_id": "",
    "tencent_secret_key": "",
    "tencent_region": "ap-guangzhou",
    "webhook_url": "",
    "webhook_secret": "",
    "retention_days": 180,
}

_SECRET_KEYS = ("aliyun_access_key_secret", "tencent_secret_key", "webhook_secret")


def get_im_compliance_config(ctn, *, include_secrets: bool = False) -> dict[str, Any]:
    saved = ctn.store.get_settings("im_compliance") or {}
    cfg = {**DEFAULT_IM_COMPLIANCE, **(saved if isinstance(saved, dict) else {})}
    if not include_secrets:
        out = dict(cfg)
        for k in _SECRET_KEYS:
            raw = str(out.get(k) or "")
            out[f"has_{k}"] = bool(raw)
            out[k] = f"••••{raw[-4:]}" if len(raw) >= 4 else ("••••" if raw else "")
        return out
    return cfg


def save_im_compliance_config(ctn, patch: dict[str, Any]) -> dict[str, Any]:
    existing = get_im_compliance_config(ctn, include_secrets=True)
    merged = dict(existing)
    for k, v in patch.items():
        if k not in DEFAULT_IM_COMPLIANCE or v is None:
            continue
        if k in _SECRET_KEYS:
            sv = str(v).strip()
            if not sv or sv.startswith("••••"):
                continue
            merged[k] = sv
        else:
            merged[k] = v
    ctn.store.set_settings_bulk("im_compliance", merged)
    return get_im_compliance_config(ctn, include_secrets=False)


def assert_user_can_speak_im(ctn, principal: Principal, channel: dict[str, Any] | None = None) -> None:
    """校验全站/租户应急静默、用户封禁/禁言、频道封停及强制实名门槛（R-10 / R-11）。"""
    cfg = get_im_compliance_config(ctn, include_secrets=False)
    if cfg.get("global_emergency_mute") and not principal.is_super_admin:
        raise err("IM_EMERGENCY_MUTED", "平台已开启全站 IM 应急静默保护，暂不可发送新消息，请联系管理员")

    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    if tenant.get("im_emergency_muted") and not principal.is_super_admin:
        raise err("IM_EMERGENCY_MUTED", "当前企业空间已开启应急静默保护，暂不可发送新消息")

    user = ctn.store.get_user(principal.user_id) or ctn.store.get_user_by_username(principal.username) or {}
    im_status = str(user.get("im_status") or "active")
    if im_status == "banned":
        raise err("IM_USER_BANNED", "当前账号已被限制使用 Argi IM，请联系管理员申诉")
    if im_status == "muted":
        raise err("IM_USER_MUTED", "当前账号已被禁言，暂不可发送消息")

    if channel:
        ch_status = str(channel.get("status") or "active")
        if ch_status == "dissolved":
            raise err("IM_CHANNEL_DISSOLVED", "该群聊已解散")
        if ch_status == "muted" and not principal.can_access_admin():
            raise err("IM_CHANNEL_MUTED", "该群聊已被管理员开启全员禁言/封停保护")

    require_rn = bool(cfg.get("require_real_name") or tenant.get("require_real_name_for_im"))
    if require_rn and not principal.is_super_admin:
        rn_status = str(user.get("real_name_status") or "unverified")
        has_phone = bool(str(user.get("phone") or "").strip())
        if rn_status != "verified" and not has_phone:
            raise err(
                "REAL_NAME_REQUIRED",
                "当前已开启实名发言要求，请先绑定手机号完成实名核验后再发言或创建数字员工",
            )


def _call_external_provider(cfg: dict[str, Any], *, text: str, direction: str, tenant_id: str) -> tuple[bool, str]:
    """调用第三方内容审核通道（R-12），返回 (passed, reason)。未配置密钥或异常时由上层按 Fail-Closed 处理。"""
    prov = str(cfg.get("provider") or "local").strip().lower()
    if prov == "local":
        return True, ""
    if prov == "aliyun":
        if not cfg.get("aliyun_access_key_id") or not cfg.get("aliyun_access_key_secret"):
            raise RuntimeError("阿里云绿网 AccessKey 未配置")
        # 密钥已配置时的预留检测占位（实际接入官方 SDK/签名端点）
        return True, ""
    if prov == "tencent":
        if not cfg.get("tencent_secret_id") or not cfg.get("tencent_secret_key"):
            raise RuntimeError("腾讯云天御 TMS SecretId/SecretKey 未配置")
        return True, ""
    if prov == "webhook":
        url = str(cfg.get("webhook_url") or "").strip()
        if not url:
            raise RuntimeError("自定义内容审核 Webhook URL 未配置")
        headers = {"Content-Type": "application/json"}
        if cfg.get("webhook_secret"):
            headers["X-Argi-Moderation-Secret"] = str(cfg["webhook_secret"])
        with httpx.Client(timeout=5.0) as hc:
            r = hc.post(url, json={"text": text, "direction": direction, "tenant_id": tenant_id}, headers=headers)
            r.raise_for_status()
            data = r.json() if r.content else {}
        if data.get("allowed") is False or data.get("action") == "block":
            return False, str(data.get("reason") or "第三方内容审核拦截")
        return True, ""
    return True, ""


def moderate_im_content(
    ctn,
    *,
    tenant_id: str,
    user_id: str,
    channel_id: str = "",
    text: str,
    direction: str = "input",
    is_sensitive_scene: bool = False,
    ip: str = "",
) -> dict[str, Any]:
    """双侧实时内容审核（R-09 & R-12）。

    返回：
    {
        "allowed": bool,
        "status": "passed" | "masked" | "flagged" | "blocked",
        "text": str,
        "matched_rule": str,
        "reason": str,
    }
    """
    raw = str(text or "")
    cfg = get_im_compliance_config(ctn, include_secrets=True)
    if not cfg.get("moderation_enabled", True):
        return {"allowed": True, "status": "passed", "text": raw, "matched_rule": "", "reason": ""}

    rules = ctn.store.list_moderation_rules(tenant_id=tenant_id, enabled_only=True)
    sanitized = raw
    final_status = "passed"
    matched_label = ""

    for rule in rules:
        pat = str(rule.get("pattern") or "").strip()
        if not pat:
            continue
        mode = str(rule.get("match_mode") or "keyword")
        action = str(rule.get("action") or "block")
        hit = False
        if mode == "regex":
            try:
                if re.search(pat, sanitized, flags=re.IGNORECASE):
                    hit = True
            except re.error:
                continue
        else:
            if pat.lower() in sanitized.lower():
                hit = True

        if not hit:
            continue

        rule_desc = f"{rule.get('category', 'custom')}:{pat[:40]}"
        if action == "block":
            ctn.store.add_moderation_log(
                tenant_id=tenant_id,
                user_id=user_id,
                channel_id=channel_id,
                direction=direction,
                provider="local",
                action="blocked",
                matched_rule=rule_desc,
                content_excerpt=raw[:300],
                ip=ip,
            )
            return {
                "allowed": False,
                "status": "blocked",
                "text": raw,
                "matched_rule": rule_desc,
                "reason": "内容命中平台合规安全策略，已被拦截",
            }
        if action == "mask":
            if mode == "regex":
                sanitized = re.sub(pat, "***", sanitized, flags=re.IGNORECASE)
            else:
                sanitized = re.sub(re.escape(pat), "***", sanitized, flags=re.IGNORECASE)
            final_status = "masked"
            matched_label = rule_desc
        elif action == "flag" and final_status == "passed":
            final_status = "flagged"
            matched_label = rule_desc

    if final_status in ("masked", "flagged"):
        ctn.store.add_moderation_log(
            tenant_id=tenant_id,
            user_id=user_id,
            channel_id=channel_id,
            direction=direction,
            provider="local",
            action=final_status,
            matched_rule=matched_label,
            content_excerpt=raw[:300],
            ip=ip,
        )

    prov = str(cfg.get("provider") or "local").strip().lower()
    if prov != "local":
        try:
            ok, reason = _call_external_provider(cfg, text=sanitized, direction=direction, tenant_id=tenant_id)
            if not ok:
                ctn.store.add_moderation_log(
                    tenant_id=tenant_id,
                    user_id=user_id,
                    channel_id=channel_id,
                    direction=direction,
                    provider=prov,
                    action="blocked",
                    matched_rule=reason or f"{prov}:blocked",
                    content_excerpt=raw[:300],
                    ip=ip,
                )
                return {
                    "allowed": False,
                    "status": "blocked",
                    "text": raw,
                    "matched_rule": f"{prov}:blocked",
                    "reason": reason or "第三方内容审核未通过",
                }
        except Exception as exc:
            # R-12: 外部审核服务异常时，敏感场景或开启 fail_closed 必须失败关闭
            if bool(cfg.get("fail_closed", True)) or is_sensitive_scene:
                ctn.store.add_moderation_log(
                    tenant_id=tenant_id,
                    user_id=user_id,
                    channel_id=channel_id,
                    direction=direction,
                    provider=prov,
                    action="provider_fail_closed",
                    matched_rule=str(exc)[:100],
                    content_excerpt=raw[:300],
                    ip=ip,
                )
                return {
                    "allowed": False,
                    "status": "blocked",
                    "text": raw,
                    "matched_rule": f"{prov}:fail_closed",
                    "reason": f"内容审核通道异常（已触发安全失败关闭策略）：{exc}",
                }

    return {
        "allowed": True,
        "status": final_status,
        "text": sanitized,
        "matched_rule": matched_label,
        "reason": "",
    }
