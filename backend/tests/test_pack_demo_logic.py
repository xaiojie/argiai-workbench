"""跨境电商一键体验的依据、文案与快照一致性。"""
from __future__ import annotations

from copy import deepcopy

import pytest

from app.core.errors import ArgiError
from app.core.pack_demo import (
    build_initial_demo_state,
    decide_demo_deliverable,
    generate_demo_deliverable,
    invalidate_demo_deliverables,
    refresh_demo_state,
    revise_demo_deliverable,
    update_demo_fact_card,
    validate_demo_deliverable,
    validate_demo_live_text,
)


@pytest.fixture
def sample():
    return build_initial_demo_state()


def generate(sample, workflow="short_video_pack", sku="SKU-AM-X1", **kwargs):
    return generate_demo_deliverable(state=sample, workflow_id=workflow, sku_id=sku, **kwargs)


def test_dashboard_brief_and_diagnosis_follow_order_and_stock_changes(sample):
    original = generate(sample, "daily_morning_brief")
    metrics = sample["metrics"]
    for key, raw in [("sales_7d_cny", "net_cny"), ("margin_cny", "margin_cny"), ("refund_cny", "refund_cny")]:
        assert metrics[key] == sum(row[raw] for row in sample["recent_orders"])
    assert metrics["refund_rate_pct"] == round(450 / metrics["sales_7d_cny"] * 100, 1)
    assert metrics["alert_skus"] == 3
    assert [sku["status"] for sku in sample["skus"]] == ["sales_drop", "low_stock", "high_refund", "healthy"]
    sample["recent_orders"][0].update(net_cny=10000, qty=3, refund_cny=500, margin_cny=-10)
    sample["skus"][1]["stock_qty"] = 5  # 刚好七天，无需停投
    revised = generate(sample, "daily_morning_brief")
    assert sample["metrics"]["sales_7d_cny"] == metrics["sales_7d_cny"] + 720
    assert sample["metrics"]["margin_cny"] == metrics["margin_cny"] - 3430
    assert sample["metrics"]["refund_cny"] == 950
    assert sample["metrics"]["alert_skus"] == 1
    assert sample["kpis"][0]["value"] in revised["content"]
    assert sample["kpis"][0]["value"] not in original["content"]
    assert "暂停新增投放" not in revised["content"]
    assert original["metrics_snapshot"]["orders"][0]["net_cny"] == 9280
    assert "环比 33.3%" in generate(sample, "sales_drop_diagnosis")["content"]


def test_multiple_alerts_count_once_and_explain_each(sample):
    sample["skus"][0]["stock_qty"] = 0
    sample["recent_orders"][0]["refund_cny"] = 3000
    item = generate(sample, "sales_drop_diagnosis")
    assert sample["metrics"]["alert_skus"] == 3
    assert set(sample["skus"][0]["alerts"]) == {"low_stock", "sales_drop", "high_refund"}
    assert all(action in item["content"] for action in ("暂停新增投放", "核查退款", "核查订单变化"))


def test_missing_values_are_not_zero_or_stale_diagnostics(sample):
    del sample["recent_orders"][0]["refund_cny"]
    del sample["skus"][0]["stock_qty"]
    sample["skus"][0]["prior_7d_qty"] = 0
    refresh_demo_state(sample)
    assert sample["metrics"]["refund_rate_pct"] is None
    assert sample["skus"][0]["dos_days"] is None
    assert sample["skus"][0]["sales_change_pct"] is None
    assert sample["skus"][0]["status"] == "insufficient_data"
    sample["recent_orders"] = []
    item = generate(sample, "daily_morning_brief")
    assert sample["metrics"]["alert_skus"] == 0
    assert sample["metrics"]["sales_7d_cny"] is None
    assert "数据不足" in item["content"] and "None" not in item["content"]
    assert "暂停新增投放" not in item["content"]


