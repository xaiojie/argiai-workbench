"""独立沙箱「进化实验室」V2 持久化层（固化开发规范与记忆 + 隔离沙箱研发演进任务与补丁产物）。

严格兼容 MySQL 8.4（InnoDB / utf8mb4）与 SQLite WAL。
"""
from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

EVO_LAB_TABLES = (
    "evo_lab_rules",
    "evo_lab_runs",
)

DEFAULT_EVO_LAB_RULES: list[dict[str, Any]] = [
    {
        "category": "architecture",
        "title": "ArgiAI 四端一体化架构与目录地图",
        "priority": 100,
        "content": (
            "- 后端：`backend/app/`（FastAPI + MySQL 8.4 / SQLite WAL 双库兼容），路由位于 `backend/app/routers/`，核心逻辑位于 `backend/app/core/`，持久化位于 `backend/app/store/`。\n"
            "- 前台三端：`community/`（阿吉社区 `/`）、`im/`（Argi IM `/im/`）、`frontend/`（AI 工作台 `/workbench/`），统一使用 React 18 + Vite 6 + Tailwind 4。\n"
            "- 管理后台：`admin/`（企业级控制台 `/admin/`），仅管理员直达。\n"
            "- 核心底座：Hermes Agent v1.0.8（无 Key 内网代理）+ DirectAgentRunner + 唯一任务主账 `tasks` + 三层知识库 RAG + 租户级双向 MCP。"
        ),
    },
    {
        "category": "redline",
        "title": "安全与隔离硬红线（全站不可突破）",
        "priority": 99,
        "content": (
            "1. 前台三端（`community/`、`im/`、`frontend/`）严格禁止出现任何 `/admin` 链接、跳转或管理入口。\n"
            "2. 严禁在源码中硬编码真实 API Key（`sk-...`）、数据库密码或云账号凭证；所有密钥必须通过环境变量或脱敏设置表读取。\n"
            "3. 涉及外部系统写回（ERPNext/Odoo/MCP 写工具/外发邮件）或删除操作，必须强制经过人工安全确认门（`confirmations`）。\n"
            "4. 沙箱实验室只输出补丁与检查报告，严禁直接修改生产代码、生产 `.env` 或执行破坏性数据库语句（`DROP/TRUNCATE`）。"
        ),
    },
    {
        "category": "ui_design",
        "title": "极简商务蓝统一 UI 设计规范",
        "priority": 95,
        "content": (
            "- 视觉基调：极简石板商务蓝（品牌色 `#1D4ED8` / `#2563EB`，碳黑/纯白高对比主按钮），强调信息密度与清晰留白。\n"
            "- 严格禁用：禁止使用紫色主题、彩虹渐变背景、大面积霓虹光晕与 `Sparkles` 装饰图标。\n"
            "- 通用要求：同时兼容浅色/深色主题（使用 `bg-surface / bg-panel / border-line / text-ink / text-muted` 语义变量），保证桌面端与窄屏不发生横向溢出。"
        ),
    },
    {
        "category": "coding",
        "title": "后端双库兼容与扩展开发规范",
        "priority": 90,
        "content": (
            "- 新增数据库表统一放在独立 `backend/app/store/*_ext.py` 模块中，DDL 同时兼容 MySQL 8.4 InnoDB（使用 `VARCHAR(64)` / `LONGTEXT` / `TINYINT`）与 SQLite WAL。\n"
            "- 所有接口统一使用 `app.core.errors.err(...)` 抛标准错误码，写操作强制记录审计日志 `ctn.record_audit(...)`。\n"
            "- 任何涉及权限的接口必须通过 `require_perm` 或超管校验，禁止越权跨租户读写。"
        ),
    },
    {
        "category": "memory",
        "title": "产品演进共识与轻核心边界记忆",
        "priority": 85,
        "content": (
            "- 坚持「轻核心 + 强连接 + 严审批」：内置 MySQL 轻表开箱即用，重度外部 ERP/OCR/电子签通过可插拔 MCP 或标准连接器接入。\n"
            "- 多模型计费坚持「个人/企业 BYOK 与平台积分彻底解耦」，外部 API 失效时明确报错，绝不静默切回平台扣费。\n"
            "- 外部模型与开源组件保持松耦合、可随时替换，不绑定任何单一中转站或受限商业许可引擎。"
        ),
    },
]


