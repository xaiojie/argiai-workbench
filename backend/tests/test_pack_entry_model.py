"""行业包入口与显式模型建议的 API 验收。不访问第三方服务。"""
from __future__ import annotations

import json

import pytest

from app.core import pack_demo_model
from app.core.errors import err

DEMO = "/api/packs/demo/ai-hardware"


def test_trial_cannot_replace_entitlement_and_request_has_a_recipient(client, auth_headers, monkeypatch):
    store = client.app.state.container.store
    pack = client.get("/api/packs", headers=auth_headers).json()["packs"][0]
    body = {"pack_id": pack["id"]}
    url = "/api/packs/request-access"
    assert client.post(url, headers=auth_headers, json={"pack_id": "unknown"}).status_code == 404
    with monkeypatch.context() as patch:
        patch.setattr(store, "list_users", lambda **kw: [])
        result = client.post(url, headers=auth_headers, json=body)
        assert result.json() == {"ok": False, "pack_id": pack["id"], "notified": 0}
    assert client.post(url, headers=auth_headers, json=body).json()["notified"] > 0
    with store._conn() as conn:
        row = store._fetchone(conn, "SELECT link FROM notifications WHERE kind='pack_request'", ())
        assert row["link"] == "/workbench/?pack_slug=" + pack["slug"]

    body.update(version=pack["active_version"])
    trial = "/api/packs/self-trial"
    first = client.post(trial, headers=auth_headers, json=body)
    assert first.status_code == 200 and first.json()["entitlement"]["kind"] == "trial"
    assert client.post(trial, headers=auth_headers, json=body).status_code == 409
    assert client.get("/api/packs", headers=auth_headers).json()["entitlements"][0]["expires_at"] == first.json()["entitlement"]["expires_at"]


@pytest.fixture()
def model(client, monkeypatch):
    calls = []

    class Fake:
        text = "根据用户反馈，调整镜头顺序并补充操作提示。"

        def chat(self, messages, **kwargs):
            calls.append(json.loads(messages[-1]["content"]))
            if self.text is None:
                raise err("MODEL_UNAVAILABLE", "private-key-in-upstream-error")
            return {"content": self.text, "ms": 7, "usage": {"prompt_tokens": 10, "completion_tokens": 5}}

    fake = Fake()
    monkeypatch.setattr(pack_demo_model, "resolve_effective_model", lambda *args, **kwargs: {
        "base_url": "https://example.invalid", "api_key": "private-key",
        "model": "test-model", "model_key": "test", "billing_source": "user_byok",
    })
    monkeypatch.setattr(client.app.state.container, "make_model_client", lambda *a, **kw: fake)
    return fake, calls


def usage(store):
    with store._conn() as conn:
        return store._fetchall(conn, "SELECT * FROM token_usage WHERE source_scene='pack_demo'", ())


def test_model_explicit_generation_and_failures_do_not_create_template_or_charge(client, auth_headers, model):
    store = client.app.state.container.store
    fake, calls = model

    def run(**kw):
        return client.post(DEMO + "/run", headers=auth_headers, json={"use_live_ai": True, **kw})

    assert run(project_id="absent").status_code == 404
    assert run(sku_id="absent").status_code == 404
    template = run(use_live_ai=False).json()["deliverable"]
    assert template["generation_mode"] == "template" and not calls
    state = client.get(DEMO, headers=auth_headers).json()["demo"]
    for response, code in [(None, 502), ("   ", 502), ("降价 90% 并永久保修", 422)]:
        fake.text = response
        result = run()
        assert result.status_code == code and "private-key" not in result.text
    assert not usage(store)
    assert client.get(DEMO, headers=auth_headers).json()["demo"]["deliverables"] == state["deliverables"]
    fake.text = "请先核查售后反馈，再复核各渠道商品页。"
    response = run(workflow_id="daily_morning_brief")
    assert response.status_code == 200 and "private-key" not in response.text
    item = response.json()["deliverable"]
    assert item["generation_mode"] == "live_ai" and fake.text in item["content"]
    assert item["generation"] == dict(model="test-model", billing_source="user_byok", elapsed_ms=7, credits_charged=0)
    assert calls[-1]["样例订单"] == state["recent_orders"] and calls[-1]["经营汇总"] == state["metrics"]
    assert len(calls[0]["商品与事实卡"]) == 1
    record, = usage(store)
    assert record["billing_source"] == "user_byok" and record["credits_charged_micro"] == 0
    assert record["total_tokens"] == 15


def test_settlement_is_rolled_back_with_draft(client, auth_headers, model, monkeypatch):
    store = client.app.state.container.store
    previous = client.get(DEMO, headers=auth_headers).json()["demo"]["deliverables"]
    settle = pack_demo_model.settle_simple_chat_call

    def fail_after_settlement(*args, **kwargs):
        settle(*args, **kwargs)
        raise err("INTERNAL_ERROR")

    monkeypatch.setattr(pack_demo_model, "settle_simple_chat_call", fail_after_settlement)
    result = client.post(DEMO + "/run", headers=auth_headers, json={"use_live_ai": True})
    assert result.status_code == 500 and not usage(store)
    assert client.get(DEMO, headers=auth_headers).json()["demo"]["deliverables"] == previous
