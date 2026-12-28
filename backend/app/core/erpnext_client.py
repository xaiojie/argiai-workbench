"""ERPNext / Frappe 标准可插拔 REST 连接器 + 外部非标报表自动字段映射器。

架构定位（2026-12-28 架构定调）：
- 严格松耦合：ArgiAI 不强绑定 ERPNext 底表，未连接时行业工作区原生 MySQL 轻表正常运行；
- 认证规范：标准 Frappe Token 认证（`Authorization: token {api_key}:{api_secret}`），兼容 ERPNext v14 / v15 / v16；
- 安全边界：仅允许查询/操作租户白名单内 DocType；只读查数直出，所有创建/更新写回强制进入高危人工审批门；
- 双向数据整理：支持将外部非标 CSV / TSV / JSON 报表按字段别名表自动映射、校验并转换为标准单据草稿（可提交审批写回，也可导出标准 CSV 供无 API 老 ERP 手动导入）。
"""
from __future__ import annotations

import csv
import io
import json
import time
from typing import Any
from urllib.parse import quote

import httpx

from app.adapters.mcp_adapter import validate_remote_http_url

DEFAULT_ERPNEXT_CONFIG: dict[str, Any] = {
    "enabled": False,
    "url": "",                  # 如 https://erp.example.com
    "api_key": "",              # Frappe User API Key
    "api_secret": "",           # Frappe User API Secret
    "default_company": "",      # 可选默认公司主体
    "allowed_doctypes": [
        "Item",
        "Bin",
        "Sales Order",
        "Purchase Order",
        "Material Request",
        "Project",
        "Task",
        "Stock Entry",
        "Customer",
        "Supplier",
    ],
    "require_approval_for_write": True,
}

