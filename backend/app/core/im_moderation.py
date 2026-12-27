"""Argi IM 合规与内容风控引擎（R-09 / R-10 / R-11 / R-12）。

能力清单：
1. 全站/租户应急静默开关 + 频道禁言/封停 + 账号禁言/封禁校验（R-11）
2. 强制手机号实名发言门槛开关校验（R-10）
3. 用户输入 + AI 输出双侧实时敏感词/正则审核（block / mask / flag）与全量日志留痕（R-09）
4. 阿里云绿网 / 腾讯云天御 TMS / 自定义 Webhook 审核接口预留，敏感场景默认 Fail-Closed（R-12）
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import time
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote
from uuid import uuid4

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


def _call_aliyun_green(cfg: dict[str, Any], *, text: str, direction: str) -> tuple[bool, str]:
    """阿里云内容安全增强版 TextModeration（ACS3-HMAC-SHA256 签名请求）。"""
    ak = str(cfg.get("aliyun_access_key_id") or "").strip()
    sk = str(cfg.get("aliyun_access_key_secret") or "").strip()
    if not ak or not sk:
        raise RuntimeError("阿里云绿网 AccessKey 未配置")
    host = str(cfg.get("aliyun_endpoint") or "green-cip.cn-shanghai.aliyuncs.com").strip()
    service = "chat_detection" if direction == "input" else "llm_response_moderation"
    service_params = json.dumps({"content": text[:600]}, ensure_ascii=False)
    query_items = sorted([("Service", service), ("ServiceParameters", service_params)])
    canonical_query = "&".join(f"{quote(k, safe='-_.~')}={quote(v, safe='-_.~')}" for k, v in query_items)
    now_iso = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    nonce = uuid4().hex
    payload_hash = hashlib.sha256(b"").hexdigest()
    canonical_headers = (
        f"host:{host}\n"
        f"x-acs-action:TextModeration\n"
        f"x-acs-content-sha256:{payload_hash}\n"
        f"x-acs-date:{now_iso}\n"
        f"x-acs-signature-nonce:{nonce}\n"
        f"x-acs-version:2022-03-02\n"
    )
    signed_headers = "host;x-acs-action;x-acs-content-sha256;x-acs-date;x-acs-signature-nonce;x-acs-version"
    canonical_req = f"POST\n/\n{canonical_query}\n{canonical_headers}\n{signed_headers}\n{payload_hash}"
    str_to_sign = f"ACS3-HMAC-SHA256\n{hashlib.sha256(canonical_req.encode('utf-8')).hexdigest()}"
    sig = hmac.new(sk.encode("utf-8"), str_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()
    headers = {
        "Host": host,
        "x-acs-action": "TextModeration",
        "x-acs-version": "2022-03-02",
        "x-acs-date": now_iso,
        "x-acs-signature-nonce": nonce,
        "x-acs-content-sha256": payload_hash,
        "Authorization": f"ACS3-HMAC-SHA256 Credential={ak},SignedHeaders={signed_headers},Signature={sig}",
    }
    with httpx.Client(timeout=5.0) as hc:
        r = hc.post(f"https://{host}/?{canonical_query}", headers=headers)
        r.raise_for_status()
        data = r.json() if r.content else {}
    if int(data.get("Code") or 200) != 200:
        raise RuntimeError(f"阿里云绿网返回错误：{data.get('Message') or data.get('Code')}")
    d = data.get("Data") or {}
    labels = str(d.get("labels") or "").strip()
    if labels:
        return False, f"阿里云内容安全拦截（{labels}）"
    return True, ""


def _call_tencent_tms(cfg: dict[str, Any], *, text: str) -> tuple[bool, str]:
    """腾讯云天御文本内容安全 TMS（TC3-HMAC-SHA256 签名请求）。"""
    sid = str(cfg.get("tencent_secret_id") or "").strip()
    skey = str(cfg.get("tencent_secret_key") or "").strip()
    if not sid or not skey:
        raise RuntimeError("腾讯云天御 TMS SecretId/SecretKey 未配置")
    region = str(cfg.get("tencent_region") or "ap-guangzhou").strip()
    host = "tms.tencentcloudapi.com"
    service = "tms"
    ts = int(time.time())
    date = datetime.fromtimestamp(ts, UTC).strftime("%Y-%m-%d")
    payload = json.dumps({"Content": base64.b64encode(text[:5000].encode("utf-8")).decode("ascii")}, separators=(",", ":"))
    ct = "application/json; charset=utf-8"
    canonical_headers = f"content-type:{ct}\nhost:{host}\nx-tc-action:textmoderation\n"
    signed_headers = "content-type;host;x-tc-action"
    hashed_payload = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    canonical_req = f"POST\n/\n\n{canonical_headers}\n{signed_headers}\n{hashed_payload}"
    cred_scope = f"{date}/{service}/tc3_request"
    str_to_sign = f"TC3-HMAC-SHA256\n{ts}\n{cred_scope}\n{hashlib.sha256(canonical_req.encode('utf-8')).hexdigest()}"
    k_date = hmac.new(f"TC3{skey}".encode("utf-8"), date.encode("utf-8"), hashlib.sha256).digest()
    k_service = hmac.new(k_date, service.encode("utf-8"), hashlib.sha256).digest()
    k_signing = hmac.new(k_service, b"tc3_request", hashlib.sha256).digest()
    sig = hmac.new(k_signing, str_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()
    headers = {
        "Content-Type": ct,
        "Host": host,
        "X-TC-Action": "TextModeration",
        "X-TC-Version": "2020-12-29",
        "X-TC-Timestamp": str(ts),
        "X-TC-Region": region,
        "Authorization": f"TC3-HMAC-SHA256 Credential={sid}/{cred_scope}, SignedHeaders={signed_headers}, Signature={sig}",
    }
    with httpx.Client(timeout=5.0) as hc:
        r = hc.post(f"https://{host}/", content=payload.encode("utf-8"), headers=headers)
        r.raise_for_status()
        data = r.json() if r.content else {}
    resp = data.get("Response") or {}
    if resp.get("Error"):
        raise RuntimeError(f"腾讯云 TMS 错误：{resp['Error'].get('Message') or resp['Error'].get('Code')}")
    suggestion = str(resp.get("Suggestion") or "Pass")
    if suggestion == "Block":
        return False, f"腾讯云天御拦截（{resp.get('Label') or 'Block'}）"
    return True, ""


def _call_external_provider(cfg: dict[str, Any], *, text: str, direction: str, tenant_id: str) -> tuple[bool, str]:
    """调用第三方内容审核通道（R-12），返回 (passed, reason)。未配置密钥或异常时由上层按 Fail-Closed 处理。"""
    prov = str(cfg.get("provider") or "local").strip().lower()
    if prov == "local":
        return True, ""
    if prov == "aliyun":
        return _call_aliyun_green(cfg, text=text, direction=direction)
    if prov == "tencent":
        return _call_tencent_tms(cfg, text=text)
    if prov == "webhook":
        url = str(cfg.get("webhook_url") or "").strip()
        if not url:
            raise RuntimeError("自定义内容审核 Webhook URL 未配置")
        body_bytes = json.dumps({"text": text, "direction": direction, "tenant_id": tenant_id}, ensure_ascii=False).encode("utf-8")
        headers = {"Content-Type": "application/json"}
        if cfg.get("webhook_secret"):
            sec = str(cfg["webhook_secret"])
            headers["X-Argi-Moderation-Secret"] = sec
            headers["X-Argi-Signature"] = hmac.new(sec.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
        with httpx.Client(timeout=5.0) as hc:
            r = hc.post(url, content=body_bytes, headers=headers)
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
