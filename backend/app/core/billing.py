"""ArgiAI 核心积分计费引擎与多渠道支付适配器（含可开关模拟支付、微信 V3、支付宝、易支付、Stripe、人工收款码）。

核心原则：
1. 所有积分以 micro_credits (1 积分 = 1000 微积分) 整数计算，金额以分 (amount_fen) 整数计算。
2. 模拟支付（sandbox_enabled）严格受后台开关控制；关闭时下单与模拟回调均返回 422 PAYMENT_CHANNEL_DISABLED。
3. 所有 AI 消费点统一经 assert_sufficient_credits 预检 + settle_usage_and_charge 原子结算。
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import threading
import time
import urllib.parse
from typing import Any

import httpx

from app.core.errors import err
from app.core.pricing import estimate_cost_cny, normalize_usage
from app.core.rbac import DEFAULT_TENANT_ID
from app.store.billing_v9_ext import (
    DEFAULT_BILLING_CONFIG,
    DEFAULT_PAYMENT_CHANNELS,
    MICRO_PER_CREDIT,
    credits_to_micro,
    infer_default_multipliers,
    micro_to_credits,
)

# 内网无 Key 代理（/internal/llm/v1/chat/completions）实测 Token 累加器（供 Hermes 多步调用精准结算）
_PROXY_USAGE_LOCK = threading.Lock()
_PROXY_USAGE_RING: list[dict[str, Any]] = []


def record_proxy_llm_usage(*, model: str, prompt_tokens: int, completion_tokens: int) -> None:
    pt = max(0, int(prompt_tokens or 0))
    ct = max(0, int(completion_tokens or 0))
    if pt == 0 and ct == 0:
        return
    now_ts = time.time()
    with _PROXY_USAGE_LOCK:
        _PROXY_USAGE_RING.append({"ts": now_ts, "model": model, "prompt_tokens": pt, "completion_tokens": ct})
        cutoff = now_ts - 600.0
        while _PROXY_USAGE_RING and _PROXY_USAGE_RING[0]["ts"] < cutoff:
            _PROXY_USAGE_RING.pop(0)


def pop_proxy_llm_usage_since(since_ts: float, model_hint: str = "") -> dict[str, int] | None:
    """提取自 since_ts 以来内网代理捕获的上游真实 Token（消耗后移除，避免重复计入）。"""
    with _PROXY_USAGE_LOCK:
        matched_idx: list[int] = []
        p_sum = 0
        c_sum = 0
        mh = (model_hint or "").strip().lower()
        for idx, item in enumerate(_PROXY_USAGE_RING):
            if item["ts"] < since_ts - 0.5:
                continue
            im = str(item.get("model") or "").lower()
            if mh and im and (mh not in im and im not in mh):
                continue
            matched_idx.append(idx)
            p_sum += item["prompt_tokens"]
            c_sum += item["completion_tokens"]
        if not matched_idx:
            return None
        for idx in reversed(matched_idx):
            _PROXY_USAGE_RING.pop(idx)
    return {"prompt_tokens": p_sum, "completion_tokens": c_sum, "total_tokens": p_sum + c_sum}


# -------------------- Config Helpers --------------------
_SECRET_CHANNEL_FIELDS = (
    "wechat_api_v3_key",
    "wechat_private_key_pem",
    "alipay_private_key",
    "epay_key",
    "stripe_secret_key",
    "stripe_webhook_secret",
)


def _mask_secret(val: str) -> str:
    s = (val or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "••••••"
    return f"{s[:4]}••••{s[-4:]}"


def get_billing_config(ctn) -> dict[str, Any]:
    saved = ctn.store.get_settings("billing_config") or {}
    merged = {**DEFAULT_BILLING_CONFIG, **saved}
    return {
        "billing_enabled": bool(merged.get("billing_enabled", True)),
        "credits_per_cny": max(1, int(merged.get("credits_per_cny") or 1000)),
        "base_credits_per_1k_tokens": max(0.01, float(merged.get("base_credits_per_1k_tokens") or 2.0)),
        "register_gift_credits": max(0.0, float(merged.get("register_gift_credits") or 0.0)),
        "daily_free_credits": max(0.0, float(merged.get("daily_free_credits") or 0.0)),
        "min_start_credits": max(0.0, float(merged.get("min_start_credits") or 1.0)),
        "super_admin_exempt": bool(merged.get("super_admin_exempt", True)),
        "show_message_cost": bool(merged.get("show_message_cost", True)),
        "allow_custom_recharge": bool(merged.get("allow_custom_recharge", True)),
        "min_custom_cny": max(1, int(merged.get("min_custom_cny") or 1)),
        "max_custom_cny": max(10, int(merged.get("max_custom_cny") or 5000)),
    }


def save_billing_config(ctn, patch: dict[str, Any]) -> dict[str, Any]:
    cur = get_billing_config(ctn)
    for k in DEFAULT_BILLING_CONFIG:
        if k in patch and patch[k] is not None:
            cur[k] = patch[k]
    ctn.store.set_settings_bulk("billing_config", cur)
    return get_billing_config(ctn)


def get_payment_channels_config(ctn, *, include_secrets: bool = False) -> dict[str, Any]:
    saved = ctn.store.get_settings("payment_channels") or {}
    merged = {**DEFAULT_PAYMENT_CHANNELS, **saved}
    if include_secrets:
        return merged
    out = dict(merged)
    for k in _SECRET_CHANNEL_FIELDS:
        raw = str(merged.get(k) or "").strip()
        out[f"{k}_configured"] = bool(raw)
        out[k] = _mask_secret(raw) if raw else ""
    return out


def save_payment_channels_config(ctn, patch: dict[str, Any]) -> dict[str, Any]:
    cur = get_payment_channels_config(ctn, include_secrets=True)
    for k in DEFAULT_PAYMENT_CHANNELS:
        if k not in patch or patch[k] is None:
            continue
        if k in _SECRET_CHANNEL_FIELDS:
            s = str(patch[k]).strip()
            if not s or "••" in s or "***" in s:
                continue
            cur[k] = s
        else:
            cur[k] = patch[k]
    ctn.store.set_settings_bulk("payment_channels", cur)
    return get_payment_channels_config(ctn, include_secrets=False)


def public_enabled_channels(ctn) -> list[dict[str, Any]]:
    """返回前台收银台可展示的已启用支付渠道列表（实时反映后台开关，包括模拟支付开关）。"""
    ch = get_payment_channels_config(ctn, include_secrets=True)
    items: list[dict[str, Any]] = []
    if ch.get("sandbox_enabled"):
        items.append({
            "id": "sandbox",
            "name": "模拟支付（测试沙箱）",
            "desc": "无需真实扣款，扫码或一键模拟即时到账（可在后台随时关闭）",
            "badge": "测试开关已开启",
            "is_sandbox": True,
        })
    if ch.get("wechat_enabled"):
        items.append({
            "id": "wechat",
            "name": "微信支付",
            "desc": "官方微信 Native 扫码 / H5 实时到账",
            "badge": "推荐",
            "is_sandbox": False,
        })
    if ch.get("alipay_enabled"):
        items.append({
            "id": "alipay",
            "name": "支付宝",
            "desc": "官方支付宝扫码 / 网页实时到账",
            "badge": "",
            "is_sandbox": False,
        })
    if ch.get("epay_enabled"):
        methods = ch.get("epay_methods") or ["wxpay", "alipay"]
        if "wxpay" in methods:
            items.append({
                "id": "epay_wxpay",
                "name": "微信支付（聚合通道）",
                "desc": "通过聚合支付通道完成微信收款",
                "badge": "",
                "is_sandbox": False,
            })
        if "alipay" in methods:
            items.append({
                "id": "epay_alipay",
                "name": "支付宝（聚合通道）",
                "desc": "通过聚合支付通道完成支付宝收款",
                "badge": "",
                "is_sandbox": False,
            })
    if ch.get("stripe_enabled"):
        items.append({
            "id": "stripe",
            "name": "Stripe 国际卡支付",
            "desc": "支持 Visa / Mastercard / Apple Pay",
            "badge": "国际",
            "is_sandbox": False,
        })
    if ch.get("manual_qr_enabled"):
        items.append({
            "id": "manual",
            "name": "扫码转账（人工确认）",
            "desc": "扫码支付后提交转账单号，审核通过立即到账",
            "badge": "",
            "is_sandbox": False,
        })
    return items


# -------------------- Model Pricing & Credit Engine --------------------
def resolve_model_billing_rate(ctn, model_key_or_id: str = "", tenant_id: str | None = None) -> dict[str, Any]:
    cfg = get_billing_config(ctn)
    base_per_1k = float(cfg["base_credits_per_1k_tokens"])
    raw = (model_key_or_id or "").strip()
    pm = None
    if raw:
        pm = ctn.store.get_provider_model(raw)
        if not pm:
            for m in ctn.store.list_provider_models():
                if m["model_id"] == raw or m["id"] == raw:
                    pm = m
                    break
    if not pm:
        # 尝试匹配当前默认模型
        resolved = ctn.resolve_model_selection("", tenant_id=tenant_id)
        if resolved.get("model_key"):
            pm = ctn.store.get_provider_model(resolved["model_key"])
        if not pm and resolved.get("model"):
            raw = raw or str(resolved["model"])

    if pm:
        return {
            "model_key": pm["id"],
            "model_id": pm["model_id"],
            "display_name": pm["display_name"],
            "billing_mode": str(pm.get("billing_mode") or "token"),
            "input_multiplier": float(pm.get("input_multiplier") if pm.get("input_multiplier") is not None else 1.0),
            "output_multiplier": float(pm.get("output_multiplier") if pm.get("output_multiplier") is not None else 4.0),
            "fixed_credits_micro": max(0, int(pm.get("fixed_credits_micro") or 0)),
            "fixed_credits": float(pm.get("fixed_credits") or 0.0),
            "base_credits_per_1k": base_per_1k,
        }

    bm, in_m, out_m = infer_default_multipliers(raw or "deepseek-chat")
    return {
        "model_key": raw,
        "model_id": raw or "default",
        "display_name": raw or "默认模型",
        "billing_mode": bm,
        "input_multiplier": in_m,
        "output_multiplier": out_m,
        "fixed_credits_micro": 0,
        "fixed_credits": 0.0,
        "base_credits_per_1k": base_per_1k,
    }


def compute_credits_micro(
    ctn,
    *,
    model_key_or_id: str,
    prompt_tokens: int,
    completion_tokens: int,
    tenant_id: str | None = None,
) -> tuple[int, dict[str, Any]]:
    rate = resolve_model_billing_rate(ctn, model_key_or_id, tenant_id=tenant_id)
    mode = rate["billing_mode"]
    if mode == "free":
        return 0, rate
    if mode == "per_call":
        return max(0, int(rate["fixed_credits_micro"])), rate

    in_mul = max(0.0, float(rate["input_multiplier"]))
    out_mul = max(0.0, float(rate["output_multiplier"]))
    base = float(rate["base_credits_per_1k"])
    pt = max(0, int(prompt_tokens))
    ct = max(0, int(completion_tokens))
    credits_val = (pt * base * in_mul + ct * base * out_mul) / 1000.0
    micro = int(round(credits_val * MICRO_PER_CREDIT))
    if micro == 0 and (pt + ct) > 0 and (in_mul > 0 or out_mul > 0):
        micro = 1
    return max(0, micro), rate


def _resolve_user_for_billing(ctn, *, user_id: str = "", username: str = "") -> dict[str, Any] | None:
    if user_id and user_id.strip():
        u = ctn.store.get_user(user_id.strip())
        if u:
            return u
    if username and username.strip():
        u = ctn.store.get_user_by_username(username.strip())
        if u:
            return u
    return None


def assert_sufficient_credits(
    ctn,
    *,
    tenant_id: str,
    user_id: str = "",
    username: str = "",
    is_super_admin: bool = False,
    model_key: str = "",
    billing_source: str = "",
) -> dict[str, Any]:
    """发起 AI 调用前的余额预检门槛；个人/企业自有 API（BYOK）完全豁免平台积分，余额不足抛出 HTTP 402。"""
    user = _resolve_user_for_billing(ctn, user_id=user_id, username=username)
    uid = user["id"] if user else (user_id or f"U-{username or 'owner'}")
    tid = (user["tenant_id"] if user else tenant_id) or DEFAULT_TENANT_ID

    effective_source = (billing_source or "").strip()
    if not effective_source:
        from app.core.model_routing import resolve_effective_model

        route = resolve_effective_model(
            ctn,
            tenant_id=tid,
            user_id=uid,
            username=username,
            explicit_model_key=model_key,
            strict_personal=True,
        )
        effective_source = route["billing_source"]
        if not model_key:
            model_key = route.get("model_key") or route.get("model") or ""

    # 个人自有 API（user_byok）与企业自有 API（tenant_byok）彻底解耦平台积分：0 积分可直接全链路执行
    if effective_source in ("user_byok", "tenant_byok"):
        w = ctn.store.get_wallet_view(uid, tid)
        return {"exempt": True, "reason": effective_source, "billing_source": effective_source, "wallet": w}

    cfg = get_billing_config(ctn)
    if not cfg["billing_enabled"]:
        return {"exempt": True, "reason": "billing_disabled", "billing_source": "platform_credits"}

    role_is_super = is_super_admin or bool(user and user.get("role_id") == "super_admin")

    if cfg["super_admin_exempt"] and role_is_super:
        w = ctn.store.get_wallet_view(uid, tid)
        return {"exempt": True, "reason": "super_admin", "billing_source": "platform_credits", "wallet": w}

    rate = resolve_model_billing_rate(ctn, model_key, tenant_id=tid)
    if rate["billing_mode"] == "free":
        w = ctn.store.get_wallet_view(uid, tid)
        return {"exempt": True, "reason": "free_model", "billing_source": "platform_credits", "wallet": w, "rate": rate}
    if rate["billing_mode"] == "token" and rate["input_multiplier"] <= 0 and rate["output_multiplier"] <= 0:
        w = ctn.store.get_wallet_view(uid, tid)
        return {"exempt": True, "reason": "zero_multiplier", "billing_source": "platform_credits", "wallet": w, "rate": rate}

    wallet = ctn.store.get_wallet_view(uid, tid)
    min_req_micro = credits_to_micro(cfg["min_start_credits"])
    if rate["billing_mode"] == "per_call":
        min_req_micro = max(min_req_micro, int(rate["fixed_credits_micro"]))

    if wallet["available_micro"] < min_req_micro:
        raise err(
            "INSUFFICIENT_CREDITS",
            f"当前积分余额不足（剩余 {wallet['balance']:.2f} 积分，本次至少需要 {micro_to_credits(min_req_micro):.2f} 积分），请先充值、使用兑换码，或前往「能力与扩展 → 我的模型与 API」切换为个人自有 API（免扣积分）",
            detail={
                "balance": wallet["balance"],
                "required": micro_to_credits(min_req_micro),
                "model": rate["display_name"],
                "billing_mode": rate["billing_mode"],
            },
        )
    return {"exempt": False, "billing_source": "platform_credits", "wallet": wallet, "rate": rate}


def settle_usage_and_charge(
    ctn,
    *,
    tenant_id: str,
    user_id: str = "",
    username: str = "owner",
    is_super_admin: bool = False,
    run_id: str = "",
    session_id: str = "",
    task_id: str = "",
    runner: str = "direct",
    provider: str = "",
    model: str = "",
    model_key: str = "",
    prompt_tokens: int = 0,
    completion_tokens: int = 0,
    total_tokens: int = 0,
    cost_cny: float | None = None,
    latency_ms: int = 0,
    status: str = "succeeded",
    source_scene: str = "workbench_chat",
    billing_source: str = "",
) -> dict[str, Any]:
    """统一记录 token_usage 并按当前生效倍率原子扣除积分（失败不扣费；个人/企业自有 API 免扣平台积分）。"""
    cfg = get_billing_config(ctn)
    user = _resolve_user_for_billing(ctn, user_id=user_id, username=username)
    uid = user["id"] if user else (user_id or f"U-{username or 'owner'}")
    uname = user["username"] if user else (username or "owner")
    tid = (tenant_id or (user["tenant_id"] if user else DEFAULT_TENANT_ID)) or DEFAULT_TENANT_ID
    role_is_super = is_super_admin or bool(user and user.get("role_id") == "super_admin")

    effective_source = (billing_source or "").strip()
    if not effective_source:
        mk = (model_key or "").strip()
        if mk.startswith("user::"):
            effective_source = "user_byok"
        elif mk.startswith("tenant::"):
            effective_source = "tenant_byok"
        else:
            try:
                from app.core.model_routing import resolve_effective_model

                r_info = resolve_effective_model(
                    ctn,
                    tenant_id=tid,
                    user_id=uid,
                    username=uname,
                    explicit_model_key=mk,
                    strict_personal=False,
                )
                effective_source = r_info.get("billing_source") or "platform_credits"
            except Exception:
                effective_source = "platform_credits"

    pt = max(0, int(prompt_tokens))
    ct = max(0, int(completion_tokens))
    tt = max(pt + ct, int(total_tokens))
    real_cost = float(cost_cny) if cost_cny is not None else estimate_cost_cny(model or model_key, pt, ct)

    lookup_key = model_key or model
    charge_micro, rate = compute_credits_micro(
        ctn,
        model_key_or_id=lookup_key,
        prompt_tokens=pt,
        completion_tokens=ct,
        tenant_id=tid,
    )
    is_byok = effective_source in ("user_byok", "tenant_byok")
    should_charge = (
        status == "succeeded"
        and not is_byok
        and cfg["billing_enabled"]
        and charge_micro > 0
        and not (cfg["super_admin_exempt"] and role_is_super)
    )

    rate_snap = {
        "billing_mode": "byok" if is_byok else rate["billing_mode"],
        "billing_source": effective_source,
        "input_multiplier": 0.0 if is_byok else rate["input_multiplier"],
        "output_multiplier": 0.0 if is_byok else rate["output_multiplier"],
        "fixed_credits": 0.0 if is_byok else rate["fixed_credits"],
        "base_credits_per_1k": rate["base_credits_per_1k"],
        "exempt": not should_charge,
    }

    usage_rec = ctn.store.record_token_usage(
        tenant_id=tid,
        user_id=uid,
        username=uname,
        run_id=run_id,
        session_id=session_id,
        task_id=task_id,
        runner=runner,
        provider=provider,
        model=model or rate["model_id"],
        prompt_tokens=pt,
        completion_tokens=ct,
        total_tokens=tt,
        cost_cny=real_cost,
        latency_ms=latency_ms,
        status=status,
        credits_charged_micro=charge_micro if should_charge else 0,
        billing_rate_json=json.dumps(rate_snap, ensure_ascii=False),
        source_scene=source_scene,
        billing_source=effective_source,
    )

    if should_charge:
        mul_desc = (
            f"按次 {rate['fixed_credits']} 积分"
            if rate["billing_mode"] == "per_call"
            else f"入 {rate['input_multiplier']}x / 出 {rate['output_multiplier']}x"
        )
        scene_label = {
            "workbench_chat": "工作台对话",
            "task": "异步任务执行",
            "argi_im": "Argi IM 数字员工",
            "external_im": "外部 IM 自动回复",
            "mail_ai": "邮件管家 AI",
            "cron": "Cron 定时推送",
            "evolution": "进化实验室复盘",
        }.get(source_scene, source_scene)
        res = ctn.store.charge_wallet_atomic(
            user_id=uid,
            tenant_id=tid,
            amount_micro=charge_micro,
            ref_type="usage",
            ref_id=usage_rec["id"],
            model_id=model or rate["model_id"],
            prompt_tokens=pt,
            completion_tokens=ct,
            multiplier_info=mul_desc,
            title=f"{scene_label} · {rate['display_name']}",
        )
        return {
            "usage_id": usage_rec["id"],
            "credits_charged": res["charged_credits"],
            "credits_charged_micro": res["charged_micro"],
            "balance_after": res["balance_after"],
            "exempt": False,
            "rate": rate_snap,
        }

    w = ctn.store.get_wallet_view(uid, tid)
    return {
        "usage_id": usage_rec["id"],
        "credits_charged": 0.0,
        "credits_charged_micro": 0,
        "balance_after": w["balance"],
        "exempt": True,
        "rate": rate_snap,
    }


def settle_simple_chat_call(
    ctn,
    *,
    tenant_id: str,
    user_id: str = "",
    username: str = "owner",
    is_super_admin: bool = False,
    runner: str = "direct",
    provider: str = "",
    model_key: str = "",
    model: str = "",
    raw_usage: dict[str, Any] | None = None,
    usage: dict[str, Any] | None = None,
    prompt_text: str = "",
    completion_text: str = "",
    latency_ms: int = 0,
    source_scene: str = "argi_im",
    billing_source: str = "",
) -> dict[str, Any]:
    info = normalize_usage(
        raw_usage if raw_usage is not None else usage,
        prompt_text=prompt_text,
        completion_text=completion_text,
        model=model or model_key,
    )
    return settle_usage_and_charge(
        ctn,
        tenant_id=tenant_id,
        user_id=user_id,
        username=username,
        is_super_admin=is_super_admin,
        runner=runner,
        provider=provider,
        model=model or model_key,
        model_key=model_key,
        prompt_tokens=info["prompt_tokens"],
        completion_tokens=info["completion_tokens"],
        total_tokens=info["total_tokens"],
        cost_cny=info["cost_cny"],
        latency_ms=latency_ms,
        status="succeeded",
        source_scene=source_scene,
        billing_source=billing_source,
    )


# -------------------- Multi-Channel Payment Gateways --------------------
def _epay_sign(params: dict[str, Any], secret_key: str) -> str:
    items = sorted((k, str(v)) for k, v in params.items() if k not in ("sign", "sign_type") and v is not None and str(v) != "")
    query = "&".join(f"{k}={v}" for k, v in items) + secret_key
    return hashlib.md5(query.encode("utf-8")).hexdigest()


def initiate_channel_payment(
    ctn,
    *,
    order: dict[str, Any],
    channel: str,
    origin_base: str = "",
) -> dict[str, Any]:
    """根据所选渠道发起下单并返回前端收银台所需的支付载荷。"""
    ch = get_payment_channels_config(ctn, include_secrets=True)
    c = channel.strip().lower()

    if c == "sandbox":
        if not ch.get("sandbox_enabled"):
            raise err("PAYMENT_CHANNEL_DISABLED", "模拟支付（测试沙箱）已在管理后台关闭，请选择其他支付渠道或联系管理员")
        qr_payload = f"argi-sandbox://pay?order_no={order['order_no']}&amount={order['amount_cny']}"
        ctn.store.update_payment_order_fields(order["order_no"], {"qr_code": qr_payload})
        return {
            "mode": "sandbox",
            "qr_code": qr_payload,
            "pay_url": "",
            "hint": "当前处于【模拟支付测试模式】，点击下方「模拟支付成功」即可体验完整入账、发分与扣费闭环。",
        }

    if c in ("epay_wxpay", "epay_alipay", "epay"):
        if not ch.get("epay_enabled"):
            raise err("PAYMENT_CHANNEL_DISABLED", "聚合易支付渠道未开启")
        api_url = str(ch.get("epay_api_url") or "").rstrip("/")
        pid = str(ch.get("epay_pid") or "").strip()
        key = str(ch.get("epay_key") or "").strip()
        if not api_url or not pid or not key:
            raise err("CONFIG_INVALID", "易支付渠道缺少网关地址、商户 PID 或通信密钥，请在管理后台完善配置")
        pay_type = "alipay" if c == "epay_alipay" else "wxpay"
        notify_url = str(ch.get("epay_notify_url") or (f"{origin_base}/api/billing/webhooks/epay" if origin_base else ""))
        return_url = f"{origin_base}/workbench/?tab=profile&sub=billing&paid_order={order['order_no']}" if origin_base else ""
        params = {
            "pid": pid,
            "type": pay_type,
            "out_trade_no": order["order_no"],
            "notify_url": notify_url,
            "return_url": return_url,
            "name": order["title"],
            "money": f"{order['amount_cny']:.2f}",
        }
        params["sign"] = _epay_sign(params, key)
        params["sign_type"] = "MD5"
        pay_url = f"{api_url}/submit.php?{urllib.parse.urlencode(params)}"
        ctn.store.update_payment_order_fields(order["order_no"], {"pay_url": pay_url})
        return {
            "mode": "redirect",
            "pay_url": pay_url,
            "qr_code": "",
            "hint": "正在跳转聚合收银台，支付完成后将自动回调入账。",
        }

    if c == "wechat":
        if not ch.get("wechat_enabled"):
            raise err("PAYMENT_CHANNEL_DISABLED", "微信支付渠道未开启")
        mch_id = str(ch.get("wechat_mch_id") or "").strip()
        app_id = str(ch.get("wechat_app_id") or "").strip()
        api_v3 = str(ch.get("wechat_api_v3_key") or "").strip()
        if not (mch_id and app_id and api_v3):
            raise err("CONFIG_INVALID", "微信支付 V3 参数未配置完整（需填写商户号、AppID、APIv3 密钥与商户私钥）")
        # 若已配置商户私钥且环境安装 cryptography，则发起真实 V3 Native 下单；否则提示补齐证书
        priv_pem = str(ch.get("wechat_private_key_pem") or "").strip()
        serial_no = str(ch.get("wechat_cert_serial_no") or "").strip()
        if not priv_pem or not serial_no:
            raise err("CONFIG_INVALID", "微信支付 V3 缺少证书序列号或商户 API 私钥 PEM，请在管理后台补齐")
        try:
            from cryptography.hazmat.primitives import hashes, serialization
            from cryptography.hazmat.primitives.asymmetric import padding
        except Exception:
            raise err("CONFIG_INVALID", "当前后端未安装 cryptography 依赖，无法进行微信 V3 RSA 签名")
        notify_url = str(ch.get("wechat_notify_url") or (f"{origin_base}/api/billing/webhooks/wechat" if origin_base else ""))
        body_obj = {
            "appid": app_id,
            "mchid": mch_id,
            "description": order["title"],
            "out_trade_no": order["order_no"],
            "notify_url": notify_url,
            "amount": {"total": int(order["amount_fen"]), "currency": "CNY"},
        }
        body_str = json.dumps(body_obj, ensure_ascii=False, separators=(",", ":"))
        ts = str(int(time.time()))
        nonce = hashlib.md5(f"{order['order_no']}{ts}".encode()).hexdigest()
        sign_msg = f"POST\n/v3/pay/transactions/native\n{ts}\n{nonce}\n{body_str}\n".encode("utf-8")
        pkey = serialization.load_pem_private_key(priv_pem.encode("utf-8"), password=None)
        sig = base64.b64encode(pkey.sign(sign_msg, padding.PKCS1v15(), hashes.SHA256())).decode("ascii")
        auth_header = f'WECHATPAY2-SHA256-RSA2048 mchid="{mch_id}",nonce_str="{nonce}",signature="{sig}",timestamp="{ts}",serial_no="{serial_no}"'
        with httpx.Client(timeout=15.0) as client:
            r = client.post(
                "https://api.mch.weixin.qq.com/v3/pay/transactions/native",
                content=body_str.encode("utf-8"),
                headers={"Content-Type": "application/json", "Accept": "application/json", "Authorization": auth_header},
            )
        if r.status_code >= 400:
            raise err("INTERNAL_ERROR", f"微信支付下单失败（HTTP {r.status_code}）：{r.text[:200]}")
        code_url = str((r.json() or {}).get("code_url") or "")
        ctn.store.update_payment_order_fields(order["order_no"], {"qr_code": code_url})
        return {"mode": "qr", "qr_code": code_url, "pay_url": "", "hint": "请使用微信扫一扫完成支付，到账自动刷新。"}

    if c == "alipay":
        if not ch.get("alipay_enabled"):
            raise err("PAYMENT_CHANNEL_DISABLED", "支付宝渠道未开启")
        app_id = str(ch.get("alipay_app_id") or "").strip()
        priv_key = str(ch.get("alipay_private_key") or "").strip()
        if not (app_id and priv_key):
            raise err("CONFIG_INVALID", "支付宝参数未配置完整（需填写 AppID 与应用 RSA2 私钥）")
        try:
            from cryptography.hazmat.primitives import hashes, serialization
            from cryptography.hazmat.primitives.asymmetric import padding
        except Exception:
            raise err("CONFIG_INVALID", "当前后端未安装 cryptography 依赖，无法进行支付宝 RSA2 签名")
        gateway = str(ch.get("alipay_gateway_url") or "https://openapi.alipay.com/gateway.do").strip()
        notify_url = str(ch.get("alipay_notify_url") or (f"{origin_base}/api/billing/webhooks/alipay" if origin_base else ""))
        method = "alipay.trade.precreate" if ch.get("alipay_mode", "precreate") == "precreate" else "alipay.trade.page.pay"
        biz_content = json.dumps(
            {
                "out_trade_no": order["order_no"],
                "total_amount": f"{order['amount_cny']:.2f}",
                "subject": order["title"],
                **({"product_code": "FAST_INSTANT_TRADE_PAY"} if method == "alipay.trade.page.pay" else {}),
            },
            ensure_ascii=False,
            separators=(",", ":"),
        )
        params = {
            "app_id": app_id,
            "method": method,
            "format": "JSON",
            "charset": "utf-8",
            "sign_type": "RSA2",
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime()),
            "version": "1.0",
            "notify_url": notify_url,
            "biz_content": biz_content,
        }
        if method == "alipay.trade.page.pay" and origin_base:
            params["return_url"] = f"{origin_base}/workbench/?tab=profile&sub=billing&paid_order={order['order_no']}"
        sign_src = "&".join(f"{k}={v}" for k, v in sorted(params.items()) if v)
        pem = priv_key if "BEGIN" in priv_key else f"-----BEGIN RSA PRIVATE KEY-----\n{priv_key}\n-----END RSA PRIVATE KEY-----"
        pkey = serialization.load_pem_private_key(pem.encode("utf-8"), password=None)
        params["sign"] = base64.b64encode(pkey.sign(sign_src.encode("utf-8"), padding.PKCS1v15(), hashes.SHA256())).decode("ascii")
        if method == "alipay.trade.page.pay":
            pay_url = f"{gateway}?{urllib.parse.urlencode(params)}"
            ctn.store.update_payment_order_fields(order["order_no"], {"pay_url": pay_url})
            return {"mode": "redirect", "pay_url": pay_url, "qr_code": "", "hint": "正在跳转支付宝收银台完成支付。"}
        with httpx.Client(timeout=15.0) as client:
            r = client.post(gateway, data=params)
        data = r.json().get("alipay_trade_precreate_response") or {}
        if data.get("code") != "10000" or not data.get("qr_code"):
            raise err("INTERNAL_ERROR", f"支付宝当面付下单失败：{data.get('sub_msg') or data.get('msg') or r.text[:160]}")
        ctn.store.update_payment_order_fields(order["order_no"], {"qr_code": data["qr_code"]})
        return {"mode": "qr", "qr_code": data["qr_code"], "pay_url": "", "hint": "请使用支付宝扫一扫完成支付。"}

    if c == "stripe":
        if not ch.get("stripe_enabled"):
            raise err("PAYMENT_CHANNEL_DISABLED", "Stripe 支付渠道未开启")
        sk = str(ch.get("stripe_secret_key") or "").strip()
        if not sk:
            raise err("CONFIG_INVALID", "Stripe Secret Key 未配置")
        success_url = f"{origin_base}/workbench/?tab=profile&sub=billing&paid_order={order['order_no']}"
        cancel_url = f"{origin_base}/workbench/?tab=profile&sub=billing"
        form_data = {
            "mode": "payment",
            "success_url": success_url,
            "cancel_url": cancel_url,
            "client_reference_id": order["order_no"],
            "line_items[0][price_data][currency]": str(ch.get("stripe_currency") or "cny").lower(),
            "line_items[0][price_data][unit_amount]": str(int(order["amount_fen"])),
            "line_items[0][price_data][product_data][name]": order["title"],
            "line_items[0][quantity]": "1",
            "metadata[order_no]": order["order_no"],
        }
        with httpx.Client(timeout=20.0) as client:
            r = client.post(
                "https://api.stripe.com/v1/checkout/sessions",
                data=form_data,
                headers={"Authorization": f"Bearer {sk}"},
            )
        if r.status_code >= 400:
            raise err("INTERNAL_ERROR", f"Stripe 创建结账会话失败（HTTP {r.status_code}）：{r.text[:200]}")
        url = str((r.json() or {}).get("url") or "")
        ctn.store.update_payment_order_fields(order["order_no"], {"pay_url": url})
        return {"mode": "redirect", "pay_url": url, "qr_code": "", "hint": "正在前往 Stripe 安全结账页。"}

    if c == "manual":
        if not ch.get("manual_qr_enabled"):
            raise err("PAYMENT_CHANNEL_DISABLED", "人工收款码渠道未开启")
        return {
            "mode": "manual",
            "wechat_qr_url": ch.get("manual_wechat_qr_url") or "",
            "alipay_qr_url": ch.get("manual_alipay_qr_url") or "",
            "hint": ch.get("manual_instructions") or "请扫码支付并备注订单号，提交后由管理员核销到账。",
        }

    raise err("PAYMENT_CHANNEL_DISABLED", f"不支持的支付渠道：{channel}")


def verify_epay_webhook(ctn, params: dict[str, Any]) -> tuple[bool, str, str]:
    ch = get_payment_channels_config(ctn, include_secrets=True)
    key = str(ch.get("epay_key") or "").strip()
    if not key:
        return False, "", ""
    supplied = str(params.get("sign") or "").strip().lower()
    expected = _epay_sign(params, key).lower()
    if not supplied or not hmac.compare_digest(supplied, expected):
        return False, "", ""
    if str(params.get("trade_status") or "").upper() != "TRADE_SUCCESS":
        return False, "", ""
    return True, str(params.get("out_trade_no") or "").strip(), str(params.get("trade_no") or "").strip()


def verify_stripe_webhook(ctn, raw_body: bytes, sig_header: str) -> tuple[bool, str, str]:
    ch = get_payment_channels_config(ctn, include_secrets=True)
    whsec = str(ch.get("stripe_webhook_secret") or "").strip()
    if not whsec or not sig_header:
        return False, "", ""
    parts: dict[str, str] = {}
    for seg in sig_header.split(","):
        if "=" in seg:
            k, v = seg.split("=", 1)
            parts[k.strip()] = v.strip()
    ts = parts.get("t") or ""
    v1 = parts.get("v1") or ""
    if not ts or not v1:
        return False, "", ""
    signed = f"{ts}.".encode("utf-8") + raw_body
    expected = hmac.new(whsec.encode("utf-8"), signed, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, v1):
        return False, "", ""
    event = json.loads(raw_body.decode("utf-8"))
    if event.get("type") != "checkout.session.completed":
        return False, "", ""
    obj = (event.get("data") or {}).get("object") or {}
    ono = str(obj.get("client_reference_id") or (obj.get("metadata") or {}).get("order_no") or "").strip()
    tno = str(obj.get("payment_intent") or obj.get("id") or "").strip()
    return bool(ono), ono, tno
