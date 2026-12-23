"""四段审计回执：message → authz → tool / confirmation → receipt（含进程内毫秒级 SSE 唤醒）。"""
from __future__ import annotations

import asyncio
import threading
from typing import Any, Callable

from app.store.sqlite_store import SqliteStore


class Receipts:
    def __init__(self, store: SqliteStore):
        self.store = store
        self._lock = threading.Lock()
        self._waiters: dict[str, set[tuple[asyncio.AbstractEventLoop, asyncio.Event]]] = {}

    def subscribe(self, run_id: str) -> tuple[asyncio.Event, Callable[[], None]]:
        """注册异步 SSE 唤醒句柄：每次该 run 写入新事件时立即唤醒，消除轮询批处理卡顿。"""
        loop = asyncio.get_running_loop()
        ev = asyncio.Event()
        entry = (loop, ev)
        with self._lock:
            self._waiters.setdefault(run_id, set()).add(entry)

        def _unsubscribe() -> None:
            with self._lock:
                bucket = self._waiters.get(run_id)
                if bucket:
                    bucket.discard(entry)
                    if not bucket:
                        self._waiters.pop(run_id, None)

        return ev, _unsubscribe

    def notify(self, run_id: str) -> None:
        with self._lock:
            listeners = list(self._waiters.get(run_id, ()))
        for loop, ev in listeners:
            try:
                if not loop.is_closed():
                    loop.call_soon_threadsafe(ev.set)
            except Exception:
                pass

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
        ev = self.store.append_event(
            run_id=run_id,
            session_id=session_id,
            task_id=task_id,
            event_type=event_type,
            payload=payload,
            actor=actor,
            tenant_id=tenant_id,
        )
        self.notify(run_id)
        return ev

    def export(self, run_id: str) -> list[dict[str, Any]]:
        return self.store.list_events(run_id)
