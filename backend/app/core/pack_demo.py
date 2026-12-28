"""跨境电商及工程管理行业包 · 一键体验 Demo 引擎（显式标注「体验样例数据」）。

核心设计目标（解决“行业包看不懂怎么用”）：
1. 零配置一键进入：不需要先走完 6 步配置向导就能完整体验跨境电商行业包业务全链路；
2. 业务闭环直观可见：
   看预置商品/订单/销量告警 → 一键生成营销诊断或 3 版短视频分镜脚本（受商品事实卡红线约束）
   → 哈希锁审批（支持改稿作废旧审批 & 一键推 Argi IM 群聊审批）→ 下载交付报告与经营晨报；
3. 严守诚实标识红线：所有预置商品、订单与执行结果明确带有 `is_demo_sample: True` 与「体验样例」标识，
   与真实租户业务表完全隔离，待正式接入店铺/渠道后再切换为实盘数据。
"""
from __future__ import annotations

import copy
import hashlib
import json
import re
import unicodedata
import uuid
from datetime import UTC, datetime
from typing import Any

from app.core.errors import ArgiError, err
from app.core.pack_demo_engineering import (
    engineering_template, initial_engineering_state, refresh_engineering_state, work_order,
)
from app.core.pack_demo_metrics import (
    HIGH_REFUND_PCT, LOW_STOCK_DAYS, SALES_DROP_PCT, money, pct, recompute_demo_metrics, units,
)


def _now() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _sha256(payload: dict[str, Any]) -> str:
    raw = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


DEMO_SLUGS = ("ai-hardware", "engineering")
_REPLENISHMENT = "sku-replenishment"

