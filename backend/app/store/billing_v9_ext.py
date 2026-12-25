"""Schema v9 增量存储扩展：积分钱包、复式积分流水、充值套餐、多渠道支付订单与卡密兑换码。

作为 Mixin 混入 SqliteStore，天然兼容 MySQL 8.4（PyMySQL）与本地 SQLite WAL。
所有积分底层统一采用整数 micro_credits（1 积分 = 1,000 微积分），金额统一采用分（amount_fen），杜绝浮点误差。
"""
from __future__ import annotations

import json
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core.rbac import DEFAULT_TENANT_ID

MICRO_PER_CREDIT = 1000

DEFAULT_BILLING_CONFIG: dict[str, Any] = {
    "billing_enabled": True,
    "credits_per_cny": 1000,
    "base_credits_per_1k_tokens": 2.0,
    "register_gift_credits": 2000.0,
    "daily_free_credits": 0.0,
    "min_start_credits": 1.0,
    "super_admin_exempt": True,
    "show_message_cost": True,
    "allow_custom_recharge": True,
    "min_custom_cny": 1,
    "max_custom_cny": 5000,
}

DEFAULT_PAYMENT_CHANNELS: dict[str, Any] = {
    # 模拟支付总开关（首期默认开启，后台可一键关闭切换正式支付）
    "sandbox_enabled": True,
    "redeem_code_enabled": True,
    # 微信支付官方 V3
    "wechat_enabled": False,
    "wechat_mch_id": "",
    "wechat_app_id": "",
    "wechat_api_v3_key": "",
    "wechat_cert_serial_no": "",
    "wechat_private_key_pem": "",
    "wechat_notify_url": "",
    # 支付宝官方（当面付 / 电脑网站支付）
    "alipay_enabled": False,
    "alipay_app_id": "",
    "alipay_private_key": "",
    "alipay_public_key": "",
    "alipay_gateway_url": "https://openapi.alipay.com/gateway.do",
    "alipay_notify_url": "",
    "alipay_mode": "precreate",  # precreate | page
    # 易支付 / 码支付兼容协议
    "epay_enabled": False,
    "epay_api_url": "",
    "epay_pid": "",
    "epay_key": "",
    "epay_methods": ["wxpay", "alipay"],
    "epay_notify_url": "",
    # Stripe 国际收银台
    "stripe_enabled": False,
    "stripe_secret_key": "",
    "stripe_webhook_secret": "",
    "stripe_currency": "cny",
    # 人工收款码（个人/对公二维码转账，后台一键核销）
    "manual_qr_enabled": False,
    "manual_wechat_qr_url": "",
    "manual_alipay_qr_url": "",
    "manual_instructions": "请扫码支付对应金额，并在备注填写订单号后点击「我已完成转账」，管理员确认后立即到账。",
}

DEFAULT_RECHARGE_PACKAGES: list[dict[str, Any]] = [
    {
        "id": "PKG-starter",
        "title": "轻量尝鲜包",
        "subtitle": "约 150 万 Tokens · 适合体验对话与日常问答",
        "price_fen": 990,
        "credits_micro": 10_000 * MICRO_PER_CREDIT,
        "bonus_micro": 0,
        "badge": "新人推荐",
        "limit_per_user": 0,
        "sort_order": 10,
        "enabled": True,
    },
    {
        "id": "PKG-standard",
        "title": "标准进阶包",
        "subtitle": "约 800 万 Tokens · 适合深度工作台与数字员工协同",
        "price_fen": 4900,
        "credits_micro": 49_000 * MICRO_PER_CREDIT,
        "bonus_micro": 3_000 * MICRO_PER_CREDIT,
        "badge": "加赠 6%",
        "limit_per_user": 0,
        "sort_order": 20,
        "enabled": True,
    },
    {
        "id": "PKG-pro",
        "title": "专业畅享包",
        "subtitle": "约 3,500 万 Tokens · 高频 Agent 与多模型主力",
        "price_fen": 19900,
        "credits_micro": 199_000 * MICRO_PER_CREDIT,
        "bonus_micro": 21_000 * MICRO_PER_CREDIT,
        "badge": "最受欢迎",
        "limit_per_user": 0,
        "sort_order": 30,
        "enabled": True,
    },
    {
        "id": "PKG-team",
        "title": "团队尊享包",
        "subtitle": "约 2 亿 Tokens · 企业多成员与定时自动化首选",
        "price_fen": 99900,
        "credits_micro": 999_000 * MICRO_PER_CREDIT,
        "bonus_micro": 201_000 * MICRO_PER_CREDIT,
        "badge": "加赠 20%",
        "limit_per_user": 0,
        "sort_order": 40,
        "enabled": True,
    },
]


def _v9_utcnow() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _v9_today() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


def _v9_scope(tenant_id: str | None) -> str | None:
    if tenant_id is None:
        return None
    t = str(tenant_id).strip()
    return None if (not t or t == "*") else t


def micro_to_credits(micro: int | float | None) -> float:
    return round(float(micro or 0) / float(MICRO_PER_CREDIT), 2)


def credits_to_micro(credits: int | float | None) -> int:
    return int(round(float(credits or 0.0) * MICRO_PER_CREDIT))


