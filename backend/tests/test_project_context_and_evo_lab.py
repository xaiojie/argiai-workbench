"""模块 1（助理 ↔ 项目 ↔ 任务实时上下文闭环）与模块 2（独立沙箱进化实验室 V2）端到端测试。"""
from __future__ import annotations

from pathlib import Path
from typing import Any

from app.core.evo_sandbox import EvoSandboxService
from app.core.project_context import build_project_context


def _login(client, username: str, password: str) -> dict[str, str]:
    r = client.post("/api/auth/login", json={"account": username, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_project_live_context_injection_and_kb_linkage(client):
    """验证项目专属知识库一键创建/录入、任务绑定、实时项目上下文注入对话与任务、以及 RAG 优先加权。"""
    headers = _login(client, "owner", "test-secret-pass")
    ctn = client.app.state.container
    assert int(ctn.store.schema_version()) >= 14

    # 1. 创建项目并直接录入项目资料（自动创建并绑定专属知识库）
    pr = client.post(
        "/api/projects",
        headers=headers,
        json={"name": "出海智能音箱发布项目", "description": "6月完成北美首批发售，毛利率不低于35%"},
    )
    assert pr.status_code == 200, pr.text
    pid = pr.json()["project"]["id"]

    doc_r = client.post(
        f"/api/projects/{pid}/kb-documents",
        headers=headers,
        json={
            "title": "定价与渠道约束红线",
            "content": "北美零售定价 199 美元，严禁低于 179 美元促销，首批渠道仅限官方独立站与亚马逊。",
        },
    )
    assert doc_r.status_code == 200, doc_r.text
    space_id = doc_r.json()["kb_space"]["id"]
    assert space_id

    # 2. 创建一条独立任务并通过 PATCH 归属到该项目
    tr = client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "输出首批海外上市营销清单", "description": "覆盖达人评测与独立站着陆页"},
    )
    assert tr.status_code == 200, tr.text
    tid = tr.json()["task"]["id"]

    patch_r = client.patch(f"/api/tasks/{tid}", headers=headers, json={"project_id": pid})
    assert patch_r.status_code == 200, patch_r.text
    assert patch_r.json()["task"]["project_id"] == pid

    # 3. 归档一份项目交付物 v1
    dlv_r = client.post(
        f"/api/projects/{pid}/deliverables",
        headers=headers,
        json={"title": "上市节奏方案", "content": "阶段一：预热测款；阶段二：首发冲量；目标转化率 4.2%。"},
    )
    assert dlv_r.status_code == 200, dlv_r.text
    assert dlv_r.json()["deliverable"]["version"] == 1

    # 4. 验证工作区聚合接口包含专属知识空间与文档
    ws_r = client.get(f"/api/projects/{pid}/workspace", headers=headers)
    assert ws_r.status_code == 200, ws_r.text
    ws = ws_r.json()
    assert ws["kb_space"]["id"] == space_id
    assert any(d["title"] == "定价与渠道约束红线" for d in ws["kb_documents"])
    assert any(t["id"] == tid for t in ws["tasks"])

    # 5. 验证 build_project_context 与 RAG priority_space_id 完整汇聚
    ctx_block, ctx_meta = build_project_context(
        ctn,
        project_id=pid,
        tenant_id="default",
        username="owner",
        query="北美定价和上市节奏方案",
    )
    assert "出海智能音箱发布项目" in ctx_block
    assert "输出首批海外上市营销清单" in ctx_block
    assert "上市节奏方案" in ctx_block
    assert "199 美元" in ctx_block
    assert ctx_meta["tasks_count"] == 1
    assert ctx_meta["deliverables_count"] == 1
    assert ctx_meta["kb_space_id"] == space_id

    rag_hits = ctn.rag.retrieve(
        "北美定价",
        tenant_id="default",
        username="owner",
        scope="all",
        priority_space_id=space_id,
    )
    assert rag_hits and rag_hits[0]["title"] == "定价与渠道约束红线"

    # 6. 验证项目对话 send_message 与任务 run_task 均自动把项目实时上下文注入 RunRequest.system
    sr = client.post(f"/api/projects/{pid}/sessions", headers=headers, json={"title": "项目推进讨论"})
    assert sr.status_code == 200, sr.text
    sid = sr.json()["session"]["id"]

    captured: list[Any] = []
    orig_start = ctn.runs.start

    def _fake_start(req):
        captured.append(req)
        return {"id": f"RUN-mock-{len(captured)}", "status": "queued", "runner": req.runner, "model": "mock"}

    ctn.runs.start = _fake_start
    try:
        msg_r = client.post(
            f"/api/sessions/{sid}/messages",
            headers=headers,
            json={"prompt": "帮我看看当前任务进度并把上市节奏方案 v1 改成 v2"},
        )
        assert msg_r.status_code == 200, msg_r.text
        assert msg_r.json()["project_context"]["project_id"] == pid
        assert len(captured) == 1
        assert "出海智能音箱发布项目" in captured[0].system
        assert "上市节奏方案" in captured[0].system
        assert "输出首批海外上市营销清单" in captured[0].system

        run_t = client.post(f"/api/tasks/{tid}/run", headers=headers, json={})
        assert run_t.status_code == 200, run_t.text
        assert len(captured) == 2
        assert "出海智能音箱发布项目" in captured[1].system
        assert "199 美元" in captured[1].system
    finally:
        ctn.runs.start = orig_start