DEFAULT_ECOMMERCE_DEMO: dict[str, Any] = {
    "pack_slug": "ai-hardware",
    "pack_name": "跨境电商行业包（AI 硬件出海）",
    "is_demo_sample": True,
    "sample_badge": "体验样例模式 · 预置仿真经营数据，非真实店铺成交",
    "brand_name": "ArgiMow 智能硬件出海事业部（示例）",
    "channels": ["WooCommerce 北美站", "TikTok Shop US", "抖店品牌旗舰店", "Amazon DE"],
    "digital_employees": [
        {
            "id": "de_analyst",
            "handle": "fin_analyst",
            "name": "经营分析师",
            "role": "每日订单归因、贡献毛利核算、退货与库存预警",
            "color": "#0EA5E9",
            "status": "就绪 · 已挂载事实卡",
        },
        {
            "id": "de_growth",
            "handle": "marketer",
            "name": "增长策划官",
            "role": "竞品反击策略、卖点重写、渠道转化率优化",
            "color": "#7C3AED",
            "status": "就绪 · 基于样例事实卡",
        },
        {
            "id": "de_video",
            "handle": "video_director",
            "name": "短视频分镜导演",
            "role": "按 SKU 事实卡生成 3 套差异化 Shorts/TikTok/抖音脚本",
            "color": "#EC4899",
            "status": "就绪 · 1080×1920 规格",
        },
        {
            "id": "de_compliance",
            "handle": "compliance_guard",
            "name": "合规与审批官",
            "role": "强校验禁止宣称红线、锁定版本哈希、推送 Argi IM 审批卡",
            "color": "#10B981",
            "status": "已启用事实卡规则校验",
        },
    ],
    "skus": [
        {
            "sku_id": "SKU-AM-X1",
            "name": "ArgiMow X1 无边界 RTK 智能割草机（主机）",
            "category": "核心主机",
            "price": "$1,299",
            "prior_7d_qty": 3,
            "stock_qty": 8,
            "fact_card": {
                "verified_claims": [
                    "RTK + 视觉双融合无边界定位，实验室实测精度 ±2cm（报告编号 LAB-2026-019）",
                    "支持最大 1,500㎡ 庭院与 45° 坡度作业（TUV 测试证书有效至 2027-12）",
                    "IPX6 整机防水，支持手机 App 一键分区割草与雨天自动回充",
                ],
                "forbidden_claims": [
                    "禁止宣称「100% 永不卡机 / 绝对零故障」",
                    "禁止宣称「终身免费换新 / 零维护成本」",
                    "禁止直接拉踩竞品品牌全称做虚假对比",
                ],
                "assets_ready": ["美式草坪实拍 4K 素材 12 段", "拆箱与 App 建图演示 6 段", "RTK 抗遮挡对比实拍 4 段"],
            },
        },
        {
            "sku_id": "SKU-AM-BLADE6",
            "name": "X1 钛合金替换刀片 6 片装（季度订阅耗材）",
            "category": "高毛利耗材",
            "price": "$29.9",
            "prior_7d_qty": 4,
            "stock_qty": 4,
            "fact_card": {
                "verified_claims": [
                    "SK5 精钢 + 钛金涂层，单组标准庭院连续使用周期 60–90 天",
                    "标配 6 颗防松镀锌螺丝，3 分钟免拆机快速更换",
                ],
                "forbidden_claims": [
                    "禁止宣称「永不生锈 / 永不磨损」",
                ],
                "assets_ready": ["3 分钟换刀片实操特写 5 段", "新旧刀片切割草尖显微对比图 3 张"],
            },
        },
        {
            "sku_id": "SKU-AM-MINI",
            "name": "ArgiMow Mini 庭院轻享版（≤500㎡）",
            "category": "入门主机",
            "price": "$699",
            "prior_7d_qty": 1,
            "stock_qty": 5,
            "fact_card": {
                "verified_claims": [
                    "轻量 7.8kg 机身，适合 500㎡ 以内精致庭院",
                    "蓝牙 + Wi-Fi 快速配网，实测 8 分钟完成首张虚拟边界建图",
                ],
                "forbidden_claims": [
                    "禁止宣称「适用于超大复杂庄园 / 工业级坡地」",
                ],
                "assets_ready": ["女性单手拎机实拍 4 段", "App 快速建图录屏 3 段"],
            },
        },
        {
            "sku_id": "SKU-AM-GARAGE",
            "name": "ArgiMow 防雨快充停机坪（官方配件）",
            "category": "配套配件",
            "price": "$149",
            "prior_7d_qty": 2,
            "stock_qty": 8,
            "fact_card": {
                "verified_claims": [
                    "抗 UV 聚碳酸酯顶棚，耐温 -20℃ 至 65℃",
                    "翻盖式快修设计，不遮挡 RTK 卫星信号接收",
                ],
                "forbidden_claims": ["禁止宣称「可抗台风/冰雹永不损坏」"],
                "assets_ready": ["暴雨自动回充实拍 3 段"],
            },
        },
    ],
    "recent_orders": [
        {"order_id": "WOO-US-98412", "channel": "WooCommerce 北美站", "sku_id": "SKU-AM-X1", "qty": 1, "net_cny": 9280, "margin_cny": 3420, "refund_cny": 0, "attribution": "YT-SHORTS-041", "status": "已履约"},
        {"order_id": "TT-US-55108", "channel": "TikTok Shop US", "sku_id": "SKU-AM-BLADE6", "qty": 3, "net_cny": 640, "margin_cny": 378, "refund_cny": 0, "attribution": "TT-HOOK-B02", "status": "已履约"},
        {"order_id": "DY-CN-31094", "channel": "抖店品牌旗舰店", "sku_id": "SKU-AM-X1", "qty": 1, "net_cny": 8999, "margin_cny": 3210, "refund_cny": 0, "attribution": "DY-LIVE-1225", "status": "待发货"},
        {"order_id": "AMZ-DE-77219", "channel": "Amazon DE", "sku_id": "SKU-AM-MINI", "qty": 1, "net_cny": 5020, "margin_cny": 1390, "refund_cny": 450, "attribution": "自然搜索", "status": "部分退款"},
        {"order_id": "WOO-US-98409", "channel": "WooCommerce 北美站", "sku_id": "SKU-AM-GARAGE", "qty": 2, "net_cny": 2140, "margin_cny": 890, "refund_cny": 0, "attribution": "主机捆绑加购", "status": "已履约"},
        {"order_id": "TT-US-55091", "channel": "TikTok Shop US", "sku_id": "SKU-AM-BLADE6", "qty": 2, "net_cny": 428, "margin_cny": 252, "refund_cny": 0, "attribution": "老客订阅续费", "status": "已履约"},
    ],
    "workflows": [
        {
            "id": "sales_drop_diagnosis",
            "name": "SKU 经营诊断 + 营销建议",
            "owner_role": "经营分析师 + 增长策划官",
            "badge": "最常用 · 推荐先试",
            "summary": "复算销量变化、退款和库存，依据预警与事实卡生成 3 天核查计划，提交审批。",
            "steps": ["汇总近 7 日样例订单", "识别预警与待核对项", "生成营销建议", "人工/IM 哈希锁审批交付"],
        },
        {
            "id": "short_video_pack",
            "name": "SKU 卖点文案 + 3 版短视频分镜脚本",
            "owner_role": "短视频分镜导演 + 合规审批官",
            "badge": "CC-01 内容闭环",
            "summary": "严格依据授权事实卡，一次性产出 3 条不重复 1080×1920 竖屏分镜脚本（钩子 A/B、镜头画面、口播字幕、多平台适配与禁词红线自检）。",
            "steps": ["核验 SKU 事实卡与实拍素材", "生成 3 组差异化短视频分镜", "合规红线自动筛查打标", "审批后导出分镜文稿"],
        },
        {
            "id": "daily_morning_brief",
            "name": "每日全渠道经营晨报 & 缺货停投预警",
            "owner_role": "经营分析师 + 合规审批官",
            "badge": "EC-01 经营闭环",
            "summary": "确定性口径汇总全渠道净额、退款率与贡献毛利；发现可售天数 < 7 天 SKU 时自动建议暂停站外投流排期。",
            "steps": ["汇总近 7 日样例净额与毛利", "扫描退款率与可售天数异常", "生成停投排期与补货建议卡", "人工审批后导出报告"],
        },
        {
            "id": _REPLENISHMENT,
            "name": "补货申请",
            "owner_role": "经营分析师",
            "badge": "库存与补货",
            "summary": "按全店销量和库存估算可售天数，列明在途数量与采购周期等核对项。",
            "steps": ["核查库存", "复核在途与交期", "起草补货申请", "审批后导出"],
        },
    ],
    "deliverables": [],
}


