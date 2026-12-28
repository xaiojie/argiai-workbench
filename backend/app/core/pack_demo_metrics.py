"""体验样例的 recent_orders 是近 7 天完整明细，所有金额均按订单人民币净额汇总。"""
from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

LOW_STOCK_DAYS = 7
HIGH_REFUND_PCT = 5
SALES_DROP_PCT = -20

ACTIONS = {
    "low_stock": "建议暂停新增投放，核对在途数量和补货周期后再排期。",
    "high_refund": "核查退款订单与售后记录，确认原因后再调整商品说明。",
    "sales_drop": "按渠道核查订单变化，补齐曝光与转化数据后再判断原因。",
    "healthy": "维持观察，复核下个周期的销量、退款与库存。",
    "insufficient_data": "数据不足，先补齐缺项再评估。",
}


def _number(value: Any, *, signed: bool = False, integer: bool = False) -> Decimal | None:
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        return None
    if not number.is_finite() or (number < 0 and not signed):
        return None
    if integer and number != number.to_integral_value():
        return None
    return number


def _total(orders: list[dict], field: str) -> Decimal | None:
    if not orders:
        return None
    result = Decimal(0)
    for order in orders:
        value = _number(order.get(field), signed=field in ("net_cny", "margin_cny"), integer=field == "qty")
        if value is None:
            return None
        result += value
    return result


def _percent(value: Decimal | None, base: Decimal | None) -> float | None:
    if value is None or base is None or base <= 0:
        return None
    return float((100 * value / base).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def _aggregate(orders: list[dict]) -> dict[str, Any]:
    qty = _total(orders, "qty")
    net = _total(orders, "net_cny")
    margin = _total(orders, "margin_cny")
    refund = _total(orders, "refund_cny")
    missing = [] if orders else ["近 7 日订单"]
    if orders:
        for value, label in ((qty, "件数"), (net, "净额"), (margin, "贡献毛利"), (refund, "退款额")):
            if value is None:
                missing.append(label)
        if net is not None and net <= 0:
            missing.append("净额非正，毛利率与退款率不可计算")
    return {
        "order_count": len(orders),
        "sales_7d_qty": int(qty) if qty is not None else None,
        "sales_7d_cny": float(net) if net is not None else None,
        "margin_cny": float(margin) if margin is not None else None,
        "margin_pct": _percent(margin, net),
        "refund_cny": float(refund) if refund is not None else None,
        "refund_rate_pct": _percent(refund, net),
        "missing": missing,
    }


def money(value: float | None) -> str:
    return f"¥{value:,.2f}".removesuffix(".00") if value is not None else "数据不足"


def pct(value: float | None) -> str:
    return f"{value:.1f}%" if value is not None else "数据不足"


def units(value: int | None, suffix: str = "件") -> str:
    return f"{value} {suffix}" if value is not None else "数据不足"


def _refresh_sku(sku: dict, orders: list[dict]) -> None:
    stats = _aggregate(orders)
    qty = stats["sales_7d_qty"]
    prior = _number(sku.get("prior_7d_qty"), integer=True)
    stock = _number(sku.get("stock_qty"), integer=True)
    if not prior:
        stats["missing"].append("有效上周销量基数")
    if stock is None:
        stats["missing"].append("库存")
    if qty == 0:
        stats["missing"].append("本周销量为零，无法估算可售天数")
    change = _percent(qty - prior, prior) if qty is not None and prior is not None else None
    days = int(stock * 7 // qty) if stock is not None and qty else None
    refund = stats["refund_rate_pct"]
    alerts = {}
    if days is not None and days < LOW_STOCK_DAYS:
        alerts["low_stock"] = f"预计可售 {days} 天，低于 {LOW_STOCK_DAYS} 天"
    if refund is not None and refund > HIGH_REFUND_PCT:
        alerts["high_refund"] = f"退款率 {pct(refund)}，高于 {HIGH_REFUND_PCT}%"
    if change is not None and change <= SALES_DROP_PCT:
        alerts["sales_drop"] = f"销量环比下滑 {pct(-change)}"
    status = next(iter(alerts), "insufficient_data" if stats["missing"] else "healthy")
    title = "、".join(alerts.values()) or ("数据不足" if stats["missing"] else "未触发预警")
    reason = "".join(ACTIONS[key] for key in alerts or [status])
    if stats["missing"]:
        reason += "待核对项为" + "、".join(stats["missing"]) + "。"
    sku.update(stats, sales_change_pct=change, dos_days=days, alerts=list(alerts),
               status=status, alert_title=title, alert_reason=reason)


def recompute_demo_metrics(state: dict[str, Any]) -> None:
    orders = state.get("recent_orders") or []
    skus = state.get("skus") or []
    for sku in skus:
        _refresh_sku(sku, [order for order in orders if order.get("sku_id") == sku["sku_id"]])
    metrics = _aggregate(orders)
    sku_ids = {sku["sku_id"] for sku in skus}
    if any(order.get("sku_id") not in sku_ids for order in orders):
        metrics["missing"].append("部分订单未匹配商品，已计入全渠道汇总")
    metrics["alert_skus"] = sum(bool(sku["alerts"]) for sku in skus)
    metrics["channel_count"] = len({order["channel"] for order in orders if order.get("channel")})
    metrics["incomplete_skus"] = sum(bool(sku["missing"]) for sku in skus)
    state["metrics"] = metrics
    unresolved = bool(metrics["incomplete_skus"] and not metrics["alert_skus"])
    state["kpis"] = [
        {"id": "net_sales", "label": "近 7 日净销售额", "value": money(metrics["sales_7d_cny"]),
         "sub": f"样例订单 {len(orders)} 笔 · {units(metrics['sales_7d_qty'])}", "trend": "flat", "highlight": True},
        {"id": "margin", "label": "贡献毛利", "value": money(metrics["margin_cny"]),
         "sub": f"毛利率 {pct(metrics['margin_pct'])}", "trend": "flat"},
        {"id": "refund_rate", "label": "全渠道退款率", "value": pct(metrics["refund_rate_pct"]),
         "sub": f"退款额 {money(metrics['refund_cny'])} / 净销售额", "trend": "warn" if (metrics["refund_rate_pct"] or 0) > HIGH_REFUND_PCT else "flat"},
        {"id": "alert_skus", "label": "触发预警的 SKU", "value": "待核对" if unresolved else f"{metrics['alert_skus']} 个",
         "sub": f"共 {len(skus)} 个 SKU · {metrics['incomplete_skus']} 个数据不全",
         "trend": "alert" if metrics["alert_skus"] else "warn" if unresolved else "flat"},
    ]
