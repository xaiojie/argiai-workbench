"""工程样例。工单与报工量单独建模，审批只交付文稿，不改动工程量或验收状态。"""

from __future__ import annotations

from collections import Counter
from copy import deepcopy

from app.core.errors import err
from app.core.pack_manifest import ENGINEERING_MANIFEST

_PROJECT_A = {
    "project_id": "GC-A", "project_name": "云谷产业园", "contract": "HT-A-026",
    "drawing": "桥架施工图 v2", "boq": "桥架安装 100 米",
}
_PROJECT_B = {
    "project_id": "GC-B", "project_name": "星河研发中心", "contract": "HT-B-018",
    "drawing": "设备安装图 v1", "boq": "管线 80 米、配电箱 4 台",
}
_WORK_ORDERS = [
    {
        **_PROJECT_A, "id": "WO-A01", "name": "A 区 · 桥架安装", "team": "机电一班",
        "planned_qty": 40, "reported_qty": 40, "accepted_qty": 0, "unit": "m", "budget_cny": 12000,
        "status": "待验收", "material": "桥架与连接件已领用", "workflow_id": "engineering-acceptance",
        "alert_title": "核验已完成工程量",
        "alert_reason": "班组已报工，验收人尚未确认。请核对图纸版本和报工照片，再安排现场验收。",
    },
    {
        **_PROJECT_A, "id": "WO-A02", "name": "B 区 · 桥架安装", "team": "机电二班",
        "planned_qty": 60, "reported_qty": 0, "accepted_qty": 0, "unit": "m", "budget_cny": 18000,
        "status": "材料未齐", "material": "领料记录缺少连接件", "workflow_id": "engineering-material",
        "alert_title": "B 区工单缺少材料",
        "alert_reason": "桥架安装缺少连接件。请向材料员核实到货情况，待开工条件齐备后再安排施工。",
    },
    {
        **_PROJECT_B, "id": "WO-B01", "name": "地下室 · 管线敷设", "team": "机电一班",
        "planned_qty": 80, "reported_qty": 30, "accepted_qty": 0, "unit": "m", "budget_cny": 16000,
        "status": "施工中", "material": "管线已分批领用", "workflow_id": "engineering-progress",
        "alert_title": "汇总本周进度",
        "alert_reason": "请复核班组报工，核对剩余工程量。报工量与验收量分开记录。",
    },
    {
        **_PROJECT_B, "id": "WO-B02", "name": "设备间 · 配电箱安装", "team": "电气班",
        "planned_qty": 4, "reported_qty": 4, "accepted_qty": 4, "unit": "台", "budget_cny": 24000,
        "status": "已验收", "material": "配电箱已领用", "workflow_id": "engineering-archive",
        "alert_title": "整理验收凭据",
        "alert_reason": "配电箱安装已验收，请将报工记录与验收单关联归档，交商务复核。",
    },
]
_ACTIONS = {
    "engineering-order": ("项目经理", "核实现场条件、图纸版本与班组分工，起草关联工单。"),
    "engineering-material": ("材料员", "核查材料规格、缺口和在途数量，反馈预计到货日期与领料安排。"),
    "engineering-acceptance": ("质检员", "请核对报工照片与图纸，安排现场验收并记录结论。"),
    "engineering-progress": ("施工员", "核对计划与报工差额、当前进度及后续施工安排。"),
    "engineering-archive": ("资料员", "归集图纸、报工记录、验收单与工程量确认单，提交商务复核。"),
}
_FLOW_NAMES = {w.id: w.name for w in ENGINEERING_MANIFEST.workflows}


def initial_engineering_state() -> dict:
    return {
        "pack_slug": "engineering", "pack_name": "工程管理行业包", "is_demo_sample": True,
        "sample_badge": "体验样例模式 · 预置项目工单，非真实施工记录",
        "brand_name": "云川工程事业部（示例）", "work_orders": deepcopy(_WORK_ORDERS),
        "skus": [], "recent_orders": [], "channels": [], "deliverables": [],
        "digital_employees": [
            {"id": "engineering_assistant", "handle": "project_assistant", "name": "项目助理",
             "role": "查询项目工单、核验报工与材料记录、起草审批文件", "color": "#7C3AED",
             "status": "就绪 · 基于样例工单"},
        ],
    }


def refresh_engineering_state(state: dict) -> None:
    orders = state["work_orders"]
    counts = Counter(row["status"] for row in orders)
    projects = {row["project_id"] for row in orders}
    state["kpis"] = [
        {"id": key, "label": label, "value": f"{count} 单", "sub": sub, "trend": trend}
        for key, label, count, sub, trend in (
            ("orders", "施工工单", len(orders), f"涉及 {len(projects)} 个项目", "flat"),
            ("accepted", "已验收", counts["已验收"], "按验收记录统计", "flat"),
            ("pending", "待验收", counts["待验收"], "班组报工已提交", "flat"),
            ("blocked", "缺料阻塞", counts["材料未齐"], "开工条件待核实", "warn" if counts["材料未齐"] else "flat"),
        )
    ]
    state["workflows"] = [
        {"id": key, "name": name, "owner_role": _ACTIONS[key][0], "badge": "工程样例",
         "summary": _ACTIONS[key][1], "steps": ["选择工单", "核对工程量与依据", f"起草{name}", "审批后导出"]}
        for key, name in _FLOW_NAMES.items()
    ]


def work_order(state: dict, workflow_id: str, order_id: str) -> dict:
    if workflow_id not in _FLOW_NAMES:
        raise err("CONFIG_INVALID", "不支持的工程体验流程")
    row = next((order for order in state["work_orders"] if order["id"] == order_id), None)
    if not row:
        raise err("NOT_FOUND", "样例工单不存在")
    if workflow_id not in ("engineering-order", row["workflow_id"]):
        raise err("CONFIG_INVALID", "该流程与工单状态不匹配，请选择工单推荐的流程或起草关联工单。")
    return row


def engineering_template(item: dict) -> str:
    row = item["metrics_snapshot"]["work_order"]
    flow = item["workflow_id"]
    role, action = _ACTIONS[flow]
    unit = row["unit"]
    return f"""# {_FLOW_NAMES[flow]} · {row['project_name']}（体验样例）

- 关联工单 {row['id']} · {row['name']} · {row['status']}
- 合同 {row['contract']} · {row['drawing']} · {row['boq']}
- 负责班组 {row['team']} · 材料情况 {row['material']}
- 计划 {row['planned_qty']} {unit} · 报工 {row['reported_qty']} {unit} · 验收 {row['accepted_qty']} {unit}

## 请{role}核对
{action}

仅供审批和导出，未变更施工、采购或验收记录。"""