@pytest.mark.parametrize("index,evidence,wrong", [
    (0, "±2cm", "3 分钟免拆机"),
    (1, "精钢", "RTK"),
    (2, "7.8kg", "45°"),
    (3, "聚碳酸酯", "±2cm"),
])
def test_every_sku_uses_its_own_evidence(sample, index, evidence, wrong):
    sku = sample["skus"][index]
    item = generate(sample, sku=sku["sku_id"])
    assert item["content"].count("### 脚本") == 3
    assert ("草坪边缘如何定位", "观察刀片", "怎样搬动", "顶棚用什么材料")[index] in item["content"]
    for script in item["content"].split("### 脚本")[1:]:
        assert sku["name"] in script
        assert any(claim in script for claim in sku["fact_card"]["verified_claims"])
        assert any(asset in script for asset in sku["fact_card"]["assets_ready"])
    for draft in (item, generate(sample, "sales_drop_diagnosis", sku["sku_id"])):
        assert evidence in draft["content"]
        assert wrong not in draft["content"]
        assert not any(term in draft["content"] for term in ("绝对零故障", "永不磨损", "$", "限时", "送 1 年", "抗台风"))
        validate_demo_deliverable(sample, draft)
    if index == 1:
        assert "销量环比下滑" not in draft["content"]
        assert "暂停新增投放" in draft["content"]


def test_required_evidence_and_selection(sample):
    with pytest.raises(ArgiError):
        generate(sample, "unknown")
    with pytest.raises(ArgiError):
        generate(sample, sku="UNKNOWN")
    sample["skus"][0]["fact_card"]["assets_ready"] = []
    with pytest.raises(ArgiError, match="素材"):
        generate(sample)
    update_demo_fact_card(sample["skus"][0], [], [])
    with pytest.raises(ArgiError, match="已验证"):
        generate(sample, "sales_drop_diagnosis")
    assert generate(sample, "daily_morning_brief")["status"] == "WAITING_APPROVAL"


@pytest.mark.parametrize("text", [
    "永 不 卡 机", "绝**对**零故障", "终身免\u200b费换新", "支持攀爬 60°", "优惠 500 美元",
    "附送半年保养", "主机整机防水", "Mini 很出色", "适用于超大庄园", "永久免费",
])
def test_live_and_revision_reject_unbacked_text(sample, text):
    draft = generate(sample)
    before = deepcopy(draft)
    with pytest.raises(ArgiError):
        generate(sample, live_ai_content=text)
    with pytest.raises(ArgiError):
        revise_demo_deliverable(draft, draft["content"] + "\n" + text, state=sample)
    assert draft == before


def test_changed_card_invalidates_only_affected_drafts_and_preserves_provenance(sample):
    draft = sample["deliverables"][0]
    prior_hash = draft["payload_hash"]
    other = generate(sample, sku="SKU-AM-GARAGE")
    morning = generate(sample, "daily_morning_brief")
    sample["deliverables"].extend([other, morning])
    sku = sample["skus"][0]
    card = update_demo_fact_card(sku, ["新核准文案"], ["不准写入"])
    assert card["source"] == "用户编辑"
    assert card["version"] == 2
    assert card["version"] == update_demo_fact_card(sku, ["新核准文案"], ["不准写入"])["version"]
    assert draft["fact_card_snapshot"]["version"] == 1
    ok, _ = decide_demo_deliverable(draft, decision="approve", decided_by="审核", payload_hash=prior_hash, state=sample)
    assert not ok
    assert invalidate_demo_deliverables(sample, sku["sku_id"]) == [draft]
    assert draft["history"][-1]["status"] == draft["status"] == "INVALIDATED"
    assert other["status"] == morning["status"] == "WAITING_APPROVAL"
    for field in ("custom_note", "live_ai_content"):
        with pytest.raises(ArgiError):
            generate(sample, **{field: "不准写入"})
    new = generate(sample)
    assert "新核准文案" in new["content"] and "±2cm" not in new["content"]
    assert new["fact_card_snapshot"]["fingerprint"] == card["fingerprint"]
    assert "草坪边缘如何定位" not in new["content"]
    update_demo_fact_card(sku, ["不准写入"], ["不准写入"])
    with pytest.raises(ArgiError, match="禁用词"):
        generate(sample)


