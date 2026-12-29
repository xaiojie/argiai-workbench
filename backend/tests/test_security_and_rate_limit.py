"""模块 3（高并发限流、登录防爆破锁定、异常大包拦截、安全响应头与监控）及沙箱预览托管鉴权测试。"""
from __future__ import annotations

from pathlib import Path

from app.core.evo_sandbox import EvoSandboxService


def _login(client, account: str, password: str, headers: dict[str, str] | None = None):
    return client.post("/api/auth/login", json={"account": account, "password": password}, headers=headers or {})


def test_security_headers_rate_limit_bruteforce_and_metrics(client, monkeypatch):
    """验证开启防护后：安全响应头、分级限流 429、登录连续失败防爆破锁定与超管解锁、异常大包 413 与后台指标。"""
    monkeypatch.setenv("ARGI_RATE_LIMIT", "on")
    ctn = client.app.state.container
    guard = ctn.security_guard
    # 调小测试窗口阈值，便于毫秒级验证不拖慢测试
    guard.rules["auth"] = (12, 60)
    guard.rules["api"] = (5, 60)
    guard.max_login_failures = 3
    guard.login_lock_seconds = 60
    guard.max_json_body_bytes = 2048

    # 1. 验证安全响应头
    h = client.get("/health")
    assert h.status_code == 200
    assert h.headers.get("x-content-type-options") == "nosniff"
    assert h.headers.get("x-frame-options") == "SAMEORIGIN"
    assert "strict-origin" in (h.headers.get("referrer-policy") or "")

    # 2. 验证登录防爆破锁定（同一 IP + 账号连续错密码 3 次触发 429 锁定）
    attacker_ip = {"X-Forwarded-For": "203.0.113.55"}
    r1 = _login(client, "owner", "wrong-1", headers=attacker_ip)
    r2 = _login(client, "owner", "wrong-2", headers=attacker_ip)
    r3 = _login(client, "owner", "wrong-3", headers=attacker_ip)
    assert r1.status_code == 401
    assert r2.status_code == 401
    assert r3.status_code == 429 and "锁定" in r3.text

    # 锁定期间即使输入正确密码也必须被拦截
    r4 = _login(client, "owner", "test-secret-pass", headers=attacker_ip)
    assert r4.status_code == 429

    # 另一合法 IP 不受攻击者 IP 影响，正常登录拿到超管 token
    admin_ip = {"X-Forwarded-For": "198.51.100.10"}
    ok_login = _login(client, "owner", "test-secret-pass", headers=admin_ip)
    assert ok_login.status_code == 200, ok_login.text
    owner_h = {"Authorization": f"Bearer {ok_login.json()['token']}", **admin_ip}

    # 3. 验证超管查看实时安全指标并一键解除锁定
    m_res = client.get("/api/admin/security/metrics", headers=owner_h)
    assert m_res.status_code == 200, m_res.text
    mj = m_res.json()
    assert mj["enforced"] is True
    assert mj["stats"]["brute_force_locked"] >= 2
    assert len(mj["brute_force"]["active_locks"]) >= 1

    u_res = client.post("/api/admin/security/unlock", headers=owner_h)
    assert u_res.status_code == 200 and u_res.json()["unlocked"] >= 1

    # 解锁后原 IP 用正确密码恢复正常登录
    r5 = _login(client, "owner", "test-secret-pass", headers=attacker_ip)
    assert r5.status_code == 200

    # 4. 验证异常超大 JSON 请求体 413 拦截
    big_res = client.post(
        "/api/projects",
        headers={**owner_h, "X-Forwarded-For": "198.51.100.20"},
        json={"name": "oversize", "description": "A" * 3000},
    )
    assert big_res.status_code == 413, big_res.text

    # 5. 验证通用 API 分级滑动窗口限流 429（第 6 次请求触发拦截）
    burst_ip = {"X-Forwarded-For": "198.51.100.30", "Authorization": owner_h["Authorization"]}
    codes = [client.get("/api/projects", headers=burst_ip).status_code for _ in range(7)]
    assert codes[:5] == [200, 200, 200, 200, 200]
    assert 429 in codes[5:]