def _now() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def init_evo_lab_schema(store, conn) -> None:
    store._exec(
        conn,
        """
        CREATE TABLE IF NOT EXISTS evo_lab_rules (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL DEFAULT '*',
            category VARCHAR(32) NOT NULL DEFAULT 'architecture',
            title VARCHAR(180) NOT NULL,
            content LONGTEXT NOT NULL,
            priority INTEGER NOT NULL DEFAULT 100,
            enabled TINYINT NOT NULL DEFAULT 1,
            is_builtin TINYINT NOT NULL DEFAULT 0,
            created_by VARCHAR(64) NOT NULL DEFAULT '',
            created_at VARCHAR(32) NOT NULL,
            updated_at VARCHAR(32) NOT NULL
        )
        """,
    ).close()

    store._exec(
        conn,
        """
        CREATE TABLE IF NOT EXISTS evo_lab_runs (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL DEFAULT '*',
            title VARCHAR(180) NOT NULL,
            goal LONGTEXT NOT NULL,
            scope_paths_json LONGTEXT NOT NULL,
            engine VARCHAR(32) NOT NULL DEFAULT 'direct_sandbox',
            model_source VARCHAR(32) NOT NULL DEFAULT 'platform',
            model_name VARCHAR(128) NOT NULL DEFAULT '',
            sandbox_mode VARCHAR(32) NOT NULL DEFAULT 'isolated_worktree',
            sandbox_dir VARCHAR(512) NOT NULL DEFAULT '',
            base_commit VARCHAR(64) NOT NULL DEFAULT '',
            status VARCHAR(24) NOT NULL DEFAULT 'queued',
            plan_summary LONGTEXT NOT NULL,
            steps_json LONGTEXT NOT NULL,
            changed_files_json LONGTEXT NOT NULL,
            diff_text LONGTEXT NOT NULL,
            checks_json LONGTEXT NOT NULL,
            redline_passed TINYINT NOT NULL DEFAULT 1,
            redline_findings_json LONGTEXT NOT NULL,
            error_text LONGTEXT NOT NULL,
            created_by VARCHAR(64) NOT NULL DEFAULT '',
            reviewed_by VARCHAR(64) NOT NULL DEFAULT '',
            reviewed_at VARCHAR(32) NOT NULL DEFAULT '',
            created_at VARCHAR(32) NOT NULL,
            updated_at VARCHAR(32) NOT NULL
        )
        """,
    ).close()


def _decode_rule(row: dict[str, Any] | None) -> dict[str, Any] | None:
    if not row:
        return None
    out = dict(row)
    out["enabled"] = bool(out.get("enabled", 1))
    out["is_builtin"] = bool(out.get("is_builtin", 0))
    out["priority"] = int(out.get("priority") or 0)
    return out


def _decode_run(row: dict[str, Any] | None) -> dict[str, Any] | None:
    if not row:
        return None
    out = dict(row)
    for col, key in (
        ("scope_paths_json", "scope_paths"),
        ("steps_json", "steps"),
        ("changed_files_json", "changed_files"),
        ("checks_json", "checks"),
        ("redline_findings_json", "redline_findings"),
    ):
        raw = out.pop(col, "[]")
        try:
            parsed = json.loads(raw) if isinstance(raw, str) else raw
            out[key] = parsed if isinstance(parsed, list) else []
        except Exception:
            out[key] = []
    out["redline_passed"] = bool(out.get("redline_passed", 1))
    return out