def test_hash_covers_revisions_live_text_and_snapshot(sample):
    text = "建议开头使用近景，结尾引导观众留言。"
    assert validate_demo_live_text(sample, "short_video_pack", "SKU-AM-X1", text) == text
    item = generate(sample, live_ai_content=text)
    assert item["generation_mode"] == "live_ai" and text in item["content"]
    old_hash = item["payload_hash"]
    revise_demo_deliverable(item, item["content"] + "\n补充拍摄角度。", state=sample)
    assert item["history"][0]["status"] == "INVALIDATED"
    for bad in ("", old_hash):
        assert not decide_demo_deliverable(item, decision="approve", decided_by="审核", state=sample, payload_hash=bad)[0]
    tampered = deepcopy(item)
    tampered["metrics_snapshot"]["orders"][0]["qty"] = 100
    with pytest.raises(ArgiError, match="快照"):
        validate_demo_deliverable(sample, tampered)
    assert decide_demo_deliverable(item, decision="approve", decided_by="审核", state=sample, payload_hash=item["payload_hash"])[0]


def test_old_pending_draft_without_snapshot_is_blocked_and_reset_has_new_hash(sample):
    old = sample["deliverables"][0]
    del old["metrics_snapshot"]
    refresh_demo_state(sample)
    assert old["status"] == "INVALIDATED"
    reset = build_initial_demo_state()["deliverables"][0]
    assert old["payload_hash"] != reset["payload_hash"]
    assert old["id"] != reset["id"]


def test_engineering_templates_and_evidence():
    sample = build_initial_demo_state("engineering")
    for order in sample["work_orders"]:
        for flow in (order["workflow_id"], "engineering-order"):
            item = generate(sample, flow, order["id"])
            assert order["project_name"] in item["content"] and order["name"] in item["content"]
            assert item["metrics_snapshot"]["work_order"] == order and item["fact_card_snapshot"] is None
            with pytest.raises(ArgiError):
                revise_demo_deliverable(item, item["content"].replace(order["id"], "WO-OTHER"), state=sample)
            revise_demo_deliverable(item, item["content"] + "\n交项目经理复核。", state=sample)
            assert item["revision"] == 2
            changed = deepcopy(sample)
            next(row for row in changed["work_orders"] if row["id"] == order["id"])["reported_qty"] += 1
            with pytest.raises(ArgiError, match="已变化"):
                validate_demo_deliverable(changed, item)
    with pytest.raises(ArgiError, match="不匹配"):
        generate(sample, "engineering-acceptance", "WO-A02")
    with pytest.raises(ArgiError, match="不存在"):
        generate(sample, "engineering-order", "UNKNOWN")


def test_replenishment_uses_source_and_keeps_legacy_data_missing(sample):
    item = generate(sample, "sku-replenishment", "SKU-AM-BLADE6")
    assert "库存 4 件" in item["content"] and "预计可售 5 天" in item["content"]
    assert "尚未向供应商下单" in item["content"]
    with pytest.raises(ArgiError):
        revise_demo_deliverable(item, item["content"].replace("库存 4 件", "库存 40 件"), state=sample)
    for sku in sample["skus"]:
        sku.pop("stock_qty")
        sku.pop("prior_7d_qty")
    for row in sample["recent_orders"]:
        row.pop("refund_cny")
    old = generate(sample, "sku-replenishment", "SKU-AM-BLADE6")
    assert "数据不足" in old["content"] and "预计可售 5 天" not in old["content"]
    assert sample["kpis"][-1]["value"] == "待核对" and sample["metrics"]["incomplete_skus"] == 4
    assert all("refund_cny" not in row for row in sample["recent_orders"])