_DIAGNOSIS = "sales_drop_diagnosis"
_VIDEO = "short_video_pack"
_MORNING = "daily_morning_brief"
_FACT_FIELDS = ("verified_claims", "forbidden_claims", "assets_ready")
_PRESETS = {sku["sku_id"]: sku for sku in DEFAULT_ECOMMERCE_DEMO["skus"]}


def _clean_lines(values: list[str]) -> list[str]:
    return list(dict.fromkeys(v.strip() for v in values if isinstance(v, str) and v.strip()))


def _fact_data(card: dict) -> dict:
    return {key: _clean_lines(card.get(key) or []) for key in _FACT_FIELDS}


def _ensure_card(sku: dict) -> dict:
    card = sku.setdefault("fact_card", {})
    data = _fact_data(card)
    fingerprint = _sha256(data)
    if card.get("fingerprint") != fingerprint:
        preset = _PRESETS.get(sku["sku_id"], {}).get("fact_card")
        source = "预置样例" if preset == data else "已有样例，来源待核对"
        card.update(data, version=int(card.get("version") or 0) + 1,
                    source=source, fingerprint=fingerprint)
    return card


def update_demo_fact_card(
    sku: dict, verified_claims: list[str], forbidden_claims: list[str], *, source: str = "用户编辑"
) -> dict:
    card = _ensure_card(sku)
    data = _fact_data(dict(card, verified_claims=verified_claims, forbidden_claims=forbidden_claims))
    if any(len(value) > 500 or "\n" in value or "\r" in value for values in data.values() for value in values):
        raise err("CONFIG_INVALID", "事实卡每条限单行 500 字")
    fingerprint = _sha256(data)
    if fingerprint != card["fingerprint"]:
        card.update(data, version=card["version"] + 1, source=source,
                    fingerprint=fingerprint, updated_at=_now())
    return card


def _invalidate(item: dict, note: str) -> None:
    item.update(status="INVALIDATED", note=note, updated_at=_now())
    if item.get("history"):
        item["history"][-1].update(status="INVALIDATED", note=note, at=item["updated_at"])


def invalidate_demo_deliverables(state: dict, sku_id: str) -> list[dict]:
    sku = next(s for s in state["skus"] if s["sku_id"] == sku_id)
    card = _ensure_card(sku)
    invalidated = []
    for item in state.get("deliverables") or []:
        if (item.get("status") == "WAITING_APPROVAL" and item.get("workflow_id") != _MORNING
                and item.get("sku_id") == sku_id and item.get("fact_card_snapshot") != card):
            _invalidate(item, "商品事实卡已变更，旧稿作废，请重新生成。")
            invalidated.append(item)
    return invalidated


def refresh_demo_state(state: dict) -> dict:
    """新旧 Demo 均以明细复算。旧数据无原始退款金额和前期基数时保留缺项。"""
    for sku in state.get("skus") or []:
        _ensure_card(sku)
    for item in state.get("deliverables") or []:
        if item.get("status") == "WAITING_APPROVAL" and "metrics_snapshot" not in item:
            _invalidate(item, "旧稿缺少来源快照，已停止审批，请重新生成。")
    if state.get("pack_slug") == "engineering":
        refresh_engineering_state(state)
    else:
        state["workflows"] = copy.deepcopy(DEFAULT_ECOMMERCE_DEMO["workflows"])
        recompute_demo_metrics(state)
    return state


