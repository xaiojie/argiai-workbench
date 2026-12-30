"""跨域名一次性 SSO 票据签发与兑换回归测试。"""
from __future__ import annotations

from fastapi.testclient import TestClient


def test_sso_ticket_issue_exchange_and_single_use(client: TestClient, auth_headers: dict[str, str]):
    # 1. 合法生态域名签发一次性票据
    tr = client.post("/api/auth/sso-ticket", json={"target_host": "argiagent.com"}, headers=auth_headers)
    assert tr.status_code == 200
    ticket = tr.json()["ticket"]
    assert len(ticket) >= 32
    assert tr.json()["expires_in"] == 60

    # 2. 同样支持 ailanyun.com 与 argiai.com
    for host in ("ailanyun.com", "argiai.com", "www.argiagent.com"):
        r = client.post("/api/auth/sso-ticket", json={"target_host": host}, headers=auth_headers)
        assert r.status_code == 200

    # 3. 非法外域拒绝签发，防止开放重定向窃取登录态
    bad = client.post("/api/auth/sso-ticket", json={"target_host": "evil.example.org"}, headers=auth_headers)
    assert bad.status_code in (400, 422)

    # 4. 免登录公开接口一次兑换成功，返回新 JWT
    ex = client.post("/api/auth/sso-exchange", json={"ticket": ticket})
    assert ex.status_code == 200
    ex_data = ex.json()
    assert ex_data["authenticated"] is True
    assert ex_data["subject"] == "owner"
    new_tok = ex_data["token"]
    assert new_tok

    # 5. 新 JWT 可直接调用 /api/auth/me
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_tok}"})
    assert me.status_code == 200
    assert me.json()["subject"] == "owner"

    # 6. 同一票据二次重放必须失败（用后即焚）
    replay = client.post("/api/auth/sso-exchange", json={"ticket": ticket})
    assert replay.status_code in (400, 401)
