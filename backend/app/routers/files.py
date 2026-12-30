"""第二大脑 · 工作区文件管理路由（多租户物理沙箱隔离 + RBAC + 能力开关）。"""
from __future__ import annotations

from datetime import datetime
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from app.core.container import Container
from app.core.errors import err
from app.core.file_parser import extract_file_for_ai, is_document_path, is_image_path
from app.core.rbac import Principal
from app.routers.deps import get_container, require_feature, require_perm

router = APIRouter(prefix="/api/files", tags=["第二大脑 · 文件"])


class WriteFileBody(BaseModel):
    path: str
    content: str = ""


class MkdirBody(BaseModel):
    path: str


class SaveFileToKbBody(BaseModel):
    path: str
    space_id: str = ""
    title: str = ""


def _deposit_parsed_file_to_kb(
    ctn: Container,
    principal: Principal,
    parsed,
    *,
    kb_space_id: str = "",
    custom_title: str = "",
) -> dict | None:
    if not ctn.is_feature_enabled(principal.tenant_id, "knowledge_base"):
        return None
    target_space = None
    sid = (kb_space_id or "").strip()
    if sid:
        sp = ctn.store.get_kb_space(sid)
        if sp:
            sc = sp.get("scope") or "tenant"
            allowed = (
                principal.is_super_admin
                or (sc == "personal" and sp.get("tenant_id") == principal.tenant_id and sp.get("owner_id") == principal.username)
                or (sc == "tenant" and sp.get("tenant_id") == principal.tenant_id)
            )
            if allowed:
                target_space = sp
    if not target_space:
        target_space = ctn.store.ensure_personal_kb_space(tenant_id=principal.tenant_id, owner_id=principal.username)
    content = (parsed.text or "").strip()
    if not content:
        content = f"文件 `{parsed.path}`（{parsed.meta_note or parsed.mime}，{parsed.size} bytes）"
    title = (custom_title or parsed.name or parsed.path).strip()[:200]
    return ctn.store.upsert_kb_document(
        tenant_id=target_space["tenant_id"],
        space_id=target_space["id"],
        scope=target_space.get("scope") or "personal",
        owner_id=target_space.get("owner_id") or principal.username,
        title=title,
        content=content,
        summary=(parsed.meta_note or content[:160])[:240],
        source_type="upload",
        tags=["文件上传", parsed.kind],
        updated_by=principal.username,
    )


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
    fs = ctn.files_for_tenant(principal.tenant_id)
    if is_document_path(path) or is_image_path(path):
        parsed = extract_file_for_ai(fs, path, max_chars=40000, include_image_data=True)
        p = fs.resolve(path)
        meta = fs._meta(p)
        if parsed.kind == "image":
            return {
                **meta,
                "content": f"[{parsed.meta_note}]",
                "data_url": parsed.data_url,
                "parsed_kind": "image",
            }
        return {
            **meta,
            "content": parsed.text or parsed.error or parsed.meta_note,
            "parsed_kind": parsed.kind,
            "meta_note": parsed.meta_note,
        }
    return fs.read_text(path)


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
    save_to_kb: bool = Form(False),
    kb_space_id: str = Form(""),
    principal: Principal = Depends(require_perm("file.write")),
    _: Principal = Depends(require_feature("files")),
    ctn: Container = Depends(get_container),
):
    filename = (file.filename or "upload.bin").replace("\\", "/").split("/")[-1].strip()
    if not filename:
        raise err("CONFIG_INVALID", "文件名不能为空")
    clean_dir = dir.strip().strip("/")
    fs = ctn.files_for_tenant(principal.tenant_id)
    rel = f"{clean_dir}/{filename}" if clean_dir else filename
    # 防止多次粘贴截图（如 image.png / screenshot.png）互相覆盖
    if clean_dir == "uploads" and (fs.exists(rel) or filename.lower() in ("image.png", "image.jpg", "blob", "clipboard.png")):
        stem = Path(filename).stem or "upload"
        suf = Path(filename).suffix or ".bin"
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        rel = f"{clean_dir}/{stem}_{stamp}{suf}"
    data = await file.read()
    meta = fs.write_bytes(rel, data)
    parsed = extract_file_for_ai(fs, meta["path"], max_chars=20000, include_image_data=False)
    kb_doc = None
    if save_to_kb:
        kb_doc = _deposit_parsed_file_to_kb(ctn, principal, parsed, kb_space_id=kb_space_id)
    return {"file": meta, "preview": parsed.to_preview(), "kb_doc": kb_doc}


@router.post("/save-to-kb")
def save_file_to_kb(
    body: SaveFileToKbBody,
    principal: Principal = Depends(require_perm("file.read")),
    _: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    rel = body.path.strip()
    if not rel:
        raise err("CONFIG_INVALID", "文件路径不能为空")
    fs = ctn.files_for_tenant(principal.tenant_id)
    parsed = extract_file_for_ai(fs, rel, max_chars=30000, include_image_data=False)
    if parsed.error == "文件不存在":
        raise err("FILE_NOT_FOUND", detail={"path": rel})
    doc = _deposit_parsed_file_to_kb(ctn, principal, parsed, kb_space_id=body.space_id, custom_title=body.title)
    return {"item": doc, "preview": parsed.to_preview()}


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