def _canonical(text: str) -> str:
    # 同时处理全角、大小写、Markdown 标记、空白与零宽分隔符。
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", text).casefold())


def _check_forbidden(text: str, card: dict) -> None:
    normalized = _canonical(text)
    for rule in card.get("forbidden_claims") or []:
        # 兼容「禁止宣称『A / B』」和一行一个禁词的编辑格式。
        parts = re.split(r"[/／、，,;；|｜\n]", rule)
        for part in parts:
            term = _canonical(part)
            term = re.sub(r"^(?:严禁|禁止|不得|不能|不可|避免|禁用)(?:宣称|宣传|使用|声称|承诺|出现)?", "", term)
            # 旧卡将两个宣称写为 “100% 永不卡机”，单独的绝对承诺同样拦截。
            if term and (term in normalized or (term.startswith("100永") and term[3:] in normalized)):
                raise err("CONTENT_BLOCKED", "内容命中商品事实卡禁用词，请修改文案或核对事实卡。")


def supports_live_advice(workflow_id: str) -> bool:
    return workflow_id in {_VIDEO, _MORNING, _DIAGNOSIS}


def validate_demo_request(state: dict, workflow_id: str, sku_id: str, custom_note: str = "") -> dict:
    # 兼容 IM 与工作台的既有交付物协议，sku_id 在工程包中表示来源工单号。
    if state.get("pack_slug") == "engineering":
        return work_order(state, workflow_id, sku_id)
    if not supports_live_advice(workflow_id) and workflow_id != _REPLENISHMENT:
        raise err("CONFIG_INVALID", "不支持的体验流程")
    sku = next((s for s in state.get("skus") or [] if s["sku_id"] == sku_id), None)
    if not sku:
        raise err("NOT_FOUND", "样例 SKU 不存在")
    if workflow_id != _MORNING:
        card = _ensure_card(sku)
        if workflow_id != _REPLENISHMENT and not card["verified_claims"]:
            raise err("CONFIG_INVALID", "缺少已验证卖点，请先完善商品事实卡。")
        if workflow_id == _VIDEO and not card["assets_ready"]:
            raise err("CONFIG_INVALID", "短视频缺少可用素材记录，请先完善事实卡。")
        for claim in card["verified_claims"]:
            _check_forbidden(claim, card)
        _check_forbidden(custom_note, card)
    else:
        for other in state["skus"]:
            _check_forbidden(custom_note, _ensure_card(other))
    return sku


def _validate_suggestion(text: str, card: dict) -> None:
    """自由输入只允许策划动作，参数、经营数字与承诺必须留在系统证据行。"""
    _check_forbidden(text, card)
    for claim in sorted(card.get("verified_claims") or [], key=len, reverse=True):
        text = text.replace(claim, "")
    normalized = unicodedata.normalize("NFKC", text).casefold()
    if re.search(r"\d|[$¥€£%]|[零一二三四五六七八九十百千万半两](?:元|折|年|个月|天|小时|分钟|秒|米|克|度|台|件)", normalized):
        raise err("CONTENT_BLOCKED", "新增数值没有对应的证据行，请原样引用事实卡或保留原始指标。")
    if re.search(
        r"绝对|永不|终身|第一|最佳|领先|保证|承诺|确保|无敌|最强|免费|零成本|包邮|立减|优惠|折扣|"
        r"降价|赠|附送|买送|限时|专享|返现|省下|直降|补贴|特价|满减|立省|包换|包退|"
        r"支持|可达|达到|高达|具备|拥有|能够|适用于|提升|增长|降低|下降|实测|认证|质保|抗摔|耐摔|保修|保养|"
        r"防水|防雨|抗风|防锈|坡度|快充|耐温|定位|精度|割草机|刀片|停机坪|钛合金|无边界|庭院轻享|"
        r"rtk|mini|ipx|sku|save|free|off|guarantee|discount|waterproof|lifetime|https?|javascript",
        _canonical(normalized),
    ):
        raise err("CONTENT_BLOCKED", "补充文案含未核验的商品、经营或促销宣称，请仅补充策划动作。")


def validate_demo_live_text(state: dict, workflow_id: str, sku_id: str, live_text: str) -> str:
    if not supports_live_advice(workflow_id):
        raise err("CONFIG_INVALID", "当前流程仅提供样例模板")
    sku = validate_demo_request(state, workflow_id, sku_id)
    text = live_text.strip()
    if not text or len(text) > 4000:
        raise err("CONFIG_INVALID", "模型策划建议不能为空或超过 4000 字")
    if workflow_id == _MORNING:
        for other in state["skus"]:
            _check_forbidden(text, _ensure_card(other))
    _validate_suggestion(text, sku["fact_card"] if workflow_id != _MORNING else {})
    return text