def ensure_default_evo_rules(store, *, tenant_id: str = "*") -> list[dict[str, Any]]:
    """首次进入沙箱研发实验室时自动预置 ArgiAI 核心规范与记忆。"""
    existing = list_evo_rules(store, tenant_id=tenant_id)
    if existing:
        return existing
    now = _now()
    with store._lock, store._conn() as conn:
        check = store._fetchall(conn, "SELECT id FROM evo_lab_rules WHERE tenant_id=? LIMIT 1", (tenant_id,))
        if not check:
            for item in DEFAULT_EVO_LAB_RULES:
                rid = f"ELR-{uuid4().hex[:10]}"
                store._exec(
                    conn,
                    """INSERT INTO evo_lab_rules
                       (id, tenant_id, category, title, content, priority, enabled, is_builtin, created_by, created_at, updated_at)
                       VALUES (?,?,?,?,?,?,1,1,'system',?,?)""",
                    (rid, tenant_id, item["category"], item["title"], item["content"], int(item["priority"]), now, now),
                ).close()
    return list_evo_rules(store, tenant_id=tenant_id)


def list_evo_rules(store, *, tenant_id: str = "*", enabled_only: bool = False) -> list[dict[str, Any]]:
    sql = "SELECT * FROM evo_lab_rules WHERE tenant_id=?"
    params: list[Any] = [tenant_id]
    if enabled_only:
        sql += " AND enabled=1"
    sql += " ORDER BY priority DESC, updated_at DESC, id ASC"
    with store._conn() as conn:
        rows = store._fetchall(conn, sql, tuple(params))
    return [_decode_rule(r) for r in rows if r]


def get_evo_rule(store, rule_id: str) -> dict[str, Any] | None:
    with store._conn() as conn:
        row = store._fetchone(conn, "SELECT * FROM evo_lab_rules WHERE id=?", (rule_id,))
    return _decode_rule(row)


def create_evo_rule(
    store,
    *,
    tenant_id: str = "*",
    category: str,
    title: str,
    content: str,
    priority: int = 80,
    enabled: bool = True,
    created_by: str = "",
) -> dict[str, Any]:
    rid = f"ELR-{uuid4().hex[:10]}"
    now = _now()
    with store._lock, store._conn() as conn:
        store._exec(
            conn,
            """INSERT INTO evo_lab_rules
               (id, tenant_id, category, title, content, priority, enabled, is_builtin, created_by, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,0,?,?,?)""",
            (rid, tenant_id, category[:32], title[:180], content, int(priority), 1 if enabled else 0, created_by[:64], now, now),
        ).close()
        row = store._fetchone(conn, "SELECT * FROM evo_lab_rules WHERE id=?", (rid,))
    return _decode_rule(row) or {}


