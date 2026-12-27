"""阿吉社区真实业务运营持久化层（活动报名、圈子加入审核与成员、主理人私信、社区投稿/申请）。

严格兼容 MySQL 8.4（InnoDB / utf8mb4）与 SQLite WAL：
- 所有主键与唯一索引列均使用定长 VARCHAR，索引长度远低于 MySQL 3072 字节上限；
- 撤回申请时物理清除个人联系信息，防敏感资料滞留。
"""
from __future__ import annotations

import hashlib
import json
import secrets
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from app.core.errors import err
from app.core.rbac import Principal

COMMUNITY_OPS_TABLES = (
    "community_event_registrations",
    "community_circle_memberships",
    "community_circle_dms",
    "community_submissions",
)


def _now() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def init_community_ops_schema(store, conn) -> None:
    store._exec(
        conn,
        """
        CREATE TABLE IF NOT EXISTS community_event_registrations (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            username VARCHAR(128) NOT NULL DEFAULT '',
            event_route VARCHAR(240) NOT NULL,
            event_title VARCHAR(200) NOT NULL,
            event_when VARCHAR(120) NOT NULL DEFAULT '',
            event_where VARCHAR(160) NOT NULL DEFAULT '',
            fee_kind VARCHAR(16) NOT NULL DEFAULT 'free',
            price_text VARCHAR(64) NOT NULL DEFAULT '',
            amount_fen INTEGER NOT NULL DEFAULT 0,
            pay_channel VARCHAR(32) NOT NULL DEFAULT 'free',
            payment_status VARCHAR(24) NOT NULL DEFAULT 'free',
            ticket_code VARCHAR(32) NOT NULL,
            attendee_name VARCHAR(120) NOT NULL DEFAULT '',
            attendee_phone VARCHAR(64) NOT NULL DEFAULT '',
            note TEXT NOT NULL,
            status VARCHAR(24) NOT NULL DEFAULT 'registered',
            checked_in_at VARCHAR(32) NOT NULL DEFAULT '',
            created_at VARCHAR(32) NOT NULL,
            updated_at VARCHAR(32) NOT NULL,
            UNIQUE (tenant_id, user_id, event_route)
        )
        """,
    ).close()

    store._exec(
        conn,
        """
        CREATE TABLE IF NOT EXISTS community_circle_memberships (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            username VARCHAR(128) NOT NULL DEFAULT '',
            display_name VARCHAR(128) NOT NULL DEFAULT '',
            circle_slug VARCHAR(120) NOT NULL,
            circle_title VARCHAR(200) NOT NULL DEFAULT '',
            im_group_title VARCHAR(200) NOT NULL DEFAULT '',
            review_mode VARCHAR(16) NOT NULL DEFAULT 'open',
            status VARCHAR(24) NOT NULL DEFAULT 'pending',
            role VARCHAR(24) NOT NULL DEFAULT 'member',
            apply_note TEXT NOT NULL,
            im_channel_id VARCHAR(64) NOT NULL DEFAULT '',
            reviewed_by VARCHAR(64) NOT NULL DEFAULT '',
            review_note TEXT NOT NULL,
            created_at VARCHAR(32) NOT NULL,
            updated_at VARCHAR(32) NOT NULL,
            UNIQUE (tenant_id, user_id, circle_slug)
        )
        """,
    ).close()

    store._exec(
        conn,
        """
        CREATE TABLE IF NOT EXISTS community_circle_dms (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            username VARCHAR(128) NOT NULL DEFAULT '',
            display_name VARCHAR(128) NOT NULL DEFAULT '',
            circle_slug VARCHAR(120) NOT NULL,
            sender_role VARCHAR(16) NOT NULL DEFAULT 'user',
            content TEXT NOT NULL,
            created_at VARCHAR(32) NOT NULL
        )
        """,
    ).close()

    store._exec(
        conn,
        """
        CREATE TABLE IF NOT EXISTS community_submissions (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            username VARCHAR(128) NOT NULL DEFAULT '',
            form_route VARCHAR(240) NOT NULL,
            category VARCHAR(32) NOT NULL DEFAULT 'other',
            title VARCHAR(200) NOT NULL DEFAULT '',
            details_json LONGTEXT NOT NULL,
            dedupe_key VARCHAR(64),
            status VARCHAR(24) NOT NULL DEFAULT 'pending',
            published_cms_id VARCHAR(64) NOT NULL DEFAULT '',
            review_note TEXT NOT NULL,
            reviewed_by VARCHAR(64) NOT NULL DEFAULT '',
            created_at VARCHAR(32) NOT NULL,
            updated_at VARCHAR(32) NOT NULL,
            UNIQUE (tenant_id, user_id, dedupe_key)
        )
        """,
    ).close()