# 每个镜头分别指定事实卡中的卖点和素材序号。编辑过任一清单后不再沿用预设脚本。
_SHOTS = {
    "SKU-AM-X1": [
        (0, 2, "草坪边缘如何定位", "跟拍草坪边沿，停在遮挡位置", "对照展示定位片段，实验室精度只作字幕引用"),
        (1, 0, "这块草坪是否在作业范围内", "从庭院全景切到草地坡面", "在画面旁列出面积和坡度限制，提示先测量自家庭院"),
        (2, 1, "如何安排不同区域的割草任务", "用庭院分区问题开场", "从建图录屏切到分区示意，结尾保留操作入口"),
    ],
    "SKU-AM-BLADE6": [
        (0, 1, "如何观察刀片的使用状态", "先放大草尖切口", "分屏展示新旧刀片切口，提醒记录实际使用周期"),
        (1, 0, "更换前应核对哪些配件", "暂停在螺丝特写", "依次展示包装清单和更换片段，提示参考产品说明书"),
        (0, 0, "上次何时换过刀片", "从拆下的刀片切入", "定格刀片表面，在旁边放一张更换日期记录卡"),
    ],
    "SKU-AM-MINI": [
        (0, 0, "收纳前怎样搬动机器", "定格提起机身的动作", "回放提机片段，在型号旁保留机身重量"),
        (1, 1, "第一次建图从哪里开始", "用手机建图界面开场", "顺序展示操作录屏，保留实测条件和时间说明"),
        (0, 1, "自家庭院面积合适吗", "从建图画面提出面积问题", "定格庭院边界，请观众先核对实际使用面积"),
    ],
    "SKU-AM-GARAGE": [
        (0, 0, "户外停机坪的顶棚用什么材料", "在雨中画面圈出顶棚", "展示顶棚局部，只用事实卡标注材质和温度范围"),
        (1, 0, "检修时从哪里打开", "定格停机坪正面", "叠加翻盖位置示意，标注示意图供检修前参考"),
        (1, 0, "停放后信号接收如何核对", "从回充片段提出观众疑问", "在画面旁展示规格说明，提示结合安装环境复核"),
    ],
}


def _video(sku: dict) -> str:
    card = sku["fact_card"]
    claims, assets = card["verified_claims"], card["assets_ready"]
    name = sku["name"]
    channels = [
        ("A", "TikTok US", "查看商品页核对规格"),
        ("B", "YouTube Shorts", "收藏这段选购参考"),
        ("C", "抖店", "在评论区留下使用场景"),
    ]
    preset = _PRESETS.get(sku["sku_id"], {}).get("fact_card")
    shots = _SHOTS[sku["sku_id"]] if preset == _fact_data(card) else [
        (0, 0, "选购时看哪些细节", "从画面局部开始，定格关键部位", "拉远回到完整场景"),
        (1, 1, "使用前要核对什么", "展示原片全景，叠加使用前的问题", "按时间顺序回放片段，标出对应细节"),
        (2, 2, "这款适合你吗", "以观众提问开场，切入商品画面", "分屏展示原片和事实卡原文"),
    ]
    scripts = []
    for (label, platform, cta), (i, j, hook, opening, shot) in zip(channels, shots, strict=True):
        claim = claims[i % len(claims)]
        asset = assets[j % len(assets)]
        scripts.append(f"""### 脚本 {label} · {platform} · {name}｜{hook}
- 0–3 秒 · {opening}。开场字幕「{hook}？」
- 3–18 秒 · 取材于「{asset}」，{shot}。
- 口播与字幕逐字引用「{claim}」
- 18–24 秒 · 停在商品名与详情入口。引导语「{cta}」""")
    return f"""# {name} · 1080×1920 竖屏分镜（体验样例）

{sku['sku_id']} · 事实卡 v{card['version']} · 标注素材为样例清单，发布前需核实画面与授权。
{sku['alert_reason'] if sku['alerts'] or sku['missing'] else ''}

""" + "\n\n".join(scripts)


