"""阿吉社区公开动态内容接口与 CMS 媒体静态分发（免登录可读，由 /admin 后台实时管理）。"""
from __future__ import annotations

import re

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse

from app.core.container import Container
from app.core.errors import err
from app.routers.deps import get_container

router = APIRouter(prefix="/api/community", tags=["阿吉社区动态内容"])
media_router = APIRouter(prefix="/api/cms-media", tags=["CMS 公开媒体"])

_MEDIA_FILE_RE = re.compile(r"^[a-zA-Z0-9_-]{3,80}\.(png|jpg|jpeg|webp|gif)$")


@router.get("/contents")
def list_public_contents(
    module: str | None = None,
    section_route: str | None = None,
    kind: str | None = None,
    q: str = "",
    limit: int = 100,
    offset: int = 0,
    lite: bool = False,
    include_hidden: bool = False,
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_community_contents(
        module=module,
        section_route=section_route,
        kind=kind,
        status="published",
        q=q,
        limit=max(1, min(600, limit)),
        offset=max(0, offset),
        include_body=not lite,
    )
    res: dict = {"items": items, "total": len(items)}
    if include_hidden:
        res["hidden_routes"] = ctn.store.list_hidden_community_source_routes()
    return res


@router.get("/contents/by-route")
def get_public_content_by_route(
    route: str = Query(..., min_length=1),
    ctn: Container = Depends(get_container),
):
    item = ctn.store.get_community_content_by_source_route(route)
    if not item or item.get("status") != "published":
        raise err("NOT_FOUND", "内容不存在或尚未发布")
    return item


@router.get("/contents/{content_id}")
def get_public_content(content_id: str, ctn: Container = Depends(get_container)):
    item = ctn.store.get_community_content(content_id)
    if not item or item.get("status") != "published":
        raise err("NOT_FOUND", "内容不存在或尚未发布")
    return item


@media_router.get("/{filename}")
def serve_cms_media(filename: str, ctn: Container = Depends(get_container)):
    if not _MEDIA_FILE_RE.match(filename):
        raise err("NOT_FOUND", "媒体文件不存在")
    target = (ctn.cms_media_dir / filename).resolve()
    if not target.exists() or target.parent != ctn.cms_media_dir:
        raise err("NOT_FOUND", "媒体文件不存在")
    ext = target.suffix.lower().lstrip(".")
    media_map = {
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "gif": "image/gif",
    }
    return FileResponse(
        path=str(target),
        media_type=media_map.get(ext, "application/octet-stream"),
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
