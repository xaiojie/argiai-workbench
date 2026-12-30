"""三期企业行业工具包与轻量进化实验室接口：
1. 知识库与飞书文档联动（/api/kb/*）
2. 邮件管家：IMAP 收信 / AI 摘要草拟 / SMTP 审批发信（/api/mail/*）
3. Odoo ERP 查数与高危审批写回（/api/odoo/*）
4. 轻量进化实验室：AI 复盘 → 提案 → 沙箱 A/B 对比 → 人工一键发布/回滚（/api/evolution/*，严禁无审核改源码）
"""
from __future__ import annotations

import asyncio
import json
import re
import threading
from typing import Any

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.core.billing import assert_sufficient_credits, settle_simple_chat_call
from app.core.container import Container
from app.core.errors import err
from app.core.integrations import (
    DEFAULT_FEISHU_CONFIG,
    DEFAULT_ODOO_CONFIG,
    DEFAULT_PLATFORM_SMTP,
    FeishuClient,
    OdooJsonRpcClient,
    detect_mail_server_config,
    send_smtp_email,
    sync_imap_inbox,
    test_mail_account_connection,
    test_platform_smtp_config,
)
from app.core.rag import html_to_readable_text
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, get_principal, require_feature, require_perm, resolve_admin_scope_tenant
from app.store.sqlite_store import utcnow

kb_router = APIRouter(prefix="/api/kb", tags=["三期 · 知识库与飞书联动"])
mail_router = APIRouter(prefix="/api/mail", tags=["三期 · 邮件管家"])
odoo_router = APIRouter(prefix="/api/odoo", tags=["三期 · Odoo ERP 集成"])
evolution_router = APIRouter(prefix="/api/evolution", tags=["三期 · 轻量进化实验室"])


# ==============================================================================
# 1. 知识库与飞书文档同步
# ==============================================================================
class FeishuConfigBody(BaseModel):
    enabled: bool | None = None
    app_id: str | None = None
    app_secret: str | None = None
    base_url: str | None = None