def _diagnosis(sku: dict) -> str:
    card = sku["fact_card"]
    claims = "\n".join(f"- {c}" for c in card["verified_claims"])
    second_day = {
        "sales_drop": "按渠道对照两期订单，标出缺少的访问、加购和成交数据。",
        "low_stock": "核对可用及在途库存，准备补货审批所需的数量与交期。",
        "high_refund": "抽查退款单据和售后反馈，汇总待澄清的商品说明。",
        "healthy": "依据事实卡准备一版商品详情文案，安排人工复核。",
        "insufficient_data": "补齐缺项并重新计算各项指标。",
    }[sku["status"]]
    return f"""# {sku['name']} · 经营诊断（体验样例）

## {sku['sku_id']} · {sku['alert_title']}
- 近 7 日样例订单 {sku['order_count']} 笔，销量 {units(sku['sales_7d_qty'])}，上周 {units(sku.get('prior_7d_qty'))}，环比 {pct(sku['sales_change_pct'])}。
- 净额 {money(sku['sales_7d_cny'])}，贡献毛利 {money(sku['margin_cny'])}，毛利率 {pct(sku['margin_pct'])}。
- 退款额 {money(sku['refund_cny'])}，退款率 {pct(sku['refund_rate_pct'])}。
- 库存 {units(sku.get('stock_qty'))}，按近 7 日日均销量估算可售天数为 {units(sku['dos_days'], '天')}。

## 事实卡 v{card['version']} 可引用卖点
{claims}

## 三天核查计划
1. 经营分析师 · {sku['alert_reason']}
2. 运营负责人 · {second_day}
3. 增长策划官 · 复查销量、退款和库存，确认后续内容是否排期。

当前证据仅覆盖样例经营数据及商品事实卡。具体原因、费用与执行安排需另行核实，未发起外部操作。"""


def _replenishment(sku: dict) -> str:
    days = sku["dos_days"]
    if days is None:
        review = "库存或近七日销量不足以核算可售天数，请先补齐数据。"
    elif days < LOW_STOCK_DAYS:
        review = f"可售天数低于 {LOW_STOCK_DAYS} 天，请优先核实在途数量与最早到货日期。"
    else:
        review = "尚未触发缺货预警，请复核采购周期后决定是否需要补货。"
    return f"""# 补货申请 · {sku['name']}（体验样例）

- 商品编号 {sku['sku_id']} · 全店近 7 日销量 {units(sku['sales_7d_qty'])}
- 库存 {units(sku.get('stock_qty'))} · 按近 7 日日均销量预计可售 {units(days, '天')}

## 请采购负责人核对
{review}
在途数量、采购周期、安全库存、拟补数量和预算均待确认。尚未向供应商下单。"""


def _morning(state: dict) -> str:
    metrics = state["metrics"]
    rows, actions = [], []
    for sku in state["skus"]:
        row = [
            sku["sku_id"], units(sku["sales_7d_qty"]), money(sku["sales_7d_cny"]),
            pct(sku["sales_change_pct"]), pct(sku["margin_pct"]), pct(sku["refund_rate_pct"]),
            units(sku.get("stock_qty")), units(sku["dos_days"], "天"),
        ]
        rows.append("| " + " | ".join(row) + " |")
        if sku["alerts"] or sku["missing"]:
            actions.append(f"- {sku['sku_id']} · {sku['alert_title']}。{sku['alert_reason']}")
    actions.extend(f"- 待核对项 · {missing}" for missing in metrics["missing"])
    recommendations = "\n".join(actions) or "暂无触发预警的商品。"
    table = "\n".join(rows)
    return f"""# 全渠道经营晨报（体验样例）

## 近 7 日经营总览
- {metrics['channel_count']} 个渠道，{metrics['order_count']} 笔订单，销量 {units(metrics['sales_7d_qty'])}。
- 净销售额 {money(metrics['sales_7d_cny'])}，贡献毛利 {money(metrics['margin_cny'])}，毛利率 {pct(metrics['margin_pct'])}。
- 退款额 {money(metrics['refund_cny'])}，退款率 {pct(metrics['refund_rate_pct'])}，触发预警的 SKU 共 {metrics['alert_skus']} 个。

## 库存与销售
| SKU | 销量 | 净额 | 销量环比 | 毛利率 | 退款率 | 库存 | 可售天数 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
{table}

## 待核查及处置建议
{recommendations}

金额按样例订单人民币净额和贡献毛利汇总，退款率按退款额除以净销售额计算。
可售天数按库存除以近 7 日日均销量向下取整。低于 {LOW_STOCK_DAYS} 天、退款率高于 {HIGH_REFUND_PCT}% 或销量环比不高于 {SALES_DROP_PCT}% 时预警。
同一 SKU 命中多项只计一次。未自动停投、下单或调整排期。"""


