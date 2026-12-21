"""第二大脑 · 工作区文件管理路由（多租户物理沙箱隔离 + RBAC + 能力开关）。"""
from __future__ import annotations

from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_container, require_feature, require_perm

router = APIRouter(prefix="/api/files", tags=["第二大脑 · 文件"])


class WriteFileBody(BaseModel):
    path: str
    content: str = ""


class MkdirBody(BaseModel):
    path: str


@router.get("")
def list_files(
    path: str = "",
    principal: Principal = Depends(require_perm("file.read")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    fs = ctn.files_for_tenant(principal.tenant_id)
    items = fs.list(path)
    return {"path": path, "items": items, "total": len(items)}


@router.get("/tree")
def list_files_tree(
    q: str = "",
    limit: int = 300,
    principal: Principal = Depends(require_perm("file.read")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    fs = ctn.files_for_tenant(principal.tenant_id)
    items = fs.tree(q=q, limit=max(1, min(500, limit)))
    return {"items": items, "total": len(items)}


@router.get("/read")
def read_file(
    path: str = Query(..., min_length=1),
    principal: Principal = Depends(require_perm("file.read")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    return ctn.files_for_tenant(principal.tenant_id).read_text(path)


@router.get("/download")
def download_file(
    path: str = Query(..., min_length=1),
    principal: Principal = Depends(require_perm("file.read")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    fs = ctn.files_for_tenant(principal.tenant_id)
    data = fs.read_bytes(path)
    p = fs.resolve(path)
    encoded_name = quote(p.name)
    return Response(
        content=data,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{encoded_name}"},
    )


@router.post("/write")
def write_file(
    body: WriteFileBody,
    principal: Principal = Depends(require_perm("file.write")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    rel = body.path.strip()
    if not rel:
        raise err("CONFIG_INVALID", "文件路径不能为空")
    meta = ctn.files_for_tenant(principal.tenant_id).write_bytes(rel, body.content.encode("utf-8"))
    return {"file": meta}


@router.post("/mkdir")
def make_dir(
    body: MkdirBody,
    principal: Principal = Depends(require_perm("file.write")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    rel = body.path.strip()
    if not rel:
        raise err("CONFIG_INVALID", "目录路径不能为空")
    return {"dir": ctn.files_for_tenant(principal.tenant_id).mkdir(rel)}


@router.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    dir: str = Form(""),
    principal: Principal = Depends(require_perm("file.write")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    filename = (file.filename or "upload.bin").replace("\\", "/").split("/")[-1].strip()
    if not filename:
        raise err("CONFIG_INVALID", "文件名不能为空")
    rel = f"{dir.strip().strip('/')}/{filename}" if dir.strip().strip("/") else filename
    data = await file.read()
    meta = ctn.files_for_tenant(principal.tenant_id).write_bytes(rel, data)
    return {"file": meta}


@router.delete("")
def delete_file(
    path: str = Query(..., min_length=1),
    principal: Principal = Depends(require_perm("file.delete")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    return ctn.files_for_tenant(principal.tenant_id).delete(path)


@router.get("/search")
def search_files(
    q: str = Query(..., min_length=1),
    limit: int = 25,
    principal: Principal = Depends(require_perm("file.read")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    items = ctn.files_for_tenant(principal.tenant_id).search(q, limit=limit)
    return {"q": q, "items": items, "total": len(items)}
