"""第二大脑 · 长期记忆与用户偏好管理路由（多租户隔离 + RBAC + 能力开关）。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.rbac import Principal
from app.routers.deps import get_container, require_feature, require_perm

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
    principal: Principal = Depends(require_perm("memory.read")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    items = ctn.memory.list(scope=scope, state=state, q=q, tenant_id=principal.tenant_id)
    return {"items": items, "total": len(items), "scopes": ctn.memory.scopes}


@router.post("")
def create_memory(
    body: CreateMemoryBody,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    return ctn.memory.create(
        content=body.content,
        scope=body.scope,
        candidate=body.candidate,
        source_ref=body.source_ref,
        tenant_id=principal.tenant_id,
        owner_id=principal.username,
    )


@router.patch("/{memory_id}")
def update_memory(
    memory_id: str,
    body: UpdateMemoryBody,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    return ctn.memory.update(memory_id, content=body.content, scope=body.scope, tenant_id=principal.tenant_id)


@router.post("/{memory_id}/adopt")
def adopt_memory(
    memory_id: str,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    return ctn.memory.adopt(memory_id, tenant_id=principal.tenant_id)


@router.post("/{memory_id}/revoke")
def revoke_memory(
    memory_id: str,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    return ctn.memory.revoke(memory_id, tenant_id=principal.tenant_id)


@router.post("/{memory_id}/restore")
def restore_memory(
    memory_id: str,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    return ctn.memory.restore(memory_id, tenant_id=principal.tenant_id)


@router.delete("/{memory_id}")
def delete_memory(
    memory_id: str,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    return ctn.memory.delete(memory_id, tenant_id=principal.tenant_id)
