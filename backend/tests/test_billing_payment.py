"""ArgiAI 积分计费、模型倍率、卡密兑换与可开关模拟支付端到端测试。"""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.billing import settle_simple_chat_call
from app.core.container import Container
from app.core.security import hash_password
from app.main import create_app


def _login(client: TestClient, account: str, password: str) -> dict[str, str]:
    r = client.post("/api/auth/login", json={"account": account, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_billing_v9_full_loop(tmp_path):
    app = create_app(tmp_path)
    ctn: Container = app.state.container
    assert int(ctn.store.db_info()["schema_version"]) >= 9

    # 创建一个普通成员账号用于测试严格积分扣费与 402 拦截
    member = ctn.store.create_user(
        username="pay_tester",
        password_hash=hash_password("TestPass@2026"),
        tenant_id="default",
        role_id="member",
        display_name="积分测试员",
    )

    with TestClient(app) as client:
        owner_h = _login(client, "owner", "demo-pass-not-used" if False else ctn.auth.password)
        member_h = _login(client, "pay_tester", "TestPass@2026")

        # 1. 新用户自动获得 2,000 积分初始化体验金 + 模拟支付默认开启
        w = client.get("/api/billing/wallet", headers=member_h)
        assert w.status_code == 200, w.text
        wdata = w.json()
        assert wdata["wallet"]["balance"] == 2000.0
        assert wdata["wallet"]["grant_credits"] == 2000.0
        assert wdata["sandbox_enabled"] is True
        assert any(c["id"] == "sandbox" for c in wdata["channels"])

        # 2. 模型倍率配置与精确计费（输入 1.0x / 输出 4.0x；再测按次固定与限免）
        models_res = client.get("/api/admin/models", headers=owner_h).json()["items"]
        assert len(models_res) >= 1
        first_model = models_res[0]

        # 设置输入 2.0x / 输出 6.0x（基准 2 积分/1K tokens -> 输入 1000 tok = 4 积分，输出 500 tok = 6 积分 -> 合计 10 积分）
        upd = client.patch(
            f"/api/admin/billing/models/{first_model['id']}",
            headers=owner_h,
            json={"billing_mode": "token", "input_multiplier": 2.0, "output_multiplier": 6.0},
        )
        assert upd.status_code == 200, upd.text
        assert upd.json()["item"]["input_multiplier"] == 2.0
        assert upd.json()["item"]["output_multiplier"] == 6.0

        billed = settle_simple_chat_call(
            ctn,
            tenant_id="default",
            user_id=member["id"],
            username=member["username"],
            model_key=first_model["id"],
            model=first_model["model_id"],
            raw_usage={"prompt_tokens": 1000, "completion_tokens": 500, "total_tokens": 1500},
            source_scene="workbench_chat",
        )
        assert billed["credits_charged"] == 10.0
        assert billed["balance_after"] == 1990.0

        # 按次固定计费测试（25 积分/次）
        client.patch(
            f"/api/admin/billing/models/{first_model['id']}",
            headers=owner_h,
            json={"billing_mode": "per_call", "fixed_credits": 25.0},
        )
        billed2 = settle_simple_chat_call(
            ctn,
            tenant_id="default",
            user_id=member["id"],
            username=member["username"],
            model_key=first_model["id"],
            model=first_model["model_id"],
            raw_usage={"prompt_tokens": 100, "completion_tokens": 50},
            source_scene="argi_im",
        )
        assert billed2["credits_charged"] == 25.0
        assert billed2["balance_after"] == 1965.0

        # 限免模式测试（0 扣费）
        client.patch(
            f"/api/admin/billing/models/{first_model['id']}",
            headers=owner_h,
            json={"billing_mode": "free"},
        )
        billed3 = settle_simple_chat_call(
            ctn,
            tenant_id="default",
            user_id=member["id"],
            username=member["username"],
            model_key=first_model["id"],
            model=first_model["model_id"],
            raw_usage={"prompt_tokens": 5000, "completion_tokens": 2000},
            source_scene="workbench_chat",
        )
        assert billed3["credits_charged"] == 0.0
        assert billed3["balance_after"] == 1965.0

        # 恢复为按 Token 计费，并通过一键按毛利配平倍率
        ap = client.post("/api/admin/billing/models/auto-price", headers=owner_h, json={"profit_margin": 1.5})
        assert ap.status_code == 200 and ap.json()["updated"] >= 1

        # 3. 余额清零后严格触发 HTTP 402 INSUFFICIENT_CREDITS（会话与 IM @bot 拦截，但真人纯消息不受影响）
        adj = client.post(
            "/api/admin/billing/wallets/adjust",
            headers=owner_h,
            json={"user_id": member["id"], "delta_credits": -1965.0, "bucket": "grant", "note": "测试余额归零"},
        )
        assert adj.status_code == 200, adj.text
        assert adj.json()["wallet"]["balance"] == 0.0

        # 工作台发消息被 402 拦截
        sess = client.post("/api/sessions", headers=member_h, json={"title": "积分拦截测试"}).json()
        blocked = client.post(f"/api/sessions/{sess['id']}/messages", headers=member_h, json={"prompt": "你好"})
        assert blocked.status_code == 402, blocked.text
        assert blocked.json()["code"] == "INSUFFICIENT_CREDITS"

        # IM 群聊纯真人消息不 @ 数字员工 -> 放行不扣费；@argi -> 402 拦截
        chs = client.get("/api/im/channels", headers=member_h).json()["items"]
        gid = chs[0]["id"]
        human_ok = client.post(f"/api/im/channels/{gid}/messages", headers=member_h, json={"content": "同事你好，今天开会吗", "invoke_bots": True})
        assert human_ok.status_code == 200, human_ok.text
        bot_blocked = client.post(f"/api/im/channels/{gid}/messages", headers=member_h, json={"content": "@argi 帮我写周报", "invoke_bots": True})
        assert bot_blocked.status_code == 402, bot_blocked.text
        assert bot_blocked.json()["code"] == "INSUFFICIENT_CREDITS"

        # 4. 模拟支付开关可调测试：后台关闭 sandbox_enabled -> 下单被拒 422
        off_res = client.put(
            "/api/admin/billing/config",
            headers=owner_h,
            json={"payment_channels": {"sandbox_enabled": False}},
        )
        assert off_res.status_code == 200
        assert off_res.json()["payment_channels"]["sandbox_enabled"] is False
        assert client.get("/api/billing/wallet", headers=member_h).json()["sandbox_enabled"] is False

        pkgs = client.get("/api/billing/packages", headers=member_h).json()["packages"]
        assert len(pkgs) >= 4
        pkg_std = next(p for p in pkgs if p["id"] == "PKG-standard")

        deny_order = client.post(
            "/api/billing/orders",
            headers=member_h,
            json={"package_id": pkg_std["id"], "channel": "sandbox"},
        )
        assert deny_order.status_code == 422
        assert deny_order.json()["code"] == "PAYMENT_CHANNEL_DISABLED"

        # 重新开启模拟支付开关 -> 下单 + 一键模拟支付 + 验证幂等防重入账
        on_res = client.put(
            "/api/admin/billing/config",
            headers=owner_h,
            json={"payment_channels": {"sandbox_enabled": True}},
        )
        assert on_res.status_code == 200
        assert on_res.json()["payment_channels"]["sandbox_enabled"] is True

        ord_res = client.post(
            "/api/billing/orders",
            headers=member_h,
            json={"package_id": pkg_std["id"], "channel": "sandbox"},
        )
        assert ord_res.status_code == 200, ord_res.text
        order_no = ord_res.json()["order"]["order_no"]
        assert ord_res.json()["pay_info"]["mode"] == "sandbox"

        pay1 = client.post(f"/api/billing/orders/{order_no}/sandbox-pay", headers=member_h)
        assert pay1.status_code == 200, pay1.text
        assert pay1.json()["already_paid"] is False
        # 标准进阶包：49,000 本金 + 3,000 加赠 = 52,000 积分
        assert pay1.json()["wallet"]["balance"] == 52000.0
        assert pay1.json()["wallet"]["paid_credits"] == 49000.0
        assert pay1.json()["wallet"]["grant_credits"] == 3000.0

        # 重复调用 sandbox-pay -> 幂等，绝不双倍加分！
        pay2 = client.post(f"/api/billing/orders/{order_no}/sandbox-pay", headers=member_h)
        assert pay2.status_code == 200
        assert pay2.json()["already_paid"] is True
        assert pay2.json()["wallet"]["balance"] == 52000.0

        # 5. 退款扣回积分测试
        ref = client.post(
            f"/api/admin/billing/orders/{order_no}/refund",
            headers=owner_h,
            json={"note": "测试订单退款"},
        )
        assert ref.status_code == 200, ref.text
        assert ref.json()["order"]["status"] == "refunded"
        assert ref.json()["wallet"]["balance"] == 0.0

        # 6. 卡密批量生成、核销、防重复核销与作废
        batch = client.post(
            "/api/admin/billing/redemption-codes",
            headers=owner_h,
            json={"credits": 1500.0, "count": 2, "max_uses": 1, "note": "首测卡密"},
        )
        assert batch.status_code == 200, batch.text
        codes = batch.json()["items"]
        assert len(codes) == 2
        assert "ARGI-" in batch.json()["csv"]

        rdm1 = client.post("/api/billing/redeem", headers=member_h, json={"code": codes[0]["code"]})
        assert rdm1.status_code == 200, rdm1.text
        assert rdm1.json()["wallet"]["balance"] == 1500.0

        # 同一卡密不可重复核销
        rdm_dup = client.post("/api/billing/redeem", headers=member_h, json={"code": codes[0]["code"]})
        assert rdm_dup.status_code == 422

        # 作废第二张卡密后无法核销
        rev = client.post(f"/api/admin/billing/redemption-codes/{codes[1]['id']}/revoke", headers=owner_h)
        assert rev.status_code == 200
        rdm_rev = client.post("/api/billing/redeem", headers=member_h, json={"code": codes[1]["code"]})
        assert rdm_rev.status_code == 422

        # 7. 总览大盘、账本流水与全局计费开关关闭放行
        ov = client.get("/api/admin/billing/overview", headers=owner_h)
        assert ov.status_code == 200
        assert "summary" in ov.json() and "daily" in ov.json()

        ldg = client.get("/api/billing/ledger", headers=member_h)
        assert ldg.status_code == 200 and len(ldg.json()["items"]) >= 4

        # 清零余额并关闭全局计费总开关 -> 0 余额也可畅通发起会话
        client.post(
            "/api/admin/billing/wallets/adjust",
            headers=owner_h,
            json={"user_id": member["id"], "delta_credits": -1500.0, "bucket": "grant", "note": "归零测试总闸"},
        )
        client.put("/api/admin/billing/config", headers=owner_h, json={"billing_config": {"billing_enabled": False}})
        unblocked = client.post(
            f"/api/im/channels/{gid}/messages",
            headers=member_h,
            json={"content": "@argi 总闸关闭测试", "invoke_bots": True},
        )
        assert unblocked.status_code == 200, unblocked.text