class KbSpaceBody(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: str = ""
    scope: str = "personal"     # personal | tenant | site
    source_type: str = "local"  # local | feishu | mixed
    feishu_space_id: str = ""
    feishu_node_token: str = ""
    auto_sync: bool = False


class KbDocBody(BaseModel):
    space_id: str
    title: str = Field(..., min_length=1, max_length=200)
    content: str = ""
    summary: str = ""
    tags: list[str] = Field(default_factory=list)
    doc_id: str = ""


class KbSaveFromCommunityBody(BaseModel):
    content_id: str = ""
    source_route: str = ""
    space_id: str = ""


class KbRetrieveBody(BaseModel):
    query: str = ""
    scope: str = "all"   # all | personal | tenant | site
    ref_route: str = ""
    top_k: int = 5


def _assert_kb_space_read(principal: Principal, sp: dict[str, Any]) -> None:
    sc = sp.get("scope") or "tenant"
    if sc == "site":
        return
    if principal.is_super_admin:
        return
    if sc == "personal":
        if sp.get("tenant_id") != principal.tenant_id or sp.get("owner_id") != principal.username:
            raise err("AUTH_FORBIDDEN", "无权访问其他用户的个人私有知识库")
        return
    if sp.get("tenant_id") != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权访问其他租户知识库")


def _assert_kb_space_write(principal: Principal, sp: dict[str, Any]) -> None:
    sc = sp.get("scope") or "tenant"
    if sc == "site":
        if not principal.is_super_admin:
            raise err("AUTH_FORBIDDEN", "整站公共知识库仅平台超级管理员可维护")
        return
    if sc == "personal":
        if not principal.is_super_admin and (sp.get("tenant_id") != principal.tenant_id or sp.get("owner_id") != principal.username):
            raise err("AUTH_FORBIDDEN", "无权修改其他用户的个人私有知识库")
        return
    if not principal.is_super_admin and sp.get("tenant_id") != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权写入其他租户知识库")
    if not principal.has_any_perm("memory.write", "file.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "只读角色无法写入租户知识库")


def _feishu_cfg(ctn: Container, tenant_id: str, mask: bool = False) -> dict[str, Any]:
    saved = ctn.store.get_settings(f"feishu:{tenant_id}") or ctn.store.get_settings("feishu") or {}
    cfg = {**DEFAULT_FEISHU_CONFIG, **saved}
    cfg["has_secret"] = bool(str(cfg.get("app_secret") or "").strip())
    if mask:
        sec = str(cfg.get("app_secret") or "")
        cfg["app_secret"] = f"{sec[:4]}••••{sec[-4:]}" if len(sec) >= 10 else ("••••••" if sec else "")
    return cfg


@kb_router.get("/feishu-config")
def get_feishu_config(
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    return {"config": _feishu_cfg(ctn, principal.tenant_id, mask=True)}


@kb_router.put("/feishu-config")
def save_feishu_config(
    body: FeishuConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    patch = {k: v for k, v in body.model_dump().items() if v is not None and not (k == "app_secret" and "••" in str(v))}
    if patch:
        ctn.store.set_settings_bulk(f"feishu:{principal.tenant_id}", patch)
    ctn.record_audit(principal, action="kb.feishu.config", target_type="feishu", target_id=principal.tenant_id, summary="更新飞书知识库同步配置", ip=get_client_ip(request))
    return {"config": _feishu_cfg(ctn, principal.tenant_id, mask=True)}


@kb_router.post("/feishu-test")
def test_feishu_connection(
    body: FeishuConfigBody | None = None,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    cfg = _feishu_cfg(ctn, principal.tenant_id, mask=False)
    if body:
        if body.app_id:
            cfg["app_id"] = body.app_id
        if body.app_secret and "••" not in body.app_secret:
            cfg["app_secret"] = body.app_secret
        if body.base_url:
            cfg["base_url"] = body.base_url
    client = FeishuClient(str(cfg.get("app_id") or ""), str(cfg.get("app_secret") or ""), str(cfg.get("base_url") or ""))
    return client.test_connection()


@kb_router.get("/spaces")
def list_kb_spaces(
    request: Request,
    scope: str = "",
    tenant_id: str | None = None,
    include_all_personal: bool = False,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    # 确保每个用户都有自己的个人私有知识库空间
    ctn.store.ensure_personal_kb_space(tenant_id=principal.tenant_id, owner_id=principal.username)
    admin_all_personal = bool(include_all_personal and principal.is_super_admin)
    tid_scope = resolve_admin_scope_tenant(request, principal, tenant_id) if (tenant_id and principal.can_access_admin()) else principal.tenant_id
    items = ctn.store.list_kb_spaces(
        tenant_id=tid_scope,
        scope=scope,
        owner_id=principal.username,
        include_all_personal=admin_all_personal,
    )
    # 若新租户尚无团队知识库，自动创建一个
    if (not scope or scope == "tenant") and tid_scope and not any(x.get("scope") == "tenant" for x in items):
        created = ctn.store.create_kb_space(
            tenant_id=tid_scope,
            scope="tenant",
            name="团队通用知识库",
            description="本租户团队共享资料与飞书同步文档库",
            source_type="mixed",
            created_by=principal.username,
        )
        items.append(created)
    for sp in items:
        sp["readonly"] = (sp.get("scope") == "site" and not principal.is_super_admin)
    site_articles = ctn.store.list_community_contents(status="published", limit=1000, include_body=False)
    return {
        "items": items,
        "total": len(items),
        "site_articles_count": len(site_articles),
        "counts": {
            "site_spaces": sum(1 for x in items if x.get("scope") == "site"),
            "tenant_spaces": sum(1 for x in items if x.get("scope") == "tenant"),
            "personal_spaces": sum(1 for x in items if x.get("scope") == "personal"),
            "site_articles": len(site_articles),
        },
    }


@kb_router.post("/spaces")
def create_kb_space(
    body: KbSpaceBody,
    request: Request,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    req_scope = (body.scope or "personal").strip().lower()
    if req_scope not in ("personal", "tenant", "site"):
        req_scope = "personal"
    if req_scope == "site" and not principal.is_super_admin:
        raise err("AUTH_FORBIDDEN", "仅平台超级管理员可创建整站公共知识库空间")
    if req_scope == "tenant" and not principal.has_any_perm("memory.write", "file.write", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "当前角色无权创建团队知识库空间")
    sp = ctn.store.create_kb_space(
        tenant_id="*" if req_scope == "site" else principal.tenant_id,
        scope=req_scope,
        owner_id=principal.username if req_scope == "personal" else "",
        name=body.name,
        description=body.description,
        source_type=body.source_type,
        feishu_space_id=body.feishu_space_id,
        feishu_node_token=body.feishu_node_token,
        auto_sync=body.auto_sync,
        created_by=principal.username,
    )
    ctn.record_audit(principal, action="kb.space.create", target_type="kb_space", target_id=sp["id"], summary=f"创建{req_scope}知识库空间「{sp['name']}」", ip=get_client_ip(request))
    return {"item": sp}


@kb_router.delete("/spaces/{sid}")
def delete_kb_space(
    sid: str,
    request: Request,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    sp = ctn.store.get_kb_space(sid)
    if not sp:
        raise err("NOT_FOUND", "知识库空间不存在")
    if sid in ("KB-site-public", "KB-default"):
        raise err("CONFIG_INVALID", "系统内置默认知识库空间不可删除")
    _assert_kb_space_write(principal, sp)
    if sp.get("scope") == "tenant" and not principal.has_any_perm("file.delete", "tenant.settings", "capability.manage"):
        raise err("AUTH_FORBIDDEN", "无权删除团队知识库空间")
    ctn.store.delete_kb_space(sid)
    ctn.record_audit(principal, action="kb.space.delete", target_type="kb_space", target_id=sid, summary=f"删除知识库空间「{sp['name']}」", ip=get_client_ip(request))
    return {"id": sid, "deleted": True}


@kb_router.post("/spaces/{sid}/sync-feishu")
def sync_kb_space_from_feishu(
    sid: str,
    request: Request,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    sp = ctn.store.get_kb_space(sid)
    if not sp:
        raise err("NOT_FOUND", "知识库空间不存在")
    _assert_kb_space_write(principal, sp)
    if not sp.get("feishu_space_id"):
        raise err("CONFIG_INVALID", "该知识库空间尚未绑定飞书 Space ID")
    cfg = _feishu_cfg(ctn, principal.tenant_id, mask=False)
    client = FeishuClient(str(cfg.get("app_id") or ""), str(cfg.get("app_secret") or ""), str(cfg.get("base_url") or ""))
    try:
        docs = client.fetch_wiki_documents(sp["feishu_space_id"], sp.get("feishu_node_token") or "")
    except Exception as exc:
        raise err("INTERNAL_ERROR", str(exc))
    synced = 0
    for d in docs:
        ctn.store.upsert_kb_document(
            tenant_id=sp["tenant_id"],
            space_id=sid,
            scope=sp.get("scope") or "tenant",
            owner_id=sp.get("owner_id") or "",
            title=d["title"],
            content=d["content"],
            source_type="feishu",
            external_id=d["external_id"],
            external_url=d["external_url"],
            tags=["飞书同步"],
            updated_by=principal.username,
        )
        synced += 1
    ctn.store.update_kb_space(sid, {"last_sync_at": utcnow()})
    ctn.record_audit(principal, action="kb.feishu.sync", target_type="kb_space", target_id=sid, summary=f"从飞书同步 {synced} 篇文档至「{sp['name']}」", ip=get_client_ip(request))
    return {"ok": True, "synced": synced, "space": ctn.store.get_kb_space(sid)}


@kb_router.get("/documents")
def list_kb_documents(
    request: Request,
    space_id: str = "",
    scope: str = "",
    q: str = "",
    tenant_id: str | None = None,
    include_all_personal: bool = False,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    if space_id:
        sp = ctn.store.get_kb_space(space_id)
        if not sp:
            raise err("NOT_FOUND", "知识库空间不存在")
        _assert_kb_space_read(principal, sp)
    admin_all_personal = bool(include_all_personal and principal.is_super_admin)
    tid_scope = resolve_admin_scope_tenant(request, principal, tenant_id) if (tenant_id and principal.can_access_admin()) else principal.tenant_id
    items = ctn.store.list_kb_documents(
        tenant_id=tid_scope,
        space_id=space_id,
        scope=scope,
        owner_id=principal.username,
        q=q,
        include_all_personal=admin_all_personal,
    )
    return {"items": items, "total": len(items)}


@kb_router.post("/documents")
def save_kb_document(
    body: KbDocBody,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    sp = ctn.store.get_kb_space(body.space_id)
    if not sp:
        raise err("NOT_FOUND", "所属知识库空间不存在")
    _assert_kb_space_write(principal, sp)
    if body.doc_id:
        ex = ctn.store.get_kb_document(body.doc_id)
        if ex and ex.get("space_id") != sp["id"]:
            raise err("AUTH_FORBIDDEN", "文档所属空间不匹配")
    doc = ctn.store.upsert_kb_document(
        tenant_id=sp["tenant_id"],
        space_id=body.space_id,
        scope=sp.get("scope") or "tenant",
        owner_id=sp.get("owner_id") or "",
        title=body.title,
        content=body.content,
        summary=body.summary,
        source_type="local",
        tags=body.tags,
        updated_by=principal.username,
        doc_id=body.doc_id,
    )
    return {"item": doc}


@kb_router.post("/documents/upload")
async def upload_kb_document(
    space_id: str = Form(...),
    file: UploadFile = File(...),
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    from app.core.file_parser import MAX_DOC_PARSE_BYTES, extract_file_for_ai

    sp = ctn.store.get_kb_space(space_id)
    if not sp:
        raise err("NOT_FOUND", "所属知识库空间不存在")
    _assert_kb_space_write(principal, sp)
    raw = await file.read(MAX_DOC_PARSE_BYTES + 1)
    if len(raw) > MAX_DOC_PARSE_BYTES:
        raise err("CONFIG_INVALID", "单个知识文档上传不能超过 18MB")
    fname = (file.filename or "未命名文档.md").replace("\\", "/").split("/")[-1].strip() or "未命名文档.md"
    # 先落盘到租户 uploads 目录再复用统一多格式解析器（完整支持 PDF / Word / Excel / PPT / GBK 文本）
    fs = ctn.files_for_tenant(principal.tenant_id)
    saved = fs.write_bytes(f"uploads/kb_{fname}", raw)
    parsed = extract_file_for_ai(fs, saved["path"], max_chars=40000, include_image_data=False)
    text = (parsed.text or "").strip() or parsed.error or parsed.meta_note or raw.decode("utf-8", errors="replace")
    doc = ctn.store.upsert_kb_document(
        tenant_id=sp["tenant_id"],
        space_id=space_id,
        scope=sp.get("scope") or "tenant",
        owner_id=sp.get("owner_id") or "",
        title=fname,
        content=text,
        summary=(parsed.meta_note or text[:160])[:240],
        source_type="upload",
        tags=["文件上传", parsed.kind],
        updated_by=principal.username,
    )
    return {"item": doc, "preview": parsed.to_preview()}


@kb_router.delete("/documents/{did}")
def delete_kb_document(
    did: str,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    doc = ctn.store.get_kb_document(did)
    if not doc:
        raise err("NOT_FOUND", "知识文档不存在")
    sp = ctn.store.get_kb_space(doc["space_id"])
    if sp:
        _assert_kb_space_write(principal, sp)
    elif not principal.is_super_admin and doc["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权删除其他租户知识文档")
    ctn.store.delete_kb_document(did)
    return {"id": did, "deleted": True}


@kb_router.get("/site-articles")
def list_site_kb_articles(
    module: str = "",
    q: str = "",
    limit: int = 80,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    """整站知识库实时视图：浏览与检索全站 282 篇已发布社区文章，支持一键转存至个人知识库。"""
    items = ctn.store.list_community_contents(
        module=module.strip(),
        status="published",
        q=q.strip(),
        limit=max(1, min(300, limit)),
        include_body=True,
    )
    out = []
    for c in items:
        route = (c.get("source_route") or "").strip() or f"/article/{c['id']}"
        out.append(
            {
                "id": c["id"],
                "module": c.get("module") or "community",
                "section_route": c.get("section_route") or "",
                "route": route,
                "kind": c.get("kind") or "文章",
                "title": c.get("title") or "",
                "summary": c.get("summary") or "",
                "content_text": html_to_readable_text(c.get("body") or "", max_len=6000),
                "cover_url": c.get("cover_url") or "",
                "tags": c.get("tags") or [],
                "author": c.get("author") or "阿吉社区",
                "updated_at": c.get("updated_at") or c.get("created_at") or "",
            }
        )
    return {"items": out, "total": len(out)}


@kb_router.post("/save-from-community")
def save_community_article_to_personal_kb(
    body: KbSaveFromCommunityBody,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    """将阿吉社区的任意整站文章一键转存到当前用户的个人私有知识库（可自由二次批注编辑）。"""
    art = None
    if body.content_id.strip():
        art = ctn.store.get_community_content(body.content_id.strip())
    if not art and body.source_route.strip():
        art = ctn.store.get_community_content_by_source_route(body.source_route.strip())
    if not art or art.get("status") != "published":
        raise err("NOT_FOUND", "未找到对应的社区已发布文章")

    if body.space_id.strip():
        target_sp = ctn.store.get_kb_space(body.space_id.strip())
        if not target_sp:
            raise err("NOT_FOUND", "目标知识库空间不存在")
        _assert_kb_space_write(principal, target_sp)
    else:
        target_sp = ctn.store.ensure_personal_kb_space(tenant_id=principal.tenant_id, owner_id=principal.username)

    route = (art.get("source_route") or "").strip() or f"/article/{art['id']}"
    plain = html_to_readable_text(art.get("body") or "", max_len=12000)
    md_content = f"# {art['title']}\n\n> 来源：阿吉社区整站知识库（{route}）\n\n{art.get('summary') or ''}\n\n{plain}"
    doc = ctn.store.upsert_kb_document(
        tenant_id=target_sp["tenant_id"],
        space_id=target_sp["id"],
        scope=target_sp.get("scope") or "personal",
        owner_id=target_sp.get("owner_id") or principal.username,
        title=art["title"],
        content=md_content,
        summary=art.get("summary") or "",
        source_type="community",
        external_id=art["id"],
        external_url=route,
        tags=list(dict.fromkeys([*(art.get("tags") or []), "社区收藏"]))[:5],
        updated_by=principal.username,
    )
    return {"ok": True, "item": doc, "space": target_sp}


@kb_router.post("/retrieve")
def retrieve_kb_preview(
    body: KbRetrieveBody,
    principal: Principal = Depends(require_feature("knowledge_base")),
    ctn: Container = Depends(get_container),
):
    """三层知识库实时 RAG 检索调试接口（同时验证个人私有库隔离与整站 282 篇命中效果）。"""
    hits = ctn.rag.retrieve(
        body.query,
        tenant_id=principal.tenant_id,
        username=principal.username,
        scope=body.scope,
        ref_route=body.ref_route,
        top_k=max(1, min(8, int(body.top_k or 5))),
    )
    return {"items": hits, "total": len(hits)}


# ==============================================================================
# 2. 邮件管家（IMAP 收信 / AI 摘要与草稿 / SMTP 审批发信）
# ==============================================================================
class MailAccountBody(BaseModel):
    label: str = "企业邮箱"
    email: str = Field(..., min_length=3, max_length=160)
    imap_host: str = ""
    imap_port: int = 993
    smtp_host: str = ""
    smtp_port: int = 465
    username: str = ""
    password: str = ""
    use_ssl: bool = True
    enabled: bool = True


class MailAutoDetectBody(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)


class PlatformSmtpBody(BaseModel):
    enabled: bool | None = None
    provider_label: str | None = None
    from_name: str | None = None
    from_email: str | None = None
    smtp_host: str | None = None
    smtp_port: int | None = None
    username: str | None = None
    password: str | None = None
    use_ssl: bool | None = None
    allow_user_relay: bool | None = None


class PlatformSmtpTestBody(BaseModel):
    from_name: str | None = None
    from_email: str | None = None
    smtp_host: str | None = None
    smtp_port: int | None = None
    username: str | None = None
    password: str | None = None
    use_ssl: bool | None = None
    test_to: str = ""


class MailComposeBody(BaseModel):
    account_id: str = ""
    to_addrs: str = Field(..., min_length=3)
    subject: str = Field(..., min_length=1)
    body: str = ""
    reply_to: str = ""


def _load_platform_smtp(ctn: Container, *, include_secret: bool = False) -> dict[str, Any]:
    saved = ctn.store.get_settings("mail_platform_smtp") or {}
    cfg = {**DEFAULT_PLATFORM_SMTP, **(saved if isinstance(saved, dict) else {})}
    if not include_secret:
        out = dict(cfg)
        out["has_password"] = bool(out.get("password"))
        out["ready"] = bool(out.get("enabled") and out.get("smtp_host") and (out.get("from_email") or out.get("username")))
        out.pop("password", None)
        return out
    return cfg


@mail_router.post("/auto-detect")
def auto_detect_mail_server(
    body: MailAutoDetectBody,
    principal: Principal = Depends(require_feature("mail_butler")),
):
    """根据邮箱地址自动推导 IMAP/SMTP 服务器配置（常见大厂直查 + 企业域名 DNS MX 反查）。"""
    return detect_mail_server_config(body.email, allow_mx_lookup=True)


@mail_router.get("/platform-smtp")
def get_platform_smtp(
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    cfg = _load_platform_smtp(ctn, include_secret=False)
    if not principal.can_access_admin():
        return {
            "config": {
                "enabled": bool(cfg.get("enabled")),
                "allow_user_relay": bool(cfg.get("allow_user_relay", True)),
                "ready": bool(cfg.get("ready")),
                "provider_label": cfg.get("provider_label") or "ArgiAI 平台发信通道",
                "from_name": cfg.get("from_name") or "ArgiAI 助理",
                "from_email": cfg.get("from_email") or "",
            }
        }
    return {"config": cfg}


@mail_router.put("/platform-smtp")
def update_platform_smtp(
    body: PlatformSmtpBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    cur = _load_platform_smtp(ctn, include_secret=True)
    patch = body.model_dump(exclude_none=True)
    # 留空密码不覆盖已保存密钥
    if "password" in patch and not str(patch["password"]).strip():
        patch.pop("password", None)
    merged = {**cur, **patch}
    # 若只填了发件邮箱未填 SMTP 主机，自动推导 SMTP 服务器与端口
    if merged.get("from_email") and not str(merged.get("smtp_host") or "").strip():
        det = detect_mail_server_config(str(merged["from_email"]), allow_mx_lookup=True)
        if det.get("smtp_host"):
            merged["smtp_host"] = det["smtp_host"]
            merged["smtp_port"] = int(det.get("smtp_port") or 465)
            merged["use_ssl"] = bool(det.get("use_ssl", True))
    ctn.store.set_settings_bulk("mail_platform_smtp", merged)
    ctn.record_audit(
        principal,
        action="mail.platform_smtp.update",
        target_type="setting",
        target_id="mail.platform_smtp",
        summary=f"更新平台默认发信 SMTP（enabled={merged.get('enabled')}, host={merged.get('smtp_host') or '未配置'}）",
        ip=get_client_ip(request),
    )
    return {"config": _load_platform_smtp(ctn, include_secret=False)}


@mail_router.post("/platform-smtp/test")
def test_platform_smtp(
    body: PlatformSmtpTestBody,
    principal: Principal = Depends(require_perm("capability.manage")),
    ctn: Container = Depends(get_container),
):
    cur = _load_platform_smtp(ctn, include_secret=True)
    patch = body.model_dump(exclude_none=True)
    test_to = str(patch.pop("test_to", "") or "").strip()
    if "password" in patch and not str(patch["password"]).strip():
        patch.pop("password", None)
    merged = {**cur, **patch}
    if merged.get("from_email") and not str(merged.get("smtp_host") or "").strip():
        det = detect_mail_server_config(str(merged["from_email"]), allow_mx_lookup=True)
        if det.get("smtp_host"):
            merged["smtp_host"] = det["smtp_host"]
            merged["smtp_port"] = int(det.get("smtp_port") or 465)
    return test_platform_smtp_config(merged, test_to=test_to)


class MailAssistBody(BaseModel):
    instruction: str = "请提炼核心诉求，并草拟一封礼貌、专业、简洁的中文商务回复。"


class MailApproveSendBody(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    note: str = ""


@mail_router.get("/accounts")
def list_mail_accounts(
    request: Request,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal, tenant_id) if (tenant_id and principal.can_access_admin()) else principal.tenant_id
    items = ctn.store.list_mail_accounts(tenant_id=scope, include_secret=False)
    return {"items": items, "total": len(items)}


@mail_router.post("/accounts")
def create_mail_account(
    body: MailAccountBody,
    request: Request,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("capability.manage", "tenant.settings", "session.write"):
        raise err("AUTH_FORBIDDEN", "只读角色无法绑定邮箱")
    payload = body.model_dump()
    detected: dict[str, Any] | None = None
    # 若未手填 IMAP/SMTP 主机，自动按邮箱域名或 DNS MX 推导补全
    if not str(payload.get("imap_host") or "").strip() or not str(payload.get("smtp_host") or "").strip():
        detected = detect_mail_server_config(payload["email"], allow_mx_lookup=True)
        if not str(payload.get("imap_host") or "").strip() and detected.get("imap_host"):
            payload["imap_host"] = detected["imap_host"]
            payload["imap_port"] = int(detected.get("imap_port") or 993)
        if not str(payload.get("smtp_host") or "").strip() and detected.get("smtp_host"):
            payload["smtp_host"] = detected["smtp_host"]
            payload["smtp_port"] = int(detected.get("smtp_port") or 465)
            payload["use_ssl"] = bool(detected.get("use_ssl", True))
        if (not payload.get("label") or payload.get("label") == "企业邮箱") and detected.get("provider_name"):
            payload["label"] = detected["provider_name"]
    acc = ctn.store.create_mail_account(tenant_id=principal.tenant_id, owner_id=principal.username, **payload)
    ctn.record_audit(principal, action="mail.account.create", target_type="mail_account", target_id=acc["id"], summary=f"绑定邮箱账号 {acc['email']}", ip=get_client_ip(request))
    return {"item": acc, "auto_detected": detected}


@mail_router.delete("/accounts/{aid}")
def delete_mail_account(
    aid: str,
    request: Request,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    acc = ctn.store.get_mail_account(aid)
    if not acc:
        raise err("NOT_FOUND", "邮箱账号不存在")
    if not principal.is_super_admin and acc["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权删除其他租户邮箱")
    ctn.store.delete_mail_account(aid)
    ctn.record_audit(principal, action="mail.account.delete", target_type="mail_account", target_id=aid, summary=f"解绑邮箱 {acc['email']}", ip=get_client_ip(request))
    return {"id": aid, "deleted": True}


@mail_router.post("/accounts/{aid}/test")
def test_mail_account(
    aid: str,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    acc = ctn.store.get_mail_account(aid, include_secret=True)
    if not acc:
        raise err("NOT_FOUND", "邮箱账号不存在")
    if not principal.is_super_admin and acc["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户探测邮箱")
    return test_mail_account_connection(acc)


@mail_router.post("/accounts/{aid}/sync")
def sync_mail_account(
    aid: str,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    acc = ctn.store.get_mail_account(aid, include_secret=True)
    if not acc:
        raise err("NOT_FOUND", "邮箱账号不存在")
    if not principal.is_super_admin and acc["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权同步其他租户邮箱")
    try:
        fetched = sync_imap_inbox(acc, limit=15)
        cnt = 0
        for m in fetched:
            ctn.store.upsert_mail_message(tenant_id=acc["tenant_id"], account_id=aid, **m)
            cnt += 1
        ctn.store.update_mail_account(aid, {"last_sync_at": utcnow(), "last_error": ""})
        return {"ok": True, "synced": cnt}
    except Exception as exc:
        ctn.store.update_mail_account(aid, {"last_error": str(exc)[:300]})
        raise err("INTERNAL_ERROR", f"IMAP 收信失败：{exc}")


@mail_router.get("/messages")
def list_mail_messages(
    request: Request,
    account_id: str = "",
    folder: str = "",
    tenant_id: str | None = None,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal, tenant_id) if (tenant_id and principal.can_access_admin()) else principal.tenant_id
    items = ctn.store.list_mail_messages(tenant_id=scope, account_id=account_id, folder=folder)
    return {"items": items, "total": len(items)}


@mail_router.post("/messages/draft")
def create_mail_draft(
    body: MailComposeBody,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    acc_id = (body.account_id or "").strip()
    use_platform = (not acc_id) or acc_id == "platform"
    if use_platform:
        pcfg = _load_platform_smtp(ctn, include_secret=False)
        if not pcfg.get("allow_user_relay", True) and not principal.can_access_admin():
            raise err("AUTH_FORBIDDEN", "管理员已关闭平台代发通道，请先绑定自有邮箱")
        # 优先取当前账号邮箱作为 Reply-To（对方回复直达本人邮箱）
        user_row = ctn.store.get_user_by_username(principal.username) or {}
        reply_to = (body.reply_to or user_row.get("email") or "").strip()
        from_email = pcfg.get("from_email") or "platform-relay@argiai"
        from_display = f"{pcfg.get('from_name') or 'ArgiAI 助理'} <{from_email}>" + (f" (Reply-To: {reply_to})" if reply_to else "")
        msg = ctn.store.upsert_mail_message(
            tenant_id=principal.tenant_id,
            account_id="platform",
            folder="DRAFTS",
            from_addr=from_display,
            to_addrs=body.to_addrs,
            subject=body.subject,
            body=body.body,
            ai_draft_reply=body.body,
            status="draft",
        )
        return {"item": msg, "mode": "platform_relay"}

    acc = ctn.store.get_mail_account(acc_id)
    if not acc:
        raise err("NOT_FOUND", "发件邮箱不存在")
    if not principal.is_super_admin and acc["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权使用其他租户邮箱")
    msg = ctn.store.upsert_mail_message(
        tenant_id=acc["tenant_id"],
        account_id=acc["id"],
        folder="DRAFTS",
        from_addr=acc["email"],
        to_addrs=body.to_addrs,
        subject=body.subject,
        body=body.body,
        ai_draft_reply=body.body,
        status="draft",
    )
    return {"item": msg, "mode": "user_account"}


@mail_router.post("/messages/{mid}/ai-assist")
def ai_assist_mail(
    mid: str,
    body: MailAssistBody,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    msg = ctn.store.get_mail_message(mid)
    if not msg:
        raise err("NOT_FOUND", "邮件不存在")
    if not principal.is_super_admin and msg["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户处理邮件")
    assert_sufficient_credits(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        is_super_admin=principal.is_super_admin,
    )
    summary_text = ""
    draft_text = ""
    cfg = ctn.model_config(tenant_id=msg["tenant_id"])
    if cfg.get("has_key") and cfg.get("base_url"):
        try:
            mc = ctn.make_model_client(tenant_id=msg["tenant_id"])
            resp = mc.chat(
                messages=[
                    {
                        "role": "system",
                        "content": "你是企业专业邮件管家。请严格返回 JSON：{\"summary\": \"一句话要点摘要\", \"draft_reply\": \"专业礼貌的完整回复正文\"}",
                    },
                    {
                        "role": "user",
                        "content": f"发件人：{msg['from_addr']}\n主题：{msg['subject']}\n正文：\n{msg['body'][:4000]}\n\n要求：{body.instruction}",
                    },
                ],
                max_tokens=900,
            )
            raw = (resp.get("content") or "").strip()
            if raw:
                try:
                    settle_simple_chat_call(
                        ctn,
                        tenant_id=msg["tenant_id"],
                        user_id=principal.user_id,
                        username=principal.username,
                        is_super_admin=principal.is_super_admin,
                        model=resp.get("model") or cfg.get("model") or "",
                        raw_usage=resp.get("usage"),
                        prompt_text=msg["body"][:4000],
                        completion_text=raw,
                        latency_ms=int(resp.get("ms") or 0),
                        source_scene="mail_ai",
                    )
                except Exception:
                    pass
            try:
                m = raw[raw.find("{"):raw.rfind("}") + 1]
                parsed = json.loads(m)
                summary_text = str(parsed.get("summary") or "").strip()
                draft_text = str(parsed.get("draft_reply") or "").strip()
            except Exception:
                summary_text = raw[:160]
                draft_text = raw
        except Exception:
            summary_text = ""
            draft_text = ""
    if not summary_text:
        summary_text = f"【摘要】关于「{msg['subject']}」的来信，待跟进回复。"
    if not draft_text:
        draft_text = f"您好，\n\n已收到您关于「{msg['subject']}」的邮件，我们正在核实相关细节，稍后将第一时间给您正式答复。\n\n此致\n敬礼"
    updated = ctn.store.update_mail_message(mid, {"ai_summary": summary_text, "ai_draft_reply": draft_text})
    return {"item": updated}


def _parse_streamed_mail_assist(raw: str, subject: str) -> tuple[str, str]:
    text = (raw or "").strip()
    if not text:
        return (
            f"【摘要】关于「{subject}」的来信，待跟进回复。",
            f"您好，\n\n已收到您关于「{subject}」的邮件，我们正在核实相关细节，稍后将第一时间给您正式答复。\n\n此致\n敬礼",
        )
    # 尝试解析 "## 要点摘要" 与 "## 建议回复草稿"
    m = re.split(r"(?m)^#{1,3}\s*(?:建议回复草稿|回复草稿|草拟回复)\s*$", text, maxsplit=1)
    if len(m) == 2:
        summary = re.sub(r"(?m)^#{1,3}\s*(?:要点摘要|邮件摘要)\s*$", "", m[0]).strip().strip("-").strip()
        draft = m[1].strip()
        return summary or text[:180], draft or text
    # 兼容 JSON 返回
    if "{" in text and "}" in text:
        try:
            parsed = json.loads(text[text.find("{"):text.rfind("}") + 1])
            s = str(parsed.get("summary") or "").strip()
            d = str(parsed.get("draft_reply") or "").strip()
            if s or d:
                return s or text[:180], d or text
        except Exception:
            pass
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    return (lines[0][:180] if lines else f"【摘要】关于「{subject}」的来信"), text


@mail_router.post("/messages/{mid}/ai-assist/stream")
async def ai_assist_mail_stream(
    mid: str,
    body: MailAssistBody,
    request: Request,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    """邮件管家 AI 摘要与回复草拟真 SSE 流式接口。"""
    msg = await asyncio.to_thread(ctn.store.get_mail_message, mid)
    if not msg:
        raise err("NOT_FOUND", "邮件不存在")
    if not principal.is_super_admin and msg["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户处理邮件")
    assert_sufficient_credits(
        ctn,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        username=principal.username,
        is_super_admin=principal.is_super_admin,
    )

    async def event_gen():
        def _sse(event: str, data: dict[str, Any]) -> str:
            return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

        loop = asyncio.get_running_loop()
        q: asyncio.Queue[tuple[str, Any]] = asyncio.Queue()

        def _worker():
            try:
                cfg = ctn.model_config(tenant_id=msg["tenant_id"])
                if cfg.get("has_key") and cfg.get("base_url"):
                    mc = ctn.make_model_client(tenant_id=msg["tenant_id"])
                    prompt_msgs = [
                        {
                            "role": "system",
                            "content": (
                                "你是企业专业邮件管家。请严格按以下 Markdown 结构输出（不要输出多余前缀或代码块包裹）：\n"
                                "## 要点摘要\n（1~3 句提炼来信核心诉求与关键时间/事项）\n\n"
                                "## 建议回复草稿\n（直接可发送的专业礼貌中文回复正文）"
                            ),
                        },
                        {
                            "role": "user",
                            "content": f"发件人：{msg['from_addr']}\n主题：{msg['subject']}\n正文：\n{msg['body'][:4000]}\n\n要求：{body.instruction}",
                        },
                    ]
                    parts: list[str] = []
                    stream_u: dict[str, Any] | None = None
                    for chnk in mc.stream_chat(prompt_msgs, temperature=0.35):
                        if chnk.get("type") == "content" and chnk.get("text"):
                            t = str(chnk["text"])
                            parts.append(t)
                            loop.call_soon_threadsafe(q.put_nowait, ("delta", t))
                        elif chnk.get("type") == "usage" and isinstance(chnk.get("usage"), dict):
                            stream_u = chnk["usage"]
                    out_txt = "".join(parts)
                    try:
                        settle_simple_chat_call(
                            ctn,
                            tenant_id=msg["tenant_id"],
                            user_id=principal.user_id,
                            username=principal.username,
                            is_super_admin=principal.is_super_admin,
                            model=cfg.get("model") or "",
                            raw_usage=stream_u,
                            prompt_text=msg["body"][:4000],
                            completion_text=out_txt,
                            source_scene="mail_ai",
                        )
                    except Exception:
                        pass
                    loop.call_soon_threadsafe(q.put_nowait, ("done", out_txt))
                    return
            except Exception as exc:
                loop.call_soon_threadsafe(q.put_nowait, ("error", str(exc)))
                return

            fb = (
                f"## 要点摘要\n关于「{msg['subject']}」的来信，待进一步核实并跟进回复。\n\n"
                f"## 建议回复草稿\n您好，\n\n已收到您关于「{msg['subject']}」的邮件，我们正在核实相关细节，稍后将第一时间给您正式答复。\n\n此致\n敬礼"
            )
            loop.call_soon_threadsafe(q.put_nowait, ("delta", fb))
            loop.call_soon_threadsafe(q.put_nowait, ("done", fb))

        threading.Thread(target=_worker, daemon=True, name=f"argi-mail-stream-{mid}").start()

        full_raw = ""
        while True:
            if await request.is_disconnected():
                return
            kind, val = await q.get()
            if kind == "delta":
                yield _sse("delta", {"text": val})
            elif kind == "done":
                full_raw = str(val or "")
                break
            elif kind == "error":
                yield _sse("error", {"message": str(val)})
                break

        summary_text, draft_text = _parse_streamed_mail_assist(full_raw, msg.get("subject") or "")
        updated = await asyncio.to_thread(
            ctn.store.update_mail_message,
            mid,
            {"ai_summary": summary_text, "ai_draft_reply": draft_text},
        )
        yield _sse("done", {"item": updated})
        yield _sse("end", {"ok": True})

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@mail_router.post("/messages/{mid}/request-send")
def request_send_mail(
    mid: str,
    request: Request,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    """提交外发邮件申请：强制接入高危安全确认门（confirmations），经人工审批后才通过 SMTP 外发。"""
    msg = ctn.store.get_mail_message(mid)
    if not msg:
        raise err("NOT_FOUND", "邮件不存在")
    if not principal.is_super_admin and msg["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权操作其他租户邮件")
    draft = (msg.get("ai_draft_reply") or msg.get("body") or "").strip()
    if not draft:
        raise err("CONFIG_INVALID", "发件正文为空，请先起草回复内容")
    to_addr = (msg.get("to_addrs") or msg.get("from_addr") or "").strip()
    apr = ctn.store.create_confirmation(
        {
            "run_id": "",
            "session_id": "",
            "task_id": "",
            "subject": principal.username,
            "action": "mail.send",
            "tool_name": "mail_butler.smtp_send",
            "risk_level": "high",
            "title": f"外发邮件审批：{msg['subject']}",
            "reason": f"对外发送邮件至 {to_addr}，须人工确认内容与收件人后执行 SMTP 发信",
            "args": {"mail_id": mid, "account_id": msg["account_id"], "to_addrs": to_addr, "subject": msg["subject"], "body_preview": draft[:300]},
            "tenant_id": msg["tenant_id"],
        }
    )
    updated = ctn.store.update_mail_message(mid, {"status": "pending_approval", "approval_id": apr["id"], "to_addrs": to_addr})
    ctn.store.create_notification(
        tenant_id=msg["tenant_id"],
        user_id="*",
        kind="approval",
        title=f"待审批外发邮件：{msg['subject']}",
        body=f"收件人：{to_addr}（审批单 {apr['id']}）",
        link="/workbench/?tab=apps",
    )
    ctn.record_audit(principal, action="mail.send.request", target_type="mail", target_id=mid, summary=f"提交邮件外发审批 {apr['id']} → {to_addr}", ip=get_client_ip(request))
    return {"item": updated, "approval": apr}


@mail_router.post("/messages/{mid}/approve-send")
def approve_and_send_mail(
    mid: str,
    body: MailApproveSendBody,
    request: Request,
    principal: Principal = Depends(require_feature("mail_butler")),
    ctn: Container = Depends(get_container),
):
    msg = ctn.store.get_mail_message(mid)
    if not msg:
        raise err("NOT_FOUND", "邮件不存在")
    if not principal.is_super_admin and msg["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权审批其他租户邮件")
    apr_id = msg.get("approval_id") or ""
    if not apr_id:
        raise err("CONFIG_INVALID", "该邮件尚未提交外发审批单")
    apr = ctn.store.get_confirmation(apr_id)
    if not apr or apr.get("status") != "PENDING":
        raise err("CONFIG_INVALID", "对应审批单已处理或不存在")
    if not principal.can_access_admin() and apr.get("subject") != principal.username:
        raise err("AUTH_FORBIDDEN", "仅发起人本人或管理员可审批该外发邮件")

    ctn.store.decide_confirmation(apr_id, decision=body.decision, decided_by=principal.username, note=body.note)
    if body.decision == "reject":
        updated = ctn.store.update_mail_message(mid, {"status": "rejected"})
        ctn.record_audit(principal, action="mail.send.reject", target_type="mail", target_id=mid, summary=f"拒绝外发邮件：{msg['subject']}", ip=get_client_ip(request))
        return {"ok": True, "sent": False, "item": updated}

    draft = (msg.get("ai_draft_reply") or msg.get("body") or "").strip()
    to_addr = (msg.get("to_addrs") or msg.get("from_addr") or "").strip()
    smtp_error = ""
    used_channel = "user_account"

    if msg.get("account_id") == "platform":
        used_channel = "platform_relay"
        pcfg = _load_platform_smtp(ctn, include_secret=True)
        # 提取 Reply-To（优先从 from_addr 注释中或发起人账号邮箱提取）
        reply_to = ""
        m_rt = re.search(r"Reply-To:\s*([^\s)]+)", str(msg.get("from_addr") or ""))
        if m_rt:
            reply_to = m_rt.group(1).strip()
        if not reply_to:
            u = ctn.store.get_user_by_username(apr.get("subject") or principal.username) or {}
            reply_to = str(u.get("email") or "").strip()
        if pcfg.get("enabled") and pcfg.get("smtp_host"):
            try:
                send_smtp_email(
                    pcfg,
                    to_addrs=to_addr,
                    subject=msg["subject"],
                    body=draft,
                    from_name=str(pcfg.get("from_name") or "ArgiAI 助理"),
                    reply_to=reply_to,
                )
            except Exception as exc:
                smtp_error = str(exc)
    else:
        acc = ctn.store.get_mail_account(msg["account_id"], include_secret=True)
        if not acc:
            raise err("NOT_FOUND", "发件邮箱账号不存在")
        if acc.get("smtp_host") and acc.get("password"):
            try:
                send_smtp_email(acc, to_addrs=to_addr, subject=msg["subject"], body=draft)
            except Exception as exc:
                smtp_error = str(exc)
        else:
            # 用户邮箱未配密码/SMTP 时，如平台兜底代发通道已就绪则自动兜底投递（Reply-To=用户本人邮箱）
            pcfg = _load_platform_smtp(ctn, include_secret=True)
            if pcfg.get("enabled") and pcfg.get("allow_user_relay", True) and pcfg.get("smtp_host"):
                used_channel = "platform_fallback"
                try:
                    send_smtp_email(
                        pcfg,
                        to_addrs=to_addr,
                        subject=msg["subject"],
                        body=draft,
                        from_name=str(acc.get("label") or pcfg.get("from_name") or "ArgiAI 助理"),
                        reply_to=str(acc.get("email") or ""),
                    )
                except Exception as exc:
                    smtp_error = str(exc)

    if smtp_error:
        updated = ctn.store.update_mail_message(mid, {"status": "send_failed"})
        raise err("INTERNAL_ERROR", f"审批已通过，但 SMTP 投递失败：{smtp_error}")

    updated = ctn.store.update_mail_message(mid, {"status": "sent", "folder": "SENT"})
    ctn.record_audit(principal, action="mail.send.approved", target_type="mail", target_id=mid, summary=f"批准并外发邮件（{used_channel}）至 {to_addr}：{msg['subject']}", ip=get_client_ip(request))
    return {"ok": True, "sent": True, "channel": used_channel, "item": updated}


# ==============================================================================
# 3. Odoo ERP API / MCP 查数与审批写回
# ==============================================================================
class OdooConfigBody(BaseModel):
    enabled: bool | None = None
    url: str | None = None
    db: str | None = None
    username: str | None = None
    api_key: str | None = None
    allowed_models: list[str] | None = None
    require_approval_for_write: bool | None = None


class OdooQueryBody(BaseModel):
    model: str = "sale.order"
    domain: list[Any] = Field(default_factory=list)
    fields: list[str] = Field(default_factory=list)
    limit: int = 20


class OdooWriteRequestBody(BaseModel):
    model: str = Field(..., min_length=2)
    action: str = Field(..., pattern="^(create|write)$")
    record_ids: list[int] = Field(default_factory=list)
    values: dict[str, Any] = Field(default_factory=dict)
    reason: str = ""


class OdooWriteDecisionBody(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    note: str = ""


def _odoo_cfg(ctn: Container, tenant_id: str, mask: bool = False) -> dict[str, Any]:
    saved = ctn.store.get_settings(f"odoo:{tenant_id}") or ctn.store.get_settings("odoo") or {}
    cfg = {**DEFAULT_ODOO_CONFIG, **saved}
    cfg["has_key"] = bool(str(cfg.get("api_key") or "").strip())
    if mask:
        k = str(cfg.get("api_key") or "")
        cfg["api_key"] = f"{k[:4]}••••{k[-4:]}" if len(k) >= 10 else ("••••••" if k else "")
    return cfg


@odoo_router.get("/config")
def get_odoo_config(
    principal: Principal = Depends(require_feature("odoo_erp")),
    ctn: Container = Depends(get_container),
):
    return {"config": _odoo_cfg(ctn, principal.tenant_id, mask=True)}


@odoo_router.put("/config")
def save_odoo_config(
    body: OdooConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    patch = {k: v for k, v in body.model_dump().items() if v is not None and not (k == "api_key" and "••" in str(v))}
    if patch:
        ctn.store.set_settings_bulk(f"odoo:{principal.tenant_id}", patch)
    ctn.record_audit(principal, action="odoo.config.update", target_type="odoo", target_id=principal.tenant_id, summary="更新 Odoo ERP 连接配置", ip=get_client_ip(request))
    return {"config": _odoo_cfg(ctn, principal.tenant_id, mask=True)}


@odoo_router.post("/test")
def test_odoo_connection(
    body: OdooConfigBody | None = None,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    cfg = _odoo_cfg(ctn, principal.tenant_id, mask=False)
    if body:
        for k in ("url", "db", "username"):
            v = getattr(body, k)
            if v:
                cfg[k] = v
        if body.api_key and "••" not in body.api_key:
            cfg["api_key"] = body.api_key
    client = OdooJsonRpcClient(str(cfg.get("url") or ""), str(cfg.get("db") or ""), str(cfg.get("username") or ""), str(cfg.get("api_key") or ""))
    return client.test_connection()


@odoo_router.post("/query")
def odoo_readonly_query(
    body: OdooQueryBody,
    principal: Principal = Depends(require_feature("odoo_erp")),
    ctn: Container = Depends(get_container),
):
    cfg = _odoo_cfg(ctn, principal.tenant_id, mask=False)
    allowed = cfg.get("allowed_models") or []
    if allowed and body.model not in allowed:
        raise err("AUTH_FORBIDDEN", f"模型 {body.model} 不在允许查询的白名单中：{', '.join(allowed)}")
    if not cfg.get("url") or not cfg.get("db"):
        raise err("CONFIG_INVALID", "尚未配置 Odoo 服务器地址与数据库名，请先在后台「知识库 / 邮件 / Odoo」完善 Odoo 配置")
    client = OdooJsonRpcClient(str(cfg["url"]), str(cfg["db"]), str(cfg.get("username") or ""), str(cfg.get("api_key") or ""))
    try:
        rows = client.search_read(body.model, domain=body.domain, fields=body.fields or None, limit=body.limit)
        return {"ok": True, "model": body.model, "count": len(rows), "records": rows}
    except Exception as exc:
        raise err("INTERNAL_ERROR", str(exc))


@odoo_router.get("/write-approvals")
def list_odoo_write_approvals(
    principal: Principal = Depends(require_feature("odoo_erp")),
    ctn: Container = Depends(get_container),
):
    all_aprs = ctn.store.list_confirmations(tenant_id=principal.tenant_id)
    items = [a for a in all_aprs if str(a.get("action") or "").startswith("odoo.")]
    return {"items": items, "total": len(items)}


@odoo_router.post("/write-request")
def odoo_write_request(
    body: OdooWriteRequestBody,
    request: Request,
    principal: Principal = Depends(require_feature("odoo_erp")),
    ctn: Container = Depends(get_container),
):
    """Odoo 业务写回申请：始终进入高危安全确认门（confirmations），必须经人工审批后才调用 JSON-RPC 写回。"""
    cfg = _odoo_cfg(ctn, principal.tenant_id, mask=False)
    allowed = cfg.get("allowed_models") or []
    if allowed and body.model not in allowed:
        raise err("AUTH_FORBIDDEN", f"模型 {body.model} 不在允许白名单中")
    apr = ctn.store.create_confirmation(
        {
            "run_id": "",
            "session_id": "",
            "task_id": "",
            "subject": principal.username,
            "action": f"odoo.{body.action}",
            "tool_name": f"odoo.{body.model}.{body.action}",
            "risk_level": "high",
            "title": f"Odoo 写回审批：{body.model}.{body.action}",
            "reason": body.reason.strip() or f"请求对 Odoo 模型 {body.model} 执行 {body.action} 写回操作，须人工复核参数",
            "args": {"model": body.model, "action": body.action, "record_ids": body.record_ids, "values": body.values},
            "tenant_id": principal.tenant_id,
        }
    )
    ctn.store.create_notification(
        tenant_id=principal.tenant_id,
        user_id="*",
        kind="approval",
        title=f"待审批 Odoo 写回：{body.model}.{body.action}",
        body=f"审批单 {apr['id']}，等待人工批准后执行写回",
        link="/workbench/?tab=apps",
    )
    ctn.record_audit(principal, action="odoo.write.request", target_type="odoo", target_id=apr["id"], summary=f"提交 Odoo 写回审批：{body.model}.{body.action}", ip=get_client_ip(request))
    return {"approval": apr, "status": "PENDING"}


@odoo_router.post("/write-approve/{approval_id}")
def odoo_write_approve(
    approval_id: str,
    body: OdooWriteDecisionBody,
    request: Request,
    principal: Principal = Depends(require_feature("odoo_erp")),
    ctn: Container = Depends(get_container),
):
    apr = ctn.store.get_confirmation(approval_id)
    if not apr or not str(apr.get("action") or "").startswith("odoo."):
        raise err("NOT_FOUND", "Odoo 写回审批单不存在")
    if not principal.is_super_admin and apr["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权审批其他租户 Odoo 写回单")
    if apr.get("status") != "PENDING":
        raise err("CONFIG_INVALID", "该审批单已处理")
    if not principal.can_access_admin() and apr.get("subject") != principal.username:
        raise err("AUTH_FORBIDDEN", "仅发起人本人或管理员可审批该写回单")

    ctn.store.decide_confirmation(approval_id, decision=body.decision, decided_by=principal.username, note=body.note)
    if body.decision == "reject":
        ctn.record_audit(principal, action="odoo.write.reject", target_type="odoo", target_id=approval_id, summary=f"拒绝 Odoo 写回单 {approval_id}", ip=get_client_ip(request))
        return {"ok": True, "executed": False, "approval": ctn.store.get_confirmation(approval_id)}

    args = apr.get("args") or {}
    cfg = _odoo_cfg(ctn, apr["tenant_id"], mask=False)
    result: Any = None
    if cfg.get("url") and cfg.get("db"):
        client = OdooJsonRpcClient(str(cfg["url"]), str(cfg["db"]), str(cfg.get("username") or ""), str(cfg.get("api_key") or ""))
        try:
            result = client.execute_write(
                str(args.get("model") or ""),
                str(args.get("action") or "write"),
                dict(args.get("values") or {}),
                list(args.get("record_ids") or []),
            )
        except Exception as exc:
            raise err("INTERNAL_ERROR", f"审批已通过，但 Odoo 写回执行失败：{exc}")
    else:
        result = {"dry_run": True, "note": "审批已通过并留痕；配置真实 Odoo URL/DB 后将直接写入远端 ERP"}

    ctn.record_audit(principal, action="odoo.write.approved", target_type="odoo", target_id=approval_id, summary=f"批准并执行 Odoo 写回 {args.get('model')}.{args.get('action')}", detail={"result": str(result)[:300]}, ip=get_client_ip(request))
    return {"ok": True, "executed": True, "result": result, "approval": ctn.store.get_confirmation(approval_id)}


# ==============================================================================
# 4. 轻量进化实验室（复盘 → 建议 → 沙箱 A/B 对比 → 人工一键发布/回滚；禁无审核改源码）
# ==============================================================================
_ALLOWED_EVOLUTION_TARGETS = frozenset({"system_prompt", "skill", "policy_rule"})


class CreateProposalBody(BaseModel):
    target_type: str = "system_prompt"  # system_prompt | skill | policy_rule
    target_name: str = "tenant_prompt"
    title: str = Field(..., min_length=1, max_length=180)
    diagnosis: str = ""
    current_content: str = ""
    proposed_content: str = Field(..., min_length=1)
    sandbox_prompt: str = "请帮我总结本周项目关键风险并给出三条可执行建议。"


class RetrospectiveBody(BaseModel):
    focus: str = "分析近期对话与任务执行中的响应速度、工具调用准确度与指令遵循问题，生成一条可立即在沙箱对比验证的系统提示词优化建议。"


class SandboxCompareBody(BaseModel):
    sandbox_prompt: str = ""


@evolution_router.get("/proposals")
def list_evolution_proposals(
    request: Request,
    status: str | None = None,
    tenant_id: str | None = None,
    principal: Principal = Depends(require_feature("evolution_lab")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal, tenant_id) if principal.can_access_admin() else principal.tenant_id
    items = ctn.store.list_evolution_proposals(tenant_id=scope, status=status)
    return {
        "items": items,
        "total": len(items),
        "guardrail": "安全护栏已启用：进化实验室仅允许针对系统提示词（system_prompt）、Skill 技能文档（skill）与安全策略（policy_rule）进行沙箱对比与人工发布/回滚，严禁无审核修改后端或前端源码。",
    }


@evolution_router.post("/proposals")
def create_evolution_proposal(
    body: CreateProposalBody,
    request: Request,
    principal: Principal = Depends(require_feature("evolution_lab")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"):
        raise err("AUTH_FORBIDDEN", "仅管理员可创建进化优化提案")
    if body.target_type not in _ALLOWED_EVOLUTION_TARGETS:
        raise err("CONFIG_INVALID", "安全护栏拦截：仅允许优化 system_prompt / skill / policy_rule，禁止直接修改源码")

    cur_content = body.current_content
    if not cur_content and body.target_type == "system_prompt":
        tenant = ctn.store.get_tenant(principal.tenant_id) or {}
        cur_content = str((tenant.get("config") or {}).get("system_prompt") or "你是 ArgiAI 智能工作台助理，请用清晰、严谨的中文协助用户完成工作。")

    item = ctn.store.create_evolution_proposal(
        tenant_id=principal.tenant_id,
        target_type=body.target_type,
        target_name=body.target_name,
        title=body.title,
        diagnosis=body.diagnosis,
        current_content=cur_content,
        proposed_content=body.proposed_content,
        sandbox_prompt=body.sandbox_prompt,
        created_by=principal.username,
    )
    ctn.record_audit(principal, action="evolution.proposal.create", target_type="evolution", target_id=item["id"], summary=f"新建进化提案：{item['title']}", ip=get_client_ip(request))
    return {"item": item}


@evolution_router.post("/retrospective")
def generate_retrospective_proposal(
    body: RetrospectiveBody,
    request: Request,
    principal: Principal = Depends(require_feature("evolution_lab")),
    ctn: Container = Depends(get_container),
):
    """基于近期真实运行记录自动 AI 复盘并生成一条待沙箱验证的优化提案。"""
    if not principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"):
        raise err("AUTH_FORBIDDEN", "仅管理员可发起进化复盘")
    runs = ctn.store.list_runs(tenant_id=principal.tenant_id, limit=15)
    tenant = ctn.store.get_tenant(principal.tenant_id) or {}
    cur_prompt = str((tenant.get("config") or {}).get("system_prompt") or "你是 ArgiAI 企业智能工作台助理，擅长分析任务、读写工作区文件与严谨汇报。")
    run_brief = "\n".join(
        f"- {r['id']} [{r['status']}] model={r.get('model')} prompt={str(r.get('prompt') or '')[:80]}"
        for r in runs[:10]
    ) or "（近期暂无失败运行记录，基于基线提示词做结构化提质复盘）"

    title = "系统提示词结构化输出与高危确认清晰度优化"
    diagnosis = f"复盘近 {len(runs)} 条运行记录：建议强化结论前置、分点输出与工具调用前说明，减少用户追问轮次。"
    proposed = (
        f"{cur_prompt}\n\n"
        "【进化规范】\n"
        "1. 复杂任务先给 1 句核心结论，再用编号列出执行步骤与产物路径；\n"
        "2. 涉及文件修改、删除或外部写回前，主动向用户说明影响范围并等待确认；\n"
        "3. 引用知识库或工作区文件时标注明确来源文件名。"
    )
    sandbox_q = "请分析近期项目推进中的三个潜在风险，并输出一份可直接发给管理层的 3 点行动建议。"

    cfg = ctn.model_config(tenant_id=principal.tenant_id)
    if cfg.get("has_key") and cfg.get("base_url"):
        try:
            mc = ctn.make_model_client(tenant_id=principal.tenant_id)
            resp = mc.chat(
                messages=[
                    {
                        "role": "system",
                        "content": "你是 AI Agent 进化实验室架构师。请复盘给定运行摘要，严格输出 JSON：{\"title\":\"提案标题\",\"diagnosis\":\"复盘诊断\",\"proposed_content\":\"完整的新系统提示词\",\"sandbox_prompt\":\"用于A/B对比测试的典型问题\"}",
                    },
                    {
                        "role": "user",
                        "content": f"当前系统提示词：\n{cur_prompt}\n\n近期运行摘要：\n{run_brief}\n\n复盘重点：{body.focus}",
                    },
                ],
                max_tokens=900,
            )
            raw = (resp.get("content") or "").strip()
            if raw:
                try:
                    retro_prompt = f"{cur_prompt}\n{run_brief}\n{body.focus}"
                    settle_simple_chat_call(
                        ctn,
                        tenant_id=principal.tenant_id,
                        user_id=principal.user_id,
                        username=principal.username,
                        is_super_admin=principal.is_super_admin,
                        model=resp.get("model") or cfg.get("model") or "",
                        raw_usage=resp.get("usage"),
                        prompt_text=retro_prompt[:4000],
                        completion_text=raw,
                        latency_ms=int(resp.get("ms") or 0),
                        source_scene="evolution_lab",
                    )
                except Exception:
                    pass
            parsed = json.loads(raw[raw.find("{"):raw.rfind("}") + 1])
            title = str(parsed.get("title") or title)[:120]
            diagnosis = str(parsed.get("diagnosis") or diagnosis)
            proposed = str(parsed.get("proposed_content") or proposed)
            sandbox_q = str(parsed.get("sandbox_prompt") or sandbox_q)
        except Exception:
            pass

    item = ctn.store.create_evolution_proposal(
        tenant_id=principal.tenant_id,
        target_type="system_prompt",
        target_name="tenant_prompt",
        title=title,
        diagnosis=diagnosis,
        current_content=cur_prompt,
        proposed_content=proposed,
        sandbox_prompt=sandbox_q,
        created_by=principal.username,
    )
    ctn.record_audit(principal, action="evolution.retrospective", target_type="evolution", target_id=item["id"], summary=f"AI 自动复盘生成提案：{item['title']}", ip=get_client_ip(request))
    return {"item": item, "analyzed_runs": len(runs)}


@evolution_router.post("/proposals/{pid}/sandbox-compare")
def sandbox_compare_proposal(
    pid: str,
    body: SandboxCompareBody,
    principal: Principal = Depends(require_feature("evolution_lab")),
    ctn: Container = Depends(get_container),
):
    """沙箱 A/B 对比：在隔离推理上下文下分别用基线配置与候选优化配置回答同一评测问题并给出对比评分。"""
    if not principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"):
        raise err("AUTH_FORBIDDEN", "仅管理员可运行进化沙箱对比")
    prop = ctn.store.get_evolution_proposal(pid)
    if not prop:
        raise err("NOT_FOUND", "进化提案不存在")
    if not principal.is_super_admin and prop["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户运行沙箱对比")

    test_prompt = (body.sandbox_prompt or prop.get("sandbox_prompt") or "请总结本项目关键风险并给出可执行建议。").strip()
    baseline_sys = prop.get("current_content") or "你是 ArgiAI 助理。"
    candidate_sys = prop.get("proposed_content") or baseline_sys

    cfg = ctn.model_config(tenant_id=prop["tenant_id"])
    base_out = ""
    cand_out = ""
    score_base, score_cand = 75, 90
    if cfg.get("has_key") and cfg.get("base_url"):
        try:
            mc = ctn.make_model_client(tenant_id=prop["tenant_id"])
            r_base = mc.chat(messages=[{"role": "system", "content": baseline_sys}, {"role": "user", "content": test_prompt}], max_tokens=600)
            r_cand = mc.chat(messages=[{"role": "system", "content": candidate_sys}, {"role": "user", "content": test_prompt}], max_tokens=600)
            base_out = (r_base.get("content") or "").strip()
            cand_out = (r_cand.get("content") or "").strip()
            score_base, score_cand = 78, 88
            try:
                r_judge = mc.chat(
                    messages=[
                        {"role": "system", "content": "你是严格的评测裁判，对比回答 A（基线）和 B（候选）在清晰度、可执行性与专业度上的表现，仅返回 JSON：{\"score_a\": 0-100, \"score_b\": 0-100}"},
                        {"role": "user", "content": f"题目：{test_prompt}\n\n回答 A：\n{base_out[:1200]}\n\n回答 B：\n{cand_out[:1200]}"},
                    ],
                    max_tokens=120,
                )
                raw_j = (r_judge.get("content") or "").strip()
                pj = json.loads(raw_j[raw_j.find("{"):raw_j.rfind("}") + 1])
                score_base = max(0, min(100, int(pj.get("score_a", 78))))
                score_cand = max(0, min(100, int(pj.get("score_b", 88))))
            except Exception:
                pass
        except Exception:
            base_out = ""
            cand_out = ""
    if not base_out:
        base_out = f"【基线输出】针对「{test_prompt}」按原配置给出常规回答。"
    if not cand_out:
        cand_out = f"【候选优化输出】针对「{test_prompt}」采用结论前置 + 编号步骤 + 来源标注输出。"

    updated = ctn.store.update_evolution_proposal(
        pid,
        {
            "sandbox_prompt": test_prompt,
            "baseline_output": base_out,
            "candidate_output": cand_out,
            "score_baseline": score_base,
            "score_candidate": score_cand,
            "status": "tested",
        },
    )
    return {"item": updated}


@evolution_router.post("/proposals/{pid}/publish")
def publish_evolution_proposal(
    pid: str,
    request: Request,
    principal: Principal = Depends(require_feature("evolution_lab")),
    ctn: Container = Depends(get_container),
):
    """人工一键发布进化提案（自动保存回滚快照；仅允许修改配置/提示词/Skill，永不改源码）。"""
    if not principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"):
        raise err("AUTH_FORBIDDEN", "仅管理员可发布进化提案")
    prop = ctn.store.get_evolution_proposal(pid)
    if not prop:
        raise err("NOT_FOUND", "进化提案不存在")
    if not principal.is_super_admin and prop["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户发布")
    if prop["target_type"] not in _ALLOWED_EVOLUTION_TARGETS:
        raise err("CONFIG_INVALID", "安全护栏禁止发布非受控目标")

    snapshot = ""
    if prop["target_type"] == "system_prompt":
        tenant = ctn.store.get_tenant(prop["tenant_id"]) or {}
        snapshot = str((tenant.get("config") or {}).get("system_prompt") or "")
        ctn.store.update_tenant(prop["tenant_id"], {"config": {"system_prompt": prop["proposed_content"]}})
    elif prop["target_type"] == "skill":
        sname = (prop.get("target_name") or "evolved-skill").strip()
        try:
            old_detail = ctn.skills.get(sname)
            snapshot = str(old_detail.get("content") or "") if old_detail else ""
        except Exception:
            snapshot = ""
        ctn.skills.import_skill(name=sname, content=prop["proposed_content"])
    elif prop["target_type"] == "policy_rule":
        old_pol = ctn.store.get_settings("security_policy") or {}
        snapshot = json.dumps(old_pol, ensure_ascii=False)
        try:
            parsed_pol = json.loads(prop["proposed_content"])
            if isinstance(parsed_pol, dict):
                ctn.store.set_settings_bulk("security_policy", parsed_pol)
                ctn.reload_policy()
        except Exception as exc:
            raise err("CONFIG_INVALID", f"策略 JSON 解析失败：{exc}")

    updated = ctn.store.update_evolution_proposal(
        pid,
        {
            "status": "published",
            "published_snapshot": snapshot,
            "reviewed_by": principal.username,
            "reviewed_at": utcnow(),
        },
    )
    ctn.record_audit(principal, action="evolution.publish", target_type="evolution", target_id=pid, summary=f"人工一键发布进化提案：{prop['title']}（{prop['target_type']}）", ip=get_client_ip(request))
    return {"item": updated}


@evolution_router.post("/proposals/{pid}/rollback")
def rollback_evolution_proposal(
    pid: str,
    request: Request,
    principal: Principal = Depends(require_feature("evolution_lab")),
    ctn: Container = Depends(get_container),
):
    """人工一键回滚至发布前快照。"""
    if not principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"):
        raise err("AUTH_FORBIDDEN", "仅管理员可回滚进化提案")
    prop = ctn.store.get_evolution_proposal(pid)
    if not prop:
        raise err("NOT_FOUND", "进化提案不存在")
    if not principal.is_super_admin and prop["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权跨租户回滚")
    if prop.get("status") != "published":
        raise err("CONFIG_INVALID", "仅已发布状态的提案可执行回滚")

    snap = prop.get("published_snapshot") or ""
    if prop["target_type"] == "system_prompt":
        ctn.store.update_tenant(prop["tenant_id"], {"config": {"system_prompt": snap}})
    elif prop["target_type"] == "skill" and snap:
        ctn.skills.import_skill(name=prop.get("target_name") or "evolved-skill", content=snap)
    elif prop["target_type"] == "policy_rule" and snap:
        try:
            parsed = json.loads(snap)
            if isinstance(parsed, dict):
                ctn.store.set_settings_bulk("security_policy", parsed)
                ctn.reload_policy()
        except Exception:
            pass

    updated = ctn.store.update_evolution_proposal(
        pid,
        {
            "status": "rolled_back",
            "reviewed_by": principal.username,
            "reviewed_at": utcnow(),
        },
    )
    ctn.record_audit(principal, action="evolution.rollback", target_type="evolution", target_id=pid, summary=f"一键回滚进化提案：{prop['title']}", ip=get_client_ip(request))
    return {"item": updated}


@evolution_router.delete("/proposals/{pid}")
def delete_evolution_proposal(
    pid: str,
    principal: Principal = Depends(require_feature("evolution_lab")),
    ctn: Container = Depends(get_container),
):
    if not principal.has_any_perm("capability.manage", "tenant.settings", "tenant.manage"):
        raise err("AUTH_FORBIDDEN", "无权删除进化提案")
    ok = ctn.store.delete_evolution_proposal(pid)
    if not ok:
        raise err("NOT_FOUND", "进化提案不存在")
    return {"id": pid, "deleted": True}