def _metrics_snapshot(state: dict, workflow_id: str, sku_id: str) -> dict:
    if state.get("pack_slug") == "engineering":
        return {"source": "样例项目工单", "work_order": copy.deepcopy(work_order(state, workflow_id, sku_id))}
    keys = ("sku_id", "name", "stock_qty", "prior_7d_qty", "sales_7d_qty", "sales_7d_cny",
            "margin_cny", "margin_pct", "refund_cny", "refund_rate_pct", "sales_change_pct",
            "dos_days", "order_count", "alerts", "status", "alert_title", "alert_reason", "missing")
    all_skus = workflow_id == _MORNING
    return copy.deepcopy({
        "source": "近 7 日样例订单、库存和前 7 日件数",
        "metrics": state["metrics"] if all_skus else {},
        "skus": [{key: s.get(key) for key in keys} for s in state["skus"] if all_skus or s["sku_id"] == sku_id],
        "orders": [order for order in state.get("recent_orders") or [] if all_skus or order.get("sku_id") == sku_id],
    })


def _template(item: dict) -> str:
    snapshot = item["metrics_snapshot"]
    if "work_order" in snapshot:
        return engineering_template(item)
    if item["workflow_id"] == _MORNING:
        return _morning(snapshot)
    if item["workflow_id"] == _REPLENISHMENT:
        return _replenishment(snapshot["skus"][0])
    sku = dict(snapshot["skus"][0], fact_card=item["fact_card_snapshot"])
    return _video(sku) if item["workflow_id"] == _VIDEO else _diagnosis(sku)


def _payload_hash(item: dict) -> str:
    fields = ("id", "workflow_id", "sku_id", "revision", "content", "title", "target",
              "fact_card_snapshot", "metrics_snapshot", "generation_mode", "custom_note")
    return _sha256({key: item.get(key) for key in fields})


def _validate_content(state: dict | None, item: dict, content: str) -> None:
    card = item.get("fact_card_snapshot") or {}
    if item["workflow_id"] == _MORNING:
        for sku in (state or {}).get("skus", []):
            _check_forbidden(content, _ensure_card(sku))
    else:
        _check_forbidden(content, card)
    # 可信明细只能逐行原样复用。改稿与模型附言共用额外文案校验。
    template = _template(item)
    if content == template:
        return
    if "work_order" in item["metrics_snapshot"] or item["workflow_id"] == _REPLENISHMENT:
        # 可改跟进动作与备注，保留原始证据行，避免改稿变更工程量、库存或项目归属。
        evidence = template.split("\n\n## ", 1)[0]
        if not content.startswith(evidence + "\n"):
            raise err("CONTENT_BLOCKED", "请完整保留体验样例标题和原始数据行，仅修改核对意见。")
        return
    source = {line.strip() for line in template.splitlines()}
    changed = [line for line in content.splitlines() if line.strip() not in source]
    _validate_suggestion("\n".join(changed), card)
    if "体验样例" not in content:
        raise err("CONTENT_BLOCKED", "请保留体验样例标识。")
    if item["workflow_id"] == _VIDEO:
        if any(content.count(f"### 脚本 {letter}") != 1 for letter in "ABC"):
            raise err("CONTENT_BLOCKED", "请保留三版分镜。")
    if card and not any(claim in content for claim in card["verified_claims"]):
        raise err("CONTENT_BLOCKED", "请保留事实卡引用。")


def validate_demo_deliverable(state: dict | None, item: dict) -> None:
    if not item.get("metrics_snapshot") or item.get("payload_hash") != _payload_hash(item):
        raise err("PACK_STATE_CONFLICT", "稿件内容或来源快照已变化，请重新生成。", status=409)
    if state is not None:
        source = validate_demo_request(state, item["workflow_id"], item["sku_id"])
        if _metrics_snapshot(state, item["workflow_id"], item["sku_id"]) != item["metrics_snapshot"]:
            raise err("PACK_STATE_CONFLICT", "样例业务数据已变化，请重新生成。", status=409)
        if item["workflow_id"] != _MORNING and source.get("fact_card") != item["fact_card_snapshot"]:
            raise err("PACK_STATE_CONFLICT", "商品事实卡已变更，请重新生成。", status=409)
    _validate_content(state, item, item["content"])


def build_initial_demo_state(slug: str = "ai-hardware") -> dict[str, Any]:
    if slug == "engineering":
        state = initial_engineering_state()
        state["deliverables"] = [
            generate_demo_deliverable(
                state=state, workflow_id=row["workflow_id"], sku_id=row["id"], actor_name="项目助理",
            )
            for row in state["work_orders"] if row["status"] in ("材料未齐", "待验收")
        ]
    elif slug == "ai-hardware":
        state = copy.deepcopy(DEFAULT_ECOMMERCE_DEMO)
        state["deliverables"] = [generate_demo_deliverable(
            state=state, workflow_id=_DIAGNOSIS, actor_name="经营分析师 + 增长策划官",
        )]
    else:
        raise err("NOT_FOUND", "该行业包尚未提供体验样例")
    state["updated_at"] = state["deliverables"][0]["created_at"]
    return state