# ============================================================
# 1. 活动报名（Events）
# ============================================================

def _mask_phone(phone: str) -> str:
    s = (phone or "").strip()
    if len(s) >= 7:
        return s[:3] + "****" + s[-4:]
    return s


def _serialize_event_reg(row: dict[str, Any], *, include_raw_phone: bool = False) -> dict[str, Any]:
    out = dict(row)
    if not include_raw_phone:
        out["attendee_phone_masked"] = _mask_phone(str(out.get("attendee_phone") or ""))
    return out


def register_event(
    store,
    owner: Principal,
    *,
    event_route: str,
    event_title: str,
    event_when: str,
    event_where: str,
    fee_kind: str,
    price_text: str,
    amount_fen: int,
    pay_channel: str,
    payment_status: str,
    attendee_name: str,
    attendee_phone: str,
    note: str,
) -> dict[str, Any]:
    now = _now()
    route = event_route.strip()[:240]
    with store._lock, store._conn() as conn:
        existing = store._fetchone(
            conn,
            "SELECT * FROM community_event_registrations WHERE tenant_id=? AND user_id=? AND event_route=?",
            (owner.tenant_id, owner.user_id, route),
        )
        if existing:
            if existing["status"] in ("registered", "checked_in"):
                # 幂等更新备注与参会信息，保持原票号不变
                store._exec(
                    conn,
                    """UPDATE community_event_registrations
                       SET attendee_name=?, attendee_phone=?, note=?, updated_at=?
                       WHERE id=?""",
                    (attendee_name, attendee_phone, note, now, existing["id"]),
                ).close()
            else:
                # 取消后重新报名：激活记录并保留/刷新票号
                ticket = existing.get("ticket_code") or f"ARG-EV-{secrets.token_hex(3).upper()}"
                store._exec(
                    conn,
                    """UPDATE community_event_registrations
                       SET event_title=?, event_when=?, event_where=?, fee_kind=?, price_text=?,
                           amount_fen=?, pay_channel=?, payment_status=?, ticket_code=?,
                           attendee_name=?, attendee_phone=?, note=?, status='registered',
                           checked_in_at='', updated_at=?
                       WHERE id=?""",
                    (
                        event_title, event_when, event_where, fee_kind, price_text,
                        amount_fen, pay_channel, payment_status, ticket,
                        attendee_name, attendee_phone, note, now, existing["id"],
                    ),
                ).close()
            row = store._fetchone(conn, "SELECT * FROM community_event_registrations WHERE id=?", (existing["id"],))
            return _serialize_event_reg(row)

        rid = f"EVR-{uuid4().hex[:10]}"
        ticket = f"ARG-EV-{secrets.token_hex(3).upper()}"
        store._exec(
            conn,
            """INSERT INTO community_event_registrations
               (id, tenant_id, user_id, username, event_route, event_title, event_when, event_where,
                fee_kind, price_text, amount_fen, pay_channel, payment_status, ticket_code,
                attendee_name, attendee_phone, note, status, checked_in_at, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'registered','',?,?)""",
            (
                rid, owner.tenant_id, owner.user_id, owner.username, route, event_title[:200],
                event_when[:120], event_where[:160], fee_kind[:16], price_text[:64],
                max(0, int(amount_fen)), pay_channel[:32], payment_status[:24], ticket,
                attendee_name[:120], attendee_phone[:64], note[:1000], now, now,
            ),
        ).close()
        row = store._fetchone(conn, "SELECT * FROM community_event_registrations WHERE id=?", (rid,))
        return _serialize_event_reg(row)


