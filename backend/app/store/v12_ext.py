"""Schema v12 增量持久化扩展：
- Batch 1: pack_demo_state（跨境电商等行业包一键体验 Demo 交互状态）
- Batch 2: user_model_providers / user_model_preferences（个人自有 API BYOK 与多模型/多模态策略）
- Batch 3: projects / project_deliverables（项目-对话-任务-交付物版本体系与授权聚合包任务视图）
- Batch 4: agent_team_runs（数字员工团队 / 多智能体协作编排与结果汇总）

作为 Mixin 混入 SqliteStore，100% 兼容 MySQL 8.4（PyMySQL）与本地 SQLite WAL。
"""
from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from typing import Any

from app.core.errors import err
from app.core.rbac import DEFAULT_TENANT_ID, Principal

V12_TABLES = (
    "pack_demo_state",
    "user_model_providers",
    "user_model_preferences",
    "projects",
    "project_deliverables",
    "pack_demo_archives",
    "agent_team_runs",
)

_V12_SCHEMA = {
    "pack_demo_state": """
        id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        pack_slug VARCHAR(64) NOT NULL,
        state_json LONGTEXT NOT NULL,
        updated_at VARCHAR(32) NOT NULL,
        UNIQUE(tenant_id, pack_slug)""",
    "user_model_providers": """
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        tenant_id VARCHAR(64) NOT NULL,
        name VARCHAR(128) NOT NULL,
        provider_type VARCHAR(32) NOT NULL DEFAULT 'openai',
        base_url VARCHAR(512) NOT NULL,
        api_key TEXT NOT NULL,
        default_model VARCHAR(128) NOT NULL DEFAULT '',
        models_json LONGTEXT NOT NULL,
        capabilities_json TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at VARCHAR(32) NOT NULL,
        updated_at VARCHAR(32) NOT NULL""",
    "user_model_preferences": """
        user_id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        source_mode VARCHAR(24) NOT NULL DEFAULT 'platform',
        strategy VARCHAR(24) NOT NULL DEFAULT 'auto',
        manual_model_key VARCHAR(160) NOT NULL DEFAULT '',
        allow_platform_fallback INTEGER NOT NULL DEFAULT 0,
        multimodal_slots_json TEXT NOT NULL,
        updated_at VARCHAR(32) NOT NULL""",
    "projects": """
        id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL,
        name VARCHAR(128) NOT NULL,
        description TEXT NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'active',
        color VARCHAR(24) NOT NULL DEFAULT '#6366F1',
        kb_space_id VARCHAR(64) NOT NULL DEFAULT '',
        member_ids_json TEXT NOT NULL,
        bot_ids_json TEXT NOT NULL,
        created_at VARCHAR(32) NOT NULL,
        updated_at VARCHAR(32) NOT NULL,
        deleted_at VARCHAR(32)""",
    "project_deliverables": """
        id VARCHAR(64) PRIMARY KEY,
        project_id VARCHAR(64) NOT NULL,
        tenant_id VARCHAR(64) NOT NULL,
        task_id VARCHAR(64) NOT NULL DEFAULT '',
        session_id VARCHAR(64) NOT NULL DEFAULT '',
        title VARCHAR(200) NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        kind VARCHAR(32) NOT NULL DEFAULT 'report',
        content LONGTEXT NOT NULL,
        file_path VARCHAR(255) NOT NULL DEFAULT '',
        created_by VARCHAR(64) NOT NULL DEFAULT '',
        created_at VARCHAR(32) NOT NULL""",
    "pack_demo_archives": """
        project_deliverable_id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        pack_slug VARCHAR(64) NOT NULL,
        deliverable_id VARCHAR(64) NOT NULL,
        revision INTEGER NOT NULL,
        source_json LONGTEXT NOT NULL,
        UNIQUE(tenant_id, pack_slug, deliverable_id, revision)""",
    "agent_team_runs": """
        id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        project_id VARCHAR(64) NOT NULL DEFAULT '',
        session_id VARCHAR(64) NOT NULL DEFAULT '',
        task_id VARCHAR(64) NOT NULL DEFAULT '',
        channel_id VARCHAR(64) NOT NULL DEFAULT '',
        lead_bot_id VARCHAR(64) NOT NULL DEFAULT '',
        member_bot_ids_json TEXT NOT NULL,
        goal TEXT NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'running',
        plan_json LONGTEXT NOT NULL,
        worker_outputs_json LONGTEXT NOT NULL,
        review_output LONGTEXT NOT NULL,
        final_synthesis LONGTEXT NOT NULL,
        billing_source VARCHAR(32) NOT NULL DEFAULT 'platform_credits',
        created_by VARCHAR(64) NOT NULL DEFAULT '',
        created_at VARCHAR(32) NOT NULL,
        completed_at VARCHAR(32) NOT NULL DEFAULT ''""",
}

