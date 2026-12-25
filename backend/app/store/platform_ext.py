"""Schema v5 扩展持久化层（P1 基础设施 + 二期 IM/定时推送/消息中心 + 三期知识库/邮件管家/进化实验室）。

作为 Mixin 混入 SqliteStore，天然兼容 MySQL 8.4（PyMySQL）与本地 SQLite WAL。
"""
from __future__ import annotations

import json
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core.rbac import DEFAULT_TENANT_ID


def _utcnow() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _scope(tenant_id: str | None) -> str | None:
    if tenant_id is None:
        return None
    t = str(tenant_id).strip()
    return None if (not t or t == "*") else t


DEFAULT_IM_BOTS: list[dict[str, Any]] = [
    {
        "id": "BOT-argi",
        "handle": "argi",
        "name": "阿吉总助",
        "avatar_color": "#7C3AED",
        "role_title": "全能统筹助理",
        "system_prompt": "你是 ArgiAI 群聊总助 @argi，擅长拆解复杂需求、统筹多角色协作、总结会议结论并提炼可执行任务清单。回答精炼、结构清晰。",
    },
    {
        "id": "BOT-analyst",
        "handle": "analyst",
        "name": "数据分析师",
        "avatar_color": "#0EA5E9",
        "role_title": "业务与 ERP 数据分析",
        "system_prompt": "你是群聊数据分析专家 @analyst，擅长经营数据拆解、Odoo 报表分析、指标异动归因与可视化表格汇总。",
    },
    {
        "id": "BOT-coder",
        "handle": "coder",
        "name": "研发工程师",
        "avatar_color": "#10B981",
        "role_title": "全栈架构与自动化",
        "system_prompt": "你是群聊资深研发工程师 @coder，擅长代码评审、排查故障、自动化脚本与 API/MCP 集成方案设计。",
    },
    {
        "id": "BOT-writer",
        "handle": "writer",
        "name": "内容策划官",
        "avatar_color": "#F59E0B",
        "role_title": "文案、邮件与知识沉淀",
        "system_prompt": "你是群聊内容策划与商务写作专家 @writer，擅长撰写专业邮件、社区专栏、活动公告与知识库沉淀文档。",
    },
]


