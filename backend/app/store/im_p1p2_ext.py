"""Argi IM P1/P2 扩展持久化层（数字员工互联与防死循环熔断 R-08、1v1 音视频 WebRTC 信令会话）。

严格兼容 MySQL 8.4（InnoDB / utf8mb4）与 SQLite WAL。
"""
from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from app.core.errors import err

IM_P1P2_TABLES = (
    "im_bot_links",
    "im_call_sessions",
)


def _now() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def init_im_p1p2_schema(store, conn) -> None:
    store._exec(
        conn,
        """
        CREATE TABLE IF NOT EXISTS im_bot_links (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL,
            bot_a_id VARCHAR(64) NOT NULL,
            bot_b_id VARCHAR(64) NOT NULL,
            owner_a_id VARCHAR(64) NOT NULL DEFAULT '',
            owner_b_id VARCHAR(64) NOT NULL DEFAULT '',
            approved_a TINYINT NOT NULL DEFAULT 0,
            approved_b TINYINT NOT NULL DEFAULT 0,
            status VARCHAR(24) NOT NULL DEFAULT 'pending',
            max_relay_rounds INTEGER NOT NULL DEFAULT 3,
            created_by VARCHAR(64) NOT NULL DEFAULT '',
            created_at VARCHAR(32) NOT NULL,
            updated_at VARCHAR(32) NOT NULL,
            UNIQUE (tenant_id, bot_a_id, bot_b_id)
        )
        """,
    ).close()

    store._exec(
        conn,
        """
        CREATE TABLE IF NOT EXISTS im_call_sessions (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL,
            channel_id VARCHAR(64) NOT NULL,
            call_type VARCHAR(16) NOT NULL DEFAULT 'audio',
            caller_user_id VARCHAR(64) NOT NULL,
            caller_name VARCHAR(128) NOT NULL DEFAULT '',
            callee_user_id VARCHAR(64) NOT NULL,
            callee_name VARCHAR(128) NOT NULL DEFAULT '',
            status VARCHAR(24) NOT NULL DEFAULT 'ringing',
            provider_mode VARCHAR(32) NOT NULL DEFAULT 'webrtc_p2p',
            offer_sdp LONGTEXT NOT NULL,
            answer_sdp LONGTEXT NOT NULL,
            caller_ice_json LONGTEXT NOT NULL,
            callee_ice_json LONGTEXT NOT NULL,
            started_at VARCHAR(32) NOT NULL,
            answered_at VARCHAR(32) NOT NULL DEFAULT '',
            ended_at VARCHAR(32) NOT NULL DEFAULT '',
            updated_at VARCHAR(32) NOT NULL
        )
        """,
    ).close()


# ============================================================
# 1. 数字员工互联与双确认（R-08）
# ============================================================