# 标准 DocType 元数据与中英文字段别名（支持电商 I01 + 工程 I02 核心单据自动映射）
ERPNEXT_DOCTYPE_SCHEMAS: dict[str, dict[str, Any]] = {
    "Item": {
        "label": "商品 / 物料主档 (Item)",
        "industry": "all",
        "default_fields": ["name", "item_code", "item_name", "item_group", "stock_uom", "standard_rate"],
        "required": ["item_code", "item_name"],
        "defaults": {"item_group": "Products", "stock_uom": "Nos"},
        "aliases": {
            "item_code": ["item_code", "sku", "sku_id", "商品编码", "物料编码", "编码", "货号"],
            "item_name": ["item_name", "name", "product_name", "商品名称", "品名", "物料名称", "名称"],
            "item_group": ["item_group", "category", "分类", "物料组", "品类"],
            "stock_uom": ["stock_uom", "uom", "unit", "单位", "计量单位"],
            "standard_rate": ["standard_rate", "rate", "price", "单价", "售价", "参考价"],
            "description": ["description", "spec", "规格", "备注", "描述"],
        },
    },
    "Material Request": {
        "label": "领料 / 补货申请单 (Material Request)",
        "industry": "all",
        "default_fields": ["name", "material_request_type", "schedule_date", "status", "company"],
        "required": ["item_code", "qty"],
        "defaults": {"material_request_type": "Purchase", "uom": "Nos"},
        "aliases": {
            "material_request_type": ["material_request_type", "类型", "申请类型"],
            "item_code": ["item_code", "sku", "sku_id", "物料编码", "商品编码", "材料编码", "编码"],
            "item_name": ["item_name", "材料名称", "商品名称", "品名"],
            "qty": ["qty", "quantity", "数量", "申请数量", "补货数量", "缺口数量"],
            "uom": ["uom", "unit", "单位"],
            "schedule_date": ["schedule_date", "required_by", "需求日期", "到货日期", "计划日期"],
            "warehouse": ["warehouse", "仓库", "目标仓库"],
            "project": ["project", "项目", "项目编号", "所属项目"],
            "description": ["description", "备注", "原因"],
        },
    },
    "Purchase Order": {
        "label": "采购订单 (Purchase Order)",
        "industry": "all",
        "default_fields": ["name", "supplier", "transaction_date", "schedule_date", "grand_total", "status"],
        "required": ["supplier", "item_code", "qty"],
        "defaults": {"uom": "Nos"},
        "aliases": {
            "supplier": ["supplier", "vendor", "供应商", "厂商"],
            "item_code": ["item_code", "sku", "物料编码", "商品编码", "编码"],
            "qty": ["qty", "quantity", "采购数量", "数量"],
            "rate": ["rate", "price", "采购单价", "单价"],
            "schedule_date": ["schedule_date", "交货日期", "预计到货"],
            "project": ["project", "项目", "工程项目"],
            "warehouse": ["warehouse", "仓库", "收货仓"],
        },
    },
    "Sales Order": {
        "label": "销售订单 (Sales Order)",
        "industry": "ai-hardware",
        "default_fields": ["name", "customer", "transaction_date", "delivery_date", "grand_total", "status"],
        "required": ["customer", "item_code", "qty"],
        "defaults": {},
        "aliases": {
            "customer": ["customer", "buyer", "客户", "买家", "店铺渠道"],
            "item_code": ["item_code", "sku", "sku_id", "商品编码", "编码"],
            "qty": ["qty", "quantity", "销量", "数量", "件数"],
            "rate": ["rate", "price", "单价", "净额"],
            "delivery_date": ["delivery_date", "发货日期", "交付日期"],
            "po_no": ["po_no", "order_id", "外部订单号", "订单号"],
        },
    },
    "Project": {
        "label": "工程项目 (Project)",
        "industry": "engineering",
        "default_fields": ["name", "project_name", "status", "percent_complete", "expected_end_date"],
        "required": ["project_name"],
        "defaults": {"status": "Open"},
        "aliases": {
            "project_name": ["project_name", "name", "项目名称", "工程名称", "项目"],
            "status": ["status", "状态"],
            "expected_start_date": ["expected_start_date", "start_date", "开工日期", "开始日期"],
            "expected_end_date": ["expected_end_date", "end_date", "竣工日期", "截止日期"],
            "estimated_costing": ["estimated_costing", "budget", "budget_cny", "预算", "合同金额"],
            "notes": ["notes", "description", "备注", "合同编号"],
        },
    },
    "Task": {
        "label": "施工工单 / 任务 (Task)",
        "industry": "engineering",
        "default_fields": ["name", "subject", "project", "status", "progress", "exp_end_date"],
        "required": ["subject"],
        "defaults": {"status": "Open"},
        "aliases": {
            "subject": ["subject", "name", "工单名称", "任务名称", "施工段", "工作内容"],
            "project": ["project", "project_id", "所属项目", "项目"],
            "status": ["status", "状态"],
            "progress": ["progress", "进度", "完成率"],
            "exp_end_date": ["exp_end_date", "due_date", "计划完成日期", "截止日期"],
            "description": ["description", "team", "班组", "材料说明", "备注"],
        },
    },
    "Bin": {
        "label": "仓库库存结存 (Bin · 只读)",
        "industry": "all",
        "default_fields": ["name", "item_code", "warehouse", "actual_qty", "projected_qty", "reserved_qty"],
        "required": ["item_code", "warehouse"],
        "defaults": {},
        "aliases": {
            "item_code": ["item_code", "sku", "物料编码", "商品编码"],
            "warehouse": ["warehouse", "仓库"],
            "actual_qty": ["actual_qty", "stock_qty", "库存", "现有库存"],
        },
    },
    "Stock Entry": {
        "label": "出入库 / 领料单 (Stock Entry)",
        "industry": "all",
        "default_fields": ["name", "stock_entry_type", "posting_date", "from_warehouse", "to_warehouse", "docstatus"],
        "required": ["item_code", "qty"],
        "defaults": {"stock_entry_type": "Material Receipt"},
        "aliases": {
            "stock_entry_type": ["stock_entry_type", "单据类型", "出入库类型"],
            "item_code": ["item_code", "sku", "物料编码", "商品编码"],
            "qty": ["qty", "数量"],
            "s_warehouse": ["s_warehouse", "from_warehouse", "出库仓", "源仓库"],
            "t_warehouse": ["t_warehouse", "to_warehouse", "入库仓", "目标仓库"],
            "project": ["project", "项目"],
        },
    },
    "Customer": {
        "label": "客户主档 (Customer)",
        "industry": "all",
        "default_fields": ["name", "customer_name", "customer_type", "customer_group", "territory"],
        "required": ["customer_name"],
        "defaults": {"customer_type": "Company", "customer_group": "Commercial", "territory": "All Territories"},
        "aliases": {
            "customer_name": ["customer_name", "name", "客户名称", "客户", "公司名"],
            "customer_type": ["customer_type", "客户类型"],
            "customer_group": ["customer_group", "客户分组"],
            "territory": ["territory", "区域", "国家", "市场"],
        },
    },
    "Supplier": {
        "label": "供应商主档 (Supplier)",
        "industry": "all",
        "default_fields": ["name", "supplier_name", "supplier_group", "country"],
        "required": ["supplier_name"],
        "defaults": {"supplier_group": "All Supplier Groups"},
        "aliases": {
            "supplier_name": ["supplier_name", "name", "供应商名称", "供应商", "厂商"],
            "supplier_group": ["supplier_group", "供应商分类"],
            "country": ["country", "国家", "地区"],
        },
    },
}


