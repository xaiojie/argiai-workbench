"""精简一期 SQLite 持久化层（WAL 模式，零演示假数据）。"""
from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

SCHEMA_VERSION = "1"

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  task_id TEXT DEFAULT '',
  runner TEXT DEFAULT 'hermes',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  session_id TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  runner TEXT NOT NULL DEFAULT 'hermes',
  model TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  runner TEXT NOT NULL,
  model TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  kind TEXT DEFAULT 'chat',
  prompt TEXT DEFAULT '',
  started_at TEXT NOT NULL,
  ended_at TEXT,
  error TEXT,
  hermes_run_id TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  run_id TEXT DEFAULT '',
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  reasoning TEXT DEFAULT '',
  refs_json TEXT DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  seq INTEGER NOT NULL,
  type TEXT NOT NULL,
  at TEXT NOT NULL,
  actor TEXT DEFAULT 'system',
  payload_json TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_run_seq ON receipts(run_id, seq);

CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY,
  run_id TEXT DEFAULT '',
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  mime TEXT DEFAULT 'text/markdown',
  size INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS confirmations (
  id TEXT PRIMARY KEY,
  run_id TEXT DEFAULT '',
  session_id TEXT DEFAULT '',
  task_id TEXT DEFAULT '',
  hermes_run_id TEXT DEFAULT '',
  hermes_approval_id TEXT DEFAULT '',
  subject TEXT NOT NULL DEFAULT 'owner',
  action TEXT NOT NULL,
  tool_name TEXT DEFAULT '',
  risk_level TEXT DEFAULT 'high',
  title TEXT NOT NULL,
  reason TEXT DEFAULT '',
  args_json TEXT DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PENDING',
  decision TEXT DEFAULT '',
  decided_by TEXT DEFAULT '',
  decided_note TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  decided_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT 'personal',
  content TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'adopted',
  source_ref TEXT DEFAULT 'manual',
  effective_at TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  group_name TEXT NOT NULL,
  key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (group_name, key)
);

CREATE TABLE IF NOT EXISTS idem (
  key TEXT NOT NULL,
  scope TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (key, scope)
);

CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  exp INTEGER NOT NULL,
  revoked_at TEXT NOT NULL
);
"""


def utcnow() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _row(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if row is None:
        return None
    return {k: row[k] for k in row.keys()}


class SqliteStore:
    def __init__(self, path: str | Path):
        self.path = str(path)
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        with self._conn() as conn:
            conn.executescript(SCHEMA)
            conn.execute(
                "INSERT OR IGNORE INTO schema_meta(key, value, updated_at) VALUES('schema_version', ?, ?)",
                (SCHEMA_VERSION, utcnow()),
            )

    def _conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.path, timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        return conn

    def health(self) -> bool:
        try:
            with self._conn() as conn:
                conn.execute("SELECT 1").fetchone()
            return True
        except Exception:
            return False

    def schema_version(self) -> str:
        with self._conn() as conn:
            r = conn.execute("SELECT value FROM schema_meta WHERE key='schema_version'").fetchone()
        return str(r["value"]) if r else "0"

    # ---------------- Sessions ----------------
    def create_session(self, title: str = "新对话", runner: str = "hermes", task_id: str = "") -> dict[str, Any]:
        sid = f"S-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            conn.execute(
                "INSERT INTO sessions(id, title, task_id, runner, created_at, updated_at, deleted_at) VALUES(?,?,?,?,?,?,NULL)",
                (sid, title.strip() or "新对话", task_id, runner, now, now),
            )
        return self.get_session(sid)  # type: ignore[return-value]

    def get_session(self, sid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = conn.execute("SELECT * FROM sessions WHERE id=? AND deleted_at IS NULL", (sid,)).fetchone()
        return _row(r)

    def list_sessions(self, q: str = "") -> list[dict[str, Any]]:
        sql = "SELECT * FROM sessions WHERE deleted_at IS NULL"
        args: list[Any] = []
        if q.strip():
            sql += " AND title LIKE ?"
            args.append(f"%{q.strip()}%")
        sql += " ORDER BY updated_at DESC"
        with self._conn() as conn:
            return [_row(r) for r in conn.execute(sql, args)]  # type: ignore[misc]

    def update_session(self, sid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {"title", "task_id", "runner", "deleted_at"}
        clean = {k: v for k, v in patch.items() if k in allowed}
        if not clean:
            return self.get_session(sid)
        sets = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._conn() as conn:
            conn.execute(f"UPDATE sessions SET {sets}, updated_at=? WHERE id=?", (*clean.values(), utcnow(), sid))
        return self.get_session(sid)

    # ---------------- Tasks ----------------
    def create_task(
        self,
        title: str,
        description: str = "",
        session_id: str = "",
        runner: str = "hermes",
        model: str = "",
    ) -> dict[str, Any]:
        tid = f"T-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            conn.execute(
                "INSERT INTO tasks(id, title, description, session_id, status, runner, model, created_at, updated_at, deleted_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,NULL)",
                (tid, title.strip() or "未命名任务", description, session_id, "pending", runner, model, now, now),
            )
        return self.get_task(tid)  # type: ignore[return-value]

    def get_task(self, tid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = conn.execute("SELECT * FROM tasks WHERE id=? AND deleted_at IS NULL", (tid,)).fetchone()
        return _row(r)

    def list_tasks(self, *, status: str | None = None, q: str = "") -> list[dict[str, Any]]:
        sql = "SELECT * FROM tasks WHERE deleted_at IS NULL"
        args: list[Any] = []
        if status:
            sql += " AND status=?"
            args.append(status)
        if q.strip():
            sql += " AND (title LIKE ? OR description LIKE ?)"
            args.extend([f"%{q.strip()}%", f"%{q.strip()}%"])
        sql += " ORDER BY updated_at DESC"
        with self._conn() as conn:
            return [_row(r) for r in conn.execute(sql, args)]  # type: ignore[misc]

    def update_task(self, tid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {"title", "description", "session_id", "status", "runner", "model", "deleted_at"}
        clean = {k: v for k, v in patch.items() if k in allowed}
        if not clean:
            return self.get_task(tid)
        sets = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._conn() as conn:
            conn.execute(f"UPDATE tasks SET {sets}, updated_at=? WHERE id=?", (*clean.values(), utcnow(), tid))
        return self.get_task(tid)

    # ---------------- Runs ----------------
    def create_run(
        self,
        *,
        run_id: str | None = None,
        session_id: str = "",
        task_id: str = "",
        runner: str = "hermes",
        model: str = "",
        kind: str = "chat",
        prompt: str = "",
    ) -> dict[str, Any]:
        rid = run_id or f"R-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            conn.execute(
                "INSERT INTO runs(id, session_id, task_id, runner, model, status, kind, prompt, started_at, ended_at, error, hermes_run_id) "
                "VALUES(?,?,?,?,?,?,?,?,?,NULL,NULL,'')",
                (rid, session_id, task_id, runner, model, "queued", kind, prompt, now),
            )
        return self.get_run(rid)  # type: ignore[return-value]

    def get_run(self, rid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = conn.execute("SELECT * FROM runs WHERE id=?", (rid,)).fetchone()
        return _row(r)

    def list_runs(self, *, session_id: str = "", task_id: str = "", limit: int = 50) -> list[dict[str, Any]]:
        sql = "SELECT * FROM runs WHERE 1=1"
        args: list[Any] = []
        if session_id:
            sql += " AND session_id=?"
            args.append(session_id)
        if task_id:
            sql += " AND task_id=?"
            args.append(task_id)
        sql += " ORDER BY started_at DESC LIMIT ?"
        args.append(max(1, min(200, limit)))
        with self._conn() as conn:
            return [_row(r) for r in conn.execute(sql, args)]  # type: ignore[misc]

    def update_run(self, rid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {"runner", "model", "status", "ended_at", "error", "hermes_run_id"}
        clean = {k: v for k, v in patch.items() if k in allowed}
        if not clean:
            return self.get_run(rid)
        sets = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._conn() as conn:
            conn.execute(f"UPDATE runs SET {sets} WHERE id=?", (*clean.values(), rid))
        return self.get_run(rid)

    # ---------------- Messages ----------------
    def add_message(
        self,
        *,
        session_id: str = "",
        task_id: str = "",
        run_id: str = "",
        role: str,
        content: str,
        reasoning: str = "",
        refs: list[str] | None = None,
    ) -> dict[str, Any]:
        mid = f"MSG-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            conn.execute(
                "INSERT INTO messages(id, session_id, task_id, run_id, role, content, reasoning, refs_json, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (mid, session_id, task_id, run_id, role, content, reasoning, json.dumps(refs or [], ensure_ascii=False), now),
            )
            if session_id:
                conn.execute("UPDATE sessions SET updated_at=? WHERE id=?", (now, session_id))
        return {
            "id": mid,
            "session_id": session_id,
            "task_id": task_id,
            "run_id": run_id,
            "role": role,
            "content": content,
            "reasoning": reasoning,
            "refs": refs or [],
            "created_at": now,
        }

    def list_messages(self, *, session_id: str = "", task_id: str = "") -> list[dict[str, Any]]:
        if session_id:
            sql, args = "SELECT * FROM messages WHERE session_id=? ORDER BY created_at ASC, rowid ASC", (session_id,)
        elif task_id:
            sql, args = "SELECT * FROM messages WHERE task_id=? ORDER BY created_at ASC, rowid ASC", (task_id,)
        else:
            return []
        with self._conn() as conn:
            rows = conn.execute(sql, args).fetchall()
        out = []
        for r in rows:
            d = _row(r) or {}
            try:
                d["refs"] = json.loads(d.pop("refs_json", "[]") or "[]")
            except Exception:
                d["refs"] = []
            out.append(d)
        return out

    # ---------------- Receipts / Run Events ----------------
    def append_event(
        self,
        *,
        run_id: str,
        session_id: str = "",
        task_id: str = "",
        event_type: str,
        payload: dict[str, Any],
        actor: str = "system",
    ) -> dict[str, Any]:
        now = utcnow()
        with self._lock, self._conn() as conn:
            r = conn.execute("SELECT COALESCE(MAX(seq), 0) + 1 AS n FROM receipts WHERE run_id=?", (run_id,)).fetchone()
            seq = int(r["n"])
            eid = f"EV-{uuid.uuid4().hex[:10]}"
            conn.execute(
                "INSERT INTO receipts(id, run_id, session_id, task_id, seq, type, at, actor, payload_json) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (eid, run_id, session_id, task_id, seq, event_type, now, actor, json.dumps(payload, ensure_ascii=False)),
            )
        return {
            "id": eid,
            "seq": seq,
            "type": event_type,
            "at": now,
            "actor": actor,
            "run_id": run_id,
            "session_id": session_id,
            "task_id": task_id,
            "payload": payload,
        }

    def list_events(self, run_id: str, after: int = 0) -> list[dict[str, Any]]:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM receipts WHERE run_id=? AND seq>? ORDER BY seq ASC",
                (run_id, after),
            ).fetchall()
        out = []
        for r in rows:
            d = _row(r) or {}
            try:
                d["payload"] = json.loads(d.pop("payload_json", "{}") or "{}")
            except Exception:
                d["payload"] = {}
            out.append(d)
        return out

    # ---------------- Artifacts ----------------
    def add_artifact(
        self,
        *,
        run_id: str = "",
        session_id: str = "",
        task_id: str = "",
        name: str,
        path: str,
        mime: str = "text/markdown",
        size: int = 0,
    ) -> dict[str, Any]:
        aid = f"A-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            conn.execute(
                "INSERT INTO artifacts(id, run_id, session_id, task_id, name, path, mime, size, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (aid, run_id, session_id, task_id, name, path, mime, size, now),
            )
        return {
            "id": aid,
            "run_id": run_id,
            "session_id": session_id,
            "task_id": task_id,
            "name": name,
            "path": path,
            "mime": mime,
            "size": size,
            "created_at": now,
        }

    def list_artifacts(self, *, run_id: str = "", session_id: str = "", task_id: str = "") -> list[dict[str, Any]]:
        sql = "SELECT * FROM artifacts WHERE 1=1"
        args: list[Any] = []
        if run_id:
            sql += " AND run_id=?"
            args.append(run_id)
        if session_id:
            sql += " AND session_id=?"
            args.append(session_id)
        if task_id:
            sql += " AND task_id=?"
            args.append(task_id)
        sql += " ORDER BY created_at DESC"
        with self._conn() as conn:
            return [_row(r) for r in conn.execute(sql, args)]  # type: ignore[misc]

    # ---------------- Confirmations (Approval Gate) ----------------
    def create_confirmation(self, rec: dict[str, Any]) -> dict[str, Any]:
        cid = rec.get("id") or f"APR-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        with self._lock, self._conn() as conn:
            conn.execute(
                "INSERT INTO confirmations(id, run_id, session_id, task_id, hermes_run_id, hermes_approval_id, "
                "subject, action, tool_name, risk_level, title, reason, args_json, status, decision, decided_by, "
                "decided_note, created_at, decided_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING','','','',?,'')",
                (
                    cid,
                    rec.get("run_id", ""),
                    rec.get("session_id", ""),
                    rec.get("task_id", ""),
                    rec.get("hermes_run_id", ""),
                    rec.get("hermes_approval_id", ""),
                    rec.get("subject", "owner"),
                    rec.get("action", "high_risk"),
                    rec.get("tool_name", ""),
                    rec.get("risk_level", "high"),
                    rec.get("title", "高危操作待确认"),
                    rec.get("reason", ""),
                    json.dumps(rec.get("args") or {}, ensure_ascii=False),
                    now,
                ),
            )
        return self.get_confirmation(cid)  # type: ignore[return-value]

    def _decode_confirmation(self, row: sqlite3.Row | None) -> dict[str, Any] | None:
        d = _row(row)
        if not d:
            return None
        try:
            d["args"] = json.loads(d.pop("args_json", "{}") or "{}")
        except Exception:
            d["args"] = {}
        return d

    def get_confirmation(self, cid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = conn.execute("SELECT * FROM confirmations WHERE id=?", (cid,)).fetchone()
        return self._decode_confirmation(r)

    def list_confirmations(
        self,
        *,
        status: str | None = None,
        run_id: str | None = None,
        session_id: str | None = None,
    ) -> list[dict[str, Any]]:
        sql = "SELECT * FROM confirmations WHERE 1=1"
        args: list[Any] = []
        if status:
            sql += " AND status=?"
            args.append(status)
        if run_id:
            sql += " AND run_id=?"
            args.append(run_id)
        if session_id:
            sql += " AND session_id=?"
            args.append(session_id)
        sql += " ORDER BY created_at DESC"
        with self._conn() as conn:
            rows = conn.execute(sql, args).fetchall()
        return [c for c in (self._decode_confirmation(r) for r in rows) if c]

    def decide_confirmation(self, cid: str, decision: str, decided_by: str, note: str = "") -> dict[str, Any] | None:
        new_status = "APPROVED" if decision == "approve" else "REJECTED"
        now = utcnow()
        with self._lock, self._conn() as conn:
            cur = conn.execute(
                "UPDATE confirmations SET status=?, decision=?, decided_by=?, decided_note=?, decided_at=? "
                "WHERE id=? AND status='PENDING'",
                (new_status, decision, decided_by, note, now, cid),
            )
            if cur.rowcount == 0:
                return None
        return self.get_confirmation(cid)

    # ---------------- Memories ----------------
    def create_memory(
        self,
        *,
        scope: str = "personal",
        content: str,
        state: str = "adopted",
        source_ref: str = "manual",
    ) -> dict[str, Any]:
        mid = f"M-{uuid.uuid4().hex[:10]}"
        now = utcnow()
        eff = now if state == "adopted" else None
        with self._lock, self._conn() as conn:
            conn.execute(
                "INSERT INTO memories(id, scope, content, state, source_ref, effective_at, expires_at, created_at, updated_at) "
                "VALUES(?,?,?,?,?,?,NULL,?,?)",
                (mid, scope, content.strip(), state, source_ref, eff, now, now),
            )
        return self.get_memory(mid)  # type: ignore[return-value]

    def get_memory(self, mid: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            r = conn.execute("SELECT * FROM memories WHERE id=?", (mid,)).fetchone()
        return _row(r)

    def list_memories(self, *, scope: str | None = None, state: str | None = None, q: str = "") -> list[dict[str, Any]]:
        sql = "SELECT * FROM memories WHERE 1=1"
        args: list[Any] = []
        if scope:
            sql += " AND scope=?"
            args.append(scope)
        if state:
            sql += " AND state=?"
            args.append(state)
        if q.strip():
            sql += " AND content LIKE ?"
            args.append(f"%{q.strip()}%")
        sql += " ORDER BY updated_at DESC"
        with self._conn() as conn:
            return [_row(r) for r in conn.execute(sql, args)]  # type: ignore[misc]

    def update_memory(self, mid: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {"scope", "content", "state", "effective_at", "expires_at"}
        clean = {k: v for k, v in patch.items() if k in allowed}
        if not clean:
            return self.get_memory(mid)
        sets = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._conn() as conn:
            conn.execute(f"UPDATE memories SET {sets}, updated_at=? WHERE id=?", (*clean.values(), utcnow(), mid))
        return self.get_memory(mid)

    def delete_memory(self, mid: str) -> bool:
        with self._lock, self._conn() as conn:
            cur = conn.execute("DELETE FROM memories WHERE id=?", (mid,))
        return cur.rowcount > 0

    # ---------------- Settings ----------------
    def get_settings(self, group: str | None = None) -> dict[str, Any]:
        with self._conn() as conn:
            if group is not None:
                rows = conn.execute("SELECT key, value_json FROM settings WHERE group_name=?", (group,)).fetchall()
                return {r["key"]: json.loads(r["value_json"]) for r in rows}
            out: dict[str, dict[str, Any]] = {}
            for r in conn.execute("SELECT group_name, key, value_json FROM settings"):
                out.setdefault(r["group_name"], {})[r["key"]] = json.loads(r["value_json"])
            return out

    def set_setting(self, group: str, key: str, value: Any) -> None:
        with self._lock, self._conn() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO settings(group_name, key, value_json, updated_at) VALUES(?,?,?,?)",
                (group, key, json.dumps(value, ensure_ascii=False), utcnow()),
            )

    def set_settings_bulk(self, group: str, values: dict[str, Any]) -> None:
        now = utcnow()
        with self._lock, self._conn() as conn:
            for k, v in values.items():
                conn.execute(
                    "INSERT OR REPLACE INTO settings(group_name, key, value_json, updated_at) VALUES(?,?,?,?)",
                    (group, k, json.dumps(v, ensure_ascii=False), now),
                )

    # ---------------- Idempotency ----------------
    def revoke_jti(self, jti: str, exp: int) -> None:
        now_ts = int(datetime.now(UTC).timestamp())
        with self._lock, self._conn() as conn:
            conn.execute("DELETE FROM revoked_tokens WHERE exp < ?", (now_ts,))
            conn.execute(
                "INSERT OR REPLACE INTO revoked_tokens(jti, exp, revoked_at) VALUES(?,?,?)",
                (jti, int(exp), utcnow()),
            )

    def is_jti_revoked(self, jti: str) -> bool:
        with self._conn() as conn:
            r = conn.execute("SELECT 1 FROM revoked_tokens WHERE jti=?", (jti,)).fetchone()
        return r is not None

    def get_idem(self, key: str, scope: str) -> str | None:
        with self._conn() as conn:
            r = conn.execute("SELECT result FROM idem WHERE key=? AND scope=?", (key, scope)).fetchone()
        return str(r["result"]) if r else None

    def remember_idem(self, key: str, scope: str, result: str) -> bool:
        try:
            with self._lock, self._conn() as conn:
                conn.execute("INSERT INTO idem(key, scope, result, created_at) VALUES(?,?,?,?)", (key, scope, result, utcnow()))
            return True
        except sqlite3.IntegrityError:
            return False

    # ---------------- Metrics ----------------
    def stats(self) -> dict[str, int]:
        with self._conn() as conn:
            def _cnt(sql: str) -> int:
                r = conn.execute(sql).fetchone()
                return int(r[0]) if r else 0
            return {
                "sessions": _cnt("SELECT COUNT(*) FROM sessions WHERE deleted_at IS NULL"),
                "tasks": _cnt("SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL"),
                "runs": _cnt("SELECT COUNT(*) FROM runs"),
                "running_runs": _cnt("SELECT COUNT(*) FROM runs WHERE status IN ('queued','running','waiting_approval')"),
                "pending_approvals": _cnt("SELECT COUNT(*) FROM confirmations WHERE status='PENDING'"),
                "artifacts": _cnt("SELECT COUNT(*) FROM artifacts"),
                "memories": _cnt("SELECT COUNT(*) FROM memories WHERE state='adopted'"),
            }
