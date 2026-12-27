"""工作空间内的行业工作流、审批意图、回执和显式知识引用。"""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import Field

from app.core.container import Container
from app.core.pack_manifest import Identifier, PackModel
from app.core.rbac import Principal
from app.routers.deps import get_container, require_feature, require_perm

router = APIRouter(prefix="/api/packs/instances/{instance_id}", tags=["行业包执行"])
_tasks = [Depends(require_feature("tasks"))]
_knowledge = [Depends(require_feature("knowledge_base"))]


Reader = Annotated[Principal, Depends(require_perm("task.read"))]
Writer = Annotated[Principal, Depends(require_perm("task.write"))]
Reviewer = Annotated[Principal, Depends(require_perm("approval.decide"))]
Store = Annotated[Container, Depends(get_container)]


class Draft(PackModel):
    input: str = Field(min_length=1, max_length=12000)
    budget: int = Field(default=0, ge=0, le=100_000_000)
    ttl_minutes: int = Field(default=60, ge=1, le=1440)


class Start(Draft):
    action_key: str = Field(min_length=8, max_length=128, pattern=r"^[A-Za-z0-9_.:-]+$")
    workflow_id: Identifier
    csv_column: str | None = Field(default=None, min_length=1, max_length=100, pattern=r"^[^\x00-\x1f]+$")


class Revise(Draft):
    revision: int = Field(ge=1)


class Decide(PackModel):
    intent_id: Identifier
    payload_hash: str = Field(pattern=r"^[0-9a-f]{64}$")
    decision: Literal["approve", "reject"]
    note: str = Field(default="", max_length=500)


class Reconcile(PackModel):
    intent_id: Identifier
    outcome: Literal["succeeded", "failed"]
    evidence: str = Field(min_length=1, max_length=1000)


class KnowledgeItem(PackModel):
    scope: Literal["workspace", "instance"]
    title: str = Field(min_length=1, max_length=80)
    text: str = Field(min_length=1, max_length=4000)


@router.get("/tasks", dependencies=_tasks)
def list_tasks(instance_id: str, p: Reader, ctn: Store):
    return {"items": ctn.store.list_pack_tasks(p, instance_id)}


@router.post("/tasks", dependencies=_tasks)
def start(
    instance_id: str,
    body: Start,
    p: Writer,
    ctn: Store,
):
    return {"task": ctn.store.create_pack_task(p, instance_id, body)}


@router.post("/tasks/{task_id}/revise", dependencies=_tasks)
def revise(
    instance_id: str,
    task_id: str,
    body: Revise,
    p: Writer,
    ctn: Store,
):
    return {"task": ctn.store.change_pack_task(p, instance_id, task_id, "revise", body)}


@router.post("/tasks/{task_id}/decide", dependencies=_tasks)
def decide(
    instance_id: str,
    task_id: str,
    body: Decide,
    p: Reviewer,
    ctn: Store,
):
    return {"task": ctn.store.change_pack_task(p, instance_id, task_id, "decide", body)}


@router.post("/tasks/{task_id}/reconcile", dependencies=_tasks)
def reconcile(
    instance_id: str,
    task_id: str,
    body: Reconcile,
    p: Reviewer,
    ctn: Store,
):
    return {"task": ctn.store.change_pack_task(p, instance_id, task_id, "reconcile", body)}


@router.get("/knowledge", dependencies=_knowledge)
def knowledge(
    instance_id: str,
    p: Reader,
    ctn: Store,
    q: Annotated[str, Query(max_length=256)] = "",
):
    result = ctn.store.pack_knowledge(p, instance_id, q.strip())
    if "site" in result.pop("scopes") and q.strip():
        hits = ctn.rag.retrieve(q.strip(), tenant_id=p.tenant_id, username=p.username, scope="site")
        result["items"].extend(
            {
                "id": hit["id"],
                "scope": "site",
                "title": hit["title"],
                "text": (hit.get("content") or hit["summary"])[:4000],
            }
            for hit in hits
            if hit["scope"] == "site"
        )
    return result


@router.post("/knowledge", dependencies=_knowledge)
def add_knowledge(
    instance_id: str,
    body: KnowledgeItem,
    p: Writer,
    ctn: Store,
):
    result = ctn.store.pack_knowledge(p, instance_id, add=body)
    ctn.record_audit(
        p,
        action="pack.knowledge.add",
        target_type="pack_knowledge",
        target_id=result["id"],
        summary="添加行业包资料",
        detail={"scope": body.scope, "instance_id": instance_id},
    )
    return result