def list_event_registrations(
    store,
    *,
    tenant_id: str | None,
    user_id: str | None = None,
    event_route: str = "",
    status: str = "",
    limit: int = 100,
) -> list[dict[str, Any]]:
    conds, args = [], []
    if tenant_id:
        conds.append("tenant_id=?")
        args.append(tenant_id)
    if user_id:
        conds.append("user_id=?")
        args.append(user_id)
    if event_route.strip():
        conds.append("event_route=?")
        args.append(event_route.strip())
    if status.strip():
        conds.append("status=?")
        args.append(status.strip())
    where = " AND ".join(conds) or "1=1"
    with store._conn() as conn:
        rows = store._fetchall(
            conn,
            f"SELECT * FROM community_event_registrations WHERE {where} ORDER BY updated_at DESC, id DESC LIMIT ?",
            [*args, max(1, min(300, limit))],
        )
    return [_serialize_event_reg(r, include_raw_phone=(user_id is None)) for r in rows]


def count_event_registrations_by_route(store) -> dict[str, int]:
    with store._conn() as conn:
        rows = store._fetchall(
            conn,
            "SELECT event_route, COUNT(*) AS cnt FROM community_event_registrations "
            "WHERE status IN ('registered','checked_in') GROUP BY event_route",
        )
    return {str(r["event_route"]): int(r["cnt"] or 0) for r in rows}


def update_event_registration_status(
    store,
    *,
    reg_id: str,
    tenant_id: str | None,
    owner_user_id: str | None,
    status: str,
) -> dict[str, Any]:
    now = _now()
    conds, args = ["id=?"], [reg_id]
    if tenant_id:
        conds.append("tenant_id=?")
        args.append(tenant_id)
    if owner_user_id:
        conds.append("user_id=?")
        args.append(owner_user_id)
    where = " AND ".join(conds)
    with store._lock, store._conn() as conn:
        row = store._fetchone(conn, f"SELECT * FROM community_event_registrations WHERE {where}", args)
        if not row:
            raise err("NOT_FOUND", "活动报名记录不存在")
        if status == "checked_in":
            if row["status"] == "cancelled":
                raise err("CONFIG_INVALID", "已取消的报名无法签到", status=409)
            store._exec(
                conn,
                "UPDATE community_event_registrations SET status='checked_in', checked_in_at=?, updated_at=? WHERE id=?",
                (now, now, reg_id),
            ).close()
        elif status == "cancelled":
            store._exec(
                conn,
                "UPDATE community_event_registrations SET status='cancelled', updated_at=? WHERE id=?",
                (now, reg_id),
            ).close()
        else:
            raise err("CONFIG_INVALID", "不支持的报名状态")
        updated = store._fetchone(conn, "SELECT * FROM community_event_registrations WHERE id=?", (reg_id,))
        return _serialize_event_reg(updated, include_raw_phone=(owner_user_id is None))


# ============================================================
# 2. 圈子加入、审核、成员管理与主理人私信（Circles）
# ============================================================

def join_circle_record(
    store,
    owner: Principal,
    *,
    circle_slug: str,
    circle_title: str,
    im_group_title: str,
    review_mode: str,
    apply_note: str,
) -> dict[str, Any]:
    now = _now()
    slug = circle_slug.strip()[:120]
    mode = "review" if review_mode == "review" else "open"
    target_status = "member" if mode == "open" else "pending"
    display = owner.display_name or owner.username
    with store._lock, store._conn() as conn:
        existing = store._fetchone(
            conn,
            "SELECT * FROM community_circle_memberships WHERE tenant_id=? AND user_id=? AND circle_slug=?",
            (owner.tenant_id, owner.user_id, slug),
        )
        if existing:
            if existing["status"] == "member":
                return dict(existing)
            if existing["status"] == "pending" and target_status == "pending":
                store._exec(
                    conn,
                    "UPDATE community_circle_memberships SET apply_note=?, updated_at=? WHERE id=?",
                    (apply_note[:1000], now, existing["id"]),
                ).close()
                return dict(store._fetchone(conn, "SELECT * FROM community_circle_memberships WHERE id=?", (existing["id"],)))
            store._exec(
                conn,
                """UPDATE community_circle_memberships
                   SET circle_title=?, im_group_title=?, review_mode=?, status=?, apply_note=?,
                       review_note='', reviewed_by='', updated_at=?
                   WHERE id=?""",
                (circle_title[:200], im_group_title[:200], mode, target_status, apply_note[:1000], now, existing["id"]),
            ).close()
            return dict(store._fetchone(conn, "SELECT * FROM community_circle_memberships WHERE id=?", (existing["id"],)))

        mid = f"CIR-{uuid4().hex[:10]}"
        store._exec(
            conn,
            """INSERT INTO community_circle_memberships
               (id, tenant_id, user_id, username, display_name, circle_slug, circle_title,
                im_group_title, review_mode, status, role, apply_note, im_channel_id,
                reviewed_by, review_note, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,'member',?,'','','',?,?)""",
            (
                mid, owner.tenant_id, owner.user_id, owner.username, display[:128], slug,
                circle_title[:200], im_group_title[:200], mode, target_status,
                apply_note[:1000], now, now,
            ),
        ).close()
        return dict(store._fetchone(conn, "SELECT * FROM community_circle_memberships WHERE id=?", (mid,)))


