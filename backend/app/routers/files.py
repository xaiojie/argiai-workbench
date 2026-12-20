"""第二大脑 · 工作区文件管理路由（上传、目录浏览、在线预览编辑、下载、删除、搜索）。"""
from __future__ import annotations

from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from app.core.container import Container
from app.core.errors import err
from app.routers.deps import get_container

router = APIRouter(prefix="/api/files", tags=["第二大脑 · 文件"])


class WriteFileBody(BaseModel):
    path: str
    content: str = ""


class MkdirBody(BaseModel):
    path: str


@router.get("")
def list_files(path: str = "", ctn: Container = Depends(get_container)):
    items = ctn.files.list(path)
    return {"path": path, "items": items, "total": len(items)}


@router.get("/tree")
def list_files_tree(q: str = "", limit: int = 300, ctn: Container = Depends(get_container)):
    items = ctn.files.tree(q=q, limit=max(1, min(500, limit)))
    return {"items": items, "total": len(items)}


@router.get("/read")
def read_file(path: str = Query(..., min_length=1), ctn: Container = Depends(get_container)):
    return ctn.files.read_text(path)


@router.get("/download")
def download_file(path: str = Query(..., min_length=1), ctn: Container = Depends(get_container)):
    data = ctn.files.read_bytes(path)
    p = ctn.files.resolve(path)
    encoded_name = quote(p.name)
    return Response(
        content=data,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{encoded_name}"},
    )


@router.post("/write")
def write_file(body: WriteFileBody, ctn: Container = Depends(get_container)):
    rel = body.path.strip()
    if not rel:
        raise err("CONFIG_INVALID", "文件路径不能为空")
    meta = ctn.files.write_bytes(rel, body.content.encode("utf-8"))
    return {"file": meta}


@router.post("/mkdir")
def make_dir(body: MkdirBody, ctn: Container = Depends(get_container)):
    rel = body.path.strip()
    if not rel:
        raise err("CONFIG_INVALID", "目录路径不能为空")
    return {"dir": ctn.files.mkdir(rel)}


@router.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    dir: str = Form(""),
    ctn: Container = Depends(get_container),
):
    filename = (file.filename or "upload.bin").replace("\\", "/").split("/")[-1].strip()
    if not filename:
        raise err("CONFIG_INVALID", "文件名不能为空")
    rel = f"{dir.strip().strip('/')}/{filename}" if dir.strip().strip("/") else filename
    data = await file.read()
    meta = ctn.files.write_bytes(rel, data)
    return {"file": meta}


@router.delete("")
def delete_file(path: str = Query(..., min_length=1), ctn: Container = Depends(get_container)):
    return ctn.files.delete(path)


@router.get("/search")
def search_files(q: str = Query(..., min_length=1), limit: int = 25, ctn: Container = Depends(get_container)):
    items = ctn.files.search(q, limit=limit)
    return {"q": q, "items": items, "total": len(items)}
