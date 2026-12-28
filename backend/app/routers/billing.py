"""ArgiAI 积分钱包、充值下单、可开关模拟支付、卡密兑换与管理后台计费治理路由。"""
from __future__ import annotations

import csv
import io
import json
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from app.core.billing import (
    get_billing_config,
    get_payment_channels_config,
    initiate_channel_payment,
    public_enabled_channels,
    save_billing_config,
    save_payment_channels_config,
    verify_epay_webhook,
    verify_stripe_webhook,
)
from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, get_principal, require_perm, resolve_admin_scope_tenant
from app.store.billing_v9_ext import MICRO_PER_CREDIT, credits_to_micro, infer_default_multipliers

router = APIRouter(prefix="/api/billing", tags=["积分钱包与在线支付"])
admin_router = APIRouter(prefix="/api/admin/billing", tags=["管理后台 · 计费积分与支付治理"])


class CreateOrderBody(BaseModel):
    package_id: str = ""
    custom_amount_cny: float | None = None
    channel: str = "sandbox"  # sandbox | wechat | alipay | epay_wxpay | epay_alipay | stripe | manual


class ManualSubmitBody(BaseModel):
    payer_note: str = Field(..., min_length=1, max_length=160)


class RedeemCodeBody(BaseModel):
    code: str = Field(..., min_length=4, max_length=64)


class AdminBillingConfigBody(BaseModel):
    billing_config: dict[str, Any] | None = None
    payment_channels: dict[str, Any] | None = None


class AutoPriceModelsBody(BaseModel):
    profit_margin: float = Field(default=1.5, ge=0.1, le=20.0)


class UpdateModelBillingBody(BaseModel):
    billing_mode: str | None = None
    input_multiplier: float | None = None
    output_multiplier: float | None = None
    fixed_credits: float | None = None


class UpsertPackageBody(BaseModel):
    id: str | None = None
    title: str = Field(..., min_length=1, max_length=100)
    subtitle: str = ""
    price_cny: float = Field(..., gt=0)
    credits: float = Field(..., gt=0)
    bonus_credits: float = Field(default=0.0, ge=0)
    badge: str = ""
    limit_per_user: int = Field(default=0, ge=0)
    sort_order: int = 50
    enabled: bool = True


class ManualAdjustWalletBody(BaseModel):
    user_id: str = Field(..., min_length=1)
    delta_credits: float
    bucket: str = "grant"  # grant | paid
    note: str = ""


class RefundOrderBody(BaseModel):
    note: str = ""


class CreateRedeemBatchBody(BaseModel):
    credits: float = Field(..., gt=0)
    count: int = Field(default=10, ge=1, le=200)
    max_uses: int = Field(default=1, ge=1, le=10000)
    expires_at: str = ""
    note: str = ""


def _origin_base(request: Request) -> str:
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "http"
    host = request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}".rstrip("/")


