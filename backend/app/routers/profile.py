"""统一用户档案与全栈联动个人中心（多租户隔离：联动本租户对话/任务/记忆/文件 + 个人社区收藏/报名）。"""
from __future__ import annotations

import re
import time
from typing import Any

from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import DEFAULT_TENANT_ID, Principal
from app.routers.deps import get_container, get_principal
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/profile", tags=["统一个人中心"])
avatars_router = APIRouter(prefix="/api/avatars", tags=["用户头像"])

_AVATAR_MAX_BYTES = 2 * 1024 * 1024  # 2MB
_AVATAR_FILE_RE = re.compile(r"^[a-zA-Z0-9_-]{3,80}\.(png|jpg|jpeg|webp|gif)$")


def _detect_image_ext(data: bytes) -> str:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return ""


class UpdateProfileBody(BaseModel):
    display_name: str | None = None
    role_title: str | None = None
    bio: str | None = None
    avatar_color: str | None = None
    avatar_url: str | None = None
    email: str | None = None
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


def _user_group(prefix: str, principal: Principal) -> str:
    return f"{prefix}:{principal.tenant_id}:{principal.user_id}"


def _list_user_items(ctn: Container, prefix: str, legacy_group: str, principal: Principal) -> list[dict[str, Any]]:
    raw = ctn.store.get_settings(_user_group(prefix, principal)).get("items")
    if isinstance(raw, list):
        return [dict(x) for x in raw if isinstance(x, dict) and x.get("route")]
    # 平滑兼容旧单用户 owner 在默认租户下的收藏/报名
    if principal.tenant_id == DEFAULT_TENANT_ID and principal.username == ctn.auth.username:
        old = ctn.store.get_settings(legacy_group).get("items")
        if isinstance(old, list):
            return [dict(x) for x in old if isinstance(x, dict) and x.get("route")]
    return []


@router.get("")
def get_profile(principal: Principal = Depends(get_principal), ctn: Container = Depends(get_container)):
    profile = ctn.user_profile(principal.username)
    tid = principal.tenant_id
    stats = ctn.store.stats(tenant_id=tid)
    try:
        files_count = len([f for f in ctn.files_for_tenant(tid).tree() if not str(f.get("path", "")).startswith("runs/")])
    except Exception:
        files_count = 0

    sessions = ctn.store.list_sessions(tenant_id=tid)[:6]
    tasks = ctn.store.list_tasks(tenant_id=tid)[:6]
    memories = ctn.store.list_memories(state="adopted", tenant_id=tid)[:6]
    bookmarks = _list_user_items(ctn, "user_bookmarks", "community_bookmarks", principal)
    enrollments = _list_user_items(ctn, "user_enrollments", "community_enrollments", principal)

    return {
        "profile": profile,
        "features": ctn.effective_features(tid),
        "permissions": sorted(principal.permissions),
        "can_access_admin": principal.can_access_admin(),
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
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    patch: dict[str, Any] = {}
    if body.display_name is not None and body.display_name.strip():
        patch["display_name"] = body.display_name.strip()[:32]
    if body.role_title is not None:
        patch["role_title"] = body.role_title.strip()[:48]
    if body.bio is not None:
        patch["bio"] = body.bio.strip()[:160]
    if body.email is not None:
        patch["email"] = body.email.strip()[:120]
    if body.avatar_color is not None and body.avatar_color.strip().startswith("#"):
        patch["avatar_color"] = body.avatar_color.strip()[:16]
    if body.avatar_url is not None:
        raw_av = body.avatar_url.strip()
        if raw_av == "" or raw_av.startswith(("/api/avatars/", "/img/", "preset:", "https://", "http://")):
            patch["avatar_url"] = raw_av[:500]
    if body.preferences is not None:
        patch["preferences"] = body.preferences
    if patch:
        ctn.store.update_user(principal.user_id, patch)
        if principal.username == ctn.auth.username:
            ctn.store.set_settings_bulk("user_profile", {k: v for k, v in patch.items() if k != "email"})
    return {"profile": ctn.user_profile(principal.username)}


@router.post("/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    """上传并持久化用户自定义头像（支持 PNG/JPG/WebP/GIF，最大 2MB，三端实时生效）。"""
    raw = await file.read(_AVATAR_MAX_BYTES + 1)
    if not raw:
        raise err("CONFIG_INVALID", "上传的头像文件为空")
    if len(raw) > _AVATAR_MAX_BYTES:
        raise err("CONFIG_INVALID", "头像图片不能超过 2MB")
    ext = _detect_image_ext(raw)
    if not ext:
        raise err("CONFIG_INVALID", "仅支持 PNG、JPG、WebP、GIF 格式图片")

    safe_uid = re.sub(r"[^a-zA-Z0-9_-]", "_", principal.user_id or principal.username)[:36] or "user"
    fname = f"{safe_uid}_{int(time.time() * 1000)}.{ext}"
    media_map = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp", "gif": "image/gif"}
    try:
        saved = ctn.storage.upload_media(
            category="avatars",
            filename=fname,
            raw=raw,
            content_type=media_map.get(ext, "application/octet-stream"),
            cleanup_prefix=f"{safe_uid}_",
        )
    except Exception as exc:
        raise err("INTERNAL_ERROR", f"头像上传失败：{exc}")
    avatar_url = saved["url"]

    ctn.store.update_user(principal.user_id, {"avatar_url": avatar_url})
    if principal.username == ctn.auth.username:
        ctn.store.set_setting("user_profile", "avatar_url", avatar_url)
    return {"avatar_url": avatar_url, "storage": saved.get("storage", "local"), "profile": ctn.user_profile(principal.username)}


@avatars_router.get("/{filename}")
def serve_avatar(filename: str, ctn: Container = Depends(get_container)):
    if not _AVATAR_FILE_RE.match(filename):
        raise err("NOT_FOUND", "头像不存在")
    target = (ctn.avatars_dir / filename).resolve()
    if not target.exists() or target.parent != ctn.avatars_dir:
        raise err("NOT_FOUND", "头像不存在")
    ext = target.suffix.lower().lstrip(".")
    media_map = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp", "gif": "image/gif"}
    return FileResponse(
        path=str(target),
        media_type=media_map.get(ext, "application/octet-stream"),
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.post("/bookmarks/toggle")
def toggle_bookmark(
    body: BookmarkBody,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = _list_user_items(ctn, "user_bookmarks", "community_bookmarks", principal)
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
    ctn.store.set_setting(_user_group("user_bookmarks", principal), "items", items[:200])
    return {"bookmarked": bookmarked, "items": items, "total": len(items)}


@router.post("/enrollments")
def add_enrollment(
    body: EnrollmentBody,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = _list_user_items(ctn, "user_enrollments", "community_enrollments", principal)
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
    ctn.store.set_setting(_user_group("user_enrollments", principal), "items", items[:200])
    return {"enrolled": True, "items": items, "total": len(items)}


@router.delete("/enrollments")
def remove_enrollment(
    route: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = [it for it in _list_user_items(ctn, "user_enrollments", "community_enrollments", principal) if it["route"] != route.strip()]
    ctn.store.set_setting(_user_group("user_enrollments", principal), "items", items)
    return {"enrolled": False, "items": items, "total": len(items)}