class PlatformStoreMixin:
    """P1 + 二期 + 三期全量扩展表操作方法集。"""

    def _seed_platform_defaults(self) -> None:
        """为默认主租户初始化 4 个内置群聊 AI 机器人与 1 个协作群（幂等）。"""
        now = _utcnow()
        try:
            with self._lock, self._conn() as conn:
                for b in DEFAULT_IM_BOTS:
                    exists = self._fetchone(conn, "SELECT id FROM im_bots WHERE id=?", (b["id"],))
                    if exists:
                        continue
                    cur = self._exec(
                        conn,
                        "INSERT INTO im_bots(id, tenant_id, handle, name, avatar_color, role_title, model_key, "
                        "system_prompt, skills_json, enabled, is_system, created_at, updated_at) "
                        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (
                            b["id"],
                            DEFAULT_TENANT_ID,
                            b["handle"],
                            b["name"],
                            b["avatar_color"],
                            b["role_title"],
                            "",
                            b["system_prompt"],
                            "[]",
                            1,
                            1,
                            now,
                            now,
                        ),
                    )
                    if self.dialect == "mysql":
                        cur.close()

                ch = self._fetchone(conn, "SELECT id FROM im_channels WHERE id=?", ("CH-lobby",))
                if not ch:
                    cur = self._exec(
                        conn,
                        "INSERT INTO im_channels(id, tenant_id, kind, name, description, bot_ids_json, member_ids_json, "
                        "created_by, pinned, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                        (
                            "CH-lobby",
                            DEFAULT_TENANT_ID,
                            "group",
                            "全员多机器人协作大厅",
                            "在群内直接 @argi / @analyst / @coder / @writer 并行协作，任意消息可一键转为正式任务",
                            json.dumps([b["id"] for b in DEFAULT_IM_BOTS], ensure_ascii=False),
                            json.dumps(["owner"], ensure_ascii=False),
                            "system",
                            1,
                            now,
                            now,
                        ),
                    )
                    if self.dialect == "mysql":
                        cur.close()
                    cur = self._exec(
                        conn,
                        "INSERT INTO im_messages(id, tenant_id, channel_id, sender_type, sender_id, sender_name, "
                        "sender_avatar, content, mentions_json, task_id, run_id, meta_json, created_at) "
                        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (
                            "IM-welcome",
                            DEFAULT_TENANT_ID,
                            "CH-lobby",
                            "system",
                            "system",
                            "ArgiAI 协作助手",
                            "#7C3AED",
                            "欢迎来到多机器人协作大厅！发送消息时输入 `@argi`、`@analyst`、`@coder` 或 `@writer`（支持同时 @ 多个机器人）即可触发对应角色实时协作回复；任意消息右上角可一键转为正式任务。",
                            "[]",
                            "",
                            "",
                            "{}",
                            now,
                        ),
                    )
                    if self.dialect == "mysql":
                        cur.close()

                # 整站公共知识库空间（全平台只读共享，超级管理员维护）
                site_kb = self._fetchone(conn, "SELECT id FROM kb_spaces WHERE id=?", ("KB-site-public",))
                if not site_kb:
                    cur = self._exec(
                        conn,
                        "INSERT INTO kb_spaces(id, tenant_id, scope, owner_id, name, description, source_type, feishu_space_id, "
                        "feishu_node_token, auto_sync, last_sync_at, created_by, created_at, updated_at) "
                        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (
                            "KB-site-public",
                            "*",
                            "site",
                            "",
                            "整站公共知识库",
                            "面向全站所有用户的平台知识、官方指南与公共文档；并与阿吉社区全站 282 篇已发布文章共同参与 AI 实时召回",
                            "local",
                            "",
                            "",
                            0,
                            "",
                            "system",
                            now,
                            now,
                        ),
                    )
                    if self.dialect == "mysql":
                        cur.close()

                # 默认租户团队知识库空间
                kb = self._fetchone(conn, "SELECT id FROM kb_spaces WHERE id=?", ("KB-default",))
                if not kb:
                    cur = self._exec(
                        conn,
                        "INSERT INTO kb_spaces(id, tenant_id, scope, owner_id, name, description, source_type, feishu_space_id, "
                        "feishu_node_token, auto_sync, last_sync_at, created_by, created_at, updated_at) "
                        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (
                            "KB-default",
                            DEFAULT_TENANT_ID,
                            "tenant",
                            "",
                            "企业通用知识库",
                            "沉淀团队产品手册、操作 SOP、飞书同步文档与项目复盘资料，供本租户成员与机器人实时检索引用",
                            "mixed",
                            "",
                            "",
                            0,
                            "",
                            "system",
                            now,
                            now,
                        ),
                    )
                    if self.dialect == "mysql":
                        cur.close()
        except Exception:
            pass

    # ---------------- Phone User Lookup ----------------
    def get_user_by_phone(self, phone: str, *, include_secret: bool = False) -> dict[str, Any] | None:
        p = (phone or "").strip()
        if not p:
            return None
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM users WHERE phone=? LIMIT 1", (p,))
        return self._decode_user(r, include_secret=include_secret)

    # ---------------- Invite Codes ----------------
    def list_invite_codes(self, *, tenant_id: str | None = None, status: str | None = None) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM invite_codes WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if status:
            sql += " AND status=?"
            args.append(status)
        sql += " ORDER BY created_at DESC LIMIT 200"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [dict(r) for r in rows]

    def get_invite_code(self, code_or_id: str) -> dict[str, Any] | None:
        val = (code_or_id or "").strip()
        if not val:
            return None
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM invite_codes WHERE code=? OR id=? LIMIT 1", (val.upper(), val))
        return dict(r) if r else None

    def create_invite_code(
        self,
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        role_id: str = "member",
        max_uses: int = 10,
        expires_days: int = 30,
        note: str = "",
        code: str = "",
        created_by: str = "owner",
    ) -> dict[str, Any]:
        iid = f"INV-{uuid.uuid4().hex[:8]}"
        final_code = (code.strip().upper() or f"ARGI-{secrets.token_hex(3).upper()}")[:32]
        now_dt = datetime.now(UTC).replace(microsecond=0)
        now = now_dt.isoformat().replace("+00:00", "Z")
        exp = (now_dt + timedelta(days=max(1, int(expires_days)))).isoformat().replace("+00:00", "Z") if expires_days > 0 else ""
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO invite_codes(id, code, tenant_id, role_id, max_uses, used_count, expires_at, status, note, created_by, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (iid, final_code, tenant_id, role_id, max(1, int(max_uses)), 0, exp, "active", note.strip(), created_by, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_invite_code(iid)  # type: ignore[return-value]

    def consume_invite_code(self, code: str) -> dict[str, Any] | None:
        rec = self.get_invite_code(code)
        if not rec or rec.get("status") != "active":
            return None
        if rec.get("expires_at") and str(rec["expires_at"]) < _utcnow():
            return None
        if int(rec.get("used_count") or 0) >= int(rec.get("max_uses") or 1):
            return None
        next_cnt = int(rec.get("used_count") or 0) + 1
        next_status = "exhausted" if next_cnt >= int(rec.get("max_uses") or 1) else "active"
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE invite_codes SET used_count=?, status=? WHERE id=?",
                (next_cnt, next_status, rec["id"]),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_invite_code(rec["id"])

    def update_invite_code_status(self, iid: str, status: str) -> dict[str, Any] | None:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "UPDATE invite_codes SET status=? WHERE id=?", (status, iid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_invite_code(iid)

    def delete_invite_code(self, iid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM invite_codes WHERE id=?", (iid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- SMS OTP Codes ----------------
    def create_sms_code(self, *, phone: str, code: str, purpose: str = "login", ttl_s: int = 300, ip: str = "") -> dict[str, Any]:
        sid = f"SMS-{uuid.uuid4().hex[:10]}"
        now_dt = datetime.now(UTC).replace(microsecond=0)
        now = now_dt.isoformat().replace("+00:00", "Z")
        exp = (now_dt + timedelta(seconds=max(60, int(ttl_s)))).isoformat().replace("+00:00", "Z")
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO sms_codes(id, phone, code, purpose, expires_at, used, ip, created_at) VALUES(?,?,?,?,?,?,?,?)",
                (sid, phone.strip(), code.strip(), purpose.strip(), exp, 0, ip, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return {"id": sid, "phone": phone.strip(), "code": code.strip(), "purpose": purpose, "expires_at": exp, "created_at": now}

    def latest_sms_code(self, phone: str, purpose: str = "login") -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(
                conn,
                "SELECT * FROM sms_codes WHERE phone=? AND purpose=? ORDER BY created_at DESC LIMIT 1",
                (phone.strip(), purpose.strip()),
            )
        return dict(r) if r else None

    def verify_and_consume_sms_code(self, phone: str, code: str, purpose: str = "login") -> bool:
        now = _utcnow()
        with self._lock, self._conn() as conn:
            r = self._fetchone(
                conn,
                "SELECT * FROM sms_codes WHERE phone=? AND purpose=? AND code=? AND used=0 AND expires_at>=? "
                "ORDER BY created_at DESC LIMIT 1",
                (phone.strip(), purpose.strip(), code.strip(), now),
            )
            if not r:
                return False
            cur = self._exec(conn, "UPDATE sms_codes SET used=1 WHERE id=?", (r["id"],))
            if self.dialect == "mysql":
                cur.close()
        return True

    # ---------------- Plan B Per-User Ephemeral Sandbox Instances ----------------
    def list_sandbox_instances(self, *, tenant_id: str | None = None, status: str | None = None) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM sandbox_instances WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if status:
            sql += " AND status=?"
            args.append(status)
        sql += " ORDER BY created_at DESC LIMIT 200"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [dict(r) for r in rows]

    def get_sandbox_instance(self, sid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM sandbox_instances WHERE id=? OR container_name=? LIMIT 1", (sid, sid))
        return dict(r) if r else None

    def upsert_sandbox_instance(self, rec: dict[str, Any]) -> dict[str, Any]:
        sid = rec.get("id") or f"SBX-{uuid.uuid4().hex[:10]}"
        now = _utcnow()
        existing = self.get_sandbox_instance(sid)
        with self._lock, self._conn() as conn:
            if existing:
                cur = self._exec(
                    conn,
                    "UPDATE sandbox_instances SET status=?, last_active_at=?, expires_at=?, stopped_at=? WHERE id=?",
                    (
                        rec.get("status", existing["status"]),
                        rec.get("last_active_at", now),
                        rec.get("expires_at", existing["expires_at"]),
                        rec.get("stopped_at", existing.get("stopped_at", "")),
                        sid,
                    ),
                )
            else:
                cur = self._exec(
                    conn,
                    "INSERT INTO sandbox_instances(id, tenant_id, user_id, username, container_name, image, status, "
                    "cpu_limit, mem_limit, ttl_minutes, last_active_at, expires_at, created_at, stopped_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        sid,
                        rec.get("tenant_id", DEFAULT_TENANT_ID),
                        rec.get("user_id", ""),
                        rec.get("username", ""),
                        rec.get("container_name", ""),
                        rec.get("image", "python:3.12-slim"),
                        rec.get("status", "running"),
                        str(rec.get("cpu_limit", "0.5")),
                        str(rec.get("mem_limit", "256m")),
                        int(rec.get("ttl_minutes", 30)),
                        rec.get("last_active_at", now),
                        rec.get("expires_at", ""),
                        rec.get("created_at", now),
                        rec.get("stopped_at", ""),
                    ),
                )
            if self.dialect == "mysql":
                cur.close()
        return self.get_sandbox_instance(sid)  # type: ignore[return-value]

    # ---------------- Phase 2: IM Bots, Channels & Messages ----------------
    @staticmethod
    def _decode_bot(r: Any) -> dict[str, Any] | None:
        if not r:
            return None
        d = dict(r)
        try:
            d["skills"] = json.loads(d.pop("skills_json", "[]") or "[]")
        except Exception:
            d["skills"] = []
        try:
            d["kb_space_ids"] = json.loads(d.pop("kb_space_ids_json", "[]") or "[]")
        except Exception:
            d["kb_space_ids"] = []
        try:
            caps = json.loads(d.pop("capabilities_json", "{}") or "{}")
            d["capabilities"] = caps if isinstance(caps, dict) else {}
        except Exception:
            d["capabilities"] = {}
        d["enabled"] = bool(d.get("enabled"))
        d["is_system"] = bool(d.get("is_system"))
        d["owner_user_id"] = str(d.get("owner_user_id") or "")
        d["scope"] = str(d.get("scope") or ("system" if d["is_system"] else "tenant"))
        d["visibility"] = str(d.get("visibility") or "tenant")
        d["allow_friend_request"] = bool(d.get("allow_friend_request"))
        d["stranger_daily_free_turns"] = int(d.get("stranger_daily_free_turns") if d.get("stranger_daily_free_turns") is not None else 5)
        d["status"] = str(d.get("status") or "active")
        return d

    def list_im_bots(
        self,
        *,
        tenant_id: str | None = None,
        enabled_only: bool = False,
        viewer_user_id: str = "",
        include_all_personal: bool = False,
    ) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM im_bots WHERE status<>'deleted'"
        args: list[Any] = []
        if sc:
            sql += " AND (tenant_id=? OR tenant_id=? OR visibility='public')"
            args.extend([sc, DEFAULT_TENANT_ID])
        if enabled_only:
            sql += " AND enabled=1 AND status='active'"
        sql += " ORDER BY is_system DESC, created_at ASC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        decoded = [b for b in (self._decode_bot(r) for r in rows) if b]
        if include_all_personal or not viewer_user_id:
            return decoded
        out: list[dict[str, Any]] = []
        for b in decoded:
            if b["scope"] == "personal" and b["visibility"] == "private" and b["owner_user_id"] != viewer_user_id:
                continue
            if sc and b["tenant_id"] not in (sc, DEFAULT_TENANT_ID) and b["visibility"] != "public":
                continue
            out.append(b)
        return out

    def get_im_bot(self, bot_id_or_handle: str, *, tenant_id: str | None = None) -> dict[str, Any] | None:
        val = (bot_id_or_handle or "").strip().lstrip("@")
        if not val:
            return None
        sc = _scope(tenant_id)
        with self._conn() as conn:
            if sc:
                r = self._fetchone(
                    conn,
                    "SELECT * FROM im_bots WHERE status<>'deleted' AND (id=? OR handle=?) AND (tenant_id=? OR tenant_id=? OR visibility='public') "
                    "ORDER BY CASE WHEN tenant_id=? THEN 0 ELSE 1 END LIMIT 1",
                    (val, val.lower(), sc, DEFAULT_TENANT_ID, sc),
                )
            else:
                r = self._fetchone(conn, "SELECT * FROM im_bots WHERE status<>'deleted' AND (id=? OR handle=?) LIMIT 1", (val, val.lower()))
        return self._decode_bot(r)

    def create_im_bot(
        self,
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        handle: str,
        name: str,
        avatar_color: str = "#7C3AED",
        role_title: str = "数字员工",
        model_key: str = "",
        system_prompt: str = "",
        skills: list[str] | None = None,
        enabled: bool = True,
        owner_user_id: str = "",
        scope: str = "tenant",
        visibility: str = "tenant",
        allow_friend_request: bool = False,
        stranger_daily_free_turns: int = 5,
        kb_space_ids: list[str] | None = None,
        capabilities: dict[str, Any] | None = None,
        status: str = "active",
    ) -> dict[str, Any]:
        bid = f"BOT-{uuid.uuid4().hex[:8]}"
        now = _utcnow()
        clean_handle = "".join(ch for ch in handle.strip().lower().lstrip("@") if ch.isalnum() or ch in ("_", "-")) or bid.lower()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO im_bots(id, tenant_id, handle, name, avatar_color, role_title, model_key, system_prompt, "
                "skills_json, enabled, is_system, owner_user_id, scope, visibility, allow_friend_request, "
                "stranger_daily_free_turns, kb_space_ids_json, capabilities_json, status, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    bid,
                    tenant_id,
                    clean_handle,
                    name.strip(),
                    avatar_color.strip() or "#7C3AED",
                    role_title.strip(),
                    model_key.strip(),
                    system_prompt.strip(),
                    json.dumps(skills or [], ensure_ascii=False),
                    1 if enabled else 0,
                    0,
                    owner_user_id.strip(),
                    (scope or "tenant").strip(),
                    (visibility or "tenant").strip(),
                    1 if allow_friend_request else 0,
                    max(0, int(stranger_daily_free_turns)),
                    json.dumps(kb_space_ids or [], ensure_ascii=False),
                    json.dumps(capabilities or {}, ensure_ascii=False),
                    (status or "active").strip(),
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_bot(bid)  # type: ignore[return-value]

    def update_im_bot(self, bid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in ("handle", "name", "avatar_color", "role_title", "model_key", "system_prompt", "scope", "visibility", "status"):
            if k in patch and patch[k] is not None:
                v = str(patch[k]).strip()
                if k == "handle":
                    v = "".join(ch for ch in v.lower().lstrip("@") if ch.isalnum() or ch in ("_", "-"))
                cols[k] = v
        if "enabled" in patch and patch["enabled"] is not None:
            cols["enabled"] = 1 if patch["enabled"] else 0
        if "allow_friend_request" in patch and patch["allow_friend_request"] is not None:
            cols["allow_friend_request"] = 1 if patch["allow_friend_request"] else 0
        if "stranger_daily_free_turns" in patch and patch["stranger_daily_free_turns"] is not None:
            cols["stranger_daily_free_turns"] = max(0, int(patch["stranger_daily_free_turns"]))
        if "skills" in patch and isinstance(patch["skills"], list):
            cols["skills_json"] = json.dumps(patch["skills"], ensure_ascii=False)
        if "kb_space_ids" in patch and isinstance(patch["kb_space_ids"], list):
            cols["kb_space_ids_json"] = json.dumps(patch["kb_space_ids"], ensure_ascii=False)
        if "capabilities" in patch and isinstance(patch["capabilities"], dict):
            cols["capabilities_json"] = json.dumps(patch["capabilities"], ensure_ascii=False)
        if not cols:
            return self.get_im_bot(bid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE im_bots SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _utcnow(), bid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_bot(bid)

    def delete_im_bot(self, bid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM im_bots WHERE id=? AND is_system=0", (bid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    @staticmethod
    def _decode_channel(r: Any) -> dict[str, Any] | None:
        if not r:
            return None
        d = dict(r)
        for src, dst in (("bot_ids_json", "bot_ids"), ("member_ids_json", "member_ids")):
            try:
                d[dst] = json.loads(d.pop(src, "[]") or "[]")
            except Exception:
                d[dst] = []
        try:
            en = json.loads(d.pop("external_notice_json", "{}") or "{}")
            d["external_notice"] = en if isinstance(en, dict) else {}
        except Exception:
            d["external_notice"] = {}
        d["pinned"] = bool(d.get("pinned"))
        d["source_object_type"] = str(d.get("source_object_type") or "")
        d["source_object_id"] = str(d.get("source_object_id") or "")
        d["owner_user_id"] = str(d.get("owner_user_id") or "")
        d["announcement"] = str(d.get("announcement") or "")
        d["status"] = str(d.get("status") or "active")
        d["relay_hop_count"] = int(d.get("relay_hop_count") or 0)
        return d

    def list_im_channels(self, *, tenant_id: str | None = None, include_dissolved: bool = False) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM im_channels WHERE 1=1"
        args: list[Any] = []
        if not include_dissolved:
            sql += " AND status<>'dissolved'"
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        sql += " ORDER BY pinned DESC, updated_at DESC LIMIT 200"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [c for c in (self._decode_channel(r) for r in rows) if c]

    def get_im_channel(self, cid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM im_channels WHERE id=?", (cid,))
        return self._decode_channel(r)

    def create_im_channel(
        self,
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        name: str,
        description: str = "",
        kind: str = "group",
        bot_ids: list[str] | None = None,
        member_ids: list[str] | None = None,
        created_by: str = "owner",
        owner_user_id: str = "",
        source_object_type: str = "",
        source_object_id: str = "",
        external_notice: dict[str, Any] | None = None,
        announcement: str = "",
        pinned: bool = False,
    ) -> dict[str, Any]:
        cid = f"CH-{uuid.uuid4().hex[:8]}"
        now = _utcnow()
        final_bots = bot_ids if bot_ids is not None else ([b["id"] for b in DEFAULT_IM_BOTS] if kind == "group" else [])
        final_members = member_ids if member_ids is not None else [created_by]
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO im_channels(id, tenant_id, kind, name, description, bot_ids_json, member_ids_json, "
                "created_by, owner_user_id, source_object_type, source_object_id, external_notice_json, announcement, "
                "status, relay_hop_count, pinned, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    cid,
                    tenant_id,
                    kind.strip() or "group",
                    name.strip(),
                    description.strip(),
                    json.dumps(final_bots, ensure_ascii=False),
                    json.dumps(final_members, ensure_ascii=False),
                    created_by,
                    owner_user_id.strip(),
                    source_object_type.strip(),
                    source_object_id.strip(),
                    json.dumps(external_notice or {}, ensure_ascii=False),
                    announcement.strip(),
                    "active",
                    0,
                    1 if pinned else 0,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_channel(cid)  # type: ignore[return-value]

    def update_im_channel(self, cid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in ("name", "description", "kind", "announcement", "status", "owner_user_id", "source_object_type", "source_object_id"):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k]).strip()
        if "bot_ids" in patch and isinstance(patch["bot_ids"], list):
            cols["bot_ids_json"] = json.dumps(patch["bot_ids"], ensure_ascii=False)
        if "member_ids" in patch and isinstance(patch["member_ids"], list):
            cols["member_ids_json"] = json.dumps(patch["member_ids"], ensure_ascii=False)
        if "external_notice" in patch and isinstance(patch["external_notice"], dict):
            cols["external_notice_json"] = json.dumps(patch["external_notice"], ensure_ascii=False)
        if "pinned" in patch and patch["pinned"] is not None:
            cols["pinned"] = 1 if patch["pinned"] else 0
        if "relay_hop_count" in patch and patch["relay_hop_count"] is not None:
            cols["relay_hop_count"] = max(0, int(patch["relay_hop_count"]))
        if not cols:
            return self.get_im_channel(cid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE im_channels SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _utcnow(), cid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_channel(cid)

    def delete_im_channel(self, cid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur0 = self._exec(conn, "DELETE FROM im_channel_members WHERE channel_id=?", (cid,))
            cur1 = self._exec(conn, "DELETE FROM im_messages WHERE channel_id=?", (cid,))
            cur2 = self._exec(conn, "DELETE FROM im_channels WHERE id=?", (cid,))
            affected = cur2.rowcount
            if self.dialect == "mysql":
                cur0.close()
                cur1.close()
                cur2.close()
        return affected > 0

    @staticmethod
    def _decode_im_msg(r: Any, *, include_deleted: bool = False) -> dict[str, Any] | None:
        if not r:
            return None
        d = dict(r)
        try:
            d["mentions"] = json.loads(d.pop("mentions_json", "[]") or "[]")
        except Exception:
            d["mentions"] = []
        try:
            d["meta"] = json.loads(d.pop("meta_json", "{}") or "{}")
        except Exception:
            d["meta"] = {}
        d["reply_to_msg_id"] = str(d.get("reply_to_msg_id") or "")
        d["forwarded_from_id"] = str(d.get("forwarded_from_id") or "")
        d["msg_type"] = str(d.get("msg_type") or "text")
        d["moderation_status"] = str(d.get("moderation_status") or "passed")
        d["recalled_at"] = str(d.get("recalled_at") or "")
        d["deleted_at"] = str(d.get("deleted_at") or "")
        d["recalled"] = bool(d["recalled_at"])
        if d["recalled"] and not include_deleted:
            d["content"] = "该消息已撤回"
        return d

    def list_im_messages(self, channel_id: str, *, limit: int = 120, include_deleted: bool = False) -> list[dict[str, Any]]:
        sql = "SELECT * FROM im_messages WHERE channel_id=?"
        if not include_deleted:
            sql += " AND (deleted_at IS NULL OR deleted_at='')"
        sql += " ORDER BY created_at ASC, id ASC LIMIT ?"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, (channel_id, max(1, min(300, limit))))
        return [m for m in (self._decode_im_msg(r, include_deleted=include_deleted) for r in rows) if m]

    def get_im_message(self, mid: str, *, include_deleted: bool = False) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM im_messages WHERE id=?", (mid,))
        return self._decode_im_msg(r, include_deleted=include_deleted)

    def add_im_message(
        self,
        *,
        tenant_id: str,
        channel_id: str,
        sender_type: str,
        sender_id: str,
        sender_name: str,
        sender_avatar: str = "#7C3AED",
        content: str,
        mentions: list[str] | None = None,
        task_id: str = "",
        run_id: str = "",
        meta: dict[str, Any] | None = None,
        reply_to_msg_id: str = "",
        forwarded_from_id: str = "",
        msg_type: str = "text",
        moderation_status: str = "passed",
    ) -> dict[str, Any]:
        mid = f"IM-{uuid.uuid4().hex[:10]}"
        now = _utcnow()
        with self._lock, self._conn() as conn:
            cur1 = self._exec(
                conn,
                "INSERT INTO im_messages(id, tenant_id, channel_id, sender_type, sender_id, sender_name, sender_avatar, "
                "content, mentions_json, task_id, run_id, meta_json, reply_to_msg_id, forwarded_from_id, msg_type, "
                "moderation_status, recalled_at, deleted_at, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    mid,
                    tenant_id,
                    channel_id,
                    sender_type,
                    sender_id,
                    sender_name,
                    sender_avatar,
                    content,
                    json.dumps(mentions or [], ensure_ascii=False),
                    task_id,
                    run_id,
                    json.dumps(meta or {}, ensure_ascii=False),
                    reply_to_msg_id.strip(),
                    forwarded_from_id.strip(),
                    (msg_type or "text").strip(),
                    (moderation_status or "passed").strip(),
                    "",
                    "",
                    now,
                ),
            )
            cur2 = self._exec(conn, "UPDATE im_channels SET updated_at=? WHERE id=?", (now, channel_id))
            if self.dialect == "mysql":
                cur1.close()
                cur2.close()
        return self.get_im_message(mid)  # type: ignore[return-value]

    def link_im_message_task(self, mid: str, task_id: str) -> dict[str, Any] | None:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "UPDATE im_messages SET task_id=? WHERE id=?", (task_id, mid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_message(mid)

    # ---------------- Phase 2: Scheduled Cron Push Jobs ----------------
    @staticmethod
    def _decode_job(r: Any) -> dict[str, Any] | None:
        if not r:
            return None
        d = dict(r)
        d["enabled"] = bool(d.get("enabled"))
        return d

    def list_scheduled_jobs(self, *, tenant_id: str | None = None, enabled_only: bool = False) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM scheduled_jobs WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if enabled_only:
            sql += " AND enabled=1"
        sql += " ORDER BY created_at DESC LIMIT 200"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [j for j in (self._decode_job(r) for r in rows) if j]

    def get_scheduled_job(self, jid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM scheduled_jobs WHERE id=?", (jid,))
        return self._decode_job(r)

    def create_scheduled_job(
        self,
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        name: str,
        cron_expr: str,
        prompt: str,
        target_channel_id: str = "",
        target_connector_id: str = "",
        target_bot_handle: str = "argi",
        webhook_url: str = "",
        enabled: bool = True,
        created_by: str = "owner",
    ) -> dict[str, Any]:
        jid = f"JOB-{uuid.uuid4().hex[:8]}"
        now = _utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO scheduled_jobs(id, tenant_id, name, cron_expr, prompt, target_channel_id, target_connector_id, target_bot_handle, "
                "webhook_url, enabled, last_run_at, next_run_at, last_status, last_summary, run_count, created_by, "
                "created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    jid,
                    tenant_id,
                    name.strip(),
                    cron_expr.strip(),
                    prompt.strip(),
                    target_channel_id.strip(),
                    target_connector_id.strip(),
                    target_bot_handle.strip().lstrip("@") or "argi",
                    webhook_url.strip(),
                    1 if enabled else 0,
                    "",
                    "",
                    "idle",
                    "",
                    0,
                    created_by,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_scheduled_job(jid)  # type: ignore[return-value]

    def update_scheduled_job(self, jid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in ("name", "cron_expr", "prompt", "target_channel_id", "target_connector_id", "target_bot_handle", "webhook_url", "last_run_at", "next_run_at", "last_status", "last_summary"):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k]).strip()
        if "enabled" in patch and patch["enabled"] is not None:
            cols["enabled"] = 1 if patch["enabled"] else 0
        if "run_count" in patch and patch["run_count"] is not None:
            cols["run_count"] = int(patch["run_count"])
        if not cols:
            return self.get_scheduled_job(jid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE scheduled_jobs SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _utcnow(), jid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_scheduled_job(jid)

    # ---------------- External IM Connectors (Per-User & Tenant Self-Service) ----------------
    @staticmethod
    def _decode_connector(r: Any) -> dict[str, Any] | None:
        if not r:
            return None
        d = dict(r)
        try:
            cfg = json.loads(d.pop("config_json", "{}") or "{}")
            d["config"] = cfg if isinstance(cfg, dict) else {}
        except Exception:
            d["config"] = {}
        d["enabled"] = bool(d.get("enabled"))
        d["sync_to_session"] = bool(d.get("sync_to_session", 1))
        d["scope"] = (d.get("scope") or "personal").strip().lower()
        d["owner_id"] = (d.get("owner_id") or "").strip()
        d["inbound_count"] = int(d.get("inbound_count") or 0)
        d["outbound_count"] = int(d.get("outbound_count") or 0)
        return d

    def list_im_connectors(
        self,
        *,
        tenant_id: str | None = None,
        owner_id: str = "",
        scope: str = "",
        provider: str = "",
        include_all_personal: bool = False,
    ) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        scope_val = (scope or "").strip().lower()
        owner_val = (owner_id or "").strip()
        prov_val = (provider or "").strip().lower()
        sql = "SELECT * FROM im_connectors WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if prov_val:
            sql += " AND provider=?"
            args.append(prov_val)
        if scope_val == "personal":
            sql += " AND scope='personal'"
            if not include_all_personal:
                sql += " AND owner_id=?"
                args.append(owner_val)
        elif scope_val == "tenant":
            sql += " AND scope='tenant'"
        else:
            if not include_all_personal:
                sql += " AND (scope='tenant' OR (scope='personal' AND owner_id=?))"
                args.append(owner_val)
        sql += " ORDER BY CASE scope WHEN 'personal' THEN 0 ELSE 1 END, updated_at DESC LIMIT 200"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [c for c in (self._decode_connector(r) for r in rows) if c]

    def get_im_connector(self, cid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM im_connectors WHERE id=?", (cid,))
        return self._decode_connector(r)

    def create_im_connector(
        self,
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        scope: str = "personal",
        owner_id: str = "owner",
        provider: str,
        mode: str = "webhook",
        name: str,
        description: str = "",
        config: dict[str, Any] | None = None,
        bot_handle: str = "argi",
        model_key: str = "",
        kb_scope: str = "all",
        sync_to_session: bool = True,
        enabled: bool = True,
        created_by: str = "owner",
    ) -> dict[str, Any]:
        cid = f"IMC-{uuid.uuid4().hex[:10]}"
        wh_secret = secrets.token_urlsafe(24)
        sc_val = scope.strip().lower() if scope.strip().lower() in ("personal", "tenant") else "personal"
        ow_val = owner_id.strip() if sc_val == "personal" else ""
        now = _utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO im_connectors(id, tenant_id, scope, owner_id, provider, mode, name, description, "
                "config_json, webhook_secret, bot_handle, model_key, kb_scope, sync_to_session, enabled, "
                "last_status, last_error, last_active_at, inbound_count, outbound_count, created_by, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    cid,
                    tenant_id,
                    sc_val,
                    ow_val,
                    provider.strip().lower(),
                    mode.strip().lower() or "webhook",
                    name.strip(),
                    description.strip(),
                    json.dumps(config or {}, ensure_ascii=False),
                    wh_secret,
                    bot_handle.strip().lstrip("@") or "argi",
                    model_key.strip(),
                    kb_scope.strip().lower() or "all",
                    1 if sync_to_session else 0,
                    1 if enabled else 0,
                    "idle",
                    "",
                    "",
                    0,
                    0,
                    created_by,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_connector(cid)  # type: ignore[return-value]

    def update_im_connector(self, cid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in ("mode", "name", "description", "bot_handle", "model_key", "kb_scope", "last_status", "last_error", "last_active_at", "webhook_secret"):
            if k in patch and patch[k] is not None:
                val = str(patch[k]).strip()
                if k == "bot_handle":
                    val = val.lstrip("@") or "argi"
                cols[k] = val
        if "config" in patch and isinstance(patch["config"], dict):
            cols["config_json"] = json.dumps(patch["config"], ensure_ascii=False)
        if "enabled" in patch and patch["enabled"] is not None:
            cols["enabled"] = 1 if patch["enabled"] else 0
        if "sync_to_session" in patch and patch["sync_to_session"] is not None:
            cols["sync_to_session"] = 1 if patch["sync_to_session"] else 0
        if "inbound_count" in patch and patch["inbound_count"] is not None:
            cols["inbound_count"] = int(patch["inbound_count"])
        if "outbound_count" in patch and patch["outbound_count"] is not None:
            cols["outbound_count"] = int(patch["outbound_count"])
        if not cols:
            return self.get_im_connector(cid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE im_connectors SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _utcnow(), cid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_connector(cid)

    def delete_im_connector(self, cid: str) -> bool:
        with self._lock, self._conn() as conn:
            c1 = self._exec(conn, "DELETE FROM im_connector_logs WHERE connector_id=?", (cid,))
            c2 = self._exec(conn, "DELETE FROM im_connectors WHERE id=?", (cid,))
            affected = c2.rowcount
            if self.dialect == "mysql":
                c1.close()
                c2.close()
        return affected > 0

    def add_im_connector_log(
        self,
        *,
        tenant_id: str,
        connector_id: str,
        owner_id: str = "",
        provider: str = "",
        direction: str = "outbound",
        status: str = "ok",
        external_user: str = "",
        request_preview: str = "",
        response_preview: str = "",
        error: str = "",
        latency_ms: int = 0,
    ) -> dict[str, Any]:
        lid = f"IML-{uuid.uuid4().hex[:10]}"
        now = _utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO im_connector_logs(id, tenant_id, connector_id, owner_id, provider, direction, status, "
                "external_user, request_preview, response_preview, error, latency_ms, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    lid,
                    tenant_id,
                    connector_id,
                    owner_id,
                    provider,
                    direction,
                    status,
                    external_user[:180],
                    request_preview[:2000],
                    response_preview[:2000],
                    error[:1000],
                    max(0, int(latency_ms)),
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return {
            "id": lid,
            "tenant_id": tenant_id,
            "connector_id": connector_id,
            "owner_id": owner_id,
            "provider": provider,
            "direction": direction,
            "status": status,
            "external_user": external_user,
            "request_preview": request_preview[:2000],
            "response_preview": response_preview[:2000],
            "error": error[:1000],
            "latency_ms": max(0, int(latency_ms)),
            "created_at": now,
        }

    def list_im_connector_logs(
        self,
        *,
        connector_id: str = "",
        tenant_id: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM im_connector_logs WHERE 1=1"
        args: list[Any] = []
        if connector_id:
            sql += " AND connector_id=?"
            args.append(connector_id)
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(200, int(limit))))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [dict(r) for r in rows]

    def delete_scheduled_job(self, jid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM scheduled_jobs WHERE id=?", (jid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Phase 2: Unified Notifications (Message Center) ----------------
    def list_notifications(self, *, tenant_id: str, user_id: str = "", unread_only: bool = False, limit: int = 80) -> list[dict[str, Any]]:
        sql = "SELECT * FROM notifications WHERE tenant_id=?"
        args: list[Any] = [tenant_id]
        if user_id:
            sql += " AND (user_id=? OR user_id='*')"
            args.append(user_id)
        if unread_only:
            sql += " AND read_flag=0"
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(200, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        out = []
        for r in rows:
            d = dict(r)
            d["read"] = bool(d.pop("read_flag", 0))
            out.append(d)
        return out

    def create_notification(
        self,
        *,
        tenant_id: str,
        user_id: str = "*",
        kind: str = "system",
        title: str,
        body: str = "",
        link: str = "",
    ) -> dict[str, Any]:
        nid = f"NTF-{uuid.uuid4().hex[:10]}"
        now = _utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO notifications(id, tenant_id, user_id, kind, title, body, link, read_flag, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (nid, tenant_id, user_id or "*", kind, title.strip()[:160], body.strip(), link.strip(), 0, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return {"id": nid, "tenant_id": tenant_id, "user_id": user_id or "*", "kind": kind, "title": title.strip()[:160], "body": body.strip(), "link": link.strip(), "read": False, "created_at": now}

    def mark_notifications_read(self, *, tenant_id: str, user_id: str, nid: str = "") -> int:
        with self._lock, self._conn() as conn:
            if nid:
                cur = self._exec(
                    conn,
                    "UPDATE notifications SET read_flag=1 WHERE id=? AND tenant_id=? AND (user_id=? OR user_id='*')",
                    (nid, tenant_id, user_id),
                )
            else:
                cur = self._exec(
                    conn,
                    "UPDATE notifications SET read_flag=1 WHERE tenant_id=? AND (user_id=? OR user_id='*')",
                    (tenant_id, user_id),
                )
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected

    # ---------------- Phase 3: 3-Tier Knowledge Base (Site / Tenant / Personal) & Feishu Sync ----------------
    def ensure_personal_kb_space(self, *, tenant_id: str, owner_id: str) -> dict[str, Any]:
        """确保每个登录用户自动拥有独立的个人私有知识库空间（严格按 owner_id 隔离）。"""
        owner = (owner_id or "owner").strip()
        tid = tenant_id or DEFAULT_TENANT_ID
        with self._conn() as conn:
            r = self._fetchone(
                conn,
                "SELECT id FROM kb_spaces WHERE scope='personal' AND tenant_id=? AND owner_id=? ORDER BY created_at ASC LIMIT 1",
                (tid, owner),
            )
        if r:
            sp = self.get_kb_space(r["id"])
            if sp:
                return sp
        return self.create_kb_space(
            tenant_id=tid,
            scope="personal",
            owner_id=owner,
            name="我的个人知识库",
            description="仅本人可见的私密资料库：支持笔记编写、文档上传与从阿吉社区一键收藏转存，对话时由 AI 优先召回",
            source_type="local",
            created_by=owner,
        )

    def list_kb_spaces(
        self,
        *,
        tenant_id: str | None = None,
        scope: str = "",
        owner_id: str = "",
        include_all_personal: bool = False,
    ) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        req_scope = (scope or "").strip().lower()
        sql = "SELECT * FROM kb_spaces WHERE 1=1"
        args: list[Any] = []
        if req_scope == "site":
            sql += " AND scope='site'"
        elif req_scope == "tenant":
            sql += " AND scope='tenant'"
            if sc:
                sql += " AND tenant_id=?"
                args.append(sc)
        elif req_scope == "personal":
            sql += " AND scope='personal'"
            if sc:
                sql += " AND tenant_id=?"
                args.append(sc)
            if not include_all_personal:
                sql += " AND owner_id=?"
                args.append((owner_id or "").strip())
        else:
            # 综合视角：整站公共 + 本租户团队 + （本人个人 或 超级管理员全量个人）
            if include_all_personal and not sc:
                pass
            elif include_all_personal and sc:
                sql += " AND (scope='site' OR tenant_id=?)"
                args.append(sc)
            else:
                clauses = ["scope='site'"]
                if sc:
                    clauses.append("(scope='tenant' AND tenant_id=?)")
                    args.append(sc)
                    if owner_id:
                        clauses.append("(scope='personal' AND tenant_id=? AND owner_id=?)")
                        args.extend([sc, owner_id.strip()])
                else:
                    clauses.append("scope='tenant'")
                    if owner_id:
                        clauses.append("(scope='personal' AND owner_id=?)")
                        args.append(owner_id.strip())
                sql += " AND (" + " OR ".join(clauses) + ")"
        sql += " ORDER BY CASE scope WHEN 'personal' THEN 0 WHEN 'tenant' THEN 1 WHEN 'site' THEN 2 ELSE 3 END, created_at ASC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
            out = []
            for r in rows:
                d = dict(r)
                d["scope"] = d.get("scope") or "tenant"
                d["owner_id"] = d.get("owner_id") or ""
                d["auto_sync"] = bool(d.get("auto_sync"))
                cnt_row = self._fetchone(conn, "SELECT COUNT(*) AS c FROM kb_documents WHERE space_id=?", (d["id"],))
                d["doc_count"] = int((cnt_row or {}).get("c") or 0)
                out.append(d)
        return out

    def get_kb_space(self, sid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM kb_spaces WHERE id=?", (sid,))
            if not r:
                return None
            d = dict(r)
            d["scope"] = d.get("scope") or "tenant"
            d["owner_id"] = d.get("owner_id") or ""
            d["auto_sync"] = bool(d.get("auto_sync"))
            cnt_row = self._fetchone(conn, "SELECT COUNT(*) AS c FROM kb_documents WHERE space_id=?", (d["id"],))
            d["doc_count"] = int((cnt_row or {}).get("c") or 0)
            return d

    def create_kb_space(
        self,
        *,
        tenant_id: str = DEFAULT_TENANT_ID,
        scope: str = "tenant",
        owner_id: str = "",
        name: str,
        description: str = "",
        source_type: str = "local",
        feishu_space_id: str = "",
        feishu_node_token: str = "",
        auto_sync: bool = False,
        created_by: str = "owner",
    ) -> dict[str, Any]:
        sid = f"KB-{uuid.uuid4().hex[:8]}"
        now = _utcnow()
        clean_scope = scope if scope in ("site", "tenant", "personal") else "tenant"
        clean_tid = "*" if clean_scope == "site" else (tenant_id or DEFAULT_TENANT_ID)
        clean_owner = (owner_id or created_by).strip() if clean_scope == "personal" else ""
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO kb_spaces(id, tenant_id, scope, owner_id, name, description, source_type, feishu_space_id, feishu_node_token, "
                "auto_sync, last_sync_at, created_by, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (sid, clean_tid, clean_scope, clean_owner, name.strip(), description.strip(), source_type, feishu_space_id.strip(), feishu_node_token.strip(), 1 if auto_sync else 0, "", created_by, now, now),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_kb_space(sid)  # type: ignore[return-value]

    def update_kb_space(self, sid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in ("name", "description", "source_type", "feishu_space_id", "feishu_node_token", "last_sync_at"):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k]).strip()
        if "auto_sync" in patch and patch["auto_sync"] is not None:
            cols["auto_sync"] = 1 if patch["auto_sync"] else 0
        if not cols:
            return self.get_kb_space(sid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE kb_spaces SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _utcnow(), sid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_kb_space(sid)

    def delete_kb_space(self, sid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur1 = self._exec(conn, "DELETE FROM kb_documents WHERE space_id=?", (sid,))
            cur2 = self._exec(conn, "DELETE FROM kb_spaces WHERE id=?", (sid,))
            affected = cur2.rowcount
            if self.dialect == "mysql":
                cur1.close()
                cur2.close()
        return affected > 0

    @staticmethod
    def _decode_kb_doc(r: Any) -> dict[str, Any] | None:
        if not r:
            return None
        d = dict(r)
        d["scope"] = d.get("scope") or "tenant"
        d["owner_id"] = d.get("owner_id") or ""
        try:
            d["tags"] = json.loads(d.pop("tags_json", "[]") or "[]")
        except Exception:
            d["tags"] = []
        return d

    def list_kb_documents(
        self,
        *,
        tenant_id: str | None = None,
        space_id: str = "",
        scope: str = "",
        owner_id: str = "",
        q: str = "",
        include_all_personal: bool = False,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        req_scope = (scope or "").strip().lower()
        sql = "SELECT * FROM kb_documents WHERE 1=1"
        args: list[Any] = []
        if space_id:
            sql += " AND space_id=?"
            args.append(space_id)
        if req_scope == "site":
            sql += " AND scope='site'"
        elif req_scope == "tenant":
            sql += " AND scope='tenant'"
            if sc:
                sql += " AND tenant_id=?"
                args.append(sc)
        elif req_scope == "personal":
            sql += " AND scope='personal'"
            if sc:
                sql += " AND tenant_id=?"
                args.append(sc)
            if not include_all_personal:
                sql += " AND owner_id=?"
                args.append((owner_id or "").strip())
        else:
            if include_all_personal and not sc:
                pass
            elif include_all_personal and sc:
                sql += " AND (scope='site' OR tenant_id=?)"
                args.append(sc)
            else:
                clauses = ["scope='site'"]
                if sc:
                    clauses.append("(scope='tenant' AND tenant_id=?)")
                    args.append(sc)
                    if owner_id:
                        clauses.append("(scope='personal' AND tenant_id=? AND owner_id=?)")
                        args.extend([sc, owner_id.strip()])
                else:
                    clauses.append("scope='tenant'")
                    if owner_id:
                        clauses.append("(scope='personal' AND owner_id=?)")
                        args.append(owner_id.strip())
                sql += " AND (" + " OR ".join(clauses) + ")"
        if q.strip():
            sql += " AND (title LIKE ? OR summary LIKE ? OR content LIKE ? OR tags_json LIKE ?)"
            pat = f"%{q.strip()}%"
            args.extend([pat, pat, pat, pat])
        sql += " ORDER BY updated_at DESC LIMIT ?"
        args.append(max(1, min(300, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [d for d in (self._decode_kb_doc(r) for r in rows) if d]

    def get_kb_document(self, did: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM kb_documents WHERE id=?", (did,))
        return self._decode_kb_doc(r)

    def upsert_kb_document(
        self,
        *,
        tenant_id: str,
        space_id: str,
        title: str,
        content: str,
        summary: str = "",
        source_type: str = "local",
        external_id: str = "",
        external_url: str = "",
        tags: list[str] | None = None,
        updated_by: str = "owner",
        doc_id: str = "",
        scope: str = "",
        owner_id: str = "",
    ) -> dict[str, Any]:
        now = _utcnow()
        sp = self.get_kb_space(space_id)
        eff_scope = scope or (sp.get("scope") if sp else "tenant") or "tenant"
        eff_owner = owner_id if owner_id else ((sp.get("owner_id") if sp else "") or (updated_by if eff_scope == "personal" else ""))
        eff_tid = "*" if eff_scope == "site" else (tenant_id or (sp.get("tenant_id") if sp else DEFAULT_TENANT_ID))
        chunks_cnt = max(1, (len(content) + 499) // 500)
        auto_sum = summary.strip() or content.strip().replace("\n", " ")[:180]
        existing = None
        if doc_id:
            existing = self.get_kb_document(doc_id)
        elif external_id:
            with self._conn() as conn:
                r = self._fetchone(conn, "SELECT * FROM kb_documents WHERE space_id=? AND external_id=? LIMIT 1", (space_id, external_id))
                existing = self._decode_kb_doc(r)
        with self._lock, self._conn() as conn:
            if existing:
                did = existing["id"]
                cur = self._exec(
                    conn,
                    "UPDATE kb_documents SET title=?, content=?, summary=?, external_url=?, tags_json=?, chunks_count=?, updated_by=?, updated_at=? WHERE id=?",
                    (title.strip(), content, auto_sum, external_url.strip(), json.dumps(tags or [], ensure_ascii=False), chunks_cnt, updated_by, now, did),
                )
            else:
                did = doc_id or f"DOC-{uuid.uuid4().hex[:10]}"
                cur = self._exec(
                    conn,
                    "INSERT INTO kb_documents(id, tenant_id, space_id, scope, owner_id, title, content, summary, source_type, external_id, "
                    "external_url, tags_json, chunks_count, status, updated_by, created_at, updated_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (did, eff_tid, space_id, eff_scope, eff_owner, title.strip(), content, auto_sum, source_type, external_id.strip(), external_url.strip(), json.dumps(tags or [], ensure_ascii=False), chunks_cnt, "active", updated_by, now, now),
                )
            if self.dialect == "mysql":
                cur.close()
        return self.get_kb_document(did)  # type: ignore[return-value]

    def delete_kb_document(self, did: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM kb_documents WHERE id=?", (did,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    # ---------------- Phase 3: Mail Butler (Accounts & Messages) ----------------
    def list_mail_accounts(self, *, tenant_id: str | None = None, include_secret: bool = False) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM mail_accounts WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        sql += " ORDER BY created_at DESC"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        out = []
        for r in rows:
            d = dict(r)
            d["use_ssl"] = bool(d.get("use_ssl"))
            d["enabled"] = bool(d.get("enabled"))
            d["has_password"] = bool(d.get("password"))
            if not include_secret:
                d["password"] = "••••••••" if d.get("password") else ""
            out.append(d)
        return out

    def get_mail_account(self, aid: str, *, include_secret: bool = False) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM mail_accounts WHERE id=?", (aid,))
        if not r:
            return None
        d = dict(r)
        d["use_ssl"] = bool(d.get("use_ssl"))
        d["enabled"] = bool(d.get("enabled"))
        d["has_password"] = bool(d.get("password"))
        if not include_secret:
            d["password"] = "••••••••" if d.get("password") else ""
        return d

    def create_mail_account(self, *, tenant_id: str, owner_id: str, **kw: Any) -> dict[str, Any]:
        aid = f"MAIL-{uuid.uuid4().hex[:8]}"
        now = _utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO mail_accounts(id, tenant_id, owner_id, label, email, imap_host, imap_port, smtp_host, smtp_port, "
                "username, password, use_ssl, enabled, last_sync_at, last_error, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    aid,
                    tenant_id,
                    owner_id,
                    str(kw.get("label") or kw.get("email") or "企业邮箱").strip(),
                    str(kw.get("email") or "").strip(),
                    str(kw.get("imap_host") or "").strip(),
                    int(kw.get("imap_port") or 993),
                    str(kw.get("smtp_host") or "").strip(),
                    int(kw.get("smtp_port") or 465),
                    str(kw.get("username") or kw.get("email") or "").strip(),
                    str(kw.get("password") or ""),
                    1 if kw.get("use_ssl", True) else 0,
                    1 if kw.get("enabled", True) else 0,
                    "",
                    "",
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_mail_account(aid)  # type: ignore[return-value]

    def update_mail_account(self, aid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in ("label", "email", "imap_host", "smtp_host", "username", "last_sync_at", "last_error"):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k]).strip()
        for k in ("imap_port", "smtp_port"):
            if k in patch and patch[k] is not None:
                cols[k] = int(patch[k])
        if "password" in patch and patch["password"] and not str(patch["password"]).startswith("••"):
            cols["password"] = str(patch["password"])
        for k in ("use_ssl", "enabled"):
            if k in patch and patch[k] is not None:
                cols[k] = 1 if patch[k] else 0
        if not cols:
            return self.get_mail_account(aid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE mail_accounts SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _utcnow(), aid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_mail_account(aid)

    def delete_mail_account(self, aid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur1 = self._exec(conn, "DELETE FROM mail_messages WHERE account_id=?", (aid,))
            cur2 = self._exec(conn, "DELETE FROM mail_accounts WHERE id=?", (aid,))
            affected = cur2.rowcount
            if self.dialect == "mysql":
                cur1.close()
                cur2.close()
        return affected > 0

    def list_mail_messages(self, *, tenant_id: str | None = None, account_id: str = "", folder: str = "", limit: int = 80) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM mail_messages WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if account_id:
            sql += " AND account_id=?"
            args.append(account_id)
        if folder:
            sql += " AND folder=?"
            args.append(folder)
        sql += " ORDER BY received_at DESC, created_at DESC LIMIT ?"
        args.append(max(1, min(200, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [dict(r) for r in rows]

    def get_mail_message(self, mid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM mail_messages WHERE id=?", (mid,))
        return dict(r) if r else None

    def upsert_mail_message(self, *, tenant_id: str, account_id: str, message_uid: str = "", **kw: Any) -> dict[str, Any]:
        now = _utcnow()
        existing = None
        if message_uid:
            with self._conn() as conn:
                r = self._fetchone(conn, "SELECT * FROM mail_messages WHERE account_id=? AND message_uid=? LIMIT 1", (account_id, message_uid))
                existing = dict(r) if r else None
        if existing:
            return existing
        mid = f"EML-{uuid.uuid4().hex[:10]}"
        body = str(kw.get("body") or "")
        snippet = str(kw.get("snippet") or body.replace("\n", " ")[:160])
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO mail_messages(id, tenant_id, account_id, folder, message_uid, from_addr, to_addrs, subject, "
                "snippet, body, ai_summary, ai_draft_reply, status, approval_id, received_at, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    mid,
                    tenant_id,
                    account_id,
                    str(kw.get("folder") or "INBOX"),
                    message_uid or mid,
                    str(kw.get("from_addr") or ""),
                    str(kw.get("to_addrs") or ""),
                    str(kw.get("subject") or "(无主题)"),
                    snippet,
                    body,
                    str(kw.get("ai_summary") or ""),
                    str(kw.get("ai_draft_reply") or ""),
                    str(kw.get("status") or "unread"),
                    str(kw.get("approval_id") or ""),
                    str(kw.get("received_at") or now),
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_mail_message(mid)  # type: ignore[return-value]

    def update_mail_message(self, mid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in ("folder", "ai_summary", "ai_draft_reply", "status", "approval_id", "to_addrs", "subject", "body"):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k])
        if not cols:
            return self.get_mail_message(mid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE mail_messages SET {sets} WHERE id=?", (*cols.values(), mid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_mail_message(mid)

    # ---------------- Phase 3: Light Evolution Lab ----------------
    def list_evolution_proposals(self, *, tenant_id: str | None = None, status: str | None = None) -> list[dict[str, Any]]:
        sc = _scope(tenant_id)
        sql = "SELECT * FROM evolution_proposals WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if status:
            sql += " AND status=?"
            args.append(status)
        sql += " ORDER BY created_at DESC LIMIT 100"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [dict(r) for r in rows]

    def get_evolution_proposal(self, pid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM evolution_proposals WHERE id=?", (pid,))
        return dict(r) if r else None

    def create_evolution_proposal(self, *, tenant_id: str, **kw: Any) -> dict[str, Any]:
        pid = f"EVO-{uuid.uuid4().hex[:8]}"
        now = _utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO evolution_proposals(id, tenant_id, target_type, target_name, title, diagnosis, "
                "current_content, proposed_content, sandbox_prompt, baseline_output, candidate_output, "
                "score_baseline, score_candidate, status, published_snapshot, created_by, reviewed_by, reviewed_at, "
                "created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    pid,
                    tenant_id,
                    str(kw.get("target_type") or "system_prompt"),
                    str(kw.get("target_name") or "tenant_prompt"),
                    str(kw.get("title") or "进化优化提案"),
                    str(kw.get("diagnosis") or ""),
                    str(kw.get("current_content") or ""),
                    str(kw.get("proposed_content") or ""),
                    str(kw.get("sandbox_prompt") or ""),
                    str(kw.get("baseline_output") or ""),
                    str(kw.get("candidate_output") or ""),
                    int(kw.get("score_baseline") or 0),
                    int(kw.get("score_candidate") or 0),
                    str(kw.get("status") or "draft"),
                    str(kw.get("published_snapshot") or ""),
                    str(kw.get("created_by") or "owner"),
                    "",
                    "",
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_evolution_proposal(pid)  # type: ignore[return-value]

    def update_evolution_proposal(self, pid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in (
            "title",
            "diagnosis",
            "current_content",
            "proposed_content",
            "sandbox_prompt",
            "baseline_output",
            "candidate_output",
            "status",
            "published_snapshot",
            "reviewed_by",
            "reviewed_at",
        ):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k])
        for k in ("score_baseline", "score_candidate"):
            if k in patch and patch[k] is not None:
                cols[k] = int(patch[k])
        if not cols:
            return self.get_evolution_proposal(pid)
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, f"UPDATE evolution_proposals SET {sets}, updated_at=? WHERE id=?", (*cols.values(), _utcnow(), pid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_evolution_proposal(pid)

    def delete_evolution_proposal(self, pid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM evolution_proposals WHERE id=?", (pid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0
