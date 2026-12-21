"""Tests for confirmation gate (approve/reject), direct runner tool execution, skills, MCP, and Hermes config bridge."""
from __future__ import annotations

import threading
import time
from pathlib import Path

from fastapi.testclient import TestClient


class _FakeModelTriggeringDelete:
    """Deterministic fake model that requests a high-risk delete_file tool call, then summarizes."""

    default_model = "fake-test-model"
    base_url = "http://fake.local/v1"
    api_key = "fake-key"

    def __init__(self, target_path: str):
        self.target_path = target_path
        self.step = 0

    def stream_chat(self, messages, *, model=None, tools=None, temperature=0.2):
        self.step += 1
        if self.step == 1:
            yield {"type": "reasoning", "text": "需要删除目标文件，这会触发安全确认门。"}
            yield {
                "type": "tool_calls",
                "tool_calls": [
                    {"id": "call_del_1", "name": "delete_file", "arguments": {"path": self.target_path}}
                ],
            }
        else:
            last_tool = messages[-1]["content"]
            yield {"type": "content", "text": f"工具回执：{last_tool}"}


def _wait_for_pending_approval(client: TestClient, headers: dict[str, str], run_id: str, timeout: float = 5.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        r = client.get("/api/approvals", headers=headers, params={"run_id": run_id, "status": "PENDING"})
        items = r.json()["items"]
        if items:
            return items[0]
        time.sleep(0.05)
    raise AssertionError("Timed out waiting for pending approval")


def test_high_risk_confirmation_gate_approve_and_reject(client: TestClient, auth_headers: dict[str, str]):
    ctn = client.app.state.container

    # Seed two target files
    client.post("/api/files/write", headers=auth_headers, json={"path": "to_delete.txt", "content": "bye"})
    client.post("/api/files/write", headers=auth_headers, json={"path": "keep_me.txt", "content": "stay"})

    # Case 1: APPROVE high-risk delete_file -> file actually deleted & audit recorded
    ctn.make_model_client = lambda override=None: _FakeModelTriggeringDelete("to_delete.txt")
    sess = client.post("/api/sessions", headers=auth_headers, json={"title": "确认门批准测试", "runner": "direct"}).json()
    sent = client.post(
        f"/api/sessions/{sess['id']}/messages",
        headers=auth_headers,
        json={"prompt": "删除 to_delete.txt", "runner": "direct"},
    ).json()
    run_id = sent["run_id"]

    apr = _wait_for_pending_approval(client, auth_headers, run_id)
    assert apr["action"] == "file.delete"
    # While waiting, file must still exist
    assert client.get("/api/files/read", headers=auth_headers, params={"path": "to_delete.txt"}).status_code == 200

    decided = client.post(
        f"/api/approvals/{apr['id']}/decide",
        headers=auth_headers,
        json={"decision": "approve", "note": "人工核准删除"},
    )
    assert decided.status_code == 200
    assert decided.json()["approval"]["status"] == "APPROVED"

    final_run = ctn.runs.wait(run_id, timeout=5.0)
    assert final_run is not None and final_run["status"] == "succeeded"
    assert client.get("/api/files/read", headers=auth_headers, params={"path": "to_delete.txt"}).status_code == 404

    # Case 2: REJECT high-risk delete_file -> file preserved & audit recorded
    ctn.make_model_client = lambda override=None: _FakeModelTriggeringDelete("keep_me.txt")
    sent2 = client.post(
        f"/api/sessions/{sess['id']}/messages",
        headers=auth_headers,
        json={"prompt": "删除 keep_me.txt", "runner": "direct"},
    ).json()
    run_id2 = sent2["run_id"]

    apr2 = _wait_for_pending_approval(client, auth_headers, run_id2)
    decided2 = client.post(
        f"/api/approvals/{apr2['id']}/decide",
        headers=auth_headers,
        json={"decision": "reject", "note": "保留文件"},
    )
    assert decided2.status_code == 200
    assert decided2.json()["approval"]["status"] == "REJECTED"

    final_run2 = ctn.runs.wait(run_id2, timeout=5.0)
    assert final_run2 is not None and final_run2["status"] == "succeeded"
    assert client.get("/api/files/read", headers=auth_headers, params={"path": "keep_me.txt"}).status_code == 200

    # Verify session promote to formal task
    promoted = client.post(f"/api/sessions/{sess['id']}/promote-task", headers=auth_headers, json={"title": "归档任务"})
    assert promoted.status_code == 200
    assert promoted.json()["task"]["title"] == "归档任务"


def test_skills_mcp_and_hermes_config_writeback(client: TestClient, auth_headers: dict[str, str], isolated_root: Path):
    # Pre-initialize Hermes config.yaml to verify live sync of Skills, MCP servers, and params
    cfg_file = isolated_root / "var" / "hermes" / "config.yaml"
    cfg_file.write_text("agent:\n  max_turns: 100\n", encoding="utf-8")

    # 1. Import Skill via inline SKILL.md content & verify mirror sync into var/hermes/skills/argiai-custom/
    skill_md = "---\nname: weekly-report\ndescription: 生成周报摘要\ncategory: 办公\n---\n# 周报步骤\n1. 汇总进展"
    imp = client.post("/api/skills/import", headers=auth_headers, json={"content": skill_md})
    assert imp.status_code == 200
    assert imp.json()["name"] == "weekly-report"
    assert imp.json()["hermes_synced"] is True
    mirror_skill = isolated_root / "var" / "hermes" / "skills" / "argiai-custom" / "weekly-report" / "SKILL.md"
    assert mirror_skill.exists()

    listed = client.get("/api/skills", headers=auth_headers).json()
    assert any(s["name"] == "weekly-report" and s["enabled"] for s in listed["items"])

    toggled = client.post("/api/skills/weekly-report/toggle", headers=auth_headers, json={"enabled": False})
    assert toggled.status_code == 200 and toggled.json()["enabled"] is False
    assert not mirror_skill.exists()

    re_enabled = client.post("/api/skills/weekly-report/toggle", headers=auth_headers, json={"enabled": True})
    assert re_enabled.status_code == 200 and re_enabled.json()["enabled"] is True
    assert mirror_skill.exists()

    # 2. MCP server CRUD & verify sync into Hermes config.yaml mcp_servers
    add_mcp = client.post(
        "/api/mcp/servers",
        headers=auth_headers,
        json={"name": "local-demo", "transport": "http", "url": "http://127.0.0.1:9999/mcp", "enabled": True},
    )
    assert add_mcp.status_code == 200
    assert add_mcp.json()["hermes_sync"]["synced"] is True
    assert "local-demo" in cfg_file.read_text(encoding="utf-8")

    servers = client.get("/api/mcp/servers", headers=auth_headers).json()["items"]
    assert any(s["name"] == "local-demo" for s in servers)

    tog_mcp = client.post("/api/mcp/servers/local-demo/toggle", headers=auth_headers, json={"enabled": False})
    assert tog_mcp.status_code == 200
    assert tog_mcp.json()["hermes_sync"]["count"] == 0

    # 3. Hermes config write-back via mounted config.yaml fallback
    params = client.get("/api/hermes/params", headers=auth_headers)
    assert params.status_code == 200
    mt = next(p for p in params.json()["items"] if p["key"] == "max_turns")
    assert mt["value"] == 100 and mt["source"] == "hermes"

    patched = client.patch("/api/hermes/params", headers=auth_headers, json={"values": {"max_turns": 240, "compression_enabled": False}})
    assert patched.status_code == 200
    mt_after = next(p for p in patched.json()["items"] if p["key"] == "max_turns")
    assert mt_after["value"] == 240

    # Non-whitelisted key must be rejected
    bad = client.patch("/api/hermes/params", headers=auth_headers, json={"values": {"arbitrary.evil_key": "rm -rf /"}})
    assert bad.status_code == 422


def test_first_message_auto_generates_ai_title(client: TestClient, auth_headers: dict[str, str]):
    ctn = client.app.state.container

    class _FakeTitleClient:
        default_model = "fake-test-model"
        base_url = "http://fake.local/v1"
        api_key = "fake-key"

        def summarize_title(self, prompt: str, timeout_s: float = 12.0) -> str:
            return "工作区文件分类摘要"

        def stream_chat(self, messages, *, model=None, tools=None, temperature=0.2):
            yield {"type": "content", "text": "已完成摘要。"}

    ctn.make_model_client = lambda override=None: _FakeTitleClient()
    sess = client.post("/api/sessions", headers=auth_headers, json={"title": "新对话", "runner": "direct"}).json()
    sent = client.post(
        f"/api/sessions/{sess['id']}/messages",
        headers=auth_headers,
        json={"prompt": "请帮我列出当前工作区目录里的所有文件并做分类摘要", "runner": "direct"},
    ).json()
    ctn.runs.wait(sent["run_id"], timeout=5.0)

    deadline = time.time() + 3.0
    title = ""
    while time.time() < deadline:
        detail = client.get(f"/api/sessions/{sess['id']}", headers=auth_headers).json()
        title = detail["session"]["title"]
        if title == "工作区文件分类摘要":
            break
        time.sleep(0.05)
    assert title == "工作区文件分类摘要"
    # Chat turn should NOT generate clutter runs/R-xxx.md artifacts
    assert detail["artifacts"] == []