def _clean_number(val: Any) -> Any:
    if not isinstance(val, str):
        return val
    s = val.strip().replace(",", "").replace("¥", "").replace("$", "")
    if not s:
        return val
    try:
        if "." in s:
            return float(s)
        return int(s)
    except ValueError:
        return val.strip()


def parse_tabular_input(raw_text: str) -> list[dict[str, Any]]:
    """兼容解析 CSV、TSV（Excel 复制粘贴）或 JSON 数组，输出原始行字典列表。"""
    text = (raw_text or "").strip()
    if not text:
        return []
    if text.startswith("[") or text.startswith("{"):
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return [parsed]
        if isinstance(parsed, list):
            return [dict(r) for r in parsed if isinstance(r, dict)]
        raise ValueError("JSON 必须为对象或对象数组")

    first_line = text.splitlines()[0]
    delimiter = "\t" if "\t" in first_line and first_line.count("\t") >= first_line.count(",") else ","
    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    rows: list[dict[str, Any]] = []
    for row in reader:
        cleaned = {str(k).strip(): (str(v).strip() if v is not None else "") for k, v in row.items() if k is not None and str(k).strip()}
        if any(cleaned.values()):
            rows.append(cleaned)
    return rows


def map_tabular_to_doctype(
    doctype: str,
    raw_text: str,
    *,
    field_mapping: dict[str, str] | None = None,
    company: str = "",
) -> dict[str, Any]:
    """将外部非标报表按 DocType 规范自动映射并做必填校验，同时生成标准 ERPNext 导入 CSV。"""
    raw_rows = parse_tabular_input(raw_text)
    if not raw_rows:
        raise ValueError("未解析出有效数据行，请粘贴 CSV / Excel 制表符文本或 JSON 数组")

    schema = ERPNEXT_DOCTYPE_SCHEMAS.get(doctype) or {
        "label": doctype,
        "required": [],
        "defaults": {},
        "aliases": {},
    }
    source_cols = list(dict.fromkeys(k for r in raw_rows for k in r.keys()))
    override = {str(k).strip(): str(v).strip() for k, v in (field_mapping or {}).items() if str(k).strip() and str(v).strip()}

    # 反向构建 alias -> target_field 查找表
    alias_lookup: dict[str, str] = {}
    for target_field, aliases in (schema.get("aliases") or {}).items():
        alias_lookup[target_field.lower()] = target_field
        for a in aliases:
            alias_lookup[str(a).strip().lower()] = target_field

    resolved_mapping: dict[str, str] = {}
    unmapped_cols: list[str] = []
    for col in source_cols:
        if col in override:
            resolved_mapping[col] = override[col]
        elif col.lower() in alias_lookup:
            resolved_mapping[col] = alias_lookup[col.lower()]
        else:
            unmapped_cols.append(col)

    required_fields = list(schema.get("required") or [])
    defaults = dict(schema.get("defaults") or {})
    numeric_fields = {"qty", "rate", "standard_rate", "progress", "estimated_costing", "actual_qty"}

    mapped_docs: list[dict[str, Any]] = []
    errors: list[str] = []
    for idx, row in enumerate(raw_rows[:100], start=1):
        doc: dict[str, Any] = dict(defaults)
        if company and doctype in ("Material Request", "Purchase Order", "Sales Order", "Stock Entry", "Project"):
            doc["company"] = company
        for src_col, dst_field in resolved_mapping.items():
            val = row.get(src_col)
            if val in (None, ""):
                continue
            doc[dst_field] = _clean_number(val) if dst_field in numeric_fields else val

        missing = [f for f in required_fields if doc.get(f) in (None, "")]
        if missing:
            errors.append(f"第 {idx} 行缺少必填字段：{', '.join(missing)}")

        # 若为单据头+明细型 DocType，同步构造 Frappe 标准子表 items 结构，方便直接写回或核对
        if doctype in ("Material Request", "Purchase Order", "Sales Order", "Stock Entry") and doc.get("item_code"):
            item_row = {k: doc[k] for k in ("item_code", "item_name", "qty", "uom", "rate", "schedule_date", "warehouse", "s_warehouse", "t_warehouse", "project", "description") if k in doc}
            if doctype == "Sales Order" and "delivery_date" in doc:
                item_row["delivery_date"] = doc["delivery_date"]
            doc["_erpnext_payload"] = {
                **{k: v for k, v in doc.items() if k not in item_row and not k.startswith("_")},
                "items": [item_row],
            }
        mapped_docs.append(doc)

    # 导出标准 CSV 模板（供无 API 的老 ERP 直接手工导入）
    csv_cols = list(dict.fromkeys([k for d in mapped_docs for k in d.keys() if not k.startswith("_")]))
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=csv_cols, extrasaction="ignore")
    writer.writeheader()
    for d in mapped_docs:
        writer.writerow({k: d.get(k, "") for k in csv_cols})

    return {
        "doctype": doctype,
        "row_count": len(mapped_docs),
        "source_columns": source_cols,
        "resolved_mapping": resolved_mapping,
        "unmapped_columns": unmapped_cols,
        "required_fields": required_fields,
        "valid": len(errors) == 0,
        "errors": errors,
        "records": mapped_docs,
        "standard_csv": buf.getvalue(),
    }


