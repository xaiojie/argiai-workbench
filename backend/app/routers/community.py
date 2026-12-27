"""阿吉社区公开动态内容接口与 CMS 媒体静态分发（免登录可读，由 /admin 后台实时管理）。"""
from __future__ import annotations

import hashlib
import re

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import FileResponse

from app.core.container import Container
from app.core.errors import err
from app.core.i18n import extract_request_lang, normalize_lang, translate_texts_with_cache
from app.routers.community_ops import router as community_ops_router
from app.routers.deps import get_container
from app.routers.solution_requests import router as solution_router

catalog_router = APIRouter(prefix="/api/community", tags=["阿吉社区动态内容"])
media_router = APIRouter(prefix="/api/cms-media", tags=["CMS 公开媒体"])

_MEDIA_FILE_RE = re.compile(r"^[a-zA-Z0-9_-]{3,80}\.(png|jpg|jpeg|webp|gif)$")


@catalog_router.get("/pack-samples")
def public_pack_samples(ctn: Container = Depends(get_container)):
    # 匿名访客仅能看到上架目录公开字段。无需创建租户、实例、任务或授予连接权限。
    with ctn.store._conn() as conn:
        rows = ctn.store._fetchall(conn, """
            SELECT slug,name,description FROM pack_definition
            WHERE listed=1 ORDER BY created_at DESC,slug LIMIT 100""")
    return {"items": rows}


@catalog_router.get("/contents")
def list_public_contents(
    request: Request,
    response: Response,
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
    hidden_routes: list[str] = (
        ctn.store.list_hidden_community_source_routes() if include_hidden else []
    )
    if lite:
        # 精简列表字段，避免首页首屏传输冗余空字段与完整正文
        compact: list[dict] = []
        for it in items:
            compact.append(
                {
                    "id": it.get("id", ""),
                    "module": it.get("module", ""),
                    "section_route": it.get("section_route", ""),
                    "source_route": it.get("source_route", ""),
                    "kind": it.get("kind", ""),
                    "title": it.get("title", ""),
                    "summary": str(it.get("summary") or "")[:180],
                    "cover_url": it.get("cover_url", ""),
                    "link_url": it.get("link_url", ""),
                    "tags": it.get("tags") or [],
                    "status_label": it.get("status_label", ""),
                    "pinned": bool(it.get("pinned")),
                    "sort_order": int(it.get("sort_order") or 0),
                    "author": it.get("author", ""),
                    "created_at": it.get("created_at", ""),
                    "updated_at": it.get("updated_at", ""),
                    "cms_edited": bool(it.get("cms_edited")),
                    "has_body": bool(it.get("has_body")),
                }
            )
        items = compact
    sig_parts = [
        str(len(items)),
        str(len(hidden_routes)),
        max((str(it.get("updated_at") or "") for it in items), default=""),
        items[0].get("id", "") if items else "",
    ]
    etag = f'W/"{hashlib.md5("|".join(sig_parts).encode("utf-8")).hexdigest()}"'
    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = "public, max-age=15"
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag, "Cache-Control": "public, max-age=15"})
    res: dict = {"items": items, "total": len(items)}
    if include_hidden:
        res["hidden_routes"] = hidden_routes
    return res


def _localize_cms_item(ctn: Container, item: dict, lang: str) -> dict:
    target = normalize_lang(lang)
    if target == "zh":
        return item
    out = dict(item)
    meta_texts = [
        str(item.get("title") or ""),
        str(item.get("summary") or ""),
        str(item.get("kind") or ""),
        str(item.get("status_label") or ""),
    ]
    tags = item.get("tags") if isinstance(item.get("tags"), list) else []
    meta_texts.extend(str(t) for t in tags if t)
    meta_map = translate_texts_with_cache(ctn, meta_texts, target, is_rich_body=False)

    out["orig_title"] = item.get("title") or ""
    out["orig_summary"] = item.get("summary") or ""
    out["orig_body"] = item.get("body") or ""
    out["translated_lang"] = target

    if item.get("title"):
        out["title"] = meta_map.get(item["title"], item["title"])
    if item.get("summary"):
        out["summary"] = meta_map.get(item["summary"], item["summary"])
    if item.get("kind"):
        out["kind"] = meta_map.get(item["kind"], item["kind"])
    if item.get("status_label"):
        out["status_label"] = meta_map.get(item["status_label"], item["status_label"])
    if tags:
        out["tags"] = [meta_map.get(str(t), str(t)) for t in tags]

    body = str(item.get("body") or "")
    if body:
        body_map = translate_texts_with_cache(ctn, [body], target, is_rich_body=True)
        out["body"] = body_map.get(body, body)
    return out


@catalog_router.get("/contents/by-route")
def get_public_content_by_route(
    request: Request,
    route: str = Query(..., min_length=1),
    lang: str | None = None,
    ctn: Container = Depends(get_container),
):
    item = ctn.store.get_community_content_by_source_route(route)
    if not item or item.get("status") != "published":
        raise err("NOT_FOUND", "内容不存在或尚未发布")
    effective_lang = normalize_lang(lang) if lang else extract_request_lang(request)
    return _localize_cms_item(ctn, item, effective_lang)


@catalog_router.get("/contents/{content_id}")
def get_public_content(
    content_id: str,
    request: Request,
    lang: str | None = None,
    ctn: Container = Depends(get_container),
):
    item = ctn.store.get_community_content(content_id)
    if not item or item.get("status") != "published":
        raise err("NOT_FOUND", "内容不存在或尚未发布")
    effective_lang = normalize_lang(lang) if lang else extract_request_lang(request)
    return _localize_cms_item(ctn, item, effective_lang)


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


router = APIRouter()
router.include_router(catalog_router)
router.include_router(solution_router)
router.include_router(community_ops_router)
