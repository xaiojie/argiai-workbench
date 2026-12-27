"""Authenticated solution inquiries. Contact information is never part of the public catalog."""
from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from uuid import uuid4

from app.core.errors import err
from app.core.rbac import Principal


def init_solution_requests(store, conn) -> None:
    store._exec(conn, """
        CREATE TABLE IF NOT EXISTS solution_requests (
            id VARCHAR(64) PRIMARY KEY,
            tenant_id VARCHAR(64) NOT NULL,
            owner_id VARCHAR(64) NOT NULL,
            kind VARCHAR(24) NOT NULL,
            details_json TEXT NOT NULL,
            active_key VARCHAR(64),
            status VARCHAR(24) NOT NULL,
            reply TEXT NOT NULL,
            handled_by VARCHAR(64) NOT NULL,
            created_at VARCHAR(32) NOT NULL,
            updated_at VARCHAR(32) NOT NULL,
            UNIQUE (tenant_id, owner_id, active_key)
        )""").close()


def _now() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


_PUBLIC_FIELDS = "id,kind,status,reply,created_at,updated_at"
_ADMIN_FIELDS = _PUBLIC_FIELDS + ",tenant_id,handled_by,details_json"


def _serialize(row: dict) -> dict:
    if "details_json" in row:
        row["details"] = json.loads(row.pop("details_json"))
    return row


def submit(store, owner: Principal, kind: str, details: dict[str, str]) -> dict:
    # Deduplicate simultaneous submissions/retries, even across worker processes.
    raw = json.dumps(details, ensure_ascii=False, sort_keys=True)
    key = hashlib.sha256((kind + raw).encode()).hexdigest()
    now = _now()
    with store._conn() as conn:
        store._insert_ignore(conn, "solution_requests", [
            "id", "tenant_id", "owner_id", "kind", "details_json", "active_key",
            "status", "reply", "handled_by", "created_at", "updated_at",
        ], (uuid4().hex, owner.tenant_id, owner.user_id, kind, raw, key, "pending", "", "", now, now))
        row = store._fetchone(conn, f"""SELECT {_PUBLIC_FIELDS} FROM solution_requests
            WHERE tenant_id=? AND owner_id=? AND active_key=?""", (owner.tenant_id, owner.user_id, key))
        if not row:
            raise err("INTERNAL_ERROR", "未能保存受理记录，请稍后重试")
        return row


def list_requests(store, *, tenant_id: str | None, owner_id: str | None, offset: int, limit: int) -> dict:
    conditions, args = [], []
    if tenant_id is not None:
        conditions.append("tenant_id=?")
        args.append(tenant_id)
    if owner_id is not None:
        conditions.append("owner_id=?")
        args.append(owner_id)
    where = " AND ".join(conditions) or "1=1"
    fields = _PUBLIC_FIELDS if owner_id is not None else _ADMIN_FIELDS
    with store._conn() as conn:
        rows = store._fetchall(conn, f"""SELECT {fields} FROM solution_requests WHERE {where}
            ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?""", [*args, limit + 1, offset])
    return {"items": [_serialize(r) for r in rows[:limit]], "has_more": len(rows) > limit}


def change_status(store, *, actor: Principal, tenant_id: str | None, request_id: str,
                  status: str, reply: str = "") -> dict:
    """Update only allowed predecessor states. Concurrent actions cannot reopen a closed ticket."""
    where, scope = "id=?", [request_id]
    if tenant_id is not None:
        where += " AND tenant_id=?"
        scope.append(tenant_id)
    if status == "withdrawn":
        where += " AND owner_id=?"
        scope.append(actor.user_id)
        fields = _PUBLIC_FIELDS
        # Remove contact details and free text when consent is withdrawn.
        changes, args = "details_json='{}', active_key=NULL, reply=''", []
        allowed = "status IN ('pending','processing')"
    else:
        fields = _ADMIN_FIELDS
        changes, args = "handled_by=?, reply=?", [actor.user_id, reply]
        allowed = "status='pending'"
        if status == "completed":
            changes += ", active_key=NULL"
            allowed = "status='processing'"
    with store._conn() as conn:
        cur = store._exec(conn, f"""UPDATE solution_requests SET status=?, updated_at=?, {changes}
            WHERE {where} AND {allowed}""", [status, _now(), *args, *scope])
        changed = cur.rowcount
        cur.close()
        row = store._fetchone(conn, f"SELECT {fields} FROM solution_requests WHERE {where}", scope)
        if not row:
            raise err("NOT_FOUND")
        if changed != 1:
            raise err("REQUEST_STATE_CHANGED", "状态已变化，请刷新后查看", status=409)
        return _serialize(row)
