"""G1 逐次选择 CSV 正文列，审批快照与实例默认映射分别保留。"""
import csv
import json
from pathlib import Path


def _post(client, headers, path, **data):
    response = client.post(path, headers=headers, json=data)
    assert response.status_code == 200, response.text
    return response.json()


def _install(client, headers, connector, column):
    grant = _post(client, headers, "/api/admin/packs/grants", pack_id="ai-hardware", tenant_id="default",
                  kind="trial", days=14, version="1.0.0")["entitlement"]
    workspace = client.get("/api/packs", headers=headers).json()["workspaces"][0]
    user_id = client.get("/api/auth/me", headers=headers).json()["user_id"]
    instance = _post(client, headers, "/api/packs/instances", workspace_id=workspace["id"],
                     entitlement_id=grant["id"], market="中国", currency="CNY", connectors=[connector],
                     mapping={"input": column}, workflow_id="sku-preview", approver_id=user_id)["instance"]
    return "/api/packs/instances/" + instance["id"]


def test_csv_override_preserved_in_approval_and_revision(client, auth_headers):
    path = _install(client, auth_headers, "csv", "sku")
    sample = Path(__file__).resolve().parents[2] / "docs" / "行业包首跑样例.csv"
    with sample.open(encoding="utf-8-sig", newline="") as handle:
        row = next(csv.DictReader(handle))
    data = dict(input=row["input"], action_key="csv-override-1", workflow_id="sku-preview", csv_column="input")
    tasks = path + "/tasks"
    task = _post(client, auth_headers, tasks, **data)["task"]
    assert task["mapping"] == {"input": "input"} and task["csv_column"] == "input"
    assert row["input"] in task["preview"] and task["input"] != row["sku"]
    assert "CSV 输入列「input」" in task["target"]
    assert _post(client, auth_headers, tasks, **data)["task"]["id"] == task["id"]
    assert client.post(tasks, headers=auth_headers, json={**data, "csv_column": "sku"}).status_code == 409
    endpoint = tasks + "/" + task["id"]
    revision = _post(client, auth_headers, endpoint + "/revise", input=row["input"] + " 已核对", revision=1)["task"]
    assert revision["csv_column"] == "input" and revision["mapping"] == task["mapping"]
    assert revision["history"][-1]["status"] == "INVALIDATED"
    store = client.app.state.container.store
    with store._conn() as conn:
        snapshots = store._fetchall(conn, "SELECT payload_json FROM pack_approval_intents WHERE task_id=?", (task["id"],))
    assert len(snapshots) == 2
    for entry in snapshots:
        snap = json.loads(entry["payload_json"])
        assert snap["mapping"] == {"input": "input"} and snap["instance_mapping"] == {"input": "sku"}
    approved = _post(client, auth_headers, endpoint + "/decide", intent_id=revision["intent_id"],
                     payload_hash=revision["payload_hash"], decision="approve")["task"]
    assert approved["status"] == "SUCCEEDED" and approved["output"].endswith("已核对")
    stored = client.get(path, headers=auth_headers).json()["instance"]
    assert stored["mapping"] == {"input": "sku"}
    legacy = _post(client, auth_headers, tasks, action_key="csv-legacy-1",
                   workflow_id="sku-preview", input=row["sku"])["task"]
    assert legacy["mapping"] == {"input": "sku"} and legacy["csv_column"] is None


def test_manual_cannot_specify_csv_or_invalid_header(client, auth_headers):
    path = _install(client, auth_headers, "manual", "input") + "/tasks"
    for header in ("input", "  ", "列\n名", "x" * 101):
        result = client.post(path, headers=auth_headers, json={
            "action_key": "manual-01", "input": "测试", "workflow_id": "sku-preview", "csv_column": header,
        })
        assert result.status_code == 422, result.text
    assert client.get(path, headers=auth_headers).json()["items"] == []