# ==================== 用户端：钱包、套餐、下单、模拟支付与卡密兑换 ====================
@router.get("/wallet")
def get_my_wallet(
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    cfg = get_billing_config(ctn)
    ch_cfg = get_payment_channels_config(ctn, include_secrets=False)
    wallet = ctn.store.get_wallet_view(principal.user_id, principal.tenant_id)
    exempt = bool(cfg["super_admin_exempt"] and principal.is_super_admin)
    return {
        "wallet": {**wallet, "exempt": exempt},
        "config": cfg,
        "channels": public_enabled_channels(ctn),
        "sandbox_enabled": bool(ch_cfg.get("sandbox_enabled")),
        "redeem_code_enabled": bool(ch_cfg.get("redeem_code_enabled")),
    }


@router.get("/packages")
def get_billing_packages(
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    cfg = get_billing_config(ctn)
    ch_cfg = get_payment_channels_config(ctn, include_secrets=False)
    pkgs = ctn.store.list_recharge_packages(enabled_only=True)
    # 附带当前用户每个限购套餐的已购次数
    for p in pkgs:
        if p["limit_per_user"] > 0:
            p["user_bought_count"] = ctn.store.count_user_paid_package_orders(principal.user_id, p["id"])
        else:
            p["user_bought_count"] = 0
    cat = ctn.available_models_catalog(tenant_id=principal.tenant_id)
    return {
        "packages": pkgs,
        "channels": public_enabled_channels(ctn),
        "sandbox_enabled": bool(ch_cfg.get("sandbox_enabled")),
        "redeem_code_enabled": bool(ch_cfg.get("redeem_code_enabled")),
        "config": cfg,
        "model_rates": [
            {
                "id": m["id"],
                "model_id": m["model_id"],
                "display_name": m["display_name"],
                "provider_name": m["provider_name"],
                "icon": m["icon"],
                "billing_mode": m.get("billing_mode", "token"),
                "input_multiplier": m.get("input_multiplier", 1.0),
                "output_multiplier": m.get("output_multiplier", 4.0),
                "fixed_credits": m.get("fixed_credits", 0.0),
            }
            for m in (cat.get("items") or [])
        ],
    }


@router.get("/ledger")
def get_my_ledger(
    tx_type: str = "",
    limit: int = 80,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_credit_ledger(
        user_id=principal.user_id,
        tx_type=tx_type or None,
        limit=limit,
    )
    return {"items": items, "total": len(items)}


@router.get("/orders")
def get_my_orders(
    limit: int = 50,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_payment_orders(user_id=principal.user_id, limit=limit)
    return {"items": items, "total": len(items)}


@router.post("/orders")
def create_order(
    body: CreateOrderBody,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    cfg = get_billing_config(ctn)
    channel = (body.channel or "sandbox").strip().lower()
    enabled_ids = {c["id"] for c in public_enabled_channels(ctn)}
    if channel not in enabled_ids:
        raise err("PAYMENT_CHANNEL_DISABLED", f"支付渠道「{channel}」当前未启用或已在后台关闭")

    pkg_id = (body.package_id or "").strip()
    if pkg_id:
        pkg = ctn.store.get_recharge_package(pkg_id)
        if not pkg or not pkg["enabled"]:
            raise err("NOT_FOUND", "所选充值套餐不存在或已下架")
        if pkg["limit_per_user"] > 0:
            bought = ctn.store.count_user_paid_package_orders(principal.user_id, pkg["id"])
            if bought >= pkg["limit_per_user"]:
                raise err("QUOTA_EXCEEDED", f"套餐「{pkg['title']}」每人限购 {pkg['limit_per_user']} 次")
        amount_fen = pkg["price_fen"]
        credits_micro = pkg["credits_micro"]
        bonus_micro = pkg["bonus_micro"]
        title = pkg["title"]
    else:
        if not cfg["allow_custom_recharge"]:
            raise err("CONFIG_INVALID", "当前未开启自定义金额充值，请选择预设充值套餐")
        amt_cny = float(body.custom_amount_cny or 0)
        if amt_cny < cfg["min_custom_cny"] or amt_cny > cfg["max_custom_cny"]:
            raise err("CONFIG_INVALID", f"自定义充值金额需在 ¥{cfg['min_custom_cny']} ~ ¥{cfg['max_custom_cny']} 之间")
        amount_fen = int(round(amt_cny * 100))
        credits_micro = int(round((amount_fen / 100.0) * cfg["credits_per_cny"] * MICRO_PER_CREDIT))
        bonus_micro = 0
        title = f"自定义充值 ¥{amount_fen / 100.0:.2f}"

    order = ctn.store.create_payment_order(
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        package_id=pkg_id,
        title=title,
        amount_fen=amount_fen,
        credits_micro=credits_micro,
        bonus_micro=bonus_micro,
        channel=channel,
        pay_method="sandbox" if channel == "sandbox" else "qr",
    )
    pay_info = initiate_channel_payment(ctn, order=order, channel=channel, origin_base=_origin_base(request))
    latest_order = ctn.store.get_payment_order(order["order_no"]) or order
    return {"order": latest_order, "pay_info": pay_info}


@router.get("/orders/{order_no}")
def get_order_status(
    order_no: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    order = ctn.store.get_payment_order(order_no)
    if not order:
        raise err("ORDER_NOT_FOUND")
    if order["user_id"] != principal.user_id and not principal.can_access_admin():
        raise err("AUTH_FORBIDDEN", "无权查看他人订单")
    wallet = ctn.store.get_wallet_view(order["user_id"], order["tenant_id"])
    return {"order": order, "wallet": wallet}


@router.post("/orders/{order_no}/sandbox-pay")
def complete_sandbox_payment(
    order_no: str,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    """测试沙箱一键模拟支付：严格受后台 sandbox_enabled 开关与归属权双重保护，且支持幂等防重。"""
    ch = get_payment_channels_config(ctn, include_secrets=True)
    if not ch.get("sandbox_enabled"):
        raise err("PAYMENT_CHANNEL_DISABLED", "模拟支付（测试沙箱）开关已关闭，无法完成模拟支付")

    order = ctn.store.get_payment_order(order_no)
    if not order:
        raise err("ORDER_NOT_FOUND")
    if order["user_id"] != principal.user_id and not principal.is_super_admin:
        raise err("AUTH_FORBIDDEN", "仅订单发起本人可执行支付确认")
    if order["channel"] != "sandbox":
        raise err("PAYMENT_CHANNEL_DISABLED", "非模拟支付渠道创建的订单不可使用沙箱支付接口")

    res = ctn.store.fulfill_payment_order_atomic(
        order["order_no"],
        trade_no=f"SANDBOX-{order['order_no'][-8:]}",
        raw_notify={"mode": "sandbox_simulated", "actor": principal.username, "ip": get_client_ip(request)},
    )
    if not res["ok"]:
        raise err("CONFIG_INVALID", "订单状态不允许支付（可能已关闭或已退款）")
    return {
        "ok": True,
        "already_paid": res["already_paid"],
        "order": res["order"],
        "wallet": res["wallet"],
    }


@router.post("/orders/{order_no}/manual-submit")
def submit_manual_transfer(
    order_no: str,
    body: ManualSubmitBody,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    order = ctn.store.get_payment_order(order_no)
    if not order:
        raise err("ORDER_NOT_FOUND")
    if order["user_id"] != principal.user_id:
        raise err("AUTH_FORBIDDEN", "无权操作他人订单")
    if order["status"] != "pending":
        return {"order": order}
    updated = ctn.store.update_payment_order_fields(
        order["order_no"],
        {
            "status": "pending_review",
            "raw_notify_json": json.dumps({"payer_note": body.payer_note.strip()}, ensure_ascii=False),
        },
    )
    return {"order": updated}


@router.post("/redeem")
def redeem_credit_code(
    body: RedeemCodeBody,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    ch = get_payment_channels_config(ctn, include_secrets=True)
    if not ch.get("redeem_code_enabled", True):
        raise err("PAYMENT_CHANNEL_DISABLED", "卡密兑换入口当前已关闭")
    res = ctn.store.redeem_code_atomic(
        code=body.code,
        user_id=principal.user_id,
        tenant_id=principal.tenant_id,
    )
    if not res.get("ok"):
        raise err("REDEEM_CODE_INVALID", str(res.get("error") or "兑换失败"))
    ctn.record_audit(
        principal,
        action="billing.redeem",
        target_type="redemption_code",
        target_id=res["code"],
        summary=f"核销卡密 {res['code']}，到账 {res['credits']} 积分",
        ip=get_client_ip(request),
    )
    return res


# ==================== 第三方支付异步回调（免 JWT，独立验签） ====================
@router.get("/webhooks/epay", operation_id="webhook_epay_get")
@router.post("/webhooks/epay", operation_id="webhook_epay_post")
async def webhook_epay(request: Request, ctn: Container = Depends(get_container)):
    params = dict(request.query_params)
    if request.method == "POST":
        try:
            form = await request.form()
            params.update({k: str(v) for k, v in form.items()})
        except Exception:
            pass
    ok, order_no, trade_no = verify_epay_webhook(ctn, params)
    if not ok or not order_no:
        return PlainTextResponse("fail", status_code=400)
    ctn.store.fulfill_payment_order_atomic(order_no, trade_no=trade_no, raw_notify=params)
    return PlainTextResponse("success")


@router.post("/webhooks/stripe")
async def webhook_stripe(request: Request, ctn: Container = Depends(get_container)):
    raw_body = await request.body()
    sig = request.headers.get("stripe-signature") or ""
    ok, order_no, trade_no = verify_stripe_webhook(ctn, raw_body, sig)
    if not ok:
        return {"received": False}
    ctn.store.fulfill_payment_order_atomic(order_no, trade_no=trade_no, raw_notify={"provider": "stripe", "trade_no": trade_no})
    return {"received": True}


@router.post("/webhooks/{provider}")
async def webhook_generic_provider(provider: str, request: Request, ctn: Container = Depends(get_container)):
    """预留微信支付 V3 / 支付宝官方异步回调统一接收端点（配置正式私钥与证书后按规范验签解密）。"""
    return {"code": "SUCCESS", "message": f"webhook endpoint ready for {provider}"}


# ==================== 管理后台：计费总览、开关、倍率、套餐、订单与卡密 ====================
@admin_router.get("/overview")
def admin_billing_overview(
    request: Request,
    tenant_id: str | None = None,
    days: int = 14,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    stats = ctn.store.billing_overview_stats(tenant_id=scope_tid, days=days)
    cfg = get_billing_config(ctn)
    ch = get_payment_channels_config(ctn, include_secrets=False)
    return {
        **stats,
        "billing_config": cfg,
        "payment_channels": ch,
    }


@admin_router.get("/config")
def admin_get_billing_config(
    _: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    return {
        "billing_config": get_billing_config(ctn),
        "payment_channels": get_payment_channels_config(ctn, include_secrets=False),
    }


@admin_router.put("/config")
def admin_save_billing_config(
    body: AdminBillingConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage", "tenant.settings")),
    ctn: Container = Depends(get_container),
):
    cfg = get_billing_config(ctn)
    ch = get_payment_channels_config(ctn, include_secrets=False)
    if body.billing_config is not None:
        cfg = save_billing_config(ctn, body.billing_config)
    if body.payment_channels is not None:
        ch = save_payment_channels_config(ctn, body.payment_channels)
    ctn.record_audit(
        principal,
        action="billing.config.update",
        target_type="settings",
        target_id="billing",
        summary=f"更新计费与支付配置（计费={'开' if cfg['billing_enabled'] else '关'}，模拟支付={'开' if ch['sandbox_enabled'] else '关'}）",
        ip=get_client_ip(request),
    )
    return {"billing_config": cfg, "payment_channels": ch}


@admin_router.post("/models/auto-price")
def admin_auto_price_models(
    body: AutoPriceModelsBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    models = ctn.store.list_provider_models()
    updated_count = 0
    for m in models:
        bm, in_m, out_m = infer_default_multipliers(m["model_id"], profit_margin=body.profit_margin)
        ctn.store.update_provider_model(
            m["id"],
            {"billing_mode": bm, "input_multiplier": in_m, "output_multiplier": out_m},
        )
        updated_count += 1
    ctn.record_audit(
        principal,
        action="billing.models.auto_price",
        target_type="model",
        target_id="all",
        summary=f"一键按毛利系数 {body.profit_margin}x 自动配平 {updated_count} 个模型倍率",
        ip=get_client_ip(request),
    )
    return {"ok": True, "updated": updated_count, "items": ctn.store.list_provider_models()}


@admin_router.patch("/models/{model_key:path}")
def admin_update_model_billing(
    model_key: str,
    body: UpdateModelBillingBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    updated = ctn.store.update_provider_model(model_key, patch)
    if not updated:
        raise err("NOT_FOUND", f"模型不存在：{model_key}")
    ctn.record_audit(
        principal,
        action="billing.model.update",
        target_type="model",
        target_id=model_key,
        summary=f"调整模型 {updated['display_name']} 计费倍率：{patch}",
        ip=get_client_ip(request),
    )
    return {"item": updated}


@admin_router.get("/packages")
def admin_list_packages(
    _: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_recharge_packages(enabled_only=False)
    return {"items": items, "total": len(items)}


@admin_router.post("/packages")
def admin_upsert_package(
    body: UpsertPackageBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    item = ctn.store.upsert_recharge_package(body.model_dump())
    ctn.record_audit(
        principal,
        action="billing.package.upsert",
        target_type="recharge_package",
        target_id=item["id"],
        summary=f"保存充值套餐「{item['title']}」（¥{item['price_cny']} -> {item['total_credits']} 积分）",
        ip=get_client_ip(request),
    )
    return {"item": item}


@admin_router.delete("/packages/{pid}")
def admin_delete_package(
    pid: str,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    ok = ctn.store.delete_recharge_package(pid)
    if not ok:
        raise err("NOT_FOUND", "充值套餐不存在")
    ctn.record_audit(
        principal,
        action="billing.package.delete",
        target_type="recharge_package",
        target_id=pid,
        summary=f"删除充值套餐 {pid}",
        ip=get_client_ip(request),
    )
    return {"id": pid, "deleted": True}


@admin_router.get("/orders")
def admin_list_orders(
    request: Request,
    tenant_id: str | None = None,
    status: str | None = None,
    channel: str | None = None,
    limit: int = 120,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_payment_orders(tenant_id=scope_tid, status=status or None, channel=channel or None, limit=limit)
    return {"items": items, "total": len(items)}


@admin_router.post("/orders/{order_no}/approve-manual")
def admin_approve_manual_order(
    order_no: str,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    order = ctn.store.get_payment_order(order_no)
    if not order:
        raise err("ORDER_NOT_FOUND")
    if not principal.is_super_admin and order["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权审核其他租户订单")
    res = ctn.store.fulfill_payment_order_atomic(
        order["order_no"],
        trade_no=f"MANUAL-{principal.username}-{order['order_no'][-6:]}",
        raw_notify={"approved_by": principal.username},
    )
    if not res["ok"]:
        raise err("CONFIG_INVALID", "订单状态不支持确认到账")
    ctn.record_audit(
        principal,
        action="billing.order.approve_manual",
        target_type="payment_order",
        target_id=order["order_no"],
        summary=f"人工确认订单 {order['order_no']} 到账（¥{order['amount_cny']} -> +{order['total_credits']} 积分）",
        tenant_id=order["tenant_id"],
        ip=get_client_ip(request),
    )
    return res


@admin_router.post("/orders/{order_no}/refund")
def admin_refund_order(
    order_no: str,
    body: RefundOrderBody,
    request: Request,
    principal: Principal = Depends(require_perm("tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    order = ctn.store.get_payment_order(order_no)
    if not order:
        raise err("ORDER_NOT_FOUND")
    if not principal.is_super_admin and order["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权退款其他租户订单")
    res = ctn.store.refund_payment_order_atomic(order["order_no"], operator=principal.username, note=body.note.strip())
    if not res["ok"]:
        raise err("CONFIG_INVALID", "仅已支付订单支持退款扣回")
    ctn.record_audit(
        principal,
        action="billing.order.refund",
        target_type="payment_order",
        target_id=order["order_no"],
        summary=f"退款订单 {order['order_no']} 并扣回积分（备注：{body.note or '无'}）",
        tenant_id=order["tenant_id"],
        ip=get_client_ip(request),
    )
    return res


@admin_router.get("/wallets")
def admin_list_wallets(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    users = ctn.store.list_users(tenant_id=scope_tid)
    items = []
    for u in users:
        w = ctn.store.get_wallet_view(u["id"], u["tenant_id"])
        items.append({
            **w,
            "username": u["username"],
            "display_name": u["display_name"],
            "role_id": u["role_id"],
            "argi_id": u.get("argi_id") or "",
        })
    return {"items": items, "total": len(items)}


@admin_router.post("/wallets/adjust")
def admin_adjust_wallet(
    body: ManualAdjustWalletBody,
    request: Request,
    principal: Principal = Depends(require_perm("user.write", "tenant.manage", "capability.manage")),
    ctn: Container = Depends(get_container),
):
    u = ctn.store.get_user(body.user_id) or ctn.store.get_user_by_username(body.user_id)
    if not u:
        raise err("USER_NOT_FOUND")
    if not principal.is_super_admin and u["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权调整其他租户用户积分")
    delta_micro = credits_to_micro(body.delta_credits)
    if delta_micro == 0:
        raise err("CONFIG_INVALID", "调整积分额不能为 0")
    bucket = "paid" if body.bucket == "paid" else "grant"
    res = ctn.store.adjust_wallet_atomic(
        user_id=u["id"],
        tenant_id=u["tenant_id"],
        delta_micro=delta_micro,
        bucket=bucket,
        tx_type="admin_adjust",
        ref_type="admin",
        ref_id=principal.user_id,
        title=f"管理员调账（{body.note.strip() or principal.username}）",
    )
    ctn.record_audit(
        principal,
        action="billing.wallet.adjust",
        target_type="user",
        target_id=u["id"],
        summary=f"手工调整 {u['username']} 积分 {body.delta_credits:+.2f}（桶={bucket}，备注={body.note or '无'}）",
        tenant_id=u["tenant_id"],
        ip=get_client_ip(request),
    )
    return res


@admin_router.get("/ledger")
def admin_list_ledger(
    request: Request,
    tenant_id: str | None = None,
    user_id: str | None = None,
    tx_type: str | None = None,
    limit: int = 120,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope_tid = resolve_admin_scope_tenant(request, principal, tenant_id)
    items = ctn.store.list_credit_ledger(
        tenant_id=scope_tid,
        user_id=user_id or None,
        tx_type=tx_type or None,
        limit=limit,
    )
    return {"items": items, "total": len(items)}


@admin_router.get("/redemption-codes")
def admin_list_redemption_codes(
    batch_no: str = "",
    status: str = "",
    limit: int = 200,
    _: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_redemption_codes(batch_no=batch_no or None, status=status or None, limit=limit)
    return {"items": items, "total": len(items)}


@admin_router.post("/redemption-codes")
def admin_create_redemption_codes(
    body: CreateRedeemBatchBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    res = ctn.store.create_redemption_codes_batch(
        credits_micro=credits_to_micro(body.credits),
        count=body.count,
        max_uses=body.max_uses,
        expires_at=body.expires_at,
        note=body.note,
        created_by=principal.username,
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["batch_no", "code", "credits", "max_uses", "expires_at", "note"])
    for it in res["items"]:
        writer.writerow([it["batch_no"], it["code"], it["credits"], it["max_uses"], it["expires_at"], it["note"]])
    ctn.record_audit(
        principal,
        action="billing.redeem_codes.create",
        target_type="redemption_code",
        target_id=res["batch_no"],
        summary=f"批量生成 {res['total']} 张卡密（面额 {body.credits} 积分，批次 {res['batch_no']}）",
        ip=get_client_ip(request),
    )
    return {**res, "csv": buf.getvalue()}


@admin_router.post("/redemption-codes/{cid}/revoke")
def admin_revoke_redemption_code(
    cid: str,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    ok = ctn.store.revoke_redemption_code(cid)
    if not ok:
        raise err("NOT_FOUND", "兑换码不存在")
    ctn.record_audit(
        principal,
        action="billing.redeem_codes.revoke",
        target_type="redemption_code",
        target_id=cid,
        summary=f"作废兑换码 {cid}",
        ip=get_client_ip(request),
    )
    return {"id": cid, "revoked": True}
