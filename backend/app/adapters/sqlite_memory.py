"""长期记忆适配器（支持多租户隔离、增删改查、候选/已采用/已撤销状态流转与跨会话召回）。"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from app.core.errors import err
from app.store.sqlite_store import SqliteStore, utcnow


class MemoryAdapter:
    name = "sqlite-memory"

    def __init__(self, store: SqliteStore, scopes: list[str] | None = None, recovery_days: int = 7):
        self.store = store
        self.scopes = scopes or ["personal", "workspace", "preference"]
        self.recovery_days = max(1, int(recovery_days))

    def list(
        self,
        *,
        scope: str | None = None,
        state: str | None = None,
        q: str = "",
        tenant_id: str | None = None,
    ) -> list[dict[str, Any]]:
        return self.store.list_memories(scope=scope, state=state, q=q, tenant_id=tenant_id)

    def create(
        self,
        *,
        content: str,
        scope: str = "personal",
        candidate: bool = False,
        source_ref: str = "manual",
        tenant_id: str = "default",
        owner_id: str = "owner",
    ) -> dict[str, Any]:
        clean = content.strip()
        if not clean:
            raise err("CONFIG_INVALID", "记忆内容不能为空")
        if scope not in self.scopes:
            raise err("CONFIG_INVALID", f"不支持的记忆范围：{scope}", detail={"scopes": self.scopes})
        state = "cand" if candidate else "adopted"
        return self.store.create_memory(
            scope=scope,
            content=clean,
            state=state,
            source_ref=source_ref,
            tenant_id=tenant_id,
            owner_id=owner_id,
        )

    def update(
        self,
        mid: str,
        *,
        content: str | None = None,
        scope: str | None = None,
        tenant_id: str | None = None,
    ) -> dict[str, Any]:
        existing = self.store.get_memory(mid, tenant_id=tenant_id)
        if not existing:
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        patch: dict[str, Any] = {}
        if content is not None:
            clean = content.strip()
            if not clean:
                raise err("CONFIG_INVALID", "记忆内容不能为空")
            patch["content"] = clean
        if scope is not None:
            if scope not in self.scopes:
                raise err("CONFIG_INVALID", f"不支持的记忆范围：{scope}", detail={"scopes": self.scopes})
            patch["scope"] = scope
        return self.store.update_memory(mid, patch) or existing

    def adopt(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any]:
        m = self.store.get_memory(mid, tenant_id=tenant_id)
        if not m:
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        if m["state"] == "revoked" and not self._recoverable(m):
            raise err("MEMORY_STATE_INVALID", "该记忆已超过恢复期限")
        return self.store.update_memory(mid, {"state": "adopted", "effective_at": utcnow(), "expires_at": None}) or m

    def revoke(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any]:
        m = self.store.get_memory(mid, tenant_id=tenant_id)
        if not m:
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        if m["state"] != "adopted":
            raise err("MEMORY_STATE_INVALID", "仅已采用的记忆可撤销")
        exp = (datetime.now(UTC) + timedelta(days=self.recovery_days)).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        return self.store.update_memory(mid, {"state": "revoked", "expires_at": exp}) or m

    def restore(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any]:
        m = self.store.get_memory(mid, tenant_id=tenant_id)
        if not m:
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        if m["state"] != "revoked" or not self._recoverable(m):
            raise err("MEMORY_STATE_INVALID", "该记忆不可恢复")
        return self.store.update_memory(mid, {"state": "adopted", "effective_at": utcnow(), "expires_at": None}) or m

    def delete(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any]:
        if not self.store.delete_memory(mid, tenant_id=tenant_id):
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        return {"id": mid, "deleted": True}

    def prompt_context(self, limit: int = 20, *, tenant_id: str | None = None) -> str:
        items = self.store.list_memories(state="adopted", tenant_id=tenant_id)[:limit]
        if not items:
            return ""
        lines = [
            "【用户长期记忆与默认偏好（仅在用户本轮未作相反明确要求时作为参考；不得擅自向用户指定精确内容的文件中强行附加落款或额外段落）】"
        ]
        for it in items:
            lines.append(f"- [{it['scope']}] {it['content']}")
        return "\n".join(lines)

    @staticmethod
    def _recoverable(m: dict[str, Any]) -> bool:
        exp = m.get("expires_at")
        if not exp:
            return m.get("state") == "revoked"
        try:
            return datetime.fromisoformat(exp.replace("Z", "+00:00")) > datetime.now(UTC)
        except Exception:
            return False