def infer_default_multipliers(model_id: str, *, profit_margin: float = 1.0) -> tuple[str, float, float]:
    """根据主流大模型官方公开均价推导默认 (billing_mode, input_multiplier, output_multiplier)。

    以 DeepSeek-V3 输入 ¥2 / 1M Tokens 作为 1.0x 基准。
    """
    m = (model_id or "").strip().lower()
    if any(k in m for k in ("glm-4-flash", "ollama", "local-free")):
        return ("free", 0.0, 0.0)

    # (prefix, base_in_mul, base_out_mul)
    table: list[tuple[str, float, float]] = [
        ("deepseek-reasoner", 2.0, 8.0),
        ("deepseek-r1", 2.0, 8.0),
        ("deepseek", 1.0, 4.0),
        ("gpt-4o-mini", 0.6, 2.4),
        ("gpt-4o", 9.0, 36.0),
        ("gpt-4.1-mini", 1.5, 6.0),
        ("gpt-4.1", 7.2, 29.0),
        ("gpt-5", 6.0, 24.0),
        ("o3-mini", 4.0, 16.0),
        ("o1", 18.0, 72.0),
        ("claude-3-5-haiku", 3.0, 15.0),
        ("claude-3-5-sonnet", 11.0, 54.0),
        ("claude-3-7", 11.0, 54.0),
        ("claude-sonnet-4", 11.0, 54.0),
        ("claude-opus", 30.0, 150.0),
        ("claude", 11.0, 54.0),
        ("gemini-2.5-pro", 4.5, 18.0),
        ("gemini-2.5-flash", 0.6, 2.5),
        ("gemini-2.0-flash", 0.4, 1.6),
        ("gemini", 1.5, 6.0),
        ("qwen-max", 1.2, 4.8),
        ("qwen-plus", 0.4, 1.0),
        ("qwen-turbo", 0.15, 0.3),
        ("qwen", 0.5, 1.5),
        ("glm-4", 2.5, 2.5),
        ("kimi", 2.0, 8.0),
        ("moonshot", 6.0, 6.0),
        ("doubao", 0.4, 1.0),
    ]
    margin = max(0.1, float(profit_margin or 1.0))
    for prefix, in_m, out_m in table:
        if prefix in m:
            return ("token", round(in_m * margin, 3), round(out_m * margin, 3))
    return ("token", round(1.0 * margin, 3), round(4.0 * margin, 3))