def test_evo_lab_sandbox_preview_serving_and_cookie_auth(client, tmp_path: Path):
    """验证沙箱编译预览静态资源托管、独立 HTML 预览、HttpOnly Cookie 子资源鉴权与非超管 403 拦截。"""
    ok_login = _login(client, "owner", "test-secret-pass")
    assert ok_login.status_code == 200
    owner_tok = ok_login.json()["token"]
    owner_h = {"Authorization": f"Bearer {owner_tok}"}
    ctn = client.app.state.container

    # 准备含独立 HTML 产物的假沙箱运行记录 + 模拟已编译预览 dist
    svc = EvoSandboxService(ctn)
    ctn._evo_sandbox_svc = svc
    run_id = "ELRUN-previewqa1"
    repo_dir = svc.sandboxes_root / run_id / "repo"
    (repo_dir / "docs").mkdir(parents=True, exist_ok=True)
    (repo_dir / "docs" / "demo.html").write_text("<html><body><h1>Sandbox HTML Live</h1></body></html>", encoding="utf-8")

    prev_dir = svc.sandboxes_root / run_id / "previews" / "workbench"
    (prev_dir / "assets").mkdir(parents=True, exist_ok=True)
    (prev_dir / "index.html").write_text("<html><script src='assets/app.js'></script><body>SANDBOX_BUILT_V2</body></html>", encoding="utf-8")
    (prev_dir / "assets" / "app.js").write_text("console.log('sandbox_ok');", encoding="utf-8")

    from app.store.evo_lab_ext import create_evo_run
    create_evo_run(ctn.store, {
        "id": run_id,
        "tenant_id": "*",
        "title": "预览托管测试",
        "goal": "测试预览",
        "sandbox_dir": str(repo_dir),
        "status": "ready_for_review",
        "changed_files": [{"path": "docs/demo.html", "added": 1, "removed": 0}],
    })
    svc._write_previews_meta(run_id, {
        "workbench": {"portal": "workbench", "label": "AI 工作台", "ok": True, "url": f"/api/evo-lab/runs/{run_id}/preview/workbench/", "built_at": "2026-12-29T00:00:00Z", "ms": 3200, "error": ""}
    })

    # 1. 无凭证访问预览必须 401
    unauth = client.get(f"/api/evo-lab/runs/{run_id}/preview/workbench/")
    assert unauth.status_code == 401

    # 2. 携带 ?token= 访问入口 HTML 成功并下发 HttpOnly 预览 Cookie
    entry = client.get(f"/api/evo-lab/runs/{run_id}/preview/workbench/?token={owner_tok}")
    assert entry.status_code == 200 and "SANDBOX_BUILT_V2" in entry.text
    assert "argi_evo_preview" in entry.cookies

    # 3. 浏览器随后加载静态 JS 子资源不带 Authorization 头，自动凭 Cookie 放行
    asset = client.get(f"/api/evo-lab/runs/{run_id}/preview/workbench/assets/app.js")
    assert asset.status_code == 200 and "sandbox_ok" in asset.text

    # 4. 独立 HTML 沙箱预览成功
    html_r = client.get(f"/api/evo-lab/runs/{run_id}/preview-html?path=docs/demo.html", headers=owner_h)
    assert html_r.status_code == 200 and "Sandbox HTML Live" in html_r.text

    # 5. run 详情自动附带 preview_info
    det = client.get(f"/api/evo-lab/runs/{run_id}", headers=owner_h)
    assert det.status_code == 200
    pinfo = det.json()["item"]["preview_info"]
    assert any(p["portal"] == "workbench" and p["ok"] for p in pinfo["previews"])
    assert "docs/demo.html" in pinfo["html_files"]
