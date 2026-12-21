"""统一用户档案与全栈联动个人中心（联动工作台对话/任务/记忆/文件 + 阿吉社区收藏/报名）。"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.container import Container
from app.routers.deps import get_container, get_subject
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/profile", tags=["统一个人中心"])


class UpdateProfileBody(BaseModel):
    display_name: str | None = None
    role_title: str | None = None
    bio: str | None = None
    avatar_color: str | None = None
    preferences: dict[str, Any] | None = None


class BookmarkBody(BaseModel):
    route: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    kind: str = "内容"
    module: str = "community"


class EnrollmentBody(BaseModel):
    route: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    kind: str = "活动"
    note: str = ""


def _list_group_items(ctn: Container, group: str) -> list[dict[str, Any]]:
    raw = ctn.store.get_settings(group).get("items")
    return [dict(x) for x in raw if isinstance(x, dict) and x.get("route")] if isinstance(raw, list) else []


@router.get("")
def get_profile(subject: str = Depends(get_subject), ctn: Container = Depends(get_container)):
    profile = ctn.user_profile(subject)
    stats = ctn.store.stats()
    try:
        files_count = len([f for f in ctn.files.list_tree() if not str(f.get("path", "")).startswith("runs/")])
    except Exception:
        files_count = 0

    sessions = ctn.store.list_sessions()[:6]
    tasks = ctn.store.list_tasks()[:6]
    memories = ctn.store.list_memories(state="adopted")[:6]
    bookmarks = _list_group_items(ctn, "community_bookmarks")
    enrollments = _list_group_items(ctn, "community_enrollments")

    return {
        "profile": profile,
        "stats": {
            "sessions": stats["sessions"],
            "tasks": stats["tasks"],
            "memories": stats["memories"],
            "files": files_count,
            "pending_approvals": stats["pending_approvals"],
            "bookmarks": len(bookmarks),
            "enrollments": len(enrollments),
        },
        "recent_sessions": [
            {"id": s["id"], "title": s["title"], "updated_at": s["updated_at"]}
            for s in sessions
        ],
        "recent_tasks": [
            {"id": t["id"], "title": t["title"], "status": t["status"], "updated_at": t["updated_at"]}
            for t in tasks
        ],
        "recent_memories": [
            {"id": m["id"], "scope": m["scope"], "content": m["content"], "updated_at": m["updated_at"]}
            for m in memories
        ],
        "bookmarks": bookmarks,
        "enrollments": enrollments,
    }


@router.patch("")
def update_profile(
    body: UpdateProfileBody,
    subject: str = Depends(get_subject),
    ctn: Container = Depends(get_container),
):
    patch: dict[str, Any] = {}
    if body.display_name is not None and body.display_name.strip():
        patch["display_name"] = body.display_name.strip()[:32]
    if body.role_title is not None:
        patch["role_title"] = body.role_title.strip()[:48]
    if body.bio is not None:
        patch["bio"] = body.bio.strip()[:160]
    if body.avatar_color is not None and body.avatar_color.strip().startswith("#"):
        patch["avatar_color"] = body.avatar_color.strip()[:16]
    if body.preferences is not None:
        existing = ctn.user_profile(subject).get("preferences") or {}
        patch["preferences"] = {**existing, **body.preferences}
    if patch:
        ctn.store.set_settings_bulk("user_profile", patch)
    return {"profile": ctn.user_profile(subject)}


@router.post("/bookmarks/toggle")
def toggle_bookmark(body: BookmarkBody, ctn: Container = Depends(get_container)):
    items = _list_group_items(ctn, "community_bookmarks")
    route = body.route.strip()
    exists = any(it["route"] == route for it in items)
    if exists:
        items = [it for it in items if it["route"] != route]
        bookmarked = False
    else:
        items.insert(0, {
            "route": route,
            "title": body.title.strip()[:80],
            "kind": body.kind.strip()[:24],
            "module": body.module.strip()[:24],
            "saved_at": utcnow(),
        })
        bookmarked = True
    ctn.store.set_setting("community_bookmarks", "items", items[:200])
    return {"bookmarked": bookmarked, "items": items, "total": len(items)}


@router.post("/enrollments")
def add_enrollment(body: EnrollmentBody, ctn: Container = Depends(get_container)):
    items = _list_group_items(ctn, "community_enrollments")
    route = body.route.strip()
    items = [it for it in items if it["route"] != route]
    items.insert(0, {
        "route": route,
        "title": body.title.strip()[:80],
        "kind": body.kind.strip()[:24],
        "note": body.note.strip()[:120],
        "state": "已记录",
        "created_at": utcnow(),
    })
    ctn.store.set_setting("community_enrollments", "items", items[:200])
    return {"enrolled": True, "items": items, "total": len(items)}


@router.delete("/enrollments")
def remove_enrollment(route: str, ctn: Container = Depends(get_container)):
    items = [it for it in _list_group_items(ctn, "community_enrollments") if it["route"] != route.strip()]
    ctn.store.set_setting("community_enrollments", "items", items)
    return {"enrolled": False, "items": items, "total": len(items)}
