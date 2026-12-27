"""Community inquiries require a private, durable and revocable channel to operations."""
from concurrent.futures import ThreadPoolExecutor

from app.store.solution_requests import init_solution_requests

URL = "/api/community/solution-requests"
ADMIN = "/api/admin/solution-requests"
CONSULT = {
    "kind": "consult", "name": "测试客户", "contact": "13900000000",
    "description": "想了解硬件方案", "source": "/capabilities/solutions/campus-ai-lab", "consent": True,
}
PUBLISH = {
    "kind": "publish", "name": "制作团队", "contact": "argiai@example.com", "description": "方案介绍",
    "title": "服务方案", "how": "联系运营协助整理发布", "material": "https://example.org/a", "consent": True,
}


def test_requires_auth_consent_and_valid_input(client, auth_headers):
    assert client.get(URL).status_code == 401
    assert client.post(URL, json=CONSULT).status_code == 401
    for invalid in (
        {"consent": False}, {"consent": "yes"}, {"contact": "123"}, {"contact": "fake@local"},
        {"contact": "12345678900"}, {"name": "   "}, {"owner_id": "me"}, {"description": " "},
        {"kind": "publish"}, {"source": "https://example.org"}, {"material": "javascript:void(0)"},
    ):
        assert client.post(URL, headers=auth_headers, json=CONSULT | invalid).status_code == 422
    assert client.get(ADMIN, headers=auth_headers).json()["items"] == []


def test_owner_dedupe_withdraw_and_resubmit(client, auth_headers):
    def post(_):
        return client.post(URL, headers=auth_headers, json=CONSULT).json()["item"]
    with ThreadPoolExecutor(max_workers=3) as pool:
        first, *others = pool.map(post, range(3))
    assert all(x["id"] == first["id"] for x in others)
    assert first["status"] == "pending" and "details" not in first
    store = client.app.state.container.store
    with store._conn() as conn:
        init_solution_requests(store, conn)
    response = client.get(URL, headers=auth_headers)
    assert "no-store" in response.headers["Cache-Control"] and CONSULT["contact"] not in response.text
    assert response.json()["items"] == [first]
    url = f'{URL}/{first["id"]}/withdraw'
    assert client.post(url, headers=auth_headers).json()["item"]["status"] == "withdrawn"
    assert client.post(url, headers=auth_headers).status_code == 409
    assert client.get(ADMIN, headers=auth_headers).json()["items"][0]["details"] == {}
    assert post(1)["id"] != first["id"]
    assert client.get(URL + "?limit=1", headers=auth_headers).json()["has_more"]


def test_cooperation_superadmin_only_tenant_scope_and_reply(client, auth_headers):
    h = auth_headers
    tenant = client.post("/api/admin/tenants", headers=h, json={
        "slug": "case-tenant", "name": "测试租户", "plan": "pro",
        "init_admin_username": "case_admin", "init_admin_password": "tenant-test-password",
        "init_admin_display_name": "租户管理员",
    }).json()["tenant"]
    token = client.post("/api/auth/login", json={"account": "case_admin", "password": "tenant-test-password"}).json()["token"]
    other = {"Authorization": f"Bearer {token}"}
    ticket = client.post(URL, headers=other, json=PUBLISH).json()["item"]
    withdraw = f'{URL}/{ticket["id"]}/withdraw'
    handle = f'{ADMIN}/{ticket["id"]}'
    processing = {"status": "processing"}
    completed = {"status": "completed", "reply": "已收到资料，请补充案例"}
    assert client.get(URL, headers=h).json()["items"] == []
    assert client.post(withdraw, headers=h).status_code == 404
    assert client.get(ADMIN, headers=other).status_code == 403
    assert client.patch(handle, headers=other, json=processing).status_code == 403
    community = client.post("/api/auth/token/exchange", headers=h, json={"target_audience": "community"}).json()["token"]
    assert client.get(ADMIN, headers={"Authorization": f"Bearer {community}"}).status_code == 403
    wrong = h | {"X-Tenant-Id": "default"}
    assert client.get(ADMIN, headers=wrong).json()["items"] == []
    assert client.patch(handle, headers=wrong, json=processing).status_code == 404
    scoped = h | {"X-Tenant-Id": tenant["id"]}
    request = client.get(ADMIN, headers=scoped).json()["items"][0]
    assert request["details"]["contact"] == PUBLISH["contact"]
    assert request["details"]["material"] == PUBLISH["material"]
    assert client.patch(handle, headers=scoped, json=completed).status_code == 409
    assert client.patch(handle, headers=scoped, json=processing).json()["item"]["status"] == "processing"
    assert client.patch(handle, headers=scoped, json={"status": "completed"}).status_code == 422
    assert client.patch(handle, headers=scoped, json=completed).json()["item"]["status"] == "completed"
    result = client.get(URL, headers=other).json()["items"][0]
    assert result["reply"] == completed["reply"] and "handled_by" not in result
    assert client.post(withdraw, headers=other).status_code == 409


def test_other_member_in_same_tenant_cannot_read_or_withdraw(client, auth_headers):
    h = auth_headers
    created = client.post("/api/admin/users", headers=h, json={
        "username": "solution_member", "password": "member-test-password",
        "role_id": "member", "display_name": "社区成员",
    })
    assert created.status_code == 200
    token = client.post("/api/auth/login", json={
        "account": "solution_member", "password": "member-test-password",
    }).json()["token"]
    member = {"Authorization": f"Bearer {token}"}
    ticket = client.post(URL, headers=h, json=CONSULT).json()["item"]
    assert client.get(URL, headers=member).json()["items"] == []
    assert client.get(ADMIN, headers=member).status_code == 403
    assert client.post(f'{URL}/{ticket["id"]}/withdraw', headers=member).status_code == 404
    own = client.post(URL, headers=member, json=CONSULT).json()["item"]
    assert own["id"] != ticket["id"]
    assert client.get(URL, headers=member).json()["items"] == [own]
    assert client.get(URL, headers=h).json()["items"] == [ticket]
