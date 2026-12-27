"""Schema v8 增量存储扩展：Argi IM 独立端核心关系、通讯录、陌生人配额、审核规则/日志与举报工单。

作为 Mixin 混入 SqliteStore，天然兼容 MySQL 8.4（PyMySQL）与本地 SQLite WAL。
"""
from __future__ import annotations

import json
import re
import uuid
from datetime import UTC, datetime
from typing import Any

from app.core.rbac import DEFAULT_TENANT_ID


def _v8_utcnow() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _v8_today() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


def _v8_scope(tenant_id: str | None) -> str | None:
    if tenant_id is None:
        return None
    t = str(tenant_id).strip()
    return None if (not t or t == "*") else t


DEFAULT_MODERATION_RULES: list[dict[str, Any]] = [
    {
        "id": "MOD-fraud-01",
        "category": "fraud",
        "pattern": "违法博彩洗钱",
        "match_mode": "keyword",
        "action": "block",
    },
    {
        "id": "MOD-illegal-01",
        "category": "illegal",
        "pattern": "出售公民隐私数据",
        "match_mode": "keyword",
        "action": "block",
    },
    {
        "id": "MOD-illegal-02",
        "category": "illegal",
        "pattern": "伪造公章办证",
        "match_mode": "keyword",
        "action": "block",
    },
    {
        "id": "MOD-violence-01",
        "category": "violence",
        "pattern": "木马远控免杀",
        "match_mode": "keyword",
        "action": "block",
    },
    {
        "id": "MOD-politics-01",
        "category": "politics",
        "pattern": "高危敏感测试拦截词",
        "match_mode": "keyword",
        "action": "block",
    },
    {
        "id": "MOD-custom-01",
        "category": "custom",
        "pattern": "敏感脱敏测试词",
        "match_mode": "keyword",
        "action": "mask",
    },
]


def make_argi_id_candidate(username: str, user_id: str = "") -> str:
    clean = re.sub(r"[^a-z0-9_]", "", (username or "").strip().lower())[:24]
    if not clean:
        clean = re.sub(r"[^a-z0-9]", "", (user_id or uuid.uuid4().hex).lower())[-8:]
    return f"argi_{clean}"