class ErpNextClient:
    """标准 Frappe / ERPNext REST API 客户端（零额外依赖）。"""

    def __init__(self, url: str, api_key: str, api_secret: str, timeout: float = 15.0):
        self.url = validate_remote_http_url(url).rstrip("/") if (url or "").strip() else ""
        self.api_key = (api_key or "").strip()
        self.api_secret = (api_secret or "").strip()
        self.timeout = timeout

    def _headers(self) -> dict[str, str]:
        hdrs = {
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
        if self.api_key and self.api_secret:
            hdrs["Authorization"] = f"token {self.api_key}:{self.api_secret}"
        return hdrs

    def _ensure_ready(self) -> None:
        if not self.url:
            raise RuntimeError("请先配置 ERPNext 站点地址（URL）")
        if not self.api_key or not self.api_secret:
            raise RuntimeError("请先配置 ERPNext API Key 与 API Secret")

    @staticmethod
    def _extract_error(resp: httpx.Response) -> str:
        try:
            body = resp.json()
            for key in ("exception", "_server_messages", "message", "exc_type"):
                if body.get(key):
                    return str(body[key])[:320]
        except Exception:
            pass
        return f"HTTP {resp.status_code}: {resp.text[:240]}"

    def test_connection(self) -> dict[str, Any]:
        t0 = time.monotonic()
        try:
            self._ensure_ready()
            with httpx.Client(timeout=self.timeout, trust_env=False, headers=self._headers()) as cli:
                r = cli.get(f"{self.url}/api/method/frappe.auth.get_logged_user")
                if r.status_code >= 400:
                    raise RuntimeError(self._extract_error(r))
                data = r.json()
                logged_user = data.get("message") or ""
                versions: dict[str, Any] = {}
                try:
                    vr = cli.get(f"{self.url}/api/method/frappe.utils.change_log.get_versions")
                    if vr.status_code < 400:
                        raw_v = vr.json().get("message") or {}
                        if isinstance(raw_v, dict):
                            versions = {k: (v.get("version") if isinstance(v, dict) else str(v)) for k, v in raw_v.items()}
                except Exception:
                    pass
            return {
                "ok": True,
                "ms": int((time.monotonic() - t0) * 1000),
                "logged_user": logged_user,
                "versions": versions,
            }
        except Exception as exc:
            return {
                "ok": False,
                "ms": int((time.monotonic() - t0) * 1000),
                "error": str(exc)[:320],
            }

    def list_records(
        self,
        doctype: str,
        *,
        fields: list[str] | None = None,
        filters: Any = None,
        limit: int = 20,
        order_by: str = "modified desc",
    ) -> list[dict[str, Any]]:
        self._ensure_ready()
        params: dict[str, Any] = {
            "limit_page_length": max(1, min(100, int(limit))),
        }
        if fields:
            params["fields"] = json.dumps(fields, ensure_ascii=False)
        if filters:
            params["filters"] = json.dumps(filters, ensure_ascii=False)
        if order_by:
            params["order_by"] = order_by
        encoded_dt = quote(doctype, safe="")
        with httpx.Client(timeout=self.timeout, trust_env=False, headers=self._headers()) as cli:
            r = cli.get(f"{self.url}/api/resource/{encoded_dt}", params=params)
            if r.status_code >= 400:
                raise RuntimeError(self._extract_error(r))
            payload = r.json()
        rows = payload.get("data")
        return rows if isinstance(rows, list) else []

    def create_doc(self, doctype: str, values: dict[str, Any]) -> dict[str, Any]:
        self._ensure_ready()
        clean_vals = values.get("_erpnext_payload") if isinstance(values.get("_erpnext_payload"), dict) else {
            k: v for k, v in values.items() if not str(k).startswith("_")
        }
        encoded_dt = quote(doctype, safe="")
        with httpx.Client(timeout=self.timeout, trust_env=False, headers=self._headers()) as cli:
            r = cli.post(f"{self.url}/api/resource/{encoded_dt}", json=clean_vals)
            if r.status_code >= 400:
                raise RuntimeError(self._extract_error(r))
            return r.json().get("data") or {}

    def update_doc(self, doctype: str, doc_name: str, values: dict[str, Any]) -> dict[str, Any]:
        self._ensure_ready()
        if not (doc_name or "").strip():
            raise RuntimeError("更新单据必须指定单据编号（doc_name）")
        clean_vals = {k: v for k, v in values.items() if not str(k).startswith("_")}
        encoded_dt = quote(doctype, safe="")
        encoded_name = quote(doc_name.strip(), safe="")
        with httpx.Client(timeout=self.timeout, trust_env=False, headers=self._headers()) as cli:
            r = cli.put(f"{self.url}/api/resource/{encoded_dt}/{encoded_name}", json=clean_vals)
            if r.status_code >= 400:
                raise RuntimeError(self._extract_error(r))
            return r.json().get("data") or {}