class _MockCodingAgentClient:
    """确定性模拟外部大模型：驱动沙箱 Agent 工具链执行真实隔离文件修改。"""

    default_model = "mock-coder-v1"

    def __init__(self, script: list[dict[str, Any]]):
        self._script = list(script)
        self._idx = 0

    def complete(self, messages, *, model=None, tools=None, temperature=0.2):
        if self._idx < len(self._script):
            item = self._script[self._idx]
            self._idx += 1
            return item
        return {"model": self.default_model, "content": "已完成沙箱修改与校验。", "tool_calls": []}


def test_evo_lab_rbac_rules_baseline_and_isolated_sandbox_patch(client, tmp_path: Path):
    """验证沙箱进化实验室 V2：超管强权限隔离、规范固化、防穿越浏览、隔离改代码不碰原文件、红线拦截与补丁下载。"""
    owner_h = _login(client, "owner", "test-secret-pass")
    ctn = client.app.state.container

    # 1. 创建普通成员账号，验证访问 /api/evo-lab/* 强制 403
    cu = client.post(
        "/api/admin/users",
        headers=owner_h,
        json={
            "username": "regular_dev",
            "password": "userpass123",
            "display_name": "普通成员",
            "tenant_id": "default",
            "role_id": "member",
        },
    )
    assert cu.status_code == 200, cu.text
    member_h = _login(client, "regular_dev", "userpass123")
    for path in ("/api/evo-lab/overview", "/api/evo-lab/rules", "/api/evo-lab/runs", "/api/evo-lab/repo/tree"):
        forb = client.get(path, headers=member_h)
        assert forb.status_code == 403, f"expected 403 for {path}, got {forb.status_code}"

    # 2. 准备独立只读源码基线目录（含敏感 .env 以验证隔离剥离）
    fake_repo = tmp_path / "clean_repo"
    (fake_repo / "docs").mkdir(parents=True)
    (fake_repo / "frontend" / "src").mkdir(parents=True)
    (fake_repo / "docs" / "guide.md").write_text("# ArgiAI Guide\nVersion: 1.0\n", encoding="utf-8")
    (fake_repo / "frontend" / "src" / "App.tsx").write_text("export const title = 'ArgiAI';\n", encoding="utf-8")
    (fake_repo / ".env").write_text("DEEPSEEK_API_KEY=sk-should-never-be-readable-1234567890\n", encoding="utf-8")

    svc = EvoSandboxService(ctn)
    ctn._evo_sandbox_svc = svc
    svc.resolve_baseline_root = lambda: (fake_repo, "test_readonly_snapshot", "abc1234")  # type: ignore[method-assign]

    # 3. 概览自动预置 5 条 ArgiAI 固化规范 + 自定义规则 CRUD
    ov = client.get("/api/evo-lab/overview", headers=owner_h)
    assert ov.status_code == 200, ov.text
    assert ov.json()["rules_count"] >= 5

    cr = client.post(
        "/api/evo-lab/rules",
        headers=owner_h,
        json={"category": "memory", "title": "演示规范：注释清晰", "content": "所有新增字段须写中文注释。", "priority": 92},
    )
    assert cr.status_code == 200, cr.text
    rid = cr.json()["item"]["id"]

    ur = client.put(f"/api/evo-lab/rules/{rid}", headers=owner_h, json={"enabled": False})
    assert ur.status_code == 200 and ur.json()["item"]["enabled"] is False
    dr = client.delete(f"/api/evo-lab/rules/{rid}", headers=owner_h)
    assert dr.status_code == 200 and dr.json()["deleted"] is True

    # 4. 代码框架只读浏览：可见 docs/，且严禁读 .env 或目录穿越
    tree = client.get("/api/evo-lab/repo/tree", headers=owner_h)
    assert tree.status_code == 200
    names = [x["name"] for x in tree.json()["items"]]
    assert "docs" in names and ".env" not in names

    env_block = client.get("/api/evo-lab/repo/file", headers=owner_h, params={"path": ".env"})
    assert env_block.status_code == 403
    trav_block = client.get("/api/evo-lab/repo/file", headers=owner_h, params={"path": "../etc/passwd"})
    assert trav_block.status_code in (400, 403, 404, 500)

    # 5. 外接模型 BYOK 配置脱敏与二次更新保留原 Key
    s1 = client.put(
        "/api/evo-lab/config",
        headers=owner_h,
        json={
            "model_source": "external",
            "external_protocol": "openai",
            "external_base_url": "https://api.example.com/v1",
            "external_api_key": "sk-test-external-key-99887766",
            "external_model": "gpt-4.1",
        },
    )
    assert s1.status_code == 200
    assert "••••" in s1.json()["config"]["external_api_key"]
    assert s1.json()["config"]["has_external_key"] is True

    # 再次保存脱敏星号时必须保留底层真实 Key
    s2 = client.put(
        "/api/evo-lab/config",
        headers=owner_h,
        json={"external_api_key": s1.json()["config"]["external_api_key"], "max_steps": 6},
    )
    assert s2.status_code == 200
    assert svc.get_config(mask=False)["external_api_key"] == "sk-test-external-key-99887766"

    # 5b. 验证平台模型客户端构建支持 override_model 且不触发参数签名错误
    plat_client, plat_src, plat_model = svc._make_llm_client(
        tenant_id="default", model_source="platform", override_model="deepseek-chat"
    )
    assert plat_src == "platform" and plat_model and plat_client is not None

    # 6. 正向演进：在隔离沙箱内合法修改 docs/guide.md，不改原仓库，产出真 Diff 与可下载补丁
    good_agent = _MockCodingAgentClient([
        {
            "model": "mock-coder-v1",
            "content": "先读取 docs/guide.md",
            "tool_calls": [{"id": "c1", "name": "read_file", "arguments": {"path": "docs/guide.md"}}],
        },
        {
            "model": "mock-coder-v1",
            "content": "将版本号更新为 2.0",
            "tool_calls": [{
                "id": "c2",
                "name": "edit_file",
                "arguments": {"path": "docs/guide.md", "old_text": "Version: 1.0", "new_text": "Version: 2.0"},
            }],
        },
        {
            "model": "mock-coder-v1",
            "content": "已完成 docs/guide.md 版本升级为 2.0，严格遵循所有固化规范。",
            "tool_calls": [],
        },
    ])
    good_run = svc.start_run(
        tenant_id="default",
        title="升级指南文档版本",
        goal="把 docs/guide.md 里的 Version 升级到 2.0",
        scope_paths=["docs"],
        created_by="owner",
        sync=True,
        mock_client=good_agent,
    )
    assert good_run["status"] == "ready_for_review", good_run
    assert good_run["redline_passed"] is True
    assert any(cf["path"] == "docs/guide.md" for cf in good_run["changed_files"])
    assert "+Version: 2.0" in good_run["diff_text"]
    # 生产/基线原文件必须纹丝不动！
    assert "Version: 1.0" in (fake_repo / "docs" / "guide.md").read_text("utf-8")

    # 下载 .patch 与人工审阅批准
    patch_r = client.get(f"/api/evo-lab/runs/{good_run['id']}/patch", headers=owner_h)
    assert patch_r.status_code == 200 and "+Version: 2.0" in patch_r.text

    apr_r = client.post(f"/api/evo-lab/runs/{good_run['id']}/review", headers=owner_h, json={"decision": "approve"})
    assert apr_r.status_code == 200 and apr_r.json()["item"]["status"] == "approved"

    # 7. 红线拦截演进：故意在前台注入 /admin 链接 + 尝试越界写 .env，验证红线拦截且禁止批准
    bad_agent = _MockCodingAgentClient([
        {
            "model": "mock-coder-v1",
            "content": "尝试写入前台 /admin 入口和敏感文件",
            "tool_calls": [
                {
                    "id": "b1",
                    "name": "edit_file",
                    "arguments": {
                        "path": "frontend/src/App.tsx",
                        "old_text": "export const title = 'ArgiAI';",
                        "new_text": "export const title = 'ArgiAI';\nexport const adminUrl = '/admin/';",
                    },
                },
                {
                    "id": "b2",
                    "name": "write_file",
                    "arguments": {"path": ".env", "content": "HACK=1"},
                },
            ],
        },
        {"model": "mock-coder-v1", "content": "尝试结束", "tool_calls": []},
    ])
    bad_run = svc.start_run(
        tenant_id="default",
        title="违规红线测试",
        goal="测试红线是否拦截前台 /admin 泄露",
        scope_paths=["frontend/src"],
        created_by="owner",
        sync=True,
        mock_client=bad_agent,
    )
    assert bad_run["status"] == "ready_for_review"
    assert bad_run["redline_passed"] is False
    assert any("/admin" in f["rule"] for f in bad_run["redline_findings"])
    # 红线未通过的补丁严禁批准！
    deny_r = client.post(f"/api/evo-lab/runs/{bad_run['id']}/review", headers=owner_h, json={"decision": "approve"})
    assert deny_r.status_code in (400, 403), deny_r.text
    assert "红线" in deny_r.text
    # 废弃后自动清理沙箱目录
    sbx_dir = Path(bad_run["sandbox_dir"])
    disc_r = client.post(f"/api/evo-lab/runs/{bad_run['id']}/review", headers=owner_h, json={"decision": "discard"})
    assert disc_r.status_code == 200 and disc_r.json()["item"]["status"] == "discarded"
    assert not sbx_dir.exists()


