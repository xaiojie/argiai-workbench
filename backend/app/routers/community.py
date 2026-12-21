"""阿吉社区公开动态内容接口（CMS 已发布内容免登录可读，由 /admin 后台实时管理）。"""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.container import Container
from app.core.errors import err
from app.routers.deps import get_container

router = APIRouter(prefix="/api/community", tags=["阿吉社区动态内容"])


@router.get("/contents")
def list_public_contents(
    module: str | None = None,
    kind: str | None = None,
    q: str = "",
    limit: int = 30,
    ctn: Container = Depends(get_container),
):
    items = ctn.store.list_community_contents(
        module=module,
        kind=kind,
        status="published",
        q=q,
        limit=max(1, min(100, limit)),
    )
    return {"items": items, "total": len(items)}


@router.get("/contents/{content_id}")
def get_public_content(content_id: str, ctn: Container = Depends(get_container)):
    item = ctn.store.get_community_content(content_id)
    if not item or item.get("status") != "published":
        raise err("NOT_FOUND", "内容不存在或尚未发布")
    return item
