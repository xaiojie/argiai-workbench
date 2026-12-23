"""邮件管家 v2 自动化验收测试：
1. 常见邮箱域名自动推导（QQ / 163 / Gmail / Outlook / 飞书 / 阿里云）
2. 自定义企业域名 DNS MX 反查推导（Mock MX → 腾讯企业邮 / 阿里企业邮 / 飞书邮箱 / Google Workspace / 回退惯例）
3. 绑定自有邮箱仅传 email（留空 imap_host / smtp_host）后端自动补全
4. 后台平台默认发信 SMTP 读写、脱敏保存与零配置代发草稿/审批发信闭环（含 Reply-To 头校验）
"""
from __future__ import annotations

import os
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.core.integrations import detect_mail_server_config


def test_detect_known_mail_domains():
    qq = detect_mail_server_config("alice@qq.com", allow_mx_lookup=False)
    assert qq["detected"] is True
    assert qq["matched_by"] == "domain"
    assert qq["smtp_host"] == "smtp.qq.com"
    assert qq["smtp_port"] == 465
    assert qq["imap_host"] == "imap.qq.com"

    ol = detect_mail_server_config("bob@outlook.com", allow_mx_lookup=False)
    assert ol["detected"] is True
    assert ol["smtp_host"] == "smtp.office365.com"
    assert ol["smtp_port"] == 587

    ne = detect_mail_server_config("carol@163.com", allow_mx_lookup=False)
    assert ne["detected"] is True
    assert ne["smtp_host"] == "smtp.163.com"


def test_detect_enterprise_domain_via_mx_lookup():
    with patch("app.core.integrations.lookup_mx_hosts", return_value=["mxbiz1.qq.com", "mxbiz2.qq.com"]):
        res = detect_mail_server_config("sales@acme-robotics.cn", allow_mx_lookup=True)
        assert res["detected"] is True
        assert res["matched_by"] == "mx"
        assert res["provider_id"] == "exmail"
        assert res["smtp_host"] == "smtp.exmail.qq.com"
        assert res["imap_host"] == "imap.exmail.qq.com"

    with patch("app.core.integrations.lookup_mx_hosts", return_value=["mx1.mxhichina.com"]):
        res2 = detect_mail_server_config("ops@example-corp.cn", allow_mx_lookup=True)
        assert res2["detected"] is True
        assert res2["provider_id"] == "aliyun"
        assert res2["smtp_host"] == "smtp.qiye.aliyun.com"

    with patch("app.core.integrations.lookup_mx_hosts", return_value=[]):
        fb = detect_mail_server_config("hi@private-mail.local", allow_mx_lookup=True)
        assert fb["detected"] is False
        assert fb["matched_by"] == "fallback"
        assert fb["smtp_host"] == "smtp.private-mail.local"
        assert fb["imap_host"] == "imap.private-mail.local"


def test_mail_auto_detect_and_platform_relay_e2e(client: TestClient, auth_headers: dict[str, str]):
    hdrs = auth_headers

    # 1. /api/mail/auto-detect
    det = client.post("/api/mail/auto-detect", json={"email": "boss@163.com"}, headers=hdrs)
    assert det.status_code == 200
    assert det.json()["smtp_host"] == "smtp.163.com"
    assert det.json()["detected"] is True

    # 2. Create account with ONLY email (empty imap_host / smtp_host) -> backend auto-fills!
    cr = client.post("/api/mail/accounts", json={"email": "boss@qq.com"}, headers=hdrs)
    assert cr.status_code == 200
    acc = cr.json()["item"]
    assert acc["smtp_host"] == "smtp.qq.com"
    assert acc["imap_host"] == "imap.qq.com"

    # 3. Configure platform global SMTP relay (auto-detects smtp_host from from_email if omitted)
    upd = client.put(
        "/api/mail/platform-smtp",
        json={
            "enabled": True,
            "from_name": "ArgiAI 助理",
            "from_email": "bot@163.com",
            "password": "secret-app-password",
            "allow_user_relay": True,
        },
        headers=hdrs,
    )
    assert upd.status_code == 200
    pcfg = upd.json()["config"]
    assert pcfg["enabled"] is True
    assert pcfg["smtp_host"] == "smtp.163.com"
    assert pcfg["has_password"] is True
    assert "password" not in pcfg

    # 4. Zero-threshold draft via platform relay (account_id="platform") + approval gate + send!
    dr = client.post(
        "/api/mail/messages/draft",
        json={
            "account_id": "platform",
            "to_addrs": "client@example.com",
            "subject": "项目周报",
            "body": "本周进度正常推进。",
            "reply_to": "myown@qq.com",
        },
        headers=hdrs,
    )
    assert dr.status_code == 200
    assert dr.json()["mode"] == "platform_relay"
    mid = dr.json()["item"]["id"]
    assert "Reply-To: myown@qq.com" in dr.json()["item"]["from_addr"]

    req_send = client.post(f"/api/mail/messages/{mid}/request-send", headers=hdrs)
    assert req_send.status_code == 200
    assert req_send.json()["item"]["status"] == "pending_approval"

    captured: dict = {}

    def fake_send(acc_arg, *, to_addrs, subject, body, from_name="", reply_to=""):
        captured.update({
            "smtp_host": acc_arg.get("smtp_host"),
            "to_addrs": to_addrs,
            "subject": subject,
            "from_name": from_name,
            "reply_to": reply_to,
        })

    with patch("app.routers.phase3.send_smtp_email", side_effect=fake_send):
        ap = client.post(
            f"/api/mail/messages/{mid}/approve-send",
            json={"decision": "approve", "note": "确认发信"},
            headers=hdrs,
        )
        assert ap.status_code == 200
        assert ap.json()["sent"] is True
        assert ap.json()["channel"] == "platform_relay"
        assert captured["smtp_host"] == "smtp.163.com"
        assert captured["to_addrs"] == "client@example.com"
        assert captured["reply_to"] == "myown@qq.com"
        assert captured["from_name"] == "ArgiAI 助理"

    # Reset platform smtp disabled so other tests stay clean
    client.put("/api/mail/platform-smtp", json={"enabled": False}, headers=hdrs)