def set_circle_im_channel(store, membership_id: str, im_channel_id: str) -> dict[str, Any] | None:
    now = _now()
    with store._lock, store._conn() as conn:
        store._exec(
            conn,
            "UPDATE community_circle_memberships SET im_channel_id=?, updated_at=? WHERE id=?",
            (im_channel_id[:64], now, membership_id),
        ).close()
        return store._fetchone(conn, "SELECT * FROM community_circle_memberships WHERE id=?", (membership_id,))


def get_circle_membership(store, *, tenant_id: str, user_id: str, circle_slug: str) -> dict[str, Any] | None:
    with store._conn() as conn:
        return store._fetchone(
            conn,
            "SELECT * FROM community_circle_memberships WHERE tenant_id=? AND user_id=? AND circle_slug=?",
            (tenant_id, user_id, circle_slug.strip()),
        )


def leave_circle_record(store, *, tenant_id: str, user_id: str, circle_slug: str) -> dict[str, Any]:
    now = _now()
    with store._lock, store._conn() as conn:
        row = store._fetchone(
            conn,
            "SELECT * FROM community_circle_memberships WHERE tenant_id=? AND user_id=? AND circle_slug=?",
            (tenant_id, user_id, circle_slug.strip()),
        )
        if not row:
            raise err("NOT_FOUND", "你尚未加入或申请该圈子")
        store._exec(
            conn,
            "UPDATE community_circle_memberships SET status='left', updated_at=? WHERE id=?",
            (now, row["id"]),
        ).close()
        return dict(store._fetchone(conn, "SELECT * FROM community_circle_memberships WHERE id=?", (row["id"],)))


def decide_circle_membership(
    store,
    *,
    membership_id: str,
    tenant_id: str | None,
    reviewer: Principal,
    decision: str,
    review_note: str = "",
) -> dict[str, Any]:
    now = _now()
    status_map = {"approve": "member", "reject": "rejected", "remove": "left"}
    target_status = status_map.get(decision)
    if not target_status:
        raise err("CONFIG_INVALID", "不支持的审核操作")
    conds, args = ["id=?"], [membership_id]
    if tenant_id:
        conds.append("tenant_id=?")
        args.append(tenant_id)
    where = " AND ".join(conds)
    with store._lock, store._conn() as conn:
        row = store._fetchone(conn, f"SELECT * FROM community_circle_memberships WHERE {where}", args)
        if not row:
            raise err("NOT_FOUND", "圈子成员申请记录不存在")
        store._exec(
            conn,
            "UPDATE community_circle_memberships SET status=?, reviewed_by=?, review_note=?, updated_at=? WHERE id=?",
            (target_status, reviewer.username, review_note[:500], now, membership_id),
        ).close()
        return dict(store._fetchone(conn, "SELECT * FROM community_circle_memberships WHERE id=?", (membership_id,)))