def generate_demo_deliverable(
    *,
    state: dict[str, Any],
    workflow_id: str,
    sku_id: str = "SKU-AM-X1",
    custom_note: str = "",
    actor_name: str = "行业包数字员工",
    live_ai_content: str = "",
) -> dict[str, Any]:
    refresh_demo_state(state)
    source = validate_demo_request(state, workflow_id, sku_id, custom_note)
    workflow = next(w for w in state["workflows"] if w["id"] == workflow_id)
    now = _now()
    item = {
        "id": f"DEMO-TASK-{uuid.uuid4().hex[:16].upper()}",
        "workflow_id": workflow_id,
        "sku_id": sku_id,
        "sku_name": source["name"] if workflow_id != _MORNING else "全渠道商品",
        "title": f"【体验样例】{sku_id + ' ' if workflow_id != _MORNING else ''}{workflow['name']}",
        "target": sku_id if workflow_id != _MORNING else f"全渠道经营看板 · {len(state['skus'])} SKU",
        "actor_name": actor_name,
        "status": "WAITING_APPROVAL",
        "revision": 1,
        "generation_mode": "live_ai" if live_ai_content.strip() else "template",
        "fact_card_snapshot": copy.deepcopy(source.get("fact_card")) if workflow_id != _MORNING else None,
        "metrics_snapshot": _metrics_snapshot(state, workflow_id, sku_id),
        "custom_note": custom_note.strip(),
        "note": "",
        "decided_by": "",
        "decided_at": "",
        "im_channel_id": "",
        "im_message_id": "",
        "is_demo_sample": True,
        "created_at": now,
        "updated_at": now,
    }
    item["content"] = _template(item)
    if item["custom_note"] and not supports_live_advice(workflow_id):
        item["content"] += "\n\n## 发起人补充说明（待核对）\n" + item["custom_note"]
    if live_ai_content.strip():
        text = validate_demo_live_text(state, workflow_id, sku_id, live_ai_content)
        item["content"] += "\n\n## 模型策划建议\n" + text
    _validate_content(state, item, item["content"])
    item["payload_hash"] = _payload_hash(item)
    item["history"] = [{
        "revision": 1, "status": "WAITING_APPROVAL", "payload_hash": item["payload_hash"],
        "note": "首次生成，等待负责人哈希锁审批", "at": now,
    }]
    return item


def revise_demo_deliverable(
    item: dict[str, Any], new_content: str, reason: str = "", *, state: dict | None = None,
) -> dict[str, Any]:
    if item.get("status") == "INVALIDATED":
        raise err("PACK_STATE_CONFLICT", "原稿已作废，请重新生成。", status=409)
    validate_demo_deliverable(state, item)
    _validate_content(state, item, new_content)
    now = _now()
    hist = item["history"]
    hist[-1]["content"] = item["content"]
    if hist[-1]["status"] == "WAITING_APPROVAL":
        hist[-1].update(status="INVALIDATED", note="因改稿自动作废，原哈希锁定失效。")
    item.update(revision=item["revision"] + 1, content=new_content, status="WAITING_APPROVAL",
                note=reason.strip(), decided_by="", decided_at="", updated_at=now)
    item["payload_hash"] = _payload_hash(item)
    hist.append({
        "revision": item["revision"], "status": "WAITING_APPROVAL",
        "payload_hash": item["payload_hash"], "note": reason.strip() or "修订后重新提交审批", "at": now,
    })
    return item


def decide_demo_deliverable(
    item: dict[str, Any],
    *,
    decision: str,
    decided_by: str,
    payload_hash: str = "",
    note: str = "",
    state: dict | None = None,
) -> tuple[bool, str]:
    if decision not in {"approve", "reject"} or item.get("status") != "WAITING_APPROVAL":
        return False, f"当前状态为 {item.get('status')}，无法执行该审批"
    if not payload_hash or payload_hash != item.get("payload_hash"):
        return False, "缺少当前版本哈希或旧审批已失效，请刷新查看最新版后再审批"
    try:
        validate_demo_deliverable(state, item)
    except ArgiError as exc:
        return False, exc.message
    now = _now()
    status = "APPROVED" if decision == "approve" else "REJECTED"
    item.update(status=status, decided_by=decided_by, decided_at=now, updated_at=now,
                note=note.strip() or ("负责人已批准" if decision == "approve" else "已驳回，请按意见修改后重审"))
    item["history"][-1].update(status=status, note=f"{decided_by} · {item['note']}", at=now)
    return True, "ok"
