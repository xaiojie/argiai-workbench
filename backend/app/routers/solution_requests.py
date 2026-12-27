"""Solution consultation and cooperation. Admin actions use the restricted /api/admin audience."""
from __future__ import annotations

import re
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_container, get_principal, require_perm, resolve_admin_scope_tenant
from app.store import solution_requests as tickets


def _private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(tags=["方案受理"], dependencies=[Depends(_private)])
Store = Annotated[Container, Depends(get_container)]
Owner = Annotated[Principal, Depends(get_principal)]


def _operator(p: Principal = Depends(require_perm("admin.access"))) -> Principal:
    if not p.is_super_admin:
        raise err("AUTH_FORBIDDEN")
    return p


Operator = Annotated[Principal, Depends(_operator)]
Offset = Annotated[int, Query(ge=0)]
Limit = Annotated[int, Query(ge=1, le=50)]


class Submission(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    kind: Literal["consult", "publish"]
    consent: StrictBool
    name: str = Field(min_length=1, max_length=120)
    contact: str = Field(min_length=1, max_length=160)
    description: str = Field(min_length=1, max_length=4000)
    source: str = Field(default="", max_length=240)
    budget: str = Field(default="", max_length=64)
    title: str = Field(default="", max_length=160)
    industry: str = Field(default="", max_length=80)
    material: str = Field(default="", max_length=1024)
    models: str = Field(default="", max_length=500)
    how: str = Field(default="", max_length=80)


class Handling(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    status: Literal["processing", "completed"]
    reply: str = Field(default="", max_length=1000)


@router.post("/api/community/solution-requests")
def submit_solution(body: Submission, owner: Owner, ctn: Store):
    if not body.consent:
        raise err("CONFIG_INVALID", "请先同意将信息提供给受理方")
    if not re.fullmatch(r"(?:\+?86[- ]?)?1[3-9][0-9]{9}|[a-zA-Z][a-zA-Z0-9_-]{5,19}|[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+", body.contact):
        raise err("CONFIG_INVALID", "请填写有效的手机号、微信号或邮箱")
    if body.source and not re.fullmatch(r"/(?:capabilities|hardware)/[a-zA-Z0-9/_-]+", body.source):
        raise err("CONFIG_INVALID", "方案来源格式不正确")
    if body.kind == "publish" and (not body.title or body.how not in ("提交资料，平台审核后发布", "联系运营协助整理发布")):
        raise err("CONFIG_INVALID", "请填写方案名称并选择提交方式")
    if body.material:
        try:
            url = urlsplit(body.material)
            valid = url.scheme in ("http", "https") and url.hostname and not url.username and not re.search(r"\s", body.material)
        except ValueError:
            valid = False
        if not valid:
            raise err("CONFIG_INVALID", "资料链接应为完整的 http 或 https 地址")
    details = body.model_dump(exclude={"kind", "consent"}, exclude_defaults=True)
    return {"item": tickets.submit(ctn.store, owner, body.kind, details)}


@router.get("/api/community/solution-requests")
def my_requests(owner: Owner, ctn: Store, offset: Offset = 0, limit: Limit = 20):
    return tickets.list_requests(ctn.store, tenant_id=owner.tenant_id, owner_id=owner.user_id, offset=offset, limit=limit)


@router.post("/api/community/solution-requests/{request_id}/withdraw")
def withdraw(request_id: str, owner: Owner, ctn: Store):
    return {"item": tickets.change_status(ctn.store, actor=owner, tenant_id=owner.tenant_id,
                                          request_id=request_id, status="withdrawn")}


@router.get("/api/admin/solution-requests")
def inbox(request: Request, operator: Operator, ctn: Store, offset: Offset = 0, limit: Limit = 20):
    scope = resolve_admin_scope_tenant(request, operator)
    return tickets.list_requests(ctn.store, tenant_id=scope, owner_id=None, offset=offset, limit=limit)


@router.patch("/api/admin/solution-requests/{request_id}")
def handle(request_id: str, body: Handling, request: Request, operator: Operator, ctn: Store):
    if body.status == "completed" and not body.reply:
        raise err("CONFIG_INVALID", "请填写处理结果，提交人可在个人中心查看")
    scope = resolve_admin_scope_tenant(request, operator)
    return {"item": tickets.change_status(ctn.store, actor=operator, tenant_id=scope, request_id=request_id,
                                          status=body.status, reply=body.reply)}
