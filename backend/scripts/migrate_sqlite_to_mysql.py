"""幂等数据迁移脚本：将旧 SQLite (/app/var/argiai.db) 中的全部业务与配置数据迁移至 MySQL 8.4。"""
from __future__ import annotations

import os
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.store.pack_ext import PACK_TABLES
from app.store.sqlite_store import SqliteStore

MIGRATE_TABLES: list[str] = [
    "sessions",
    "tasks",
    *PACK_TABLES,
    "pack_approval_intents",
    "pack_knowledge",
    "runs",
    "messages",
    "receipts",
    "artifacts",
    "confirmations",
    "memories",
    "settings",
    "idem",
    "revoked_tokens",
]


def main() -> None:
    sqlite_path = Path(os.environ.get("ARGI_SQLITE_SRC", "/app/var/argiai.db"))
    mysql_url = os.environ.get("ARGI_DB_URL", "").strip()
    if not mysql_url.startswith("mysql://"):
        print("ERROR: ARGI_DB_URL must be set to a mysql:// URL", file=sys.stderr)
        sys.exit(1)
    if not sqlite_path.exists():
        print(f"SKIP: SQLite source not found at {sqlite_path}")
        return

    dst = SqliteStore(mysql_url)
    src = sqlite3.connect(str(sqlite_path))
    src.row_factory = sqlite3.Row

    src_tables = {r[0] for r in src.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
    summary: dict[str, int] = {}

    with dst._conn() as conn:
        # 新库初始化已创建 AI 硬件样板。若目标仍是空目录，沿用原库的上下架状态和默认版本。
        if "pack_definition" in src_tables:
            prior = src.execute("SELECT listed,active_version FROM pack_definition WHERE id='ai-hardware'").fetchone()
            if prior and not dst._fetchone(conn, "SELECT id FROM pack_entitlement LIMIT 1"):
                dst._exec(conn, "UPDATE pack_definition SET listed=?,active_version=? "
                          "WHERE id='ai-hardware' AND active_version='1.0.0' AND listed=1", tuple(prior)).close()

        for tbl in MIGRATE_TABLES:
            if tbl not in src_tables:
                summary[tbl] = 0
                continue
            dst_cols = dst._table_columns(conn, tbl)
            rows = src.execute(f"SELECT * FROM {tbl}").fetchall()
            inserted = 0
            for idx, r in enumerate(rows, 1):
                rec = {k: r[k] for k in r.keys() if k in dst_cols}
                if "tenant_id" in dst_cols and not rec.get("tenant_id"):
                    rec["tenant_id"] = "default"
                if "owner_id" in dst_cols and not rec.get("owner_id"):
                    rec["owner_id"] = "owner"
                if tbl == "messages" and "seq_no" in dst_cols and not rec.get("seq_no"):
                    rec["seq_no"] = idx
                cols = list(rec.keys())
                vals = [rec[c] for c in cols]
                dst._insert_ignore(conn, tbl, cols, vals)
                inserted += 1
            summary[tbl] = inserted

    src.close()
    print("SQLite -> MySQL migration completed:", summary)
    print("MySQL live table counts:", dst.table_counts())


if __name__ == "__main__":
    main()