class BillingV9StoreMixin:
    """混入 SqliteStore 的积分钱包、复式账本、充值套餐、订单与卡密数据层。"""

    def _seed_billing_v9_defaults(self) -> None:
        now = _v9_utcnow()
        # 1) 默认计费与支付渠道设置
        if not self.get_settings("billing_config"):
            self.set_settings_bulk("billing_config", dict(DEFAULT_BILLING_CONFIG))
        if not self.get_settings("payment_channels"):
            self.set_settings_bulk("payment_channels", dict(DEFAULT_PAYMENT_CHANNELS))

        # 2) 默认充值套餐（仅空表时初始化）
        if not self.list_recharge_packages(enabled_only=False):
            for pkg in DEFAULT_RECHARGE_PACKAGES:
                self.upsert_recharge_package(pkg)

        # 3) 为已有 provider_models 补齐智能默认倍率（仅当仍为初始默认值 1.0/4.0 且非 deepseek 时，不覆盖管理员已改配置）
        try:
            with self._lock, self._conn() as conn:
                rows = self._fetchall(
                    conn,
                    "SELECT id, model_id, billing_mode, input_multiplier, output_multiplier FROM provider_models",
                )
                for r in rows:
                    in_m = float(r.get("input_multiplier") if r.get("input_multiplier") is not None else 1.0)
                    out_m = float(r.get("output_multiplier") if r.get("output_multiplier") is not None else 4.0)
                    bmode = str(r.get("billing_mode") or "token")
                    if bmode == "token" and abs(in_m - 1.0) < 1e-6 and abs(out_m - 4.0) < 1e-6:
                        nm, ni, no = infer_default_multipliers(str(r.get("model_id") or ""))
                        if nm != bmode or abs(ni - in_m) > 1e-6 or abs(no - out_m) > 1e-6:
                            cur = self._exec(
                                conn,
                                "UPDATE provider_models SET billing_mode=?, input_multiplier=?, output_multiplier=?, updated_at=? WHERE id=?",
                                (nm, ni, no, now, r["id"]),
                            )
                            if self.dialect == "mysql":
                                cur.close()
        except Exception:
            pass

        # 4) 为存量用户自动初始化积分钱包与初始体验金（幂等）
        try:
            users = self.list_users()
            for u in users:
                self.ensure_user_wallet(u["id"], u["tenant_id"])
        except Exception:
            pass

    # ---------------- Wallets ----------------
    @staticmethod
    def _wallet_id(owner_type: str, owner_id: str) -> str:
        return f"W-{owner_type}:{owner_id}"

    @staticmethod
    def _decode_wallet(row: dict[str, Any] | None) -> dict[str, Any]:
        d = dict(row or {})
        paid_m = max(0, int(d.get("paid_micro") or 0))
        grant_m = max(0, int(d.get("grant_micro") or 0))
        frozen_m = max(0, int(d.get("frozen_micro") or 0))
        avail_m = max(0, paid_m + grant_m - frozen_m)
        total_recharged_fen = max(0, int(d.get("total_recharged_fen") or 0))
        total_consumed_m = max(0, int(d.get("total_consumed_micro") or 0))
        return {
            "id": d.get("id") or "",
            "owner_type": d.get("owner_type") or "user",
            "owner_id": d.get("owner_id") or "",
            "tenant_id": d.get("tenant_id") or DEFAULT_TENANT_ID,
            "paid_micro": paid_m,
            "grant_micro": grant_m,
            "frozen_micro": frozen_m,
            "available_micro": avail_m,
            "balance": micro_to_credits(avail_m),
            "paid_credits": micro_to_credits(paid_m),
            "grant_credits": micro_to_credits(grant_m),
            "frozen_credits": micro_to_credits(frozen_m),
            "total_recharged_fen": total_recharged_fen,
            "total_recharged_cny": round(total_recharged_fen / 100.0, 2),
            "total_consumed_micro": total_consumed_m,
            "total_consumed_credits": micro_to_credits(total_consumed_m),
            "daily_free_date": d.get("daily_free_date") or "",
            "updated_at": d.get("updated_at") or "",
        }

    def ensure_user_wallet(
        self,
        user_id: str,
        tenant_id: str = DEFAULT_TENANT_ID,
        *,
        gift_micro: int | None = None,
    ) -> dict[str, Any]:
        uid = (user_id or "").strip()
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        if not uid:
            return self._decode_wallet(None)
        wid = self._wallet_id("user", uid)
        cfg = {**DEFAULT_BILLING_CONFIG, **(self.get_settings("billing_config") or {})}
        init_gift_m = (
            max(0, int(gift_micro))
            if gift_micro is not None
            else credits_to_micro(float(cfg.get("register_gift_credits") or 0.0))
        )
        daily_free_m = credits_to_micro(float(cfg.get("daily_free_credits") or 0.0))
        today = _v9_today()
        now = _v9_utcnow()

        with self._lock, self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,))
            if not row:
                cur = self._exec(
                    conn,
                    "INSERT INTO credit_wallets(id, owner_type, owner_id, tenant_id, paid_micro, grant_micro, "
                    "frozen_micro, daily_free_date, total_recharged_fen, total_consumed_micro, created_at, updated_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (wid, "user", uid, tid, 0, init_gift_m, 0, today, 0, 0, now, now),
                )
                if self.dialect == "mysql":
                    cur.close()
                if init_gift_m > 0:
                    lid = f"LDG-{uuid.uuid4().hex[:12]}"
                    c2 = self._exec(
                        conn,
                        "INSERT INTO credit_ledger(id, wallet_id, tenant_id, user_id, tx_type, delta_micro, "
                        "balance_after_micro, ref_type, ref_id, model_id, prompt_tokens, completion_tokens, "
                        "multiplier_info, title, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (
                            lid,
                            wid,
                            tid,
                            uid,
                            "register_gift",
                            init_gift_m,
                            init_gift_m,
                            "register",
                            f"init:{uid}",
                            "",
                            0,
                            0,
                            "",
                            "新用户初始化赠送体验积分",
                            now,
                        ),
                    )
                    if self.dialect == "mysql":
                        c2.close()
                row = self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,))
            elif daily_free_m > 0 and str(row.get("daily_free_date") or "") != today:
                cur_grant = int(row.get("grant_micro") or 0)
                cur_paid = int(row.get("paid_micro") or 0)
                topup = max(0, daily_free_m - cur_grant)
                new_grant = cur_grant + topup
                c1 = self._exec(
                    conn,
                    "UPDATE credit_wallets SET grant_micro=?, daily_free_date=?, updated_at=? WHERE id=?",
                    (new_grant, today, now, wid),
                )
                if self.dialect == "mysql":
                    c1.close()
                if topup > 0:
                    lid = f"LDG-{uuid.uuid4().hex[:12]}"
                    c2 = self._exec(
                        conn,
                        "INSERT INTO credit_ledger(id, wallet_id, tenant_id, user_id, tx_type, delta_micro, "
                        "balance_after_micro, ref_type, ref_id, model_id, prompt_tokens, completion_tokens, "
                        "multiplier_info, title, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (
                            lid,
                            wid,
                            tid,
                            uid,
                            "daily_free",
                            topup,
                            cur_paid + new_grant,
                            "daily",
                            f"daily:{uid}:{today}",
                            "",
                            0,
                            0,
                            "",
                            f"每日登录免费补足体验积分（{today}）",
                            now,
                        ),
                    )
                    if self.dialect == "mysql":
                        c2.close()
                row = self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,))
        return self._decode_wallet(row)

    def get_wallet_view(self, user_id: str, tenant_id: str = DEFAULT_TENANT_ID) -> dict[str, Any]:
        return self.ensure_user_wallet(user_id, tenant_id)

    def charge_wallet_atomic(
        self,
        *,
        user_id: str,
        tenant_id: str,
        amount_micro: int,
        ref_type: str = "usage",
        ref_id: str = "",
        model_id: str = "",
        prompt_tokens: int = 0,
        completion_tokens: int = 0,
        multiplier_info: str = "",
        title: str = "模型调用消耗积分",
    ) -> dict[str, Any]:
        """原子扣费：优先消耗赠送积分，再消耗实付积分，余额最低截断为 0，并写不可篡改流水。"""
        amt = max(0, int(amount_micro))
        wallet = self.ensure_user_wallet(user_id, tenant_id)
        if amt <= 0:
            return {"charged_micro": 0, "charged_credits": 0.0, "balance_after": wallet["balance"], "wallet": wallet}

        wid = wallet["id"]
        now = _v9_utcnow()
        with self._lock, self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,))
            if not row:
                return {"charged_micro": 0, "charged_credits": 0.0, "balance_after": 0.0, "wallet": wallet}
            grant_m = max(0, int(row.get("grant_micro") or 0))
            paid_m = max(0, int(row.get("paid_micro") or 0))
            consumed_m = max(0, int(row.get("total_consumed_micro") or 0))

            deduct_grant = min(grant_m, amt)
            rem = amt - deduct_grant
            deduct_paid = min(paid_m, rem)
            actual_deduct = deduct_grant + deduct_paid

            new_grant = grant_m - deduct_grant
            new_paid = paid_m - deduct_paid
            new_total_bal = new_grant + new_paid

            c1 = self._exec(
                conn,
                "UPDATE credit_wallets SET grant_micro=?, paid_micro=?, total_consumed_micro=?, updated_at=? WHERE id=?",
                (new_grant, new_paid, consumed_m + actual_deduct, now, wid),
            )
            if self.dialect == "mysql":
                c1.close()

            if actual_deduct > 0:
                lid = f"LDG-{uuid.uuid4().hex[:12]}"
                c2 = self._exec(
                    conn,
                    "INSERT INTO credit_ledger(id, wallet_id, tenant_id, user_id, tx_type, delta_micro, "
                    "balance_after_micro, ref_type, ref_id, model_id, prompt_tokens, completion_tokens, "
                    "multiplier_info, title, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        lid,
                        wid,
                        row.get("tenant_id") or tenant_id,
                        user_id,
                        "model_consume",
                        -actual_deduct,
                        new_total_bal,
                        ref_type,
                        ref_id,
                        model_id,
                        max(0, int(prompt_tokens)),
                        max(0, int(completion_tokens)),
                        multiplier_info[:180],
                        title[:180],
                        now,
                    ),
                )
                if self.dialect == "mysql":
                    c2.close()
            updated_row = self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,))
        w_view = self._decode_wallet(updated_row)
        return {
            "charged_micro": actual_deduct,
            "charged_credits": micro_to_credits(actual_deduct),
            "balance_after": w_view["balance"],
            "wallet": w_view,
        }

    def adjust_wallet_atomic(
        self,
        *,
        user_id: str,
        tenant_id: str,
        delta_micro: int,
        bucket: str = "grant",
        tx_type: str = "admin_adjust",
        ref_type: str = "admin",
        ref_id: str = "",
        title: str = "管理员调账",
        recharged_fen_delta: int = 0,
    ) -> dict[str, Any]:
        wallet = self.ensure_user_wallet(user_id, tenant_id)
        wid = wallet["id"]
        delta = int(delta_micro)
        now = _v9_utcnow()
        with self._lock, self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,))
            grant_m = max(0, int(row.get("grant_micro") or 0))
            paid_m = max(0, int(row.get("paid_micro") or 0))
            rech_fen = max(0, int(row.get("total_recharged_fen") or 0))

            if delta >= 0:
                if bucket == "paid":
                    paid_m += delta
                else:
                    grant_m += delta
                actual_delta = delta
            else:
                need = abs(delta)
                if bucket == "paid":
                    d1 = min(paid_m, need)
                    paid_m -= d1
                    d2 = min(grant_m, need - d1)
                    grant_m -= d2
                    actual_delta = -(d1 + d2)
                else:
                    d1 = min(grant_m, need)
                    grant_m -= d1
                    d2 = min(paid_m, need - d1)
                    paid_m -= d2
                    actual_delta = -(d1 + d2)

            new_rech_fen = max(0, rech_fen + int(recharged_fen_delta))
            new_bal = paid_m + grant_m
            c1 = self._exec(
                conn,
                "UPDATE credit_wallets SET paid_micro=?, grant_micro=?, total_recharged_fen=?, updated_at=? WHERE id=?",
                (paid_m, grant_m, new_rech_fen, now, wid),
            )
            if self.dialect == "mysql":
                c1.close()

            lid = f"LDG-{uuid.uuid4().hex[:12]}"
            c2 = self._exec(
                conn,
                "INSERT INTO credit_ledger(id, wallet_id, tenant_id, user_id, tx_type, delta_micro, "
                "balance_after_micro, ref_type, ref_id, model_id, prompt_tokens, completion_tokens, "
                "multiplier_info, title, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    lid,
                    wid,
                    row.get("tenant_id") or tenant_id,
                    user_id,
                    tx_type,
                    actual_delta,
                    new_bal,
                    ref_type,
                    ref_id,
                    "",
                    0,
                    0,
                    "",
                    title[:180],
                    now,
                ),
            )
            if self.dialect == "mysql":
                c2.close()
            updated = self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,))
        return {
            "ledger_id": lid,
            "delta_micro": actual_delta,
            "delta_credits": micro_to_credits(actual_delta),
            "wallet": self._decode_wallet(updated),
        }

    def list_wallets(self, *, tenant_id: str | None = None, limit: int = 200) -> list[dict[str, Any]]:
        sc = _v9_scope(tenant_id)
        sql = "SELECT * FROM credit_wallets WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        sql += " ORDER BY updated_at DESC LIMIT ?"
        args.append(max(1, min(500, int(limit))))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [self._decode_wallet(r) for r in rows]

    # ---------------- Credit Ledger ----------------
    @staticmethod
    def _decode_ledger(row: dict[str, Any] | None) -> dict[str, Any]:
        d = dict(row or {})
        dm = int(d.get("delta_micro") or 0)
        bm = int(d.get("balance_after_micro") or 0)
        d["delta_micro"] = dm
        d["delta_credits"] = micro_to_credits(dm)
        d["balance_after_micro"] = bm
        d["balance_after"] = micro_to_credits(bm)
        d["prompt_tokens"] = int(d.get("prompt_tokens") or 0)
        d["completion_tokens"] = int(d.get("completion_tokens") or 0)
        return d

    def list_credit_ledger(
        self,
        *,
        tenant_id: str | None = None,
        user_id: str | None = None,
        tx_type: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        sc = _v9_scope(tenant_id)
        sql = "SELECT * FROM credit_ledger WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if user_id and user_id.strip():
            sql += " AND user_id=?"
            args.append(user_id.strip())
        if tx_type and tx_type.strip():
            sql += " AND tx_type=?"
            args.append(tx_type.strip())
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(500, int(limit))))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [self._decode_ledger(r) for r in rows]

    # ---------------- Recharge Packages ----------------
    @staticmethod
    def _decode_package(row: dict[str, Any] | None) -> dict[str, Any] | None:
        if not row:
            return None
        d = dict(row)
        pf = max(1, int(d.get("price_fen") or 100))
        cm = max(0, int(d.get("credits_micro") or 0))
        bm = max(0, int(d.get("bonus_micro") or 0))
        d["price_fen"] = pf
        d["price_cny"] = round(pf / 100.0, 2)
        d["credits_micro"] = cm
        d["bonus_micro"] = bm
        d["credits"] = micro_to_credits(cm)
        d["bonus_credits"] = micro_to_credits(bm)
        d["total_credits"] = micro_to_credits(cm + bm)
        d["limit_per_user"] = max(0, int(d.get("limit_per_user") or 0))
        d["sort_order"] = int(d.get("sort_order") or 0)
        d["enabled"] = bool(d.get("enabled"))
        return d

    def list_recharge_packages(self, *, enabled_only: bool = False) -> list[dict[str, Any]]:
        sql = "SELECT * FROM recharge_packages"
        if enabled_only:
            sql += " WHERE enabled=1"
        sql += " ORDER BY sort_order ASC, price_fen ASC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql)
        return [p for p in (self._decode_package(r) for r in rows) if p]

    def get_recharge_package(self, pid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM recharge_packages WHERE id=?", (pid.strip(),))
        return self._decode_package(row)

    def upsert_recharge_package(self, payload: dict[str, Any]) -> dict[str, Any]:
        pid = str(payload.get("id") or f"PKG-{uuid.uuid4().hex[:8]}").strip()
        existing = self.get_recharge_package(pid)
        now = _v9_utcnow()

        price_fen = int(payload["price_fen"]) if "price_fen" in payload and payload["price_fen"] is not None else (
            int(round(float(payload.get("price_cny") or 0) * 100))
            if "price_cny" in payload and payload["price_cny"] is not None
            else (existing["price_fen"] if existing else 990)
        )
        credits_micro = int(payload["credits_micro"]) if "credits_micro" in payload and payload["credits_micro"] is not None else (
            credits_to_micro(payload.get("credits"))
            if "credits" in payload and payload["credits"] is not None
            else (existing["credits_micro"] if existing else 10_000 * MICRO_PER_CREDIT)
        )
        bonus_micro = int(payload["bonus_micro"]) if "bonus_micro" in payload and payload["bonus_micro"] is not None else (
            credits_to_micro(payload.get("bonus_credits"))
            if "bonus_credits" in payload and payload["bonus_credits"] is not None
            else (existing["bonus_micro"] if existing else 0)
        )
        title = str(payload.get("title") if payload.get("title") is not None else (existing["title"] if existing else "积分套餐")).strip()
        subtitle = str(payload.get("subtitle") if payload.get("subtitle") is not None else (existing["subtitle"] if existing else "")).strip()
        badge = str(payload.get("badge") if payload.get("badge") is not None else (existing["badge"] if existing else "")).strip()
        limit_pu = int(payload["limit_per_user"]) if "limit_per_user" in payload and payload["limit_per_user"] is not None else (existing["limit_per_user"] if existing else 0)
        sort_order = int(payload["sort_order"]) if "sort_order" in payload and payload["sort_order"] is not None else (existing["sort_order"] if existing else 50)
        enabled = bool(payload["enabled"]) if "enabled" in payload and payload["enabled"] is not None else (existing["enabled"] if existing else True)

        with self._lock, self._conn() as conn:
            if existing:
                cur = self._exec(
                    conn,
                    "UPDATE recharge_packages SET title=?, subtitle=?, price_fen=?, credits_micro=?, bonus_micro=?, "
                    "badge=?, limit_per_user=?, sort_order=?, enabled=?, updated_at=? WHERE id=?",
                    (title, subtitle, max(1, price_fen), max(0, credits_micro), max(0, bonus_micro), badge, max(0, limit_pu), sort_order, 1 if enabled else 0, now, pid),
                )
            else:
                cur = self._exec(
                    conn,
                    "INSERT INTO recharge_packages(id, title, subtitle, price_fen, credits_micro, bonus_micro, "
                    "badge, limit_per_user, sort_order, enabled, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (pid, title, subtitle, max(1, price_fen), max(0, credits_micro), max(0, bonus_micro), badge, max(0, limit_pu), sort_order, 1 if enabled else 0, now, now),
                )
            if self.dialect == "mysql":
                cur.close()
        return self.get_recharge_package(pid)  # type: ignore[return-value]

    def delete_recharge_package(self, pid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM recharge_packages WHERE id=?", (pid.strip(),))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Payment Orders ----------------
    @staticmethod
    def _decode_order(row: dict[str, Any] | None) -> dict[str, Any] | None:
        if not row:
            return None
        d = dict(row)
        af = max(0, int(d.get("amount_fen") or 0))
        cm = max(0, int(d.get("credits_micro") or 0))
        bm = max(0, int(d.get("bonus_micro") or 0))
        d["amount_fen"] = af
        d["amount_cny"] = round(af / 100.0, 2)
        d["credits_micro"] = cm
        d["bonus_micro"] = bm
        d["credits"] = micro_to_credits(cm)
        d["bonus_credits"] = micro_to_credits(bm)
        d["total_credits"] = micro_to_credits(cm + bm)
        try:
            d["raw_notify"] = json.loads(d.pop("raw_notify_json", None) or "{}")
        except Exception:
            d["raw_notify"] = {}
        return d

    def count_user_paid_package_orders(self, user_id: str, package_id: str) -> int:
        with self._conn() as conn:
            row = self._fetchone(
                conn,
                "SELECT COUNT(*) AS cnt FROM payment_orders WHERE user_id=? AND package_id=? AND status='paid'",
                (user_id, package_id),
            )
        return int((row or {}).get("cnt") or 0)

    def create_payment_order(
        self,
        *,
        tenant_id: str,
        user_id: str,
        username: str,
        package_id: str = "",
        title: str,
        amount_fen: int,
        credits_micro: int,
        bonus_micro: int = 0,
        channel: str = "sandbox",
        pay_method: str = "qr",
        pay_url: str = "",
        qr_code: str = "",
        expires_minutes: int = 30,
    ) -> dict[str, Any]:
        ts = datetime.now(UTC).strftime("%Y%m%d%H%M%S")
        order_no = f"ORD{ts}{secrets.token_hex(4).upper()}"
        now = _v9_utcnow()
        expires_at = (datetime.now(UTC) + timedelta(minutes=max(5, int(expires_minutes)))).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO payment_orders(order_no, tenant_id, user_id, username, package_id, title, amount_fen, "
                "credits_micro, bonus_micro, channel, pay_method, status, trade_no, pay_url, qr_code, raw_notify_json, "
                "paid_at, expires_at, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    order_no,
                    tenant_id or DEFAULT_TENANT_ID,
                    user_id,
                    username,
                    package_id,
                    title[:160],
                    max(1, int(amount_fen)),
                    max(0, int(credits_micro)),
                    max(0, int(bonus_micro)),
                    channel,
                    pay_method,
                    "pending",
                    "",
                    pay_url,
                    qr_code,
                    "{}",
                    "",
                    expires_at,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_payment_order(order_no)  # type: ignore[return-value]

    def get_payment_order(self, order_no: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM payment_orders WHERE order_no=?", (order_no.strip(),))
        return self._decode_order(row)

    def update_payment_order_fields(self, order_no: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = ("pay_url", "qr_code", "status", "trade_no", "raw_notify_json")
        cols = {k: patch[k] for k in allowed if k in patch and patch[k] is not None}
        if not cols:
            return self.get_payment_order(order_no)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                f"UPDATE payment_orders SET {sets}, updated_at=? WHERE order_no=?",
                (*cols.values(), _v9_utcnow(), order_no.strip()),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_payment_order(order_no)

    def list_payment_orders(
        self,
        *,
        tenant_id: str | None = None,
        user_id: str | None = None,
        status: str | None = None,
        channel: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        sc = _v9_scope(tenant_id)
        sql = "SELECT * FROM payment_orders WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if user_id and user_id.strip():
            sql += " AND user_id=?"
            args.append(user_id.strip())
        if status and status.strip():
            sql += " AND status=?"
            args.append(status.strip())
        if channel and channel.strip():
            sql += " AND channel=?"
            args.append(channel.strip())
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(500, int(limit))))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [o for o in (self._decode_order(r) for r in rows) if o]

    def fulfill_payment_order_atomic(
        self,
        order_no: str,
        *,
        trade_no: str = "",
        raw_notify: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """幂等履行充值订单：仅状态从 pending/pending_review 原子翻转为 paid 时入账积分。"""
        ono = order_no.strip()
        order = self.get_payment_order(ono)
        if not order:
            return {"ok": False, "already_paid": False, "order": None, "wallet": None}
        if order["status"] == "paid":
            w = self.get_wallet_view(order["user_id"], order["tenant_id"])
            return {"ok": True, "already_paid": True, "order": order, "wallet": w}

        # 确保钱包存在
        self.ensure_user_wallet(order["user_id"], order["tenant_id"])
        now = _v9_utcnow()
        notify_json = json.dumps(raw_notify or {}, ensure_ascii=False)
        tno = (trade_no or f"TRD-{uuid.uuid4().hex[:12].upper()}").strip()

        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE payment_orders SET status='paid', trade_no=?, raw_notify_json=?, paid_at=?, updated_at=? "
                "WHERE order_no=? AND status IN ('pending','pending_review')",
                (tno, notify_json, now, now, ono),
            )
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
            if affected != 1:
                latest = self._decode_order(self._fetchone(conn, "SELECT * FROM payment_orders WHERE order_no=?", (ono,)))
                w = self.get_wallet_view(order["user_id"], order["tenant_id"])
                return {"ok": bool(latest and latest["status"] == "paid"), "already_paid": True, "order": latest, "wallet": w}

            wid = self._wallet_id("user", order["user_id"])
            wrow = self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,))
            paid_m = max(0, int((wrow or {}).get("paid_micro") or 0))
            grant_m = max(0, int((wrow or {}).get("grant_micro") or 0))
            rech_fen = max(0, int((wrow or {}).get("total_recharged_fen") or 0))

            add_paid = int(order["credits_micro"])
            add_bonus = int(order["bonus_micro"])
            new_paid = paid_m + add_paid
            new_grant = grant_m + add_bonus
            new_bal = new_paid + new_grant

            c2 = self._exec(
                conn,
                "UPDATE credit_wallets SET paid_micro=?, grant_micro=?, total_recharged_fen=?, updated_at=? WHERE id=?",
                (new_paid, new_grant, rech_fen + int(order["amount_fen"]), now, wid),
            )
            if self.dialect == "mysql":
                c2.close()

            lid = f"LDG-{uuid.uuid4().hex[:12]}"
            bonus_txt = f"（含加赠 {micro_to_credits(add_bonus)} 积分）" if add_bonus > 0 else ""
            c3 = self._exec(
                conn,
                "INSERT INTO credit_ledger(id, wallet_id, tenant_id, user_id, tx_type, delta_micro, "
                "balance_after_micro, ref_type, ref_id, model_id, prompt_tokens, completion_tokens, "
                "multiplier_info, title, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    lid,
                    wid,
                    order["tenant_id"],
                    order["user_id"],
                    "recharge",
                    add_paid + add_bonus,
                    new_bal,
                    "order",
                    ono,
                    "",
                    0,
                    0,
                    f"channel={order['channel']} ¥{order['amount_cny']}",
                    f"在线充值「{order['title']}」{bonus_txt}",
                    now,
                ),
            )
            if self.dialect == "mysql":
                c3.close()
            updated_order = self._decode_order(self._fetchone(conn, "SELECT * FROM payment_orders WHERE order_no=?", (ono,)))
            updated_wallet = self._decode_wallet(self._fetchone(conn, "SELECT * FROM credit_wallets WHERE id=?", (wid,)))
        return {"ok": True, "already_paid": False, "order": updated_order, "wallet": updated_wallet}

    def refund_payment_order_atomic(self, order_no: str, *, operator: str = "owner", note: str = "") -> dict[str, Any]:
        ono = order_no.strip()
        order = self.get_payment_order(ono)
        if not order or order["status"] != "paid":
            return {"ok": False, "order": order, "wallet": None}
        now = _v9_utcnow()
        clawback = int(order["credits_micro"]) + int(order["bonus_micro"])
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE payment_orders SET status='refunded', updated_at=? WHERE order_no=? AND status='paid'",
                (now, ono),
            )
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
            if affected != 1:
                return {"ok": False, "order": self.get_payment_order(ono), "wallet": None}
        adj = self.adjust_wallet_atomic(
            user_id=order["user_id"],
            tenant_id=order["tenant_id"],
            delta_micro=-clawback,
            bucket="paid",
            tx_type="refund_deduct",
            ref_type="order",
            ref_id=ono,
            title=f"订单退款扣回积分（{note or operator}）",
            recharged_fen_delta=-int(order["amount_fen"]),
        )
        return {"ok": True, "order": self.get_payment_order(ono), "wallet": adj["wallet"]}

    # ---------------- Redemption Codes (卡密) ----------------
    @staticmethod
    def _decode_redeem(row: dict[str, Any] | None) -> dict[str, Any] | None:
        if not row:
            return None
        d = dict(row)
        cm = max(0, int(d.get("credits_micro") or 0))
        d["credits_micro"] = cm
        d["credits"] = micro_to_credits(cm)
        d["max_uses"] = max(1, int(d.get("max_uses") or 1))
        d["used_count"] = max(0, int(d.get("used_count") or 0))
        try:
            ub = json.loads(d.pop("used_by_json", None) or "[]")
            d["used_by"] = ub if isinstance(ub, list) else []
        except Exception:
            d["used_by"] = []
        return d

    def create_redemption_codes_batch(
        self,
        *,
        credits_micro: int,
        count: int = 10,
        max_uses: int = 1,
        expires_at: str = "",
        note: str = "",
        created_by: str = "owner",
    ) -> dict[str, Any]:
        qty = max(1, min(200, int(count)))
        cm = max(MICRO_PER_CREDIT, int(credits_micro))
        mu = max(1, min(10000, int(max_uses)))
        batch_no = f"B{datetime.now(UTC).strftime('%Y%m%d%H%M')}-{secrets.token_hex(2).upper()}"
        now = _v9_utcnow()
        created: list[dict[str, Any]] = []
        with self._lock, self._conn() as conn:
            for _ in range(qty):
                cid = f"RDM-{uuid.uuid4().hex[:10]}"
                raw = secrets.token_hex(6).upper()
                code = f"ARGI-{raw[0:4]}-{raw[4:8]}-{raw[8:12]}"
                cur = self._exec(
                    conn,
                    "INSERT INTO redemption_codes(id, batch_no, code, credits_micro, max_uses, used_count, "
                    "used_by_json, status, expires_at, note, created_by, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (cid, batch_no, code, cm, mu, 0, "[]", "active", expires_at.strip(), note.strip()[:160], created_by, now),
                )
                if self.dialect == "mysql":
                    cur.close()
                created.append(
                    {
                        "id": cid,
                        "batch_no": batch_no,
                        "code": code,
                        "credits_micro": cm,
                        "credits": micro_to_credits(cm),
                        "max_uses": mu,
                        "used_count": 0,
                        "used_by": [],
                        "status": "active",
                        "expires_at": expires_at.strip(),
                        "note": note.strip()[:160],
                        "created_by": created_by,
                        "created_at": now,
                    }
                )
        return {"batch_no": batch_no, "items": created, "total": len(created)}

    def list_redemption_codes(
        self,
        *,
        batch_no: str | None = None,
        status: str | None = None,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        sql = "SELECT * FROM redemption_codes WHERE 1=1"
        args: list[Any] = []
        if batch_no and batch_no.strip():
            sql += " AND batch_no=?"
            args.append(batch_no.strip())
        if status and status.strip():
            sql += " AND status=?"
            args.append(status.strip())
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(500, int(limit))))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [c for c in (self._decode_redeem(r) for r in rows) if c]

    def revoke_redemption_code(self, cid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "UPDATE redemption_codes SET status='revoked' WHERE id=?", (cid.strip(),))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    def redeem_code_atomic(self, *, code: str, user_id: str, tenant_id: str) -> dict[str, Any]:
        norm = (code or "").strip().upper()
        if not norm:
            return {"ok": False, "error": "请输入有效的兑换码"}
        now = _v9_utcnow()
        with self._lock, self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM redemption_codes WHERE code=?", (norm,))
            rec = self._decode_redeem(row)
            if not rec:
                return {"ok": False, "error": "兑换码不存在，请核对后重试"}
            if rec["status"] != "active":
                return {"ok": False, "error": "该兑换码已停用或已核销完毕"}
            if rec.get("expires_at") and str(rec["expires_at"]) < now:
                return {"ok": False, "error": "该兑换码已过期"}
            if rec["used_count"] >= rec["max_uses"]:
                return {"ok": False, "error": "该兑换码已达到使用次数上限"}
            if user_id in rec["used_by"]:
                return {"ok": False, "error": "您已核销过该兑换码，不能重复兑换"}

            new_used = rec["used_count"] + 1
            new_used_by = [*rec["used_by"], user_id]
            new_status = "exhausted" if new_used >= rec["max_uses"] else "active"
            cur = self._exec(
                conn,
                "UPDATE redemption_codes SET used_count=?, used_by_json=?, status=? WHERE id=? AND used_count=?",
                (new_used, json.dumps(new_used_by, ensure_ascii=False), new_status, rec["id"], rec["used_count"]),
            )
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
            if affected != 1:
                return {"ok": False, "error": "兑换并发冲突，请稍后重试"}

        adj = self.adjust_wallet_atomic(
            user_id=user_id,
            tenant_id=tenant_id,
            delta_micro=rec["credits_micro"],
            bucket="grant",
            tx_type="redeem_code",
            ref_type="redemption_code",
            ref_id=rec["id"],
            title=f"卡密兑换到账（{norm}）",
        )
        return {
            "ok": True,
            "code": norm,
            "credits": rec["credits"],
            "wallet": adj["wallet"],
        }

    # ---------------- Billing Overview Analytics ----------------
    def billing_overview_stats(self, *, tenant_id: str | None = None, days: int = 14) -> dict[str, Any]:
        sc = _v9_scope(tenant_id)
        span = max(1, min(90, int(days)))
        today_dt = datetime.now(UTC).date()
        today_str = today_dt.isoformat()
        start_dt = today_dt - timedelta(days=span - 1)
        since_iso = f"{start_dt.isoformat()}T00:00:00Z"

        cfg = {**DEFAULT_BILLING_CONFIG, **(self.get_settings("billing_config") or {})}
        cpc = max(1, int(cfg.get("credits_per_cny") or 1000))

        with self._conn() as conn:
            # Paid orders
            o_sql = "SELECT * FROM payment_orders WHERE status='paid'"
            o_args: list[Any] = []
            if sc:
                o_sql += " AND tenant_id=?"
                o_args.append(sc)
            paid_orders = self._fetchall(conn, o_sql, o_args)

            # Wallets summary
            w_sql = "SELECT * FROM credit_wallets WHERE 1=1"
            w_args: list[Any] = []
            if sc:
                w_sql += " AND tenant_id=?"
                w_args.append(sc)
            wallets = self._fetchall(conn, w_sql, w_args)

            # Usage rows in window
            u_sql = "SELECT * FROM token_usage WHERE created_at >= ?"
            u_args: list[Any] = [since_iso]
            if sc:
                u_sql += " AND tenant_id=?"
                u_args.append(sc)
            usage_rows = self._fetchall(conn, u_sql, u_args)

        total_rev_fen = 0
        today_rev_fen = 0
        period_rev_fen = 0
        paying_users: set[str] = set()
        daily: dict[str, dict[str, Any]] = {}
        for i in range(span):
            dstr = (start_dt + timedelta(days=i)).isoformat()
            daily[dstr] = {
                "date": dstr,
                "revenue_cny": 0.0,
                "orders": 0,
                "credits_consumed": 0.0,
                "upstream_cost_cny": 0.0,
            }

        for o in paid_orders:
            fen = int(o.get("amount_fen") or 0)
            total_rev_fen += fen
            if o.get("user_id"):
                paying_users.add(str(o["user_id"]))
            pday = str(o.get("paid_at") or o.get("created_at") or "")[:10]
            if pday == today_str:
                today_rev_fen += fen
            if pday in daily:
                period_rev_fen += fen
                daily[pday]["revenue_cny"] = round(daily[pday]["revenue_cny"] + fen / 100.0, 2)
                daily[pday]["orders"] += 1

        total_paid_pool_m = sum(max(0, int(w.get("paid_micro") or 0)) for w in wallets)
        total_grant_pool_m = sum(max(0, int(w.get("grant_micro") or 0)) for w in wallets)
        total_consumed_all_m = sum(max(0, int(w.get("total_consumed_micro") or 0)) for w in wallets)

        period_consumed_m = 0
        period_upstream_cost = 0.0
        for u in usage_rows:
            cm = max(0, int(u.get("credits_charged_micro") or 0))
            ucost = float(u.get("cost_cny") or 0.0)
            period_consumed_m += cm
            period_upstream_cost += ucost
            uday = str(u.get("created_at") or "")[:10]
            if uday in daily:
                daily[uday]["credits_consumed"] = round(daily[uday]["credits_consumed"] + micro_to_credits(cm), 2)
                daily[uday]["upstream_cost_cny"] = round(daily[uday]["upstream_cost_cny"] + ucost, 4)

        period_consumed_credits = micro_to_credits(period_consumed_m)
        period_credit_value_cny = round(period_consumed_credits / float(cpc), 4)
        period_gross_profit_cny = round(period_credit_value_cny - period_upstream_cost, 4)

        return {
            "days": span,
            "summary": {
                "total_revenue_cny": round(total_rev_fen / 100.0, 2),
                "today_revenue_cny": round(today_rev_fen / 100.0, 2),
                "period_revenue_cny": round(period_rev_fen / 100.0, 2),
                "paid_orders_count": len(paid_orders),
                "paying_users_count": len(paying_users),
                "wallets_count": len(wallets),
                "circulating_paid_credits": micro_to_credits(total_paid_pool_m),
                "circulating_grant_credits": micro_to_credits(total_grant_pool_m),
                "total_consumed_credits": micro_to_credits(total_consumed_all_m),
                "period_consumed_credits": period_consumed_credits,
                "period_credit_value_cny": period_credit_value_cny,
                "period_upstream_cost_cny": round(period_upstream_cost, 4),
                "period_gross_profit_cny": period_gross_profit_cny,
            },
            "daily": list(daily.values()),
        }