def list_circle_memberships(
    store,
    *,
    tenant_id: str | None,
    user_id: str | None = None,
    circle_slug: str = "",
    status: str = "",
    limit: int = 200,
) -> list[dict[str, Any]]:
    conds, args = [], []
    if tenant_id:
        conds.append("tenant_id=?")
        args.append(tenant_id)
    if user_id:
        conds.append("user_id=?")
        args.append(user_id)
    if circle_slug.strip():
        conds.append("circle_slug=?")
        args.append(circle_slug.strip())
    if status.strip():
        conds.append("status=?")
        args.append(status.strip())
    where = " AND ".join(conds) or "1=1"
    with store._conn() as conn:
        return store._fetchall(
            conn,
            f"SELECT * FROM community_circle_memberships WHERE {where} ORDER BY updated_at DESC, id DESC LIMIT ?",
            [*args, max(1, min(300, limit))],
        )


def count_circle_members_by_slug(store) -> dict[str, int]:
    with store._conn() as conn:
        rows = store._fetchall(
            conn,
            "SELECT circle_slug, COUNT(*) AS cnt FROM community_circle_memberships WHERE status='member' GROUP BY circle_slug",
        )
    return {str(r["circle_slug"]): int(r["cnt"] or 0) for r in rows}


def list_circle_dms(store, *, tenant_id: str, user_id: str, circle_slug: str, limit: int = 100) -> list[dict[str, Any]]:
    with store._conn() as conn:
        return store._fetchall(
            conn,
            """SELECT * FROM community_circle_dms
               WHERE tenant_id=? AND user_id=? AND circle_slug=?
               ORDER BY created_at ASC, id ASC LIMIT ?""",
            (tenant_id, user_id, circle_slug.strip(), max(1, min(200, limit))),
        )


def add_circle_dm(
    store,
    owner: Principal,
    *,
    circle_slug: str,
    content: str,
    free_limit: int = 3,
) -> dict[str, Any]:
    text = content.strip()
    if not text:
        raise err("CONFIG_INVALID", "私信内容不能为空")
    slug = circle_slug.strip()[:120]
    now = _now()
    with store._lock, store._conn() as conn:
        mem = store._fetchone(
            conn,
            "SELECT status FROM community_circle_memberships WHERE tenant_id=? AND user_id=? AND circle_slug=?",
            (owner.tenant_id, owner.user_id, slug),
        )
        is_member = bool(mem and mem.get("status") == "member")
        if not is_member:
            cnt_row = store._fetchone(
                conn,
                "SELECT COUNT(*) AS n FROM community_circle_dms "
                "WHERE tenant_id=? AND user_id=? AND circle_slug=? AND sender_role='user'",
                (owner.tenant_id, owner.user_id, slug),
            )
            sent = int((cnt_row or {}).get("n") or 0)
            if sent >= free_limit:
                raise err(
                    "QUOTA_EXCEEDED",
                    f"未加入圈子时最多向主理人发送 {free_limit} 条私信，请加入圈子后继续联系",
                    status=429,
                )
        dm_id = f"CDM-{uuid4().hex[:10]}"
        store._exec(
            conn,
            """INSERT INTO community_circle_dms
               (id, tenant_id, user_id, username, display_name, circle_slug, sender_role, content, created_at)
               VALUES (?,?,?,?,?,?,'user',?,?)""",
            (dm_id, owner.tenant_id, owner.user_id, owner.username, (owner.display_name or owner.username)[:128], slug, text[:2000], now),
        ).close()
        return dict(store._fetchone(conn, "SELECT * FROM community_circle_dms WHERE id=?", (dm_id,)))


# ============================================================
# 3. 社区投稿 / 各类申请与审核运营（Submissions）
# ============================================================

def _serialize_sub(row: dict[str, Any]) -> dict[str, Any]:
    out = dict(row)
    raw = out.pop("details_json", "{}")
    try:
        out["details"] = json.loads(raw) if isinstance(raw, str) else (raw or {})
    except Exception:
        out["details"] = {}
    return out