class ImV8StoreMixin:
    """Argi IM P0 全套 Schema v8 数据访问方法。"""

    def _seed_im_v8_defaults(self) -> None:
        """幂等补齐存量用户的 argi_id、real_name_status、频道成员表与默认合规词库。"""
        now = _v8_utcnow()
        try:
            with self._lock, self._conn() as conn:
                # 1. 回填缺失 argi_id 与已绑定手机号用户的实名状态
                users = self._fetchall(conn, "SELECT id, username, phone, argi_id, real_name_status FROM users", ())
                used_argi: set[str] = {str(u.get("argi_id") or "").strip().lower() for u in users if u.get("argi_id")}
                for u in users:
                    aid = str(u.get("argi_id") or "").strip()
                    rns = str(u.get("real_name_status") or "").strip() or "unverified"
                    updates: dict[str, Any] = {}
                    if not aid:
                        base = make_argi_id_candidate(str(u.get("username") or ""), str(u.get("id") or ""))
                        cand = base
                        idx = 2
                        while cand.lower() in used_argi:
                            cand = f"{base}_{idx}"
                            idx += 1
                        used_argi.add(cand.lower())
                        updates["argi_id"] = cand
                    if str(u.get("phone") or "").strip() and rns == "unverified":
                        updates["real_name_status"] = "verified"
                    if updates:
                        sets = ", ".join(f"{k}=?" for k in updates)
                        cur = self._exec(conn, f"UPDATE users SET {sets} WHERE id=?", (*updates.values(), u["id"]))
                        if self.dialect == "mysql":
                            cur.close()

                # 2. 回填存量频道成员表 im_channel_members
                channels = self._fetchall(
                    conn,
                    "SELECT id, created_by, member_ids_json, bot_ids_json FROM im_channels",
                    (),
                )
                for ch in channels:
                    cid = ch["id"]
                    try:
                        mids = json.loads(ch.get("member_ids_json") or "[]")
                    except Exception:
                        mids = []
                    try:
                        bids = json.loads(ch.get("bot_ids_json") or "[]")
                    except Exception:
                        bids = []
                    for m in mids:
                        if not m:
                            continue
                        u_row = self._fetchone(conn, "SELECT id FROM users WHERE id=? OR username=? LIMIT 1", (m, m))
                        real_mid = u_row["id"] if u_row else str(m)
                        role = "owner" if (str(m) == str(ch.get("created_by")) or real_mid == str(ch.get("created_by"))) else "member"
                        self._insert_ignore(
                            conn,
                            "im_channel_members",
                            ["id", "channel_id", "member_type", "member_id", "role", "agent_seat", "muted", "pinned", "last_read_msg_id", "last_read_at", "joined_at"],
                            (f"CM-{uuid.uuid4().hex[:10]}", cid, "user", real_mid, role, "", 0, 0, "", "", now),
                        )
                    for b in bids:
                        if not b:
                            continue
                        self._insert_ignore(
                            conn,
                            "im_channel_members",
                            ["id", "channel_id", "member_type", "member_id", "role", "agent_seat", "muted", "pinned", "last_read_msg_id", "last_read_at", "joined_at"],
                            (f"CM-{uuid.uuid4().hex[:10]}", cid, "bot", str(b), "member", "executor", 0, 0, "", "", now),
                        )

                # 3. 预置默认合规词库（仅当表为空时幂等写入）
                cnt_row = self._fetchone(conn, "SELECT COUNT(*) AS n FROM im_moderation_rules", ())
                if int((cnt_row or {}).get("n") or 0) == 0:
                    for rule in DEFAULT_MODERATION_RULES:
                        self._insert_ignore(
                            conn,
                            "im_moderation_rules",
                            ["id", "tenant_id", "category", "pattern", "match_mode", "action", "enabled", "created_by", "created_at", "updated_at"],
                            (
                                rule["id"],
                                "*",
                                rule["category"],
                                rule["pattern"],
                                rule["match_mode"],
                                rule["action"],
                                1,
                                "system",
                                now,
                                now,
                            ),
                        )
        except Exception:
            pass

    # ---------------- User Argi ID & Contacts (R-01 / R-02) ----------------
    def ensure_user_argi_id(self, uid: str) -> str:
        u = self.get_user(uid)
        if not u:
            return ""
        aid = str(u.get("argi_id") or "").strip()
        if aid:
            return aid
        base = make_argi_id_candidate(u["username"], u["id"])
        cand = base
        idx = 2
        with self._lock, self._conn() as conn:
            while self._fetchone(conn, "SELECT id FROM users WHERE argi_id=? AND id<>? LIMIT 1", (cand, u["id"])):
                cand = f"{base}_{idx}"
                idx += 1
            cur = self._exec(conn, "UPDATE users SET argi_id=? WHERE id=?", (cand, u["id"]))
            if self.dialect == "mysql":
                cur.close()
        return cand

    def get_user_by_argi_id(self, argi_id: str) -> dict[str, Any] | None:
        val = (argi_id or "").strip()
        if not val:
            return None
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM users WHERE LOWER(argi_id)=LOWER(?) LIMIT 1", (val,))
        return self._decode_user(r, include_secret=False)

    def search_im_contacts_org(self, tenant_id: str) -> list[dict[str, Any]]:
        """R-01 同企企业通讯录（仅返回本租户正常状态成员，绝不泄露密码/私密信息）。"""
        with self._conn() as conn:
            rows = self._fetchall(
                conn,
                "SELECT id, username, tenant_id, role_id, display_name, role_title, department, job_title, "
                "avatar_color, avatar_url, argi_id, real_name_status, im_status, status "
                "FROM users WHERE tenant_id=? AND (status='active' OR status='' OR status IS NULL) ORDER BY created_at ASC",
                (tenant_id,),
            )
        out: list[dict[str, Any]] = []
        for r in rows:
            d = dict(r)
            if not d.get("argi_id"):
                d["argi_id"] = self.ensure_user_argi_id(d["id"])
            out.append(d)
        return out

    def search_im_user_by_argi_id(
        self,
        query: str,
        *,
        requester_tenant_id: str,
        allow_cross_tenant: bool = False,
    ) -> list[dict[str, Any]]:
        """R-02 搜人：同企支持按 Argi ID / 用户名 / 昵称搜索；跨企仅在策略开启时支持精确 Argi ID 搜索，且不暴露手机号与组织。"""
        q = (query or "").strip()
        if not q:
            return []
        with self._conn() as conn:
            if allow_cross_tenant:
                # 跨企精确匹配 argi_id，同时兼容本企模糊搜索
                rows = self._fetchall(
                    conn,
                    "SELECT id, username, tenant_id, display_name, role_title, department, job_title, "
                    "avatar_color, avatar_url, argi_id, real_name_status, im_status "
                    "FROM users WHERE status='active' AND ("
                    "LOWER(argi_id)=LOWER(?) OR (tenant_id=? AND (username LIKE ? OR display_name LIKE ? OR argi_id LIKE ?))"
                    ") LIMIT 20",
                    (q, requester_tenant_id, f"%{q}%", f"%{q}%", f"%{q}%"),
                )
            else:
                rows = self._fetchall(
                    conn,
                    "SELECT id, username, tenant_id, display_name, role_title, department, job_title, "
                    "avatar_color, avatar_url, argi_id, real_name_status, im_status "
                    "FROM users WHERE status='active' AND tenant_id=? AND "
                    "(LOWER(argi_id)=LOWER(?) OR username LIKE ? OR display_name LIKE ?) LIMIT 20",
                    (requester_tenant_id, q, f"%{q}%", f"%{q}%"),
                )
        results: list[dict[str, Any]] = []
        for r in rows:
            d = dict(r)
            same_tenant = d["tenant_id"] == requester_tenant_id
            results.append(
                {
                    "id": d["id"],
                    "argi_id": d.get("argi_id") or self.ensure_user_argi_id(d["id"]),
                    "display_name": d["display_name"],
                    "avatar_color": d.get("avatar_color") or "#7C3AED",
                    "avatar_url": d.get("avatar_url") or "",
                    "role_title": d.get("role_title") or "" if same_tenant else "",
                    "department": d.get("department") or "" if same_tenant else "",
                    "job_title": d.get("job_title") or "" if same_tenant else "",
                    "same_tenant": same_tenant,
                    "im_status": d.get("im_status") or "active",
                }
            )
        return results

    # ---------------- Channel Members, Unread & DM / Community Binding ----------------
    def upsert_channel_member(
        self,
        channel_id: str,
        member_type: str,
        member_id: str,
        *,
        role: str = "member",
        agent_seat: str = "",
    ) -> dict[str, Any]:
        now = _v8_utcnow()
        with self._lock, self._conn() as conn:
            ex = self._fetchone(
                conn,
                "SELECT * FROM im_channel_members WHERE channel_id=? AND member_type=? AND member_id=? LIMIT 1",
                (channel_id, member_type, member_id),
            )
            if ex:
                cur = self._exec(
                    conn,
                    "UPDATE im_channel_members SET role=?, agent_seat=? WHERE id=?",
                    (role or ex["role"], agent_seat if agent_seat != "" else ex.get("agent_seat", ""), ex["id"]),
                )
                if self.dialect == "mysql":
                    cur.close()
                row_id = ex["id"]
            else:
                row_id = f"CM-{uuid.uuid4().hex[:10]}"
                cur = self._exec(
                    conn,
                    "INSERT INTO im_channel_members(id, channel_id, member_type, member_id, role, agent_seat, "
                    "muted, pinned, last_read_msg_id, last_read_at, joined_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                    (row_id, channel_id, member_type, member_id, role or "member", agent_seat, 0, 0, "", "", now),
                )
                if self.dialect == "mysql":
                    cur.close()
            row = self._fetchone(conn, "SELECT * FROM im_channel_members WHERE id=?", (row_id,))
        return dict(row) if row else {}

    def remove_channel_member(self, channel_id: str, member_type: str, member_id: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "DELETE FROM im_channel_members WHERE channel_id=? AND member_type=? AND member_id=?",
                (channel_id, member_type, member_id),
            )
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    def list_channel_members(self, channel_id: str) -> list[dict[str, Any]]:
        with self._conn() as conn:
            rows = self._fetchall(
                conn,
                "SELECT * FROM im_channel_members WHERE channel_id=? ORDER BY CASE WHEN role='owner' THEN 0 WHEN role='admin' THEN 1 ELSE 2 END, joined_at ASC",
                (channel_id,),
            )
        out: list[dict[str, Any]] = []
        for r in rows:
            d = dict(r)
            d["muted"] = bool(d.get("muted"))
            d["pinned"] = bool(d.get("pinned"))
            out.append(d)
        return out

    def get_channel_member(self, channel_id: str, member_type: str, member_id: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(
                conn,
                "SELECT * FROM im_channel_members WHERE channel_id=? AND member_type=? AND member_id=? LIMIT 1",
                (channel_id, member_type, member_id),
            )
        if not r:
            return None
        d = dict(r)
        d["muted"] = bool(d.get("muted"))
        d["pinned"] = bool(d.get("pinned"))
        return d

    def is_channel_member(self, channel_id: str, user_id: str, username: str = "") -> bool:
        with self._conn() as conn:
            r = self._fetchone(
                conn,
                "SELECT id FROM im_channel_members WHERE channel_id=? AND member_type='user' AND (member_id=? OR member_id=?) LIMIT 1",
                (channel_id, user_id, username or user_id),
            )
            if r:
                return True
        ch = self.get_im_channel(channel_id)
        if not ch:
            return False
        mids = set(ch.get("member_ids") or [])
        return user_id in mids or (bool(username) and username in mids)

    def mark_channel_read(self, channel_id: str, user_id: str, last_msg_id: str = "") -> None:
        now = _v8_utcnow()
        self.upsert_channel_member(channel_id, "user", user_id)
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE im_channel_members SET last_read_msg_id=?, last_read_at=? "
                "WHERE channel_id=? AND member_type='user' AND member_id=?",
                (last_msg_id, now, channel_id, user_id),
            )
            if self.dialect == "mysql":
                cur.close()

    def set_channel_mute(self, channel_id: str, user_id: str, muted: bool) -> dict[str, Any]:
        self.upsert_channel_member(channel_id, "user", user_id)
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE im_channel_members SET muted=? WHERE channel_id=? AND member_type='user' AND member_id=?",
                (1 if muted else 0, channel_id, user_id),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_channel_member(channel_id, "user", user_id) or {"muted": muted}

    def unread_count_for_channel(self, channel_id: str, user_id: str) -> int:
        mem = self.get_channel_member(channel_id, "user", user_id)
        last_at = (mem or {}).get("last_read_at") or ""
        with self._conn() as conn:
            if last_at:
                r = self._fetchone(
                    conn,
                    "SELECT COUNT(*) AS n FROM im_messages WHERE channel_id=? AND deleted_at='' AND created_at>? AND sender_id<>?",
                    (channel_id, last_at, user_id),
                )
            else:
                r = self._fetchone(
                    conn,
                    "SELECT COUNT(*) AS n FROM im_messages WHERE channel_id=? AND deleted_at='' AND sender_id<>?",
                    (channel_id, user_id),
                )
        return int((r or {}).get("n") or 0)

    def list_visible_im_channels(
        self,
        *,
        tenant_id: str,
        user_id: str,
        username: str,
        include_tenant_groups: bool = True,
    ) -> list[dict[str, Any]]:
        """返回用户可见会话：本租户群聊 + 用户本人参与的 dm / bot_dm / 跨租户群聊，严禁泄露他人私聊。"""
        with self._conn() as conn:
            mem_rows = self._fetchall(
                conn,
                "SELECT channel_id FROM im_channel_members WHERE member_type='user' AND (member_id=? OR member_id=?)",
                (user_id, username),
            )
            joined_ids = {str(r["channel_id"]) for r in mem_rows}
            if include_tenant_groups:
                rows = self._fetchall(
                    conn,
                    "SELECT * FROM im_channels WHERE status<>'dissolved' AND (tenant_id=? AND kind='group') ORDER BY pinned DESC, updated_at DESC LIMIT 200",
                    (tenant_id,),
                )
            else:
                rows = []
            by_id: dict[str, dict[str, Any]] = {}
            for r in rows:
                c = self._decode_channel(r)
                if c:
                    by_id[c["id"]] = c
            for jid in joined_ids:
                if jid in by_id:
                    continue
                r = self._fetchone(conn, "SELECT * FROM im_channels WHERE id=? AND status<>'dissolved'", (jid,))
                c = self._decode_channel(r)
                if not c:
                    continue
                # 严禁将他人的 1v1 私聊混入列表（bot_dm 额外核验归属人）
                if c.get("kind") == "bot_dm":
                    owner_uid = str(c.get("owner_user_id") or "")
                    if owner_uid and owner_uid != user_id:
                        continue
                by_id[c["id"]] = c
            # 兜底检查 member_ids JSON 中包含当前用户但尚未写入 member 表的 dm
            dm_rows = self._fetchall(
                conn,
                "SELECT * FROM im_channels WHERE status<>'dissolved' AND kind IN ('dm','bot_dm') AND tenant_id=? ORDER BY updated_at DESC LIMIT 100",
                (tenant_id,),
            )
            for r in dm_rows:
                c = self._decode_channel(r)
                if not c or c["id"] in by_id:
                    continue
                if c.get("kind") == "bot_dm":
                    owner_uid = str(c.get("owner_user_id") or "")
                    if owner_uid and owner_uid != user_id:
                        continue
                mids = set(c.get("member_ids") or [])
                if user_id in mids or (username and username in mids):
                    by_id[c["id"]] = c

        # 终极隐私保险丝：再次核验任何 dm / bot_dm 会话必须确实包含当前用户
        items = [
            c for c in by_id.values()
            if (c.get("kind") or "group") not in ("dm", "bot_dm")
            or self.is_channel_member(c["id"], user_id, username)
        ]
        items.sort(key=lambda x: (1 if x.get("pinned") else 0, str(x.get("updated_at") or "")), reverse=True)
        return items

    def find_or_create_dm_channel(
        self,
        *,
        tenant_id: str,
        user_a: dict[str, Any],
        target_type: str,
        target_obj: dict[str, Any],
    ) -> dict[str, Any]:
        """幂等创建或打开 1v1 真人私聊（dm）或人↔数字员工私聊（bot_dm）。"""
        uid_a = user_a["id"]
        if target_type == "bot":
            kind = "bot_dm"
            key_pair = f"bot_dm:{uid_a}:{target_obj['id']}"
            title = f"{target_obj['name']} (@{target_obj['handle']})"
            desc = target_obj.get("role_title") or "与数字员工 1 对 1 协作私聊"
            member_ids = [uid_a]
            bot_ids = [target_obj["id"]]
        else:
            kind = "dm"
            pair = sorted([uid_a, target_obj["id"]])
            key_pair = f"dm:{pair[0]}:{pair[1]}"
            title = f"{user_a.get('display_name') or user_a['username']} · {target_obj.get('display_name') or target_obj['username']}"
            desc = "1 对 1 私聊会话"
            member_ids = pair
            bot_ids = []

        with self._conn() as conn:
            ex = self._fetchone(
                conn,
                "SELECT * FROM im_channels WHERE source_object_type='dm_key' AND source_object_id=? AND status<>'dissolved' LIMIT 1",
                (key_pair,),
            )
        if ex:
            ch = self._decode_channel(ex)
            if ch:
                return ch

        ch = self.create_im_channel(
            tenant_id=tenant_id,
            name=title,
            description=desc,
            kind=kind,
            bot_ids=bot_ids,
            member_ids=member_ids,
            created_by=user_a["username"],
            owner_user_id=uid_a,
            source_object_type="dm_key",
            source_object_id=key_pair,
            pinned=False,
        )
        self.upsert_channel_member(ch["id"], "user", uid_a, role="owner")
        if target_type == "bot":
            self.upsert_channel_member(ch["id"], "bot", target_obj["id"], role="member", agent_seat="executor")
        else:
            self.upsert_channel_member(ch["id"], "user", target_obj["id"], role="member")
        return ch

    def find_or_create_community_channel(
        self,
        *,
        tenant_id: str,
        source_object_type: str,
        source_object_id: str,
        name: str,
        creator_username: str,
        user_id: str,
        external_notice: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """双轨群绑定：社区对象（圈子/课程/活动）唯一绑定一个 Argi IM 主群，不搬运外部微信/飞书聊天正文。"""
        stype = (source_object_type or "circle").strip().lower()
        sid = (source_object_id or "").strip()
        with self._conn() as conn:
            ex = self._fetchone(
                conn,
                "SELECT * FROM im_channels WHERE source_object_type=? AND source_object_id=? AND status<>'dissolved' LIMIT 1",
                (stype, sid),
            )
        if ex:
            ch = self._decode_channel(ex)
            if ch:
                self.upsert_channel_member(ch["id"], "user", user_id, role="member")
                if external_notice and not ch.get("external_notice"):
                    ch = self.update_im_channel(ch["id"], {"external_notice": external_notice}) or ch
                return ch

        ch = self.create_im_channel(
            tenant_id=tenant_id,
            name=name.strip() or f"社区群 · {sid}",
            description=f"由阿吉社区（{stype}:{sid}）自动关联的 Argi IM 协作主群；成员在此沟通、沉淀知识并交办数字员工工作。",
            kind="group",
            created_by=creator_username,
            owner_user_id=user_id,
            source_object_type=stype,
            source_object_id=sid,
            external_notice=external_notice or {},
            pinned=False,
        )
        self.upsert_channel_member(ch["id"], "user", user_id, role="owner")
        for bid in ch.get("bot_ids") or []:
            self.upsert_channel_member(ch["id"], "bot", bid, role="member", agent_seat="executor")
        self.add_im_message(
            tenant_id=tenant_id,
            channel_id=ch["id"],
            sender_type="system",
            sender_id="system",
            sender_name="Argi IM 社区联动",
            sender_avatar="#7C3AED",
            content=f"已自动创建并关联社区主群「{ch['name']}」。群内可随时 `@argi` 等数字员工协同，任意消息可一键「转为工作」进入任务主账。",
            msg_type="system",
        )
        return ch

    # ---------------- Messages P0 Helpers ----------------
    def recall_im_message(self, mid: str) -> dict[str, Any] | None:
        now = _v8_utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "UPDATE im_messages SET recalled_at=? WHERE id=?", (now, mid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_message(mid)

    def soft_delete_im_message(self, mid: str) -> dict[str, Any] | None:
        now = _v8_utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "UPDATE im_messages SET deleted_at=? WHERE id=?", (now, mid))
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_message(mid, include_deleted=True)

    def update_im_message_meta(self, mid: str, meta_patch: dict[str, Any]) -> dict[str, Any] | None:
        existing = self.get_im_message(mid, include_deleted=True)
        if not existing:
            return None
        merged = {**(existing.get("meta") or {}), **meta_patch}
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE im_messages SET meta_json=? WHERE id=?",
                (json.dumps(merged, ensure_ascii=False), mid),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_message(mid)

    def search_im_messages(
        self,
        *,
        visible_channel_ids: list[str],
        q: str,
        channel_id: str = "",
        limit: int = 40,
    ) -> list[dict[str, Any]]:
        kw = (q or "").strip()
        if not kw or not visible_channel_ids:
            return []
        target_ids = [channel_id] if (channel_id and channel_id in visible_channel_ids) else visible_channel_ids[:80]
        if not target_ids:
            return []
        placeholders = ",".join("?" for _ in target_ids)
        sql = (
            f"SELECT * FROM im_messages WHERE channel_id IN ({placeholders}) "
            "AND deleted_at='' AND recalled_at='' AND content LIKE ? "
            "ORDER BY created_at DESC LIMIT ?"
        )
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, [*target_ids, f"%{kw}%", max(1, min(100, limit))])
        return [m for m in (self._decode_im_msg(r) for r in rows) if m]

    def list_channel_files(self, channel_id: str, limit: int = 50) -> list[dict[str, Any]]:
        with self._conn() as conn:
            rows = self._fetchall(
                conn,
                "SELECT * FROM im_messages WHERE channel_id=? AND deleted_at='' AND recalled_at='' AND msg_type='file_ref' "
                "ORDER BY created_at DESC LIMIT ?",
                (channel_id, limit),
            )
        return [m for m in (self._decode_im_msg(r) for r in rows) if m]

    def list_channel_task_cards(self, channel_id: str, limit: int = 100) -> list[dict[str, Any]]:
        with self._conn() as conn:
            rows = self._fetchall(
                conn,
                "SELECT * FROM im_messages WHERE channel_id=? AND deleted_at='' AND task_id<>'' "
                "ORDER BY created_at DESC LIMIT ?",
                (channel_id, limit),
            )
        return [m for m in (self._decode_im_msg(r) for r in rows) if m]

    # ---------------- Friendships & Dual Confirmation (R-02 / R-03 / R-07) ----------------
    @staticmethod
    def _decode_friendship(r: Any) -> dict[str, Any] | None:
        if not r:
            return None
        d = dict(r)
        try:
            d["scope"] = json.loads(d.pop("scope_json", "{}") or "{}")
        except Exception:
            d["scope"] = {}
        d["greeting_count"] = int(d.get("greeting_count") or 0)
        return d

    def get_friendship(self, type_a: str, id_a: str, type_b: str, id_b: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(
                conn,
                "SELECT * FROM im_friendships WHERE "
                "(requester_type=? AND requester_id=? AND target_type=? AND target_id=?) OR "
                "(requester_type=? AND requester_id=? AND target_type=? AND target_id=?) "
                "ORDER BY updated_at DESC LIMIT 1",
                (type_a, id_a, type_b, id_b, type_b, id_b, type_a, id_a),
            )
        return self._decode_friendship(r)

    def get_friendship_by_id(self, fid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM im_friendships WHERE id=?", (fid,))
        return self._decode_friendship(r)

    def list_friendships_for_user(self, user_id: str, owned_bot_ids: list[str] | None = None) -> list[dict[str, Any]]:
        bot_ids = [b for b in (owned_bot_ids or []) if b]
        sql = "SELECT * FROM im_friendships WHERE initiator_user_id=? OR approver_user_id=? OR (requester_type='user' AND requester_id=?) OR (target_type='user' AND target_id=?)"
        args: list[Any] = [user_id, user_id, user_id, user_id]
        if bot_ids:
            ph = ",".join("?" for _ in bot_ids)
            sql += f" OR (requester_type='bot' AND requester_id IN ({ph})) OR (target_type='bot' AND target_id IN ({ph}))"
            args.extend(bot_ids)
            args.extend(bot_ids)
        sql += " ORDER BY updated_at DESC LIMIT 200"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [f for f in (self._decode_friendship(r) for r in rows) if f]

    def create_or_update_friendship(
        self,
        *,
        requester_type: str,
        requester_id: str,
        target_type: str,
        target_id: str,
        initiator_user_id: str,
        approver_user_id: str,
        status: str = "pending",
        note: str = "",
        scope: dict[str, Any] | None = None,
        greeting_count: int | None = None,
    ) -> dict[str, Any]:
        now = _v8_utcnow()
        existing = self.get_friendship(requester_type, requester_id, target_type, target_id)
        with self._lock, self._conn() as conn:
            if existing:
                fid = existing["id"]
                g_cnt = existing["greeting_count"] if greeting_count is None else int(greeting_count)
                cur = self._exec(
                    conn,
                    "UPDATE im_friendships SET requester_type=?, requester_id=?, target_type=?, target_id=?, "
                    "initiator_user_id=?, approver_user_id=?, status=?, greeting_count=?, note=?, scope_json=?, updated_at=? WHERE id=?",
                    (
                        requester_type,
                        requester_id,
                        target_type,
                        target_id,
                        initiator_user_id,
                        approver_user_id,
                        status,
                        g_cnt,
                        note.strip(),
                        json.dumps(scope or existing.get("scope") or {}, ensure_ascii=False),
                        now,
                        fid,
                    ),
                )
            else:
                fid = f"FRD-{uuid.uuid4().hex[:10]}"
                cur = self._exec(
                    conn,
                    "INSERT INTO im_friendships(id, requester_type, requester_id, target_type, target_id, "
                    "initiator_user_id, approver_user_id, status, greeting_count, note, scope_json, expires_at, created_at, updated_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        fid,
                        requester_type,
                        requester_id,
                        target_type,
                        target_id,
                        initiator_user_id,
                        approver_user_id,
                        status,
                        int(greeting_count or 0),
                        note.strip(),
                        json.dumps(scope or {}, ensure_ascii=False),
                        "",
                        now,
                        now,
                    ),
                )
            if self.dialect == "mysql":
                cur.close()
        return self.get_friendship_by_id(fid)  # type: ignore[return-value]

    def decide_friendship(self, fid: str, decision: str) -> dict[str, Any] | None:
        status_map = {
            "accept": "accepted",
            "reject": "rejected",
            "block": "blocked",
            "revoke": "revoked",
        }
        next_status = status_map.get(decision.strip().lower(), "rejected")
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE im_friendships SET status=?, updated_at=? WHERE id=?",
                (next_status, _v8_utcnow(), fid),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_friendship_by_id(fid)

    def increment_greeting_count(self, fid: str) -> int:
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE im_friendships SET greeting_count = greeting_count + 1, updated_at=? WHERE id=?",
                (_v8_utcnow(), fid),
            )
            if self.dialect == "mysql":
                cur.close()
            r = self._fetchone(conn, "SELECT greeting_count FROM im_friendships WHERE id=?", (fid,))
        return int((r or {}).get("greeting_count") or 0)

    # ---------------- Atomic Stranger Free Turns (R-04) ----------------
    def consume_stranger_turn(self, user_id: str, bot_id: str, daily_limit: int) -> tuple[bool, int, int]:
        """原子计数（防并发绕过）：返回 (allowed, used_turns, daily_limit)。"""
        lim = max(0, int(daily_limit))
        if lim <= 0:
            return False, 0, 0
        today = _v8_today()
        now = _v8_utcnow()
        with self._lock, self._conn() as conn:
            self._insert_ignore(
                conn,
                "im_stranger_quotas",
                ["id", "user_id", "bot_id", "stat_date", "used_turns", "updated_at"],
                (f"STQ-{uuid.uuid4().hex[:10]}", user_id, bot_id, today, 0, now),
            )
            cur = self._exec(
                conn,
                "UPDATE im_stranger_quotas SET used_turns = used_turns + 1, updated_at=? "
                "WHERE user_id=? AND bot_id=? AND stat_date=? AND used_turns < ?",
                (now, user_id, bot_id, today, lim),
            )
            allowed = cur.rowcount > 0
            if self.dialect == "mysql":
                cur.close()
            r = self._fetchone(
                conn,
                "SELECT used_turns FROM im_stranger_quotas WHERE user_id=? AND bot_id=? AND stat_date=?",
                (user_id, bot_id, today),
            )
            used = int((r or {}).get("used_turns") or 0)
        return allowed, used, lim

    # ---------------- Digital Employee Quotas (R-05 / R-06) ----------------
    def count_user_personal_bots(self, owner_user_id: str) -> int:
        with self._conn() as conn:
            r = self._fetchone(
                conn,
                "SELECT COUNT(*) AS n FROM im_bots WHERE owner_user_id=? AND scope='personal' AND status<>'deleted'",
                (owner_user_id,),
            )
        return int((r or {}).get("n") or 0)

    def count_bots_created_today(self, *, tenant_id: str, owner_user_id: str = "") -> int:
        prefix = f"{_v8_today()}%"
        with self._conn() as conn:
            if owner_user_id:
                r = self._fetchone(
                    conn,
                    "SELECT COUNT(*) AS n FROM im_bots WHERE owner_user_id=? AND created_at LIKE ?",
                    (owner_user_id, prefix),
                )
            else:
                r = self._fetchone(
                    conn,
                    "SELECT COUNT(*) AS n FROM im_bots WHERE tenant_id=? AND is_system=0 AND created_at LIKE ?",
                    (tenant_id, prefix),
                )
        return int((r or {}).get("n") or 0)

    # ---------------- Moderation Rules, Logs & Reports (R-09 / R-11 / R-12) ----------------
    def list_moderation_rules(self, *, tenant_id: str | None = None, enabled_only: bool = False) -> list[dict[str, Any]]:
        sc = _v8_scope(tenant_id)
        sql = "SELECT * FROM im_moderation_rules WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND (tenant_id='*' OR tenant_id=?)"
            args.append(sc)
        if enabled_only:
            sql += " AND enabled=1"
        sql += " ORDER BY created_at DESC LIMIT 300"
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        out = []
        for r in rows:
            d = dict(r)
            d["enabled"] = bool(d.get("enabled"))
            out.append(d)
        return out

    def create_moderation_rule(
        self,
        *,
        tenant_id: str = "*",
        category: str = "custom",
        pattern: str,
        match_mode: str = "keyword",
        action: str = "block",
        enabled: bool = True,
        created_by: str = "owner",
    ) -> dict[str, Any]:
        rid = f"MOD-{uuid.uuid4().hex[:8]}"
        now = _v8_utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO im_moderation_rules(id, tenant_id, category, pattern, match_mode, action, enabled, created_by, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?)",
                (
                    rid,
                    tenant_id or "*",
                    category.strip() or "custom",
                    pattern.strip(),
                    match_mode if match_mode in ("keyword", "regex") else "keyword",
                    action if action in ("block", "mask", "flag") else "block",
                    1 if enabled else 0,
                    created_by,
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
            r = self._fetchone(conn, "SELECT * FROM im_moderation_rules WHERE id=?", (rid,))
        d = dict(r) if r else {}
        d["enabled"] = bool(d.get("enabled"))
        return d

    def update_moderation_rule(self, rid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        cols: dict[str, Any] = {}
        for k in ("category", "pattern", "match_mode", "action"):
            if k in patch and patch[k] is not None:
                cols[k] = str(patch[k]).strip()
        if "enabled" in patch and patch["enabled"] is not None:
            cols["enabled"] = 1 if patch["enabled"] else 0
        if not cols:
            with self._conn() as conn:
                r = self._fetchone(conn, "SELECT * FROM im_moderation_rules WHERE id=?", (rid,))
            return dict(r) if r else None
        sets = ", ".join(f"{k}=?" for k in cols)
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                f"UPDATE im_moderation_rules SET {sets}, updated_at=? WHERE id=?",
                (*cols.values(), _v8_utcnow(), rid),
            )
            if self.dialect == "mysql":
                cur.close()
            r = self._fetchone(conn, "SELECT * FROM im_moderation_rules WHERE id=?", (rid,))
        if not r:
            return None
        d = dict(r)
        d["enabled"] = bool(d.get("enabled"))
        return d

    def delete_moderation_rule(self, rid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = self._exec(conn, "DELETE FROM im_moderation_rules WHERE id=?", (rid,))
            affected = cur.rowcount
            if self.dialect == "mysql":
                cur.close()
        return affected > 0

    def add_moderation_log(
        self,
        *,
        tenant_id: str,
        user_id: str,
        channel_id: str = "",
        direction: str = "input",
        provider: str = "local",
        action: str = "blocked",
        matched_rule: str = "",
        content_excerpt: str = "",
        ip: str = "",
    ) -> dict[str, Any]:
        lid = f"MLG-{uuid.uuid4().hex[:10]}"
        now = _v8_utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO im_moderation_logs(id, tenant_id, user_id, channel_id, direction, provider, action, matched_rule, content_excerpt, ip, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (
                    lid,
                    tenant_id or DEFAULT_TENANT_ID,
                    user_id,
                    channel_id,
                    direction,
                    provider,
                    action,
                    matched_rule[:120],
                    content_excerpt[:500],
                    ip[:64],
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return {"id": lid, "created_at": now}

    def list_moderation_logs(self, *, tenant_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        sc = _v8_scope(tenant_id)
        sql = "SELECT * FROM im_moderation_logs WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(max(1, min(300, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [dict(r) for r in rows]

    def create_im_report(
        self,
        *,
        tenant_id: str,
        reporter_id: str,
        reporter_name: str,
        target_type: str,
        target_id: str,
        channel_id: str = "",
        reason: str,
        detail: str = "",
        snapshot: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        rid = f"RPT-{uuid.uuid4().hex[:10]}"
        now = _v8_utcnow()
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "INSERT INTO im_reports(id, tenant_id, reporter_id, reporter_name, target_type, target_id, channel_id, "
                "reason, detail, snapshot_json, status, action_taken, handler_id, handle_note, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    rid,
                    tenant_id or DEFAULT_TENANT_ID,
                    reporter_id,
                    reporter_name,
                    target_type,
                    target_id,
                    channel_id,
                    reason.strip()[:120],
                    detail.strip()[:1000],
                    json.dumps(snapshot or {}, ensure_ascii=False),
                    "open",
                    "",
                    "",
                    "",
                    now,
                    now,
                ),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_report(rid)  # type: ignore[return-value]

    @staticmethod
    def _decode_report(r: Any) -> dict[str, Any] | None:
        if not r:
            return None
        d = dict(r)
        try:
            d["snapshot"] = json.loads(d.pop("snapshot_json", "{}") or "{}")
        except Exception:
            d["snapshot"] = {}
        return d

    def get_im_report(self, rid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = self._fetchone(conn, "SELECT * FROM im_reports WHERE id=?", (rid,))
        return self._decode_report(r)

    def list_im_reports(self, *, tenant_id: str | None = None, status: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        sc = _v8_scope(tenant_id)
        sql = "SELECT * FROM im_reports WHERE 1=1"
        args: list[Any] = []
        if sc:
            sql += " AND tenant_id=?"
            args.append(sc)
        if status:
            sql += " AND status=?"
            args.append(status)
        sql += " ORDER BY CASE WHEN status='open' THEN 0 ELSE 1 END, created_at DESC LIMIT ?"
        args.append(max(1, min(300, limit)))
        with self._conn() as conn:
            rows = self._fetchall(conn, sql, args)
        return [x for x in (self._decode_report(r) for r in rows) if x]

    def resolve_im_report(
        self,
        rid: str,
        *,
        handler_id: str,
        status: str = "resolved",
        action_taken: str = "",
        handle_note: str = "",
    ) -> dict[str, Any] | None:
        with self._lock, self._conn() as conn:
            cur = self._exec(
                conn,
                "UPDATE im_reports SET status=?, action_taken=?, handler_id=?, handle_note=?, updated_at=? WHERE id=?",
                (status, action_taken, handler_id, handle_note.strip()[:500], _v8_utcnow(), rid),
            )
            if self.dialect == "mysql":
                cur.close()
        return self.get_im_report(rid)