def update_evo_rule(store, rule_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    allowed = {"category", "title", "content", "priority", "enabled"}
    cols: dict[str, Any] = {}
    for k, v in patch.items():
        if k not in allowed or v is None:
            continue
        if k == "enabled":
            cols[k] = 1 if bool(v) else 0
        elif k == "priority":
            cols[k] = int(v)
        else:
            cols[k] = str(v)
    if not cols:
        return get_evo_rule(store, rule_id)
    sets = ", ".join(f"{k}=?" for k in cols)
    with store._lock, store._conn() as conn:
        cur = store._exec(conn, f"UPDATE evo_lab_rules SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _now(), rule_id))
        changed = cur.rowcount
        cur.close()
        if not changed:
            return None
        row = store._fetchone(conn, "SELECT * FROM evo_lab_rules WHERE id=?", (rule_id,))
    return _decode_rule(row)


def delete_evo_rule(store, rule_id: str) -> bool:
    with store._lock, store._conn() as conn:
        cur = store._exec(conn, "DELETE FROM evo_lab_rules WHERE id=?", (rule_id,))
        ok = cur.rowcount > 0
        cur.close()
    return ok


def create_evo_run(store, data: dict[str, Any]) -> dict[str, Any]:
    rid = data.get("id") or f"ELRUN-{uuid4().hex[:10]}"
    now = _now()
    with store._lock, store._conn() as conn:
        store._exec(
            conn,
            """INSERT INTO evo_lab_runs
               (id, tenant_id, title, goal, scope_paths_json, engine, model_source, model_name,
                sandbox_mode, sandbox_dir, base_commit, status, plan_summary, steps_json,
                changed_files_json, diff_text, checks_json, redline_passed, redline_findings_json,
                error_text, created_by, reviewed_by, reviewed_at, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                rid,
                str(data.get("tenant_id") or "*"),
                str(data.get("title") or "沙箱研发演进")[:180],
                str(data.get("goal") or ""),
                json.dumps(data.get("scope_paths") or [], ensure_ascii=False),
                str(data.get("engine") or "direct_sandbox")[:32],
                str(data.get("model_source") or "platform")[:32],
                str(data.get("model_name") or "")[:128],
                str(data.get("sandbox_mode") or "isolated_worktree")[:32],
                str(data.get("sandbox_dir") or "")[:512],
                str(data.get("base_commit") or "")[:64],
                str(data.get("status") or "queued")[:24],
                str(data.get("plan_summary") or ""),
                json.dumps(data.get("steps") or [], ensure_ascii=False),
                json.dumps(data.get("changed_files") or [], ensure_ascii=False),
                str(data.get("diff_text") or ""),
                json.dumps(data.get("checks") or [], ensure_ascii=False),
                1 if data.get("redline_passed", True) else 0,
                json.dumps(data.get("redline_findings") or [], ensure_ascii=False),
                str(data.get("error_text") or ""),
                str(data.get("created_by") or "")[:64],
                str(data.get("reviewed_by") or "")[:64],
                str(data.get("reviewed_at") or "")[:32],
                now,
                now,
            ),
        ).close()
        row = store._fetchone(conn, "SELECT * FROM evo_lab_runs WHERE id=?", (rid,))
    return _decode_run(row) or {}


def get_evo_run(store, run_id: str) -> dict[str, Any] | None:
    with store._conn() as conn:
        row = store._fetchone(conn, "SELECT * FROM evo_lab_runs WHERE id=?", (run_id,))
    return _decode_run(row)


def list_evo_runs(store, *, tenant_id: str = "*", status: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
    sql = "SELECT * FROM evo_lab_runs WHERE tenant_id=?"
    params: list[Any] = [tenant_id]
    if status:
        sql += " AND status=?"
        params.append(status)
    sql += " ORDER BY created_at DESC, id DESC LIMIT ?"
    params.append(max(1, min(200, int(limit))))
    with store._conn() as conn:
        rows = store._fetchall(conn, sql, tuple(params))
    return [_decode_run(r) for r in rows if r]


def update_evo_run(store, run_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    json_map = {
        "scope_paths": "scope_paths_json",
        "steps": "steps_json",
        "changed_files": "changed_files_json",
        "checks": "checks_json",
        "redline_findings": "redline_findings_json",
    }
    direct_cols = {
        "title", "goal", "engine", "model_source", "model_name", "sandbox_mode",
        "sandbox_dir", "base_commit", "status", "plan_summary", "diff_text",
        "redline_passed", "error_text", "reviewed_by", "reviewed_at",
    }
    cols: dict[str, Any] = {}
    for k, v in patch.items():
        if v is None:
            continue
        if k in json_map:
            cols[json_map[k]] = json.dumps(v, ensure_ascii=False)
        elif k in direct_cols:
            if k == "redline_passed":
                cols[k] = 1 if bool(v) else 0
            else:
                cols[k] = str(v)
    if not cols:
        return get_evo_run(store, run_id)
    sets = ", ".join(f"{k}=?" for k in cols)
    with store._lock, store._conn() as conn:
        cur = store._exec(conn, f"UPDATE evo_lab_runs SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _now(), run_id))
        changed = cur.rowcount
        cur.close()
        if not changed:
            return None
        row = store._fetchone(conn, "SELECT * FROM evo_lab_runs WHERE id=?", (run_id,))
    return _decode_run(row)


def delete_evo_run(store, run_id: str) -> bool:
    with store._lock, store._conn() as conn:
        cur = store._exec(conn, "DELETE FROM evo_lab_runs WHERE id=?", (run_id,))
        ok = cur.rowcount > 0
        cur.close()
    return ok