def _canon_pair(bot_1: dict[str, Any], bot_2: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    return (bot_1, bot_2) if str(bot_1["id"]) < str(bot_2["id"]) else (bot_2, bot_1)


def create_or_approve_bot_link(
    store,
    *,
    tenant_id: str,
    bot_1: dict[str, Any],
    bot_2: dict[str, Any],
    actor_user_id: str,
    actor_is_admin: bool,
    max_relay_rounds: int = 3,
) -> dict[str, Any]:
    if bot_1["id"] == bot_2["id"]:
        raise err("CONFIG_INVALID", "不能与同一个数字员工建立互联关系")
    ba, bb = _canon_pair(bot_1, bot_2)
    owner_a = str(ba.get("owner_user_id") or "")
    owner_b = str(bb.get("owner_user_id") or "")
    rounds = max(0, min(5, int(max_relay_rounds)))
    now = _now()

    app_a = 1 if (actor_is_admin or not owner_a or owner_a == actor_user_id) else 0
    app_b = 1 if (actor_is_admin or not owner_b or owner_b == actor_user_id) else 0
    # 同一主人或管理员配置两个企业级数字员工：直接激活；分属两位不同个人主人：需双方确认
    if owner_a and owner_b and owner_a != owner_b and not actor_is_admin:
        app_a = 1 if owner_a == actor_user_id else 0
        app_b = 1 if owner_b == actor_user_id else 0
    status = "active" if (app_a and app_b) else "pending"

    with store._lock, store._conn() as conn:
        existing = store._fetchone(
            conn,
            "SELECT * FROM im_bot_links WHERE tenant_id=? AND bot_a_id=? AND bot_b_id=?",
            (tenant_id, ba["id"], bb["id"]),
        )
        if existing:
            new_a = 1 if (existing["approved_a"] or app_a) else 0
            new_b = 1 if (existing["approved_b"] or app_b) else 0
            new_status = "active" if (new_a and new_b) else "pending"
            store._exec(
                conn,
                """UPDATE im_bot_links
                   SET approved_a=?, approved_b=?, status=?, max_relay_rounds=?, updated_at=?
                   WHERE id=?""",
                (new_a, new_b, new_status, rounds, now, existing["id"]),
            ).close()
            return dict(store._fetchone(conn, "SELECT * FROM im_bot_links WHERE id=?", (existing["id"],)))

        lid = f"BLNK-{uuid4().hex[:10]}"
        store._exec(
            conn,
            """INSERT INTO im_bot_links
               (id, tenant_id, bot_a_id, bot_b_id, owner_a_id, owner_b_id,
                approved_a, approved_b, status, max_relay_rounds, created_by, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (lid, tenant_id, ba["id"], bb["id"], owner_a, owner_b, app_a, app_b, status, rounds, actor_user_id, now, now),
        ).close()
        return dict(store._fetchone(conn, "SELECT * FROM im_bot_links WHERE id=?", (lid,)))


def decide_bot_link(
    store,
    *,
    link_id: str,
    tenant_id: str,
    actor_user_id: str,
    actor_is_admin: bool,
    decision: str,
) -> dict[str, Any]:
    now = _now()
    with store._lock, store._conn() as conn:
        row = store._fetchone(conn, "SELECT * FROM im_bot_links WHERE id=? AND tenant_id=?", (link_id, tenant_id))
        if not row:
            raise err("NOT_FOUND", "数字员工互联关系不存在")
        is_owner_a = bool(row["owner_a_id"] and row["owner_a_id"] == actor_user_id)
        is_owner_b = bool(row["owner_b_id"] and row["owner_b_id"] == actor_user_id)
        if not (actor_is_admin or is_owner_a or is_owner_b):
            raise err("AUTH_FORBIDDEN", "仅互联数字员工的双方主人或管理员可审批")
        if decision == "revoke":
            store._exec(
                conn,
                "UPDATE im_bot_links SET status='revoked', updated_at=? WHERE id=?",
                (now, link_id),
            ).close()
        elif decision == "approve":
            app_a = 1 if (row["approved_a"] or is_owner_a or actor_is_admin) else 0
            app_b = 1 if (row["approved_b"] or is_owner_b or actor_is_admin) else 0
            new_status = "active" if (app_a and app_b) else "pending"
            store._exec(
                conn,
                "UPDATE im_bot_links SET approved_a=?, approved_b=?, status=?, updated_at=? WHERE id=?",
                (app_a, app_b, new_status, now, link_id),
            ).close()
        else:
            raise err("CONFIG_INVALID", "decision 必须为 approve 或 revoke")
        return dict(store._fetchone(conn, "SELECT * FROM im_bot_links WHERE id=?", (link_id,)))


def list_bot_links(store, *, tenant_id: str) -> list[dict[str, Any]]:
    with store._conn() as conn:
        return store._fetchall(
            conn,
            "SELECT * FROM im_bot_links WHERE tenant_id=? ORDER BY updated_at DESC, id DESC LIMIT 200",
            (tenant_id,),
        )


def get_active_bot_link(store, *, tenant_id: str, bot_1_id: str, bot_2_id: str) -> dict[str, Any] | None:
    a, b = (bot_1_id, bot_2_id) if bot_1_id < bot_2_id else (bot_2_id, bot_1_id)
    with store._conn() as conn:
        return store._fetchone(
            conn,
            "SELECT * FROM im_bot_links WHERE tenant_id=? AND bot_a_id=? AND bot_b_id=? AND status='active'",
            (tenant_id, a, b),
        )


# ============================================================
# 2. 1v1 音视频 WebRTC 信令会话
# ============================================================

def _decode_call(row: dict[str, Any] | None) -> dict[str, Any] | None:
    if not row:
        return None
    out = dict(row)
    for k in ("caller_ice_json", "callee_ice_json"):
        raw = out.pop(k, "[]")
        target = k.replace("_json", "")
        try:
            parsed = json.loads(raw) if isinstance(raw, str) else raw
            out[target] = parsed if isinstance(parsed, list) else []
        except Exception:
            out[target] = []
    return out


def create_call_session(
    store,
    *,
    tenant_id: str,
    channel_id: str,
    call_type: str,
    caller_user_id: str,
    caller_name: str,
    callee_user_id: str,
    callee_name: str,
    offer_sdp: str,
    provider_mode: str = "webrtc_p2p",
) -> dict[str, Any]:
    cid = f"CALL-{uuid4().hex[:10]}"
    now = _now()
    ctype = "video" if call_type == "video" else "audio"
    with store._lock, store._conn() as conn:
        # 结束该频道内残留的未接听旧呼叫，避免重复振铃
        store._exec(
            conn,
            "UPDATE im_call_sessions SET status='ended', ended_at=?, updated_at=? "
            "WHERE tenant_id=? AND channel_id=? AND status='ringing'",
            (now, now, tenant_id, channel_id),
        ).close()
        store._exec(
            conn,
            """INSERT INTO im_call_sessions
               (id, tenant_id, channel_id, call_type, caller_user_id, caller_name,
                callee_user_id, callee_name, status, provider_mode, offer_sdp, answer_sdp,
                caller_ice_json, callee_ice_json, started_at, answered_at, ended_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,'ringing',?,?,'','[]','[]',?,'','',?)""",
            (
                cid, tenant_id, channel_id, ctype, caller_user_id, caller_name[:128],
                callee_user_id, callee_name[:128], provider_mode[:32], offer_sdp, now, now,
            ),
        ).close()
        row = store._fetchone(conn, "SELECT * FROM im_call_sessions WHERE id=?", (cid,))
        return _decode_call(row)


def get_call_session(store, call_id: str) -> dict[str, Any] | None:
    with store._conn() as conn:
        return _decode_call(store._fetchone(conn, "SELECT * FROM im_call_sessions WHERE id=?", (call_id,)))


def list_active_calls_for_user(store, *, tenant_id: str, user_id: str) -> list[dict[str, Any]]:
    with store._conn() as conn:
        rows = store._fetchall(
            conn,
            """SELECT * FROM im_call_sessions
               WHERE tenant_id=? AND status IN ('ringing','active')
                 AND (caller_user_id=? OR callee_user_id=?)
               ORDER BY updated_at DESC LIMIT 10""",
            (tenant_id, user_id, user_id),
        )
    return [_decode_call(r) for r in rows if r]


def update_call_signal(
    store,
    *,
    call_id: str,
    actor_user_id: str,
    action: str,
    sdp: str = "",
    ice_candidate: dict[str, Any] | None = None,
) -> dict[str, Any]:
    now = _now()
    with store._lock, store._conn() as conn:
        row = store._fetchone(conn, "SELECT * FROM im_call_sessions WHERE id=?", (call_id,))
        if not row:
            raise err("NOT_FOUND", "通话会话不存在")
        if actor_user_id not in (row["caller_user_id"], row["callee_user_id"]):
            raise err("AUTH_FORBIDDEN", "无权操作他人通话会话")
        is_caller = actor_user_id == row["caller_user_id"]

        if action == "answer":
            if is_caller:
                raise err("AUTH_FORBIDDEN", "仅被叫方可应答通话")
            store._exec(
                conn,
                "UPDATE im_call_sessions SET status='active', answer_sdp=?, answered_at=?, updated_at=? WHERE id=?",
                (sdp, now, now, call_id),
            ).close()
        elif action == "ice":
            if ice_candidate:
                col = "caller_ice_json" if is_caller else "callee_ice_json"
                try:
                    arr = json.loads(row[col] or "[]")
                    if not isinstance(arr, list):
                        arr = []
                except Exception:
                    arr = []
                arr.append(ice_candidate)
                store._exec(
                    conn,
                    f"UPDATE im_call_sessions SET {col}=?, updated_at=? WHERE id=?",
                    (json.dumps(arr[-64:], ensure_ascii=False), now, call_id),
                ).close()
        elif action in ("reject", "end", "missed"):
            final_status = {"reject": "rejected", "end": "ended", "missed": "missed"}[action]
            store._exec(
                conn,
                "UPDATE im_call_sessions SET status=?, ended_at=?, updated_at=? WHERE id=?",
                (final_status, now, now, call_id),
            ).close()
        else:
            raise err("CONFIG_INVALID", "不支持的通话信令动作")
        return _decode_call(store._fetchone(conn, "SELECT * FROM im_call_sessions WHERE id=?", (call_id,)))
