"""四段审计回执：message → authz → tool / confirmation → receipt。"""
from __future__ import annotations

from typing import Any

from app.store.sqlite_store import SqliteStore


class Receipts:
    def __init__(self, store: SqliteStore):
        self.store = store

    def emit(
        self,
        *,
        run_id: str,
        event_type: str,
        payload: dict[str, Any],
        session_id: str = "",
        task_id: str = "",
        actor: str = "system",
        tenant_id: str = "default",
    ) -> dict[str, Any]:
        return self.store.append_event(
            run_id=run_id,
            session_id=session_id,
            task_id=task_id,
            event_type=event_type,
            payload=payload,
            actor=actor,
            tenant_id=tenant_id,
        )

    def export(self, run_id: str) -> list[dict[str, Any]]:
        return self.store.list_events(run_id)