def create_submission(
    store,
    owner: Principal,
    *,
    form_route: str,
    category: str,
    title: str,
    details: dict[str, Any],
) -> dict[str, Any]:
    now = _now()
    raw = json.dumps(details, ensure_ascii=False, sort_keys=True)
    key = hashlib.sha256((form_route.strip() + "|" + raw).encode("utf-8")).hexdigest()
    sid = f"SUB-{uuid4().hex[:10]}"
    with store._lock, store._conn() as conn:
        store._insert_ignore(
            conn,
            "community_submissions",
            [
                "id", "tenant_id", "user_id", "username", "form_route", "category",
                "title", "details_json", "dedupe_key", "status", "published_cms_id",
                "review_note", "reviewed_by", "created_at", "updated_at",
            ],
            (
                sid, owner.tenant_id, owner.user_id, owner.username, form_route.strip()[:240],
                category.strip()[:32], title.strip()[:200], raw, key, "pending",
                "", "", "", now, now,
            ),
        )
        row = store._fetchone(
            conn,
            "SELECT * FROM community_submissions WHERE tenant_id=? AND user_id=? AND dedupe_key=?",
            (owner.tenant_id, owner.user_id, key),
        )
        if not row:
            raise err("INTERNAL_ERROR", "保存提交记录失败，请稍后重试")
        return _serialize_sub(row)


def list_submissions(
    store,
    *,
    tenant_id: str | None,
    user_id: str | None = None,
    status: str = "",
    category: str = "",
    limit: int = 100,
) -> list[dict[str, Any]]:
    conds, args = [], []
    if tenant_id:
        conds.append("tenant_id=?")
        args.append(tenant_id)
    if user_id:
        conds.append("user_id=?")
        args.append(user_id)
    if status.strip():
        conds.append("status=?")
        args.append(status.strip())
    if category.strip():
        conds.append("category=?")
        args.append(category.strip())
    where = " AND ".join(conds) or "1=1"
    with store._conn() as conn:
        rows = store._fetchall(
            conn,
            f"SELECT * FROM community_submissions WHERE {where} ORDER BY created_at DESC, id DESC LIMIT ?",
            [*args, max(1, min(300, limit))],
        )
    return [_serialize_sub(r) for r in rows]


def withdraw_submission(store, *, sub_id: str, owner: Principal) -> dict[str, Any]:
    now = _now()
    with store._lock, store._conn() as conn:
        cur = store._exec(
            conn,
            """UPDATE community_submissions
               SET status='withdrawn', details_json='{}', dedupe_key=NULL, review_note='', updated_at=?
               WHERE id=? AND tenant_id=? AND user_id=? AND status='pending'""",
            (now, sub_id, owner.tenant_id, owner.user_id),
        )
        changed = cur.rowcount
        cur.close()
        row = store._fetchone(
            conn,
            "SELECT * FROM community_submissions WHERE id=? AND tenant_id=? AND user_id=?",
            (sub_id, owner.tenant_id, owner.user_id),
        )
        if not row:
            raise err("NOT_FOUND", "提交记录不存在")
        if changed != 1:
            raise err("REQUEST_STATE_CHANGED", "当前状态不可撤回，请刷新查看", status=409)
        return _serialize_sub(row)


def decide_submission(
    store,
    *,
    sub_id: str,
    tenant_id: str | None,
    reviewer: Principal,
    decision: str,
    review_note: str = "",
    published_cms_id: str = "",
) -> dict[str, Any]:
    if decision not in ("approve", "reject"):
        raise err("CONFIG_INVALID", "decision 必须为 approve 或 reject")
    new_status = "approved" if decision == "approve" else "rejected"
    now = _now()
    conds, args = ["id=?"], [sub_id]
    if tenant_id:
        conds.append("tenant_id=?")
        args.append(tenant_id)
    where = " AND ".join(conds)
    with store._lock, store._conn() as conn:
        row = store._fetchone(conn, f"SELECT * FROM community_submissions WHERE {where}", args)
        if not row:
            raise err("NOT_FOUND", "投稿/申请记录不存在")
        if row["status"] == "withdrawn":
            raise err("REQUEST_STATE_CHANGED", "提交人已撤回该申请", status=409)
        store._exec(
            conn,
            """UPDATE community_submissions
               SET status=?, dedupe_key=NULL, review_note=?, reviewed_by=?,
                   published_cms_id=?, updated_at=?
               WHERE id=?""",
            (new_status, review_note[:1000], reviewer.username, published_cms_id[:64], now, sub_id),
        ).close()
        updated = store._fetchone(conn, "SELECT * FROM community_submissions WHERE id=?", (sub_id,))
        return _serialize_sub(updated)
