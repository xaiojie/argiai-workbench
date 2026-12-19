"""第二大脑 · 长期记忆与用户偏好管理路由。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.container import Container
from app.routers.deps import get_container

router = APIRouter(prefix="/api/memory", tags=["第二大脑 · 记忆"])


class CreateMemoryBody(BaseModel):
    content: str = Field(..., min_length=1)
    scope: str = "personal"
    candidate: bool = False
    source_ref: str = "manual"


class UpdateMemoryBody(BaseModel):
    content: str | None = None
    scope: str | None = None


@router.get("")
def list_memories(
    scope: str | None = None,
    state: str | None = None,
    q: str = "",
    ctn: Container = Depends(get_container),
):
    items = ctn.memory.list(scope=scope, state=state, q=q)
    return {"items": items, "total": len(items), "scopes": ctn.memory.scopes}


@router.post("")
def create_memory(body: CreateMemoryBody, ctn: Container = Depends(get_container)):
    return ctn.memory.create(
        content=body.content,
        scope=body.scope,
        candidate=body.candidate,
        source_ref=body.source_ref,
    )


@router.patch("/{memory_id}")
def update_memory(memory_id: str, body: UpdateMemoryBody, ctn: Container = Depends(get_container)):
    return ctn.memory.update(memory_id, content=body.content, scope=body.scope)


@router.post("/{memory_id}/adopt")
def adopt_memory(memory_id: str, ctn: Container = Depends(get_container)):
    return ctn.memory.adopt(memory_id)


@router.post("/{memory_id}/revoke")
def revoke_memory(memory_id: str, ctn: Container = Depends(get_container)):
    return ctn.memory.revoke(memory_id)


@router.post("/{memory_id}/restore")
def restore_memory(memory_id: str, ctn: Container = Depends(get_container)):
    return ctn.memory.restore(memory_id)


@router.delete("/{memory_id}")
def delete_memory(memory_id: str, ctn: Container = Depends(get_container)):
    return ctn.memory.delete(memory_id)
