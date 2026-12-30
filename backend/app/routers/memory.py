"""第二大脑 · 四层统一记忆中枢路由（个人 / 项目 / 团队 / 数字员工隔离 + 自动提炼 + 溯源）。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.adapters.sqlite_memory import SCOPE_LABELS
from app.core.container import Container
from app.core.rbac import Principal
from app.routers.deps import get_container, require_feature, require_perm

router = APIRouter(prefix="/api/memory", tags=["第二大脑 · 记忆"])


class CreateMemoryBody(BaseModel):
    content: str = Field(..., min_length=1)
    scope: str = "personal"
    candidate: bool = False
    source_ref: str = "manual"
    project_id: str = ""
    bot_id: str = ""
    category: str = "fact"


class UpdateMemoryBody(BaseModel):
    content: str | None = None
    scope: str | None = None
    project_id: str | None = None
    bot_id: str | None = None
    category: str | None = None


class DistillMemoryBody(BaseModel):
    text: str = Field(..., min_length=1, max_length=6000)
    reply: str = ""
    project_id: str = ""
    bot_id: str = ""
    source_ref: str = "manual_distill"


class MemorySettingsBody(BaseModel):
    auto_extract: bool = True


@router.get("")
def list_memories(
    scope: str | None = None,
    state: str | None = None,
    q: str = "",
    project_id: str | None = None,
    bot_id: str | None = None,
    category: str | None = None,
    principal: Principal = Depends(require_perm("memory.read")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    items = ctn.memory.list(
        scope=scope,
        state=state,
        q=q,
        tenant_id=principal.tenant_id,
        project_id=project_id,
        bot_id=bot_id,
        category=category,
        viewer_owner_id="" if principal.is_super_admin else principal.username,
    )
    auto_extract = ctn.memory.is_auto_extract_enabled(tenant_id=principal.tenant_id, owner_id=principal.username)
    return {
        "items": items,
        "total": len(items),
        "scopes": ctn.memory.scopes,
        "scope_labels": SCOPE_LABELS,
        "auto_extract": auto_extract,
    }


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
        project_id=body.project_id,
        bot_id=body.bot_id,
        category=body.category,
    )


@router.get("/settings")
def get_memory_settings(
    principal: Principal = Depends(require_perm("memory.read")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    return {
        "auto_extract": ctn.memory.is_auto_extract_enabled(tenant_id=principal.tenant_id, owner_id=principal.username),
        "engine_independent": True,
        "scopes": ctn.memory.scopes,
        "scope_labels": SCOPE_LABELS,
    }


@router.put("/settings")
def save_memory_settings(
    body: MemorySettingsBody,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    ctn.store.set_settings_bulk(
        f"memory_pref:{principal.tenant_id}:{principal.username}",
        {"auto_extract": bool(body.auto_extract)},
    )
    return {"auto_extract": bool(body.auto_extract)}


@router.post("/distill")
def distill_memory(
    body: DistillMemoryBody,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    items = ctn.memory.distill_from_text(
        ctn,
        tenant_id=principal.tenant_id,
        owner_id=principal.username,
        prompt=body.text,
        reply=body.reply,
        source_ref=body.source_ref,
        project_id=body.project_id,
        bot_id=body.bot_id,
        force=True,
    )
    return {"items": items, "count": len(items)}


@router.patch("/{memory_id}")
def update_memory(
    memory_id: str,
    body: UpdateMemoryBody,
    principal: Principal = Depends(require_perm("memory.write")),
    _: Principal = Depends(require_feature("memory")),
    ctn: Container = Depends(get_container),
):
    return ctn.memory.update(
        memory_id,
        content=body.content,
        scope=body.scope,
        project_id=body.project_id,
        bot_id=body.bot_id,
        category=body.category,
        tenant_id=principal.tenant_id,
    )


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