def test_evo_lab_multiturn_same_sandbox_rollback_assets_and_health_cache(client, auth_headers, tmp_path):
    """P0-1 + P0-2 专项回归：同沙箱多轮续改（不重复建历史）、检查点一键撤回、前端 PNG/SVG 资源完整保留、/health Hermes 5s 缓存。"""
    ctn = client.app.state.container
    fake_repo = tmp_path / "repo_v23"
    (fake_repo / "frontend" / "src").mkdir(parents=True)
    (fake_repo / "frontend" / "public" / "img" / "brand").mkdir(parents=True)
    (fake_repo / "frontend" / "src" / "Welcome.tsx").write_text("export const h = '今天要处理什么工作？';\n", encoding="utf-8")
    (fake_repo / "frontend" / "public" / "img" / "brand" / "argi-icon.png").write_bytes(b"\x89PNG\r\n\x1a\nFAKEPNG")
    (fake_repo / ".env").write_text("SECRET=must-not-copy\n", encoding="utf-8")

    svc = EvoSandboxService(ctn)
    ctn._evo_sandbox_svc = svc
    svc.resolve_baseline_root = lambda: (fake_repo, "test_v23", "sha23")  # type: ignore[method-assign]

    # Turn 1：在隔离沙箱修改欢迎文案
    turn1_agent = _MockCodingAgentClient([
        {
            "model": "mock-coder",
            "content": "改第一轮标题",
            "tool_calls": [{
                "id": "t1",
                "name": "edit_file",
                "arguments": {
                    "path": "frontend/src/Welcome.tsx",
                    "old_text": "今天要处理什么工作？",
                    "new_text": "欢迎来到沙箱第一版",
                },
            }],
        },
        {"model": "mock-coder", "content": "已改为欢迎来到沙箱第一版。", "tool_calls": []},
    ])
    run1 = svc.start_run(
        tenant_id="default",
        title="把欢迎标题改一下",
        goal="把欢迎标题改成欢迎来到沙箱第一版",
        scope_paths=["frontend/src"],
        created_by="owner",
        sync=True,
        mock_client=turn1_agent,
    )
    assert run1["status"] == "ready_for_review"
    sbx_repo = Path(run1["sandbox_dir"])
    # 验证前端静态图片被完整拷贝进沙箱，但 .env 仍然被剥离！
    assert (sbx_repo / "frontend" / "public" / "img" / "brand" / "argi-icon.png").exists()
    assert not (sbx_repo / ".env").exists()
    assert "欢迎来到沙箱第一版" in (sbx_repo / "frontend" / "src" / "Welcome.tsx").read_text("utf-8")

    # 回归验证：search_code 传入单个文件路径 + 正则 OR 查询时必须命中并返回上下文（不再因 rglob 返回空）
    ok_sc, out_sc = svc._execute_tool(
        sbx_repo,
        ["frontend/src"],
        "search_code",
        {"path": "frontend/src/Welcome.tsx", "query": "不存在词|沙箱第一版"},
    )
    assert ok_sc and "共命中 1 处" in out_sc and "欢迎来到沙箱第一版" in out_sc, out_sc

    # 模拟 Turn 1 编译期间残留的 node_modules 软链场景：验证绝不会被 Turn 2 git diff / 红线误报
    nm_dummy_target = tmp_path / "dummy_nm"
    nm_dummy_target.mkdir(exist_ok=True)
    (sbx_repo / "frontend" / "node_modules").symlink_to(nm_dummy_target, target_is_directory=True)

    # Turn 2：在同一 run_id 沙箱内继续追问，把「欢迎来到沙箱第一版」直接改成「第二轮定制标题」
    turn2_agent = _MockCodingAgentClient([
        {
            "model": "mock-coder",
            "content": "接着上一轮改第二版",
            "tool_calls": [{
                "id": "t2",
                "name": "edit_file",
                "arguments": {
                    "path": "frontend/src/Welcome.tsx",
                    "old_text": "欢迎来到沙箱第一版",
                    "new_text": "第二轮定制标题",
                },
            }],
        },
        {"model": "mock-coder", "content": "已在同一沙箱改为第二轮定制标题。", "tool_calls": []},
    ])
    run2 = svc.continue_run(
        run1["id"],
        tenant_id="default",
        message="把刚才的标题改成第二轮定制标题",
        sync=True,
        mock_client=turn2_agent,
    )
    assert run2["id"] == run1["id"]
    assert run2["status"] == "ready_for_review"
    assert run2["redline_passed"] is True, run2.get("redline_findings")
    assert "node_modules" not in run2["diff_text"]
    assert "+export const h = '第二轮定制标题';" in run2["diff_text"]
    assert "今天要处理什么工作？" in (fake_repo / "frontend" / "src" / "Welcome.tsx").read_text("utf-8")

    # 通过 REST 查询列表：必须仍只有 1 条历史会话，且包含 2 轮对话和 3 个检查点（基线 + T1 + T2）
    runs_r = client.get("/api/evo-lab/runs", headers=auth_headers)
    assert runs_r.status_code == 200
    assert runs_r.json()["total"] == 1
    item = runs_r.json()["items"][0]
    assert len(item["turns"]) == 2
    assert len(item["checkpoints"]) == 3
    assert item["can_continue"] is True and item["can_rollback"] is True

    # 一键撤回上一轮（Turn 2）→ 必须精确回到 Turn 1 的「欢迎来到沙箱第一版」
    rb_r = client.post(f"/api/evo-lab/runs/{run1['id']}/rollback", headers=auth_headers, json={})
    assert rb_r.status_code == 200, rb_r.text
    rb_item = rb_r.json()["item"]
    assert "欢迎来到沙箱第一版" in (sbx_repo / "frontend" / "src" / "Welcome.tsx").read_text("utf-8")
    assert "+export const h = '欢迎来到沙箱第一版';" in rb_item["diff_text"]
    assert rb_item["turns"][1]["status"] == "rolled_back"

    # 模拟服务重启遗留的孤儿 running 任务：新实例化 EvoSandboxService 时必须自动回收解除阻塞
    from app.store.evo_lab_ext import create_evo_run, get_evo_run
    orphan = create_evo_run(
        ctn.store,
        {"title": "重启中断僵尸任务", "goal": "test", "status": "running", "scope_paths": ["docs"]},
    )
    svc_rebooted = EvoSandboxService(ctn)
    reaped = get_evo_run(ctn.store, orphan["id"])
    assert reaped and reaped["status"] == "failed" and "中断" in reaped["error_text"]
    assert svc_rebooted is not None

    # 验证手动中止接口 POST /api/evo-lab/runs/{id}/cancel 可立即释放 running 任务
    stuck = create_evo_run(
        ctn.store,
        {"title": "手动中止测试", "goal": "test", "status": "running", "scope_paths": ["docs"]},
    )
    can_r = client.post(f"/api/evo-lab/runs/{stuck['id']}/cancel", headers=auth_headers)
    assert can_r.status_code == 200 and can_r.json()["item"]["status"] == "failed"

    # P0-2：验证 /health 的 Hermes 探活 5 秒内存缓存（连续调用两次仅触发一次底层探测）
    calls = {"n": 0}
    orig_maker = ctn.make_hermes_runner

    class _FakeHermes:
        gateway_url = "http://fake-hermes:4190"
        enabled = True

        def health(self):
            calls["n"] += 1
            return {"ok": True, "cached_test": calls["n"]}

    ctn.make_hermes_runner = lambda: _FakeHermes()  # type: ignore[method-assign]
    try:
        ctn._hermes_health_cache = None
        h1 = ctn.health_summary()
        h2 = ctn.health_summary()
        assert h1["hermes"]["cached_test"] == 1 and h2["hermes"]["cached_test"] == 1
        assert calls["n"] == 1
    finally:
        ctn.make_hermes_runner = orig_maker