DEFAULT_MULTIMODAL_SLOTS: dict[str, str] = {
    "text_chat": "",
    "deep_reasoning": "",
    "vision_image": "",
    "video": "",
    "audio_speech": "",
    "embedding": "",
}


def _v12_now() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _mask_secret(raw: str) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "••••" + s[-2:]
    return f"{s[:4]}••••{s[-4:]}"


def _loads_list(raw: Any) -> list[Any]:
    if isinstance(raw, list):
        return raw
    try:
        v = json.loads(raw or "[]")
        return v if isinstance(v, list) else []
    except Exception:
        return []


def _loads_dict(raw: Any) -> dict[str, Any]:
    if isinstance(raw, dict):
        return raw
    try:
        v = json.loads(raw or "{}")
        return v if isinstance(v, dict) else {}
    except Exception:
        return {}


class V12StoreMixin:
    """Schema v12 统一数据访问层（行业包 Demo、个人 BYOK 与策略、项目交付物、多智能体团队运行记录）。"""

    def _init_v12_schema(self, conn) -> None:
        suffix = (
            " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
            if self.dialect == "mysql"
            else ""
        )
        for table, columns in _V12_SCHEMA.items():
            cur = self._exec(conn, f"CREATE TABLE IF NOT EXISTS {table} ({columns}){suffix}")
            cur.close()

    # ============================================================
    # Batch 1 · Industry Pack Interactive Demo State
    # ============================================================
    def get_pack_demo_state(self, tenant_id: str, pack_slug: str) -> dict[str, Any] | None:
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        with self._conn() as conn:
            row = self._fetchone(
                conn,
                "SELECT state_json, updated_at FROM pack_demo_state WHERE tenant_id=? AND pack_slug=?",
                (tid, pack_slug),
            )
        if not row:
            return None
        state = _loads_dict(row.get("state_json"))
        state["updated_at"] = row.get("updated_at") or _v12_now()
        return state

    def save_pack_demo_state(self, tenant_id: str, pack_slug: str, state: dict[str, Any]) -> dict[str, Any]:
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        now = _v12_now()
        clean = dict(state)
        clean["updated_at"] = now
        payload = json.dumps(clean, ensure_ascii=False)
        rid = f"PDEMO-{uuid.uuid4().hex[:10]}"
        with self._lock, self._conn() as conn:
            existing = self._fetchone(
                conn,
                "SELECT id FROM pack_demo_state WHERE tenant_id=? AND pack_slug=?",
                (tid, pack_slug),
            )
            if existing:
                cur = self._exec(
                    conn,
                    "UPDATE pack_demo_state SET state_json=?, updated_at=? WHERE id=?",
                    (payload, now, existing["id"]),
                )
            else:
                cur = self._exec(
                    conn,
                    "INSERT INTO pack_demo_state(id, tenant_id, pack_slug, state_json, updated_at) VALUES(?,?,?,?,?)",
                    (rid, tid, pack_slug, payload, now),
                )
            if self.dialect == "mysql":
                cur.close()
        return clean

    def delete_pack_demo_state(self, tenant_id: str, pack_slug: str) -> None:
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "DELETE FROM pack_demo_state WHERE tenant_id=? AND pack_slug=?",
                (tid, pack_slug),
            )
            if self.dialect == "mysql":
                cur.close()

    # ============================================================
    # Batch 2 · User Personal API Providers (BYOK) & Preferences
    # ============================================================
    def _serialize_user_provider(self, row: dict[str, Any], *, include_secret: bool = False) -> dict[str, Any]:
        raw_key = str(row.get("api_key") or "")
        out = {
            "id": row["id"],
            "user_id": row["user_id"],
            "tenant_id": row["tenant_id"],
            "name": row["name"],
            "provider_type": row.get("provider_type") or "openai",
            "base_url": row["base_url"],
            "api_key_masked": _mask_secret(raw_key),
            "has_key": bool(raw_key.strip()),
            "default_model": row.get("default_model") or "",
            "models": _loads_list(row.get("models_json")),
            "capabilities": _loads_list(row.get("capabilities_json")),
            "is_default": bool(row.get("is_default")),
            "enabled": bool(row.get("enabled", 1)),
            "created_at": row.get("created_at") or "",
            "updated_at": row.get("updated_at") or "",
        }
        if include_secret:
            out["api_key"] = raw_key
        return out

    def list_user_model_providers(
        self,
        user_id: str,
        *,
        tenant_id: str | None = None,
        enabled_only: bool = False,
        include_secret: bool = False,
    ) -> list[dict[str, Any]]:
        sql = "SELECT * FROM user_model_providers WHERE user_id=?"
        args: list[Any] = [user_id]
        if tenant_id:
            sql += " AND tenant_id=?"
            args.append(tenant_id)
        if enabled_only:
            sql += " AND enabled=1"
        sql += " ORDER BY is_default DESC, created_at ASC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [self._serialize_user_provider(r, include_secret=include_secret) for r in rows]

    def get_user_model_provider(
        self,
        provider_id: str,
        *,
        user_id: str | None = None,
        include_secret: bool = False,
    ) -> dict[str, Any] | None:
        sql = "SELECT * FROM user_model_providers WHERE id=?"
        args: list[Any] = [provider_id]
        if user_id:
            sql += " AND user_id=?"
            args.append(user_id)
        with self._conn() as conn:
            row = self._fetchone(conn, sql, args)
        return self._serialize_user_provider(row, include_secret=include_secret) if row else None

    def create_user_model_provider(
        self,
        user_id: str,
        tenant_id: str,
        data: dict[str, Any],
    ) -> dict[str, Any]:
        pid = f"UMP-{uuid.uuid4().hex[:10]}"
        now = _v12_now()
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        models = [str(m).strip() for m in (data.get("models") or []) if str(m).strip()]
        default_model = str(data.get("default_model") or (models[0] if models else "")).strip()
        if default_model and default_model not in models:
            models.insert(0, default_model)
        caps = [str(c).strip() for c in (data.get("capabilities") or ["text_chat"]) if str(c).strip()]
        is_default = 1 if data.get("is_default") else 0
        enabled = 0 if data.get("enabled") is False else 1
        with self._lock, self._conn() as conn:
            existing = self._fetchall(conn, "SELECT id FROM user_model_providers WHERE user_id=?", (user_id,))
            if not existing:
                is_default = 1
            if is_default:
                c0 = self._exec(conn, "UPDATE user_model_providers SET is_default=0 WHERE user_id=?", (user_id,))
                if self.dialect == "mysql":
                    c0.close()
            cur = self._exec(
                conn,
                "INSERT INTO user_model_providers("
                "id, user_id, tenant_id, name, provider_type, base_url, api_key, default_model, "
                "models_json, capabilities_json, is_default, enabled, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    pid,
                    user_id,
                    tid,
                    str(data.get("name") or "个人 API 通道").strip()[:120],
                    str(data.get("provider_type") or "openai").strip()[:32],
                    str(data.get("base_url") or "").strip().rstrip("/"),
                    str(data.get("api_key") or "").strip(),
                    default_model,
                    json.dumps(models, ensure_ascii=False),
                    json.dumps(caps, ensure_ascii=False),
                    is_default,
                    enabled,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_user_model_provider(pid, user_id=user_id)  # type: ignore[return-value]

    def update_user_model_provider(
        self,
        provider_id: str,
        user_id: str,
        patch: dict[str, Any],
    ) -> dict[str, Any] | None:
        cur_item = self.get_user_model_provider(provider_id, user_id=user_id, include_secret=True)
        if not cur_item:
            return None
        updates: dict[str, Any] = {}
        if "name" in patch and patch["name"] is not None:
            updates["name"] = str(patch["name"]).strip()[:120] or cur_item["name"]
        if "provider_type" in patch and patch["provider_type"] is not None:
            updates["provider_type"] = str(patch["provider_type"]).strip()[:32]
        if "base_url" in patch and patch["base_url"] is not None:
            updates["base_url"] = str(patch["base_url"]).strip().rstrip("/")
        if "api_key" in patch and patch["api_key"] is not None:
            raw_k = str(patch["api_key"]).strip()
            if raw_k and not raw_k.startswith("••"):
                updates["api_key"] = raw_k
        models = cur_item["models"]
        if "models" in patch and patch["models"] is not None:
            models = [str(m).strip() for m in patch["models"] if str(m).strip()]
            updates["models_json"] = json.dumps(models, ensure_ascii=False)
        if "default_model" in patch and patch["default_model"] is not None:
            dm = str(patch["default_model"]).strip()
            updates["default_model"] = dm
            if dm and dm not in models:
                models = [dm, *models]
                updates["models_json"] = json.dumps(models, ensure_ascii=False)
        if "capabilities" in patch and patch["capabilities"] is not None:
            caps = [str(c).strip() for c in patch["capabilities"] if str(c).strip()]
            updates["capabilities_json"] = json.dumps(caps, ensure_ascii=False)
        if "enabled" in patch and patch["enabled"] is not None:
            updates["enabled"] = 1 if patch["enabled"] else 0
        set_default = bool(patch.get("is_default")) if "is_default" in patch else False
        if "is_default" in patch and patch["is_default"] is not None:
            updates["is_default"] = 1 if set_default else 0
        if not updates:
            return self.get_user_model_provider(provider_id, user_id=user_id)
        updates["updated_at"] = _v12_now()
        sets = ", ".join(f"{k}=?" for k in updates)
        with self._lock, self._conn() as conn:
            if set_default:
                c0 = self._exec(conn, "UPDATE user_model_providers SET is_default=0 WHERE user_id=?", (user_id,))
                if self.dialect == "mysql":
                    c0.close()
            c1 = self._exec(
                conn,
                f"UPDATE user_model_providers SET {sets} WHERE id=? AND user_id=?",
                (*updates.values(), provider_id, user_id),
            )
            if self.dialect == "mysql":
                c1.close()
        return self.get_user_model_provider(provider_id, user_id=user_id)

    def delete_user_model_provider(self, provider_id: str, user_id: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "DELETE FROM user_model_providers WHERE id=? AND user_id=?",
                (provider_id, user_id),
            )
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    def get_user_model_preferences(self, user_id: str, tenant_id: str = DEFAULT_TENANT_ID) -> dict[str, Any]:
        with self._conn() as conn:
            row = self._fetchone(conn, "SELECT * FROM user_model_preferences WHERE user_id=?", (user_id,))
        if not row:
            return {
                "user_id": user_id,
                "tenant_id": tenant_id or DEFAULT_TENANT_ID,
                "source_mode": "platform",
                "strategy": "auto",
                "manual_model_key": "",
                "allow_platform_fallback": False,
                "multimodal_slots": dict(DEFAULT_MULTIMODAL_SLOTS),
                "updated_at": "",
            }
        slots = {**DEFAULT_MULTIMODAL_SLOTS, **_loads_dict(row.get("multimodal_slots_json"))}
        return {
            "user_id": row["user_id"],
            "tenant_id": row["tenant_id"],
            "source_mode": row.get("source_mode") or "platform",
            "strategy": row.get("strategy") or "auto",
            "manual_model_key": row.get("manual_model_key") or "",
            "allow_platform_fallback": bool(row.get("allow_platform_fallback", 0)),
            "multimodal_slots": slots,
            "updated_at": row.get("updated_at") or "",
        }

    def save_user_model_preferences(
        self,
        user_id: str,
        tenant_id: str,
        patch: dict[str, Any],
    ) -> dict[str, Any]:
        cur = self.get_user_model_preferences(user_id, tenant_id)
        source_mode = str(patch.get("source_mode") or cur["source_mode"]).strip().lower()
        if source_mode not in ("platform", "tenant", "personal"):
            source_mode = "platform"
        strategy = str(patch.get("strategy") or cur["strategy"]).strip().lower()
        if strategy not in ("auto", "cost", "quality", "speed", "manual", "custom"):
            strategy = "auto"
        manual_model_key = (
            str(patch["manual_model_key"]).strip()
            if "manual_model_key" in patch and patch["manual_model_key"] is not None
            else cur["manual_model_key"]
        )
        allow_fallback = (
            bool(patch["allow_platform_fallback"])
            if "allow_platform_fallback" in patch and patch["allow_platform_fallback"] is not None
            else cur["allow_platform_fallback"]
        )
        slots = dict(cur["multimodal_slots"])
        if isinstance(patch.get("multimodal_slots"), dict):
            for k in DEFAULT_MULTIMODAL_SLOTS:
                if k in patch["multimodal_slots"] and patch["multimodal_slots"][k] is not None:
                    slots[k] = str(patch["multimodal_slots"][k]).strip()
        now = _v12_now()
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        with self._lock, self._conn() as conn:
            self._upsert(
                conn,
                "user_model_preferences",
                [
                    "user_id",
                    "tenant_id",
                    "source_mode",
                    "strategy",
                    "manual_model_key",
                    "allow_platform_fallback",
                    "multimodal_slots_json",
                    "updated_at",
                ],
                (
                    user_id,
                    tid,
                    source_mode,
                    strategy,
                    manual_model_key,
                    1 if allow_fallback else 0,
                    json.dumps(slots, ensure_ascii=False),
                    now,
                ),
                ["user_id"],
            )
        return self.get_user_model_preferences(user_id, tid)

    # ============================================================
    # Batch 3 · Unified Projects & Versioned Deliverables
    # ============================================================
    def _serialize_project(self, row: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": row["id"],
            "tenant_id": row["tenant_id"],
            "owner_id": row["owner_id"],
            "name": row["name"],
            "description": row.get("description") or "",
            "status": row.get("status") or "active",
            "color": row.get("color") or "#6366F1",
            "kb_space_id": row.get("kb_space_id") or "",
            "member_ids": _loads_list(row.get("member_ids_json")),
            "bot_ids": _loads_list(row.get("bot_ids_json")),
            "created_at": row.get("created_at") or "",
            "updated_at": row.get("updated_at") or "",
        }

    def list_projects(
        self,
        tenant_id: str,
        *,
        status: str | None = None,
        q: str = "",
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        sql = "SELECT * FROM projects WHERE tenant_id=? AND deleted_at IS NULL"
        args: list[Any] = [tid]
        if status:
            sql += " AND status=?"
            args.append(status)
        if q.strip():
            sql += " AND (name LIKE ? OR description LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat])
        sql += " ORDER BY updated_at DESC LIMIT ?"
        args.append(max(1, min(300, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [self._serialize_project(r) for r in rows]

    def get_project(self, project_id: str, *, tenant_id: str | None = None) -> dict[str, Any] | None:
        sql = "SELECT * FROM projects WHERE id=? AND deleted_at IS NULL"
        args: list[Any] = [project_id]
        if tenant_id:
            sql += " AND tenant_id=?"
            args.append(tenant_id)
        with self._conn() as conn:
            row = self._fetchone(conn, sql, args)
        return self._serialize_project(row) if row else None

    def create_project(self, tenant_id: str, owner_id: str, data: dict[str, Any]) -> dict[str, Any]:
        pid = f"PRJ-{uuid.uuid4().hex[:10]}"
        now = _v12_now()
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        members = [str(m).strip() for m in (data.get("member_ids") or []) if str(m).strip()]
        if owner_id and owner_id not in members:
            members.insert(0, owner_id)
        bots = [str(b).strip() for b in (data.get("bot_ids") or []) if str(b).strip()]
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO projects(id, tenant_id, owner_id, name, description, status, color, "
                "kb_space_id, member_ids_json, bot_ids_json, created_at, updated_at, deleted_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,NULL)",
                (
                    pid,
                    tid,
                    owner_id or "owner",
                    str(data.get("name") or "未命名项目").strip()[:120],
                    str(data.get("description") or "").strip(),
                    "active",
                    str(data.get("color") or "#6366F1").strip()[:24],
                    str(data.get("kb_space_id") or "").strip()[:64],
                    json.dumps(members, ensure_ascii=False),
                    json.dumps(bots, ensure_ascii=False),
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_project(pid, tenant_id=tid)  # type: ignore[return-value]

    def update_project(self, project_id: str, tenant_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cur_p = self.get_project(project_id, tenant_id=tenant_id)
        if not cur_p:
            return None
        updates: dict[str, Any] = {}
        for k in ("name", "description", "status", "color", "kb_space_id"):
            if k in patch and patch[k] is not None:
                updates[k] = str(patch[k]).strip()
        if "member_ids" in patch and patch["member_ids"] is not None:
            updates["member_ids_json"] = json.dumps(
                [str(m).strip() for m in patch["member_ids"] if str(m).strip()], ensure_ascii=False
            )
        if "bot_ids" in patch and patch["bot_ids"] is not None:
            updates["bot_ids_json"] = json.dumps(
                [str(b).strip() for b in patch["bot_ids"] if str(b).strip()], ensure_ascii=False
            )
        if not updates:
            return cur_p
        updates["updated_at"] = _v12_now()
        sets = ", ".join(f"{k}=?" for k in updates)
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                f"UPDATE projects SET {sets} WHERE id=? AND tenant_id=?",
                (*updates.values(), project_id, tenant_id),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_project(project_id, tenant_id=tenant_id)

    def delete_project(self, project_id: str, tenant_id: str) -> bool:
        now = _v12_now()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE projects SET deleted_at=?, updated_at=? WHERE id=? AND tenant_id=? AND deleted_at IS NULL",
                (now, now, project_id, tenant_id),
            )
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    def list_project_deliverables(
        self,
        project_id: str,
        tenant_id: str,
        *,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        with self._conn() as conn:
            rows = self._fetchall(
                conn,
                """SELECT d.*, a.source_json FROM project_deliverables d
                   LEFT JOIN pack_demo_archives a ON a.project_deliverable_id=d.id AND a.tenant_id=d.tenant_id
                   WHERE d.project_id=? AND d.tenant_id=?
                   ORDER BY d.created_at DESC, d.version DESC LIMIT ?""",
                (project_id, tenant_id, max(1, min(200, limit))),
            )
        for row in rows:
            source = row.pop("source_json")
            if source:
                row["pack_source"] = _loads_dict(source)
        return rows

    def create_project_deliverable(
        self,
        project_id: str,
        tenant_id: str,
        data: dict[str, Any],
    ) -> dict[str, Any]:
        with self.pack_task_tx() as conn:
            return self._create_project_deliverable(conn, project_id, tenant_id, data)

    def _create_project_deliverable(self, conn, project_id, tenant_id, data, *, pack_source=None):
        # 同一项目的版本分配和审批一起提交，避免人工上传与行业包同时抢占版本号。
        project = self._fetchone(
            conn,
            "SELECT status FROM projects WHERE id=? AND tenant_id=? AND deleted_at IS NULL" + self._pack_for_update,
            (project_id, tenant_id),
        )
        if not project:
            raise err("NOT_FOUND", "项目不存在")
        if pack_source and project["status"] != "active":
            raise err("PACK_STATE_CONFLICT", "项目已归档，无法写入获批稿件", status=409)
        did = f"DLV-{uuid.uuid4().hex[:10]}"
        now = _v12_now()
        title = str(data.get("title") or "项目交付物").strip()[:190]
        prev = self._fetchone(
            conn,
            "SELECT MAX(version) AS mv FROM project_deliverables WHERE project_id=? AND tenant_id=? AND title=?",
            (project_id, tenant_id, title),
        )
        next_ver = max(int((prev or {}).get("mv") or 0) + 1, (pack_source or {}).get("revision", 1))
        self._exec(
            conn,
            "INSERT INTO project_deliverables("
            "id, project_id, tenant_id, task_id, session_id, title, version, kind, content, file_path, created_by, created_at) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                did, project_id, tenant_id, str(data.get("task_id") or ""), str(data.get("session_id") or ""),
                title, next_ver, str(data.get("kind") or "report")[:32], str(data.get("content") or ""),
                str(data.get("file_path") or "")[:250], str(data.get("created_by") or ""), now,
            ),
        ).close()
        if pack_source:
            self._exec(
                conn,
                """INSERT INTO pack_demo_archives
                   (project_deliverable_id,tenant_id,pack_slug,deliverable_id,revision,source_json)
                   VALUES(?,?,?,?,?,?)""",
                (did, tenant_id, pack_source["pack_slug"], pack_source["deliverable_id"],
                 pack_source["revision"], json.dumps(pack_source, ensure_ascii=False)),
            ).close()
        self._exec(
            conn, "UPDATE projects SET updated_at=? WHERE id=? AND tenant_id=?", (now, project_id, tenant_id)
        ).close()
        return self._fetchone(conn, "SELECT * FROM project_deliverables WHERE id=?", (did,))

    def list_authorized_pack_tasks_summary(
        self,
        principal: Principal,
        *,
        status: str | None = None,
        q: str = "",
        project_id: str = "",
        limit: int = 50,
        im_enabled: bool = True,
    ) -> list[dict[str, Any]]:
        """只读汇总本人参与的任务。先按空间、角色与生效状态过滤，再截取结果。"""
        from app.store.pack_demo_sync import demo_task_summaries

        uid = principal.user_id
        now = _v12_now()
        args = [now, now, principal.tenant_id, uid, uid, uid]
        sql = """SELECT * FROM (
                    SELECT t.id, t.title, t.project_id, t.workspace_id, t.pack_instance_id, t.updated_at, t.created_at,
                           i.actor_id, i.approver_id, i.revision, pi.approver_id AS current_approver,
                           pi.pack_id, pi.version, pd.name AS pack_name, w.name AS workspace_name,
                           CASE WHEN t.status='WAITING_APPROVAL' AND
                             (i.expires_at<=? OR i.status<>'WAITING_APPROVAL' OR e.status<>'active'
                              OR (e.expires_at<>'' AND e.expires_at<=?) OR pi.version<>e.version)
                             THEN 'INVALIDATED' ELSE t.status END AS status
                    FROM tasks t
                    JOIN pack_approval_intents i ON i.id=t.approval_intent_id AND i.task_id=t.id AND i.tenant_id=t.tenant_id
                    JOIN pack_instance pi ON pi.id=t.pack_instance_id AND pi.tenant_id=t.tenant_id
                         AND pi.workspace_id=t.workspace_id AND pi.entitlement_id=i.entitlement_id
                    JOIN pack_entitlement e ON e.id=pi.entitlement_id AND e.tenant_id=t.tenant_id AND e.pack_id=pi.pack_id
                    JOIN pack_definition pd ON pd.id=pi.pack_id
                    JOIN pack_workspace w ON w.id=t.workspace_id AND w.tenant_id=t.tenant_id
                    WHERE t.tenant_id=? AND t.pack_instance_id<>'' AND t.deleted_at IS NULL
                      AND (i.actor_id=? OR i.approver_id=?)
                      AND (w.is_default=1 OR EXISTS (
                        SELECT 1 FROM pack_workspace_member m
                        WHERE m.tenant_id=w.tenant_id AND m.workspace_id=w.id AND m.user_id=?
                      ))
                ) summary WHERE 1=1"""
        if project_id:
            sql += " AND project_id=?"
            args.append(project_id.strip())
        key = (status or "").strip().upper()
        aliases = {"PENDING": "WAITING_APPROVAL", "DONE": "SUCCEEDED", "CANCELLED": "INVALIDATED"}
        if key:
            sql += " AND UPPER(status)=?"
            args.append(aliases.get(key, key))
        if q.strip():
            sql += " AND (title LIKE ? OR pack_name LIKE ? OR workspace_name LIKE ? OR id LIKE ?)"
            args.extend([f"%{q.strip()}%"] * 4)
        sql += " ORDER BY updated_at DESC, id DESC LIMIT ?"
        cap = max(1, min(100, limit))
        args.append(cap)
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        for row in rows:
            actor = row.pop("actor_id") == uid
            reviewer = row.pop("approver_id") == uid
            designated = row.pop("current_approver") == uid
            can_approve = reviewer and designated and principal.has_perm("approval.decide") and row["status"] == "WAITING_APPROVAL"
            row.update(
                is_initiator=actor, is_approver=reviewer, can_approve=can_approve,
                role="approver" if can_approve or not actor else "initiator",
            )
        rows.extend(demo_task_summaries(
            self, principal, status="APPROVED" if key == "DONE" else aliases.get(key, key),
            q=q.strip(), project_id=project_id.strip(), im_enabled=im_enabled,
        ))
        rows.sort(key=lambda row: (row["updated_at"], row["id"]), reverse=True)
        return rows[:cap]

    # ============================================================
    # Batch 4 · Multi-Agent Team Collaboration Runs
    # ============================================================
    def _serialize_team_run(self, row: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": row["id"],
            "tenant_id": row["tenant_id"],
            "project_id": row.get("project_id") or "",
            "session_id": row.get("session_id") or "",
            "task_id": row.get("task_id") or "",
            "channel_id": row.get("channel_id") or "",
            "lead_bot_id": row.get("lead_bot_id") or "",
            "member_bot_ids": _loads_list(row.get("member_bot_ids_json")),
            "goal": row.get("goal") or "",
            "status": row.get("status") or "running",
            "plan": _loads_list(row.get("plan_json")),
            "worker_outputs": _loads_list(row.get("worker_outputs_json")),
            "review_output": row.get("review_output") or "",
            "final_synthesis": row.get("final_synthesis") or "",
            "billing_source": row.get("billing_source") or "platform_credits",
            "created_by": row.get("created_by") or "",
            "created_at": row.get("created_at") or "",
            "completed_at": row.get("completed_at") or "",
        }

    def create_agent_team_run(self, tenant_id: str, data: dict[str, Any]) -> dict[str, Any]:
        rid = f"TEAM-{uuid.uuid4().hex[:10]}"
        now = _v12_now()
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO agent_team_runs("
                "id, tenant_id, project_id, session_id, task_id, channel_id, lead_bot_id, member_bot_ids_json, "
                "goal, status, plan_json, worker_outputs_json, review_output, final_synthesis, billing_source, "
                "created_by, created_at, completed_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    rid,
                    tid,
                    str(data.get("project_id") or ""),
                    str(data.get("session_id") or ""),
                    str(data.get("task_id") or ""),
                    str(data.get("channel_id") or ""),
                    str(data.get("lead_bot_id") or ""),
                    json.dumps(data.get("member_bot_ids") or [], ensure_ascii=False),
                    str(data.get("goal") or ""),
                    str(data.get("status") or "running"),
                    json.dumps(data.get("plan") or [], ensure_ascii=False),
                    json.dumps(data.get("worker_outputs") or [], ensure_ascii=False),
                    str(data.get("review_output") or ""),
                    str(data.get("final_synthesis") or ""),
                    str(data.get("billing_source") or "platform_credits"),
                    str(data.get("created_by") or ""),
                    now,
                    str(data.get("completed_at") or ""),
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_agent_team_run(rid, tenant_id=tid)  # type: ignore[return-value]

    def update_agent_team_run(self, run_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        updates: dict[str, Any] = {}
        for k in ("status", "review_output", "final_synthesis", "completed_at", "task_id", "billing_source"):
            if k in patch and patch[k] is not None:
                updates[k] = str(patch[k])
        if "plan" in patch and patch["plan"] is not None:
            updates["plan_json"] = json.dumps(patch["plan"], ensure_ascii=False)
        if "worker_outputs" in patch and patch["worker_outputs"] is not None:
            updates["worker_outputs_json"] = json.dumps(patch["worker_outputs"], ensure_ascii=False)
        if not updates:
            return self.get_agent_team_run(run_id)
        sets = ", ".join(f"{k}=?" for k in updates)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE agent_team_runs SET {sets} WHERE id=?", (*updates.values(), run_id))
            if self.dialect == "mysql":
                cur.close()
        return self.get_agent_team_run(run_id)

    def get_agent_team_run(self, run_id: str, *, tenant_id: str | None = None) -> dict[str, Any] | None:
        sql = "SELECT * FROM agent_team_runs WHERE id=?"
        args: list[Any] = [run_id]
        if tenant_id:
            sql += " AND tenant_id=?"
            args.append(tenant_id)
        with self._conn() as conn:
            row = self._fetchone(conn, sql, args)
        return self._serialize_team_run(row) if row else None

    def list_agent_team_runs(
        self,
        tenant_id: str,
        *,
        project_id: str = "",
        session_id: str = "",
        channel_id: str = "",
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        sql = "SELECT * FROM agent_team_runs WHERE tenant_id=?"
        args: list[Any] = [tid]
        if project_id:
            sql += " AND project_id=?"
            args.append(project_id)
        if session_id:
            sql += " AND session_id=?"
            args.append(session_id)
        if channel_id:
            sql += " AND channel_id=?"
            args.append(channel_id)
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(100, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [self._serialize_team_run(r) for r in rows]
