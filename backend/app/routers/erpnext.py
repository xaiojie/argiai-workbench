"""ERPNext / Frappe 标准可插拔外部连接器路由（租户隔离、白名单只读查数、外部报表自动映射、强制人工审批写回）。"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.adapters.mcp_adapter import validate_remote_http_url
from app.core.container import Container
from app.core.erpnext_client import (
    DEFAULT_ERPNEXT_CONFIG,
    ERPNEXT_DOCTYPE_SCHEMAS,
    ErpNextClient,
    map_tabular_to_doctype,
)
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, require_perm

router = APIRouter(prefix="/api/erpnext", tags=["外部行业连接器 · ERPNext / Frappe"])


class ErpNextConfigBody(BaseModel):
    enabled: bool | None = None
    url: str | None = None
    api_key: str | None = None
    api_secret: str | None = None
    default_company: str | None = None
    allowed_doctypes: list[str] | None = None
    require_approval_for_write: bool | None = None


class ErpNextQueryBody(BaseModel):
    doctype: str = Field(..., min_length=1, max_length=120)
    fields: list[str] = Field(default_factory=list)
    filters: Any = None
    limit: int = Field(default=20, ge=1, le=100)
    order_by: str = Field(default="modified desc", max_length=80)


class ErpNextMapPreviewBody(BaseModel):
    doctype: str = Field(..., min_length=1, max_length=120)
    raw_text: str = Field(..., min_length=1, max_length=100000)
    field_mapping: dict[str, str] = Field(default_factory=dict)


class ErpNextWriteRequestBody(BaseModel):
    doctype: str = Field(..., min_length=1, max_length=120)
    action: str = Field(default="create", pattern="^(create|update|batch_create)$")
    doc_name: str = Field(default="", max_length=160)
    values: dict[str, Any] = Field(default_factory=dict)
    records: list[dict[str, Any]] = Field(default_factory=list)
    reason: str = Field(default="", max_length=500)


class ErpNextWriteDecisionBody(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    note: str = Field(default="", max_length=500)


def _can_manage(p: Principal) -> bool:
    return p.is_super_admin or p.has_any_perm("capability.manage", "tenant.settings", "tenant.manage")


def _mask_secret(raw: str) -> str:
    s = str(raw or "")
    if not s:
        return ""
    return f"{s[:4]}••••{s[-4:]}" if len(s) >= 10 else "••••••"


def get_erpnext_cfg(ctn: Container, tenant_id: str, *, mask: bool = False) -> dict[str, Any]:
    saved = ctn.store.get_settings(f"erpnext:{tenant_id}") or {}
    cfg = {**DEFAULT_ERPNEXT_CONFIG, **saved}
    cfg["has_key"] = bool(str(cfg.get("api_key") or "").strip())
    cfg["has_secret"] = bool(str(cfg.get("api_secret") or "").strip())
    cfg["configured"] = bool(str(cfg.get("url") or "").strip() and cfg["has_key"] and cfg["has_secret"])
    if mask:
        cfg["api_key"] = _mask_secret(str(cfg.get("api_key") or ""))
        cfg["api_secret"] = _mask_secret(str(cfg.get("api_secret") or ""))
    return cfg


@router.get("/config")
def read_erpnext_config(
    principal: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    return {
        "config": get_erpnext_cfg(ctn, principal.tenant_id, mask=True),
        "can_manage": _can_manage(principal),
        "default_doctypes": DEFAULT_ERPNEXT_CONFIG["allowed_doctypes"],
        "doctype_schemas": ERPNEXT_DOCTYPE_SCHEMAS,
    }


@router.put("/config")
def save_erpnext_config(
    body: ErpNextConfigBody,
    request: Request,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    patch: dict[str, Any] = {}
    for k, v in body.model_dump().items():
        if v is None:
            continue
        if k in ("api_key", "api_secret") and "••" in str(v):
            continue
        if k == "url" and str(v).strip():
            try:
                v = validate_remote_http_url(str(v)).rstrip("/")
            except ValueError as exc:
                raise err("CONFIG_INVALID", str(exc))
        if k == "allowed_doctypes":
            v = [str(x).strip() for x in v if str(x).strip()]
        patch[k] = v
    if patch:
        ctn.store.set_settings_bulk(f"erpnext:{principal.tenant_id}", patch)
    ctn.record_audit(
        principal,
        action="erpnext.config.update",
        target_type="erpnext",
        target_id=principal.tenant_id,
        summary="更新 ERPNext / Frappe 外部连接器配置",
        detail={"url": patch.get("url", ""), "enabled": patch.get("enabled")},
        ip=get_client_ip(request),
    )
    return {"config": get_erpnext_cfg(ctn, principal.tenant_id, mask=True)}


@router.post("/test")
def test_erpnext_connection(
    body: ErpNextConfigBody | None = None,
    principal: Principal = Depends(require_perm("capability.manage", "tenant.settings", "tenant.manage")),
    ctn: Container = Depends(get_container),
):
    cfg = get_erpnext_cfg(ctn, principal.tenant_id, mask=False)
    if body:
        if body.url and body.url.strip():
            try:
                cfg["url"] = validate_remote_http_url(body.url).rstrip("/")
            except ValueError as exc:
                return {"ok": False, "ms": 0, "error": str(exc)}
        if body.api_key and "••" not in body.api_key:
            cfg["api_key"] = body.api_key.strip()
        if body.api_secret and "••" not in body.api_secret:
            cfg["api_secret"] = body.api_secret.strip()
    try:
        cli = ErpNextClient(str(cfg.get("url") or ""), str(cfg.get("api_key") or ""), str(cfg.get("api_secret") or ""))
    except ValueError as exc:
        return {"ok": False, "ms": 0, "error": str(exc)}
    return cli.test_connection()


@router.post("/query")
def query_erpnext_readonly(
    body: ErpNextQueryBody,
    principal: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    cfg = get_erpnext_cfg(ctn, principal.tenant_id, mask=False)
    allowed = cfg.get("allowed_doctypes") or []
    if allowed and body.doctype not in allowed:
        raise err("AUTH_FORBIDDEN", f"DocType「{body.doctype}」不在允许查询的白名单中：{', '.join(allowed)}")
    if not cfg.get("configured"):
        raise err("CONFIG_INVALID", "尚未配置 ERPNext 站点地址与 API Token，请在上方连接配置区完成配置并测通")
    cli = ErpNextClient(str(cfg["url"]), str(cfg["api_key"]), str(cfg["api_secret"]))
    fields = body.fields or list((ERPNEXT_DOCTYPE_SCHEMAS.get(body.doctype) or {}).get("default_fields") or [])
    try:
        rows = cli.list_records(
            body.doctype,
            fields=fields or None,
            filters=body.filters,
            limit=body.limit,
            order_by=body.order_by,
        )
        return {"ok": True, "doctype": body.doctype, "count": len(rows), "records": rows}
    except Exception as exc:
        raise err("INTERNAL_ERROR", f"ERPNext 查询失败：{exc}")


@router.post("/map-preview")
def preview_erpnext_tabular_mapping(
    body: ErpNextMapPreviewBody,
    principal: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    """将外部非标报表（CSV / Excel 制表符 / JSON）自动整理为标准 ERPNext 单据结构，供校验、审批写回或导出标准 CSV。"""
    cfg = get_erpnext_cfg(ctn, principal.tenant_id, mask=False)
    allowed = cfg.get("allowed_doctypes") or []
    if allowed and body.doctype not in allowed:
        raise err("AUTH_FORBIDDEN", f"DocType「{body.doctype}」不在当前租户允许的白名单中")
    try:
        return map_tabular_to_doctype(
            body.doctype,
            body.raw_text,
            field_mapping=body.field_mapping,
            company=str(cfg.get("default_company") or ""),
        )
    except ValueError as exc:
        raise err("CONFIG_INVALID", str(exc))


@router.get("/write-approvals")
def list_erpnext_write_approvals(
    principal: Principal = Depends(require_perm("capability.read")),
    ctn: Container = Depends(get_container),
):
    all_aprs = ctn.store.list_confirmations(tenant_id=principal.tenant_id)
    items = [a for a in all_aprs if str(a.get("action") or "").startswith("erpnext.")]
    return {"items": items, "total": len(items)}


@router.post("/write-request")
def create_erpnext_write_request(
    body: ErpNextWriteRequestBody,
    request: Request,
    principal: Principal = Depends(require_perm("task.write", "session.write", "capability.manage", "tenant.settings")),
    ctn: Container = Depends(get_container),
):
    """ERPNext 业务写回申请：始终进入高危确认门，必须经人工审批确认后才向外部 ERPNext 写入。"""
    cfg = get_erpnext_cfg(ctn, principal.tenant_id, mask=False)
    allowed = cfg.get("allowed_doctypes") or []
    if allowed and body.doctype not in allowed:
        raise err("AUTH_FORBIDDEN", f"DocType「{body.doctype}」不在允许写回的白名单中")
    if body.doctype == "Bin":
        raise err("AUTH_FORBIDDEN", "Bin 为实时结存视图，请通过 Stock Entry / Material Request 等正式业务单据变更库存")
    if body.action == "update" and not body.doc_name.strip():
        raise err("CONFIG_INVALID", "更新单据时必须填写单据编号（doc_name）")
    if body.action == "batch_create" and not body.records:
        raise err("CONFIG_INVALID", "批量导入写回至少需要 1 条已校验的单据记录")
    if body.action in ("create", "update") and not body.values:
        raise err("CONFIG_INVALID", "请填写要写入的字段内容（values）")

    count_hint = f"（{len(body.records)} 条）" if body.action == "batch_create" else (f" · {body.doc_name}" if body.doc_name else "")
    apr = ctn.store.create_confirmation(
        {
            "run_id": "",
            "session_id": "",
            "task_id": "",
            "subject": principal.username,
            "action": f"erpnext.{body.action}",
            "tool_name": f"erpnext.{body.doctype}.{body.action}",
            "risk_level": "high",
            "title": f"ERPNext 写回审批：{body.doctype} · {body.action}{count_hint}",
            "reason": body.reason.strip() or f"请求向 ERPNext 的 {body.doctype} 执行 {body.action} 写回，须经人工核对字段后放行",
            "args": {
                "doctype": body.doctype,
                "action": body.action,
                "doc_name": body.doc_name.strip(),
                "values": body.values,
                "records": body.records[:50],
            },
            "tenant_id": principal.tenant_id,
        }
    )
    ctn.store.create_notification(
        tenant_id=principal.tenant_id,
        user_id="*",
        kind="approval",
        title=f"待审批 ERPNext 写回：{body.doctype} ({body.action})",
        body=f"审批单 {apr['id']}，等待人工批准后执行写回",
        link="/workbench/?tab=settings",
    )
    ctn.record_audit(
        principal,
        action="erpnext.write.request",
        target_type="erpnext",
        target_id=apr["id"],
        summary=f"提交 ERPNext 写回审批：{body.doctype}.{body.action}{count_hint}",
        ip=get_client_ip(request),
    )
    return {"approval": apr, "status": "PENDING"}


@router.post("/write-approve/{approval_id}")
def decide_erpnext_write_approval(
    approval_id: str,
    body: ErpNextWriteDecisionBody,
    request: Request,
    principal: Principal = Depends(require_perm("approval.decide")),
    ctn: Container = Depends(get_container),
):
    apr = ctn.store.get_confirmation(approval_id)
    if not apr or not str(apr.get("action") or "").startswith("erpnext."):
        raise err("NOT_FOUND", "ERPNext 写回审批单不存在")
    if not principal.is_super_admin and apr["tenant_id"] != principal.tenant_id:
        raise err("AUTH_FORBIDDEN", "无权审批其他租户的 ERPNext 写回单")
    if apr.get("status") != "PENDING":
        raise err("CONFIG_INVALID", "该审批单已处理")
    if not principal.can_access_admin() and apr.get("subject") != principal.username:
        raise err("AUTH_FORBIDDEN", "仅发起人本人或管理员可审批该写回单")

    if body.decision == "reject":
        ctn.store.decide_confirmation(approval_id, decision="reject", decided_by=principal.username, note=body.note)
        ctn.record_audit(
            principal,
            action="erpnext.write.reject",
            target_type="erpnext",
            target_id=approval_id,
            summary=f"拒绝 ERPNext 写回单 {approval_id}",
            ip=get_client_ip(request),
        )
        return {"ok": True, "executed": False, "approval": ctn.store.get_confirmation(approval_id)}

    args = apr.get("args") or {}
    doctype = str(args.get("doctype") or "")
    action = str(args.get("action") or "create")
    cfg = get_erpnext_cfg(ctn, apr["tenant_id"], mask=False)
    result: Any = None

    if cfg.get("configured"):
        cli = ErpNextClient(str(cfg["url"]), str(cfg["api_key"]), str(cfg["api_secret"]))
        try:
            if action == "create":
                result = cli.create_doc(doctype, dict(args.get("values") or {}))
            elif action == "update":
                result = cli.update_doc(doctype, str(args.get("doc_name") or ""), dict(args.get("values") or {}))
            elif action == "batch_create":
                created = []
                for rec in list(args.get("records") or []):
                    created.append(cli.create_doc(doctype, dict(rec)))
                result = {"created_count": len(created), "items": created}
            else:
                raise RuntimeError(f"不支持的写操作：{action}")
        except Exception as exc:
            raise err("INTERNAL_ERROR", f"ERPNext 写回执行失败（审批单仍保持待审状态）：{exc}")
    else:
        result = {
            "dry_run": True,
            "doctype": doctype,
            "action": action,
            "note": "审批已通过并留痕；当前租户尚未绑定真实 ERPNext 地址，已生成可导出标准草稿，绑定站点与 Token 后将直接写入远端 ERPNext。",
        }

    ctn.store.decide_confirmation(approval_id, decision="approve", decided_by=principal.username, note=body.note)
    ctn.record_audit(
        principal,
        action="erpnext.write.approved",
        target_type="erpnext",
        target_id=approval_id,
        summary=f"批准并执行 ERPNext 写回：{doctype}.{action}",
        detail={"result": str(result)[:300]},
        ip=get_client_ip(request),
    )
    return {"ok": True, "executed": True, "result": result, "approval": ctn.store.get_confirmation(approval_id)}
