"""跨境电商行业包 · 一键体验 Demo 引擎（显式标注「体验样例数据」）。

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
import uuid
from datetime import UTC, datetime
from typing import Any


def _now() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _sha256(payload: dict[str, Any]) -> str:
    raw = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


DEFAULT_ECOMMERCE_DEMO: dict[str, Any] = {
    "pack_slug": "ai-hardware",
    "pack_name": "跨境电商行业包（AI 硬件出海）",
    "is_demo_sample": True,
    "sample_badge": "体验样例模式 · 预置仿真经营数据，非真实店铺成交",
    "brand_name": "ArgiMow 智能硬件出海事业部（示例）",
    "channels": ["WooCommerce 北美站", "TikTok Shop US", "抖店品牌旗舰店", "Amazon DE"],
    "kpis": [
        {
            "id": "net_sales",
            "label": "近 7 日净销售额",
            "value": "¥284,600",
            "sub": "折合 $39,520 · 环比 -11.4%",
            "trend": "down",
            "highlight": True,
        },
        {
            "id": "margin",
            "label": "贡献毛利（含退货/履约）",
            "value": "¥96,760",
            "sub": "综合毛利率 34.0%",
            "trend": "flat",
        },
        {
            "id": "refund_rate",
            "label": "全渠道退货率",
            "value": "4.8%",
            "sub": "口径：退款额 / 净销售额",
            "trend": "warn",
        },
        {
            "id": "alert_skus",
            "label": "AI 预警待处理 SKU",
            "value": "2 个",
            "sub": "1 个销量骤降 · 1 个库存告急",
            "trend": "alert",
        },
    ],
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
            "status": "就绪 · 已挂载品牌词库",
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
            "status": "物理红线守卫开启",
        },
    ],
    "skus": [
        {
            "sku_id": "SKU-AM-X1",
            "name": "ArgiMow X1 无边界 RTK 智能割草机（主机）",
            "category": "核心主机",
            "price": "$1,299",
            "sales_7d_qty": 112,
            "sales_7d_cny": 198240,
            "sales_change_pct": -34.2,
            "margin_pct": 36.2,
            "refund_rate_pct": 3.4,
            "stock_qty": 448,
            "dos_days": 28,
            "status": "sales_drop",
            "alert_title": "近 7 日销量环比下滑 34.2%",
            "alert_reason": "TikTok US 站外达人视频曝光量下跌 48%，且竞品 Luba 2 限时降价 $150，导致独立站加购转化率从 4.1% 降至 2.6%。",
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
            "sales_7d_qty": 346,
            "sales_7d_cny": 48440,
            "sales_change_pct": 22.8,
            "margin_pct": 58.5,
            "refund_rate_pct": 1.1,
            "stock_qty": 295,
            "dos_days": 6,
            "status": "low_stock",
            "alert_title": "美东仓可售仅剩 6 天（安全线 14 天）",
            "alert_reason": "老客复购与订阅续费环比增长 22.8%，建议立即暂停该 SKU 站外引流素材排期并触发空运补货审批。",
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
            "sales_7d_qty": 38,
            "sales_7d_cny": 12960,
            "sales_change_pct": -6.5,
            "margin_pct": 29.4,
            "refund_rate_pct": 8.9,
            "stock_qty": 210,
            "dos_days": 38,
            "status": "high_refund",
            "alert_title": "退货率 8.9% 高于警戒线（5.0%）",
            "alert_reason": "售后工单 Top1 原因：62% 退单用户反馈首次 App 建图引导步骤偏长，建议补拍 60 秒开箱首配短视频挂商详首图。",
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
            "sales_7d_qty": 64,
            "sales_7d_cny": 24960,
            "sales_change_pct": 9.4,
            "margin_pct": 41.0,
            "refund_rate_pct": 2.1,
            "stock_qty": 280,
            "dos_days": 31,
            "status": "healthy",
            "alert_title": "经营健康 · 适合与主机捆绑加购",
            "alert_reason": "搭配 X1 主机结账页加购率达 34%，毛利稳健。",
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
        {"order_id": "WOO-US-98412", "channel": "WooCommerce 北美站", "sku_id": "SKU-AM-X1", "qty": 1, "net_cny": 9280, "margin_cny": 3420, "attribution": "YT-SHORTS-041", "status": "已履约"},
        {"order_id": "TT-US-55108", "channel": "TikTok Shop US", "sku_id": "SKU-AM-BLADE6", "qty": 3, "net_cny": 640, "margin_cny": 378, "attribution": "TT-HOOK-B02", "status": "已履约"},
        {"order_id": "DY-CN-31094", "channel": "抖店品牌旗舰店", "sku_id": "SKU-AM-X1", "qty": 1, "net_cny": 8999, "margin_cny": 3210, "attribution": "DY-LIVE-1225", "status": "待发货"},
        {"order_id": "AMZ-DE-77219", "channel": "Amazon DE", "sku_id": "SKU-AM-MINI", "qty": 1, "net_cny": 5020, "margin_cny": 1390, "attribution": "自然搜索", "status": "退货中"},
        {"order_id": "WOO-US-98409", "channel": "WooCommerce 北美站", "sku_id": "SKU-AM-GARAGE", "qty": 2, "net_cny": 2140, "margin_cny": 890, "attribution": "主机捆绑加购", "status": "已履约"},
        {"order_id": "TT-US-55091", "channel": "TikTok Shop US", "sku_id": "SKU-AM-BLADE6", "qty": 2, "net_cny": 428, "margin_cny": 252, "attribution": "老客订阅续费", "status": "已履约"},
    ],
    "workflows": [
        {
            "id": "sales_drop_diagnosis",
            "name": "销量异常诊断 + 营销反击方案",
            "owner_role": "经营分析师 + 增长策划官",
            "badge": "最常用 · 推荐先试",
            "summary": "自动定位销量下滑根因、校验商品事实卡卖点，输出 3 天可执行营销反击计划与预算测算，并进入哈希锁审批。",
            "steps": ["拉取近 7 日订单与转化漏斗", "AI 诊断下跌原因与竞品差异", "生成可执行营销反击方案", "人工/IM 哈希锁审批交付"],
        },
        {
            "id": "short_video_pack",
            "name": "SKU 卖点文案 + 3 版短视频分镜脚本",
            "owner_role": "短视频分镜导演 + 合规审批官",
            "badge": "CC-01 内容闭环",
            "summary": "严格依据授权事实卡，一次性产出 3 条不重复 1080×1920 竖屏分镜脚本（钩子 A/B、镜头画面、口播字幕、多平台适配与禁词红线自检）。",
            "steps": ["核验 SKU 事实卡与实拍素材", "生成 3 组差异化短视频分镜", "合规红线自动筛查打标", "推送 Argi IM 审批后交付发布包"],
        },
        {
            "id": "daily_morning_brief",
            "name": "每日全渠道经营晨报 & 缺货停投预警",
            "owner_role": "经营分析师 + 合规审批官",
            "badge": "EC-01 经营闭环",
            "summary": "确定性口径汇总全渠道净额、退货率与贡献毛利；发现可售天数 < 7 天 SKU 时自动建议暂停站外投流排期。",
            "steps": ["按法人与店铺汇总昨日净额/毛利", "扫描退货率与可售天数异常", "生成停投排期与补货建议卡", "人工审批确认执行并归档报告"],
        },
    ],
    "deliverables": [],
}


def build_initial_demo_state() -> dict[str, Any]:
    state = copy.deepcopy(DEFAULT_ECOMMERCE_DEMO)
    now = _now()
    # 预置 1 条待审批示范单，让用户打开就能直接看到完整交付物和「推 IM 审批 / 批准 / 改稿重审」闭环
    seed_item = generate_demo_deliverable(
        state=state,
        workflow_id="sales_drop_diagnosis",
        sku_id="SKU-AM-X1",
        custom_note="请重点针对北美竞品降价 $150 给出不打价格战的组合反击方案（含耗材订阅捆绑）。",
        actor_name="经营分析师 + 增长策划官",
    )
    seed_item["id"] = "DEMO-TASK-X1-001"
    seed_item["created_at"] = now
    seed_item["updated_at"] = now
    state["deliverables"] = [seed_item]
    state["updated_at"] = now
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
    skus = state.get("skus") or []
    sku = next((s for s in skus if s["sku_id"] == sku_id), skus[0] if skus else {})
    fact = sku.get("fact_card") or {}
    claims = fact.get("verified_claims") or []
    forbidden = fact.get("forbidden_claims") or []
    assets = fact.get("assets_ready") or []
    note_line = f"\n> **业务补充要求**：{custom_note.strip()}\n" if custom_note.strip() else ""

    if live_ai_content.strip():
        content = live_ai_content.strip()
        title_map = {
            "sales_drop_diagnosis": f"【体验样例】{sku.get('sku_id')} 销量下跌诊断与营销反击方案",
            "short_video_pack": f"【体验样例】{sku.get('sku_id')} 卖点文案与 3 版短视频分镜脚本",
            "daily_morning_brief": "【体验样例】全渠道每日经营晨报与缺货停投建议",
        }
        title = title_map.get(workflow_id, f"【体验样例】{sku.get('sku_id')} 行业包交付报告")
        target = f"北美/欧洲/国内多渠道 · {sku.get('sku_id')}"
    elif workflow_id == "short_video_pack":
        title = f"【体验样例】{sku.get('sku_id')} 卖点文案与 3 版短视频分镜脚本"
        target = f"YouTube Shorts / TikTok US / 抖店 · {sku.get('sku_id')}"
        claims_md = "\n".join(f"- ✅ {c}" for c in claims)
        forbid_md = "\n".join(f"- 🚫 {c}" for c in forbidden)
        assets_md = "、".join(assets) or "实拍主素材包"
        content = f"""# {sku.get('name')} — 多渠道短视频内容与分镜交付包（体验样例）

> **⚠️ 样例声明**：本交付稿基于预置体验样例 SKU 事实卡生成，需经负责人哈希锁审批通过后方可导出或进入发布排期。{note_line}

## 一、事实卡证据核验与红线自检（已通过合规初筛）
**引用已验证卖点（禁止脱离证据自由发挥）**：
{claims_md}

**严格规避的禁止宣称红线**：
{forbid_md}

**已绑定授权实拍素材**：{assets_md}

---

## 二、3 组差异化 1080×1920 竖屏短视频分镜脚本（钩子 A/B）

### 脚本 A · 痛点反差型（主投 TikTok US · 28 秒）
- **0–3s 黄金钩子**：画面对比“大太阳下埋边界线满头大汗” vs “躺椅喝咖啡手机点一下开割”｜口播：`Still burying perimeter wires in 2026? Stop wasting your weekend.`
- **4–14s 核心证据**：展示实拍 RTK + 视觉建图画面，字幕弹出实测精度 `±2cm` 与 `45° 坡度轻松爬坡`。
- **15–23s 场景打消顾虑**：淋水实测 `IPX6 整机防水` + 雨天自动回充进防雨停机坪。
- **24–28s 转化 CTA**：`Bundle X1 + 1-Year Titanium Blades & Save $120 — Link in bio.`

### 脚本 B · 硬核实测型（主投 YouTube Shorts · 32 秒）
- **0–3s 钩子**：激光尺实测草坪边沿裁切齐整度｜口播：`Can a wire-free robot mower really hold 2cm accuracy under trees?`
- **4–18s 连续实拍**：树荫下 RTK+视觉融合不丢星实测 + 手机 App 分区设置前后院割草高度。
- **19–27s 耗材价值锚点**：3 分钟免拆机更换钛合金刀片特写，算清一年省下外包草坪养护费 `$1,800+`。
- **28–32s CTA**：引导评论区领取《美式庭院适配自测表》并跳转独立站。

### 脚本 C · 老客复购/组合促销型（主投抖店 & 独立站再营销 · 25 秒）
- **0–3s 钩子**：展示换新钛合金刀片前后草尖切口对比｜口播：「草尖发黄不是割草机不行，是你的刀片超过 90 天没换了！」
- **4–16s 卖点拆解**：主机 3 分钟换刀片 + 购主机送防雨停机坪限时礼遇（替代直接降价伤品牌）。
- **17–25s 转化动作**：引导点击下方小黄车/独立站组合套装（主机 + 季度刀片订阅）。

---

## 三、多平台发布元数据与合规披露
| 平台 | 推荐标题 | 标签 | 渠道动作 |
| :--- | :--- | :--- | :--- |
| **YouTube Shorts** | Wire-Free Lawn Care in 8 Mins? ArgiMow X1 Real Test (±2cm RTK) | `#SmartHome #LawnCare #RobotMower #ArgiMow` | 待审批通过后走官方 OAuth 私密上传复核 |
| **TikTok Shop US** | Stop burying lawn wires! Watch this 45° slope test | `#LawnTok #SmartGarden #TechFinds` | 审批通过后生成差异化发布包 |
| **抖店短视频** | 不用埋线！1500㎡庭院45°坡实测，下班回家草坪自己割好了 | `#智能割草机 #庭院好物 #AI硬件` | 严禁模拟登录，审批后导出人工发布包回填链接 |
"""
    elif workflow_id == "daily_morning_brief":
        title = "【体验样例】全渠道每日经营晨报与缺货停投建议"
        target = "全渠道经营看板 · 4 店铺 · 4 SKU"
        rows_md = "\n".join(
            f"| {s['sku_id']} | {s['name'][:18]} | {s['sales_7d_qty']} | ¥{s['sales_7d_cny']:,} | {s['sales_change_pct']:+.1f}% | {s['margin_pct']:.1f}% | {s['dos_days']}天 |"
            for s in skus
        )
        content = f"""# 全渠道每日经营晨报（体验样例 · 口径已锁死）

> **⚠️ 样例声明**：本晨报使用体验样例订单与库存数据按确定性财务口径汇总（退货率 = 退款金额 / 净销售额；汇率按订单日锁定）。{note_line}

## 一、核心经营总览（近 7 日）
- **全渠道净销售额**：**¥284,600**（折合 `$39,520`，环比 `-11.4%`）
- **贡献毛利**：**¥96,760**（综合毛利率 `34.0%`，已扣除平台佣金、头程与尾程履约、退货折损）
- **综合退货率**：**4.8%**（整体可控，但 `SKU-AM-MINI` 偏高达 `8.9%` 需专项处理）

## 二、分 SKU 经营与库存健康表
| SKU | 商品名称 | 7日销量 | 7日净额 | 环比 | 毛利率 | 可售天数 |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
{rows_md}

## 三、AI 识别出的 3 项必须今日拍板的动作
1. **🔴 立即执行 · 库存告急自动停投（`SKU-AM-BLADE6`）**
   - 美东仓仅剩 295 盒（可售 **6 天**，低于 14 天安全线）。
   - **建议审批动作**：今日起自动暂停该 SKU 站外达人投流与短视频排期（保留老客订阅自动续费库存），同时发起 2,000 盒空运补货单。
2. **🟠 重点抢救 · 主力主机止跌反击（`SKU-AM-X1`）**
   - 销量环比下跌 **-34.2%**，主因站外短视频曝光断档 + 竞品降价 `$150`。
   - **建议审批动作**：批准「主机 + 1 年钛合金刀片订阅 + 防雨停机坪」增值组合方案，并投放 3 支新实拍短视频。
3. **🟡 体验降退 · 降低入门款退货率（`SKU-AM-MINI`）**
   - 退货率 `8.9%`（62% 集中在首配建图困惑）。
   - **建议审批动作**：在商详首图与发货包裹卡片补挂「60 秒极速建图短视频二维码」，目标 14 天内将退货率压降至 `4.5%` 以下。
"""
    else:
        title = f"【体验样例】{sku.get('sku_id')} 销量下跌诊断与营销反击方案"
        target = f"WooCommerce 北美站 / TikTok US · {sku.get('sku_id')}"
        claims_md = "\n".join(f"- ✅ {c}" for c in claims)
        content = f"""# {sku.get('name')} — 销量异常诊断与 72 小时营销反击方案（体验样例）

> **⚠️ 样例声明**：本诊断报告基于预置体验样例 SKU 与订单数据生成，审批通过后可同步至项目交付物与 Argi IM 执行群。{note_line}

## 一、核心异常定位
- **监控指标**：近 7 日销量 `{sku.get('sales_7d_qty')} 台`（净额 `¥{sku.get('sales_7d_cny', 0):,}`），环比 **{sku.get('sales_change_pct', 0):+.1f}%**；当前库存 `{sku.get('stock_qty')} 台`（可售 `{sku.get('dos_days')} 天`，货源充足）。
- **AI 归因结论**：{sku.get('alert_reason')}
- **利润安全垫**：当前单品贡献毛利 `{sku.get('margin_pct')}%`，不建议直接跟随竞品裸降 `$150`（会直接吞噬 `11.5%` 净毛利），应改为**「高毛利配件/耗材捆绑 + 内容重新起量」**。

## 二、基于商品事实卡的核心反击卖点（严守合规红线）
{claims_md}

## 三、72 小时可执行反击排期
| 阶段 | 执行动作 | 负责数字员工 / 角色 | 预期目标 |
| :--- | :--- | :--- | :--- |
| **Day 1（今日）** | 上线「买 X1 送 1 年份钛合金刀片订阅 + 停机坪 5 折加购」独立站着陆页（综合成本仅 `$38`，用户感知价值 `$165`） | 增长策划官 + 李娜（运营） | 独立站加购率从 `2.6%` 恢复至 `3.8%+` |
| **Day 1–2** | 审批并发布 3 支差异化竖屏实测短视频（痛点埋线对比 / 树荫 ±2cm RTK 实测 / 45° 坡度挑战），覆盖 YouTube Shorts + TikTok US | 短视频分镜导演 + 合规审批官 | 72h 站外自然+投流曝光回升 `+60%` |
| **Day 3** | 按 7 天点击 / 1 天浏览 UTM 归因复盘单品 ROI，并向管理层推送经营晨报 | 经营分析师 + 陈静（财务） | 贡献毛利率稳守 `33%` 以上，日销回升至 `22+ 台/日` |

## 四、需负责人审批确认事项
- [ ] 批准「价值捆绑替代裸降价」促销策略（毛利底线 `≥33%`）
- [ ] 批准预算 `$1,200` 用于 3 支达人/自营短视频加热测流
- [ ] 批准同步推至 Argi IM 项目群启动分工执行
"""

    tid = f"DEMO-TASK-{uuid.uuid4().hex[:6].upper()}"
    now = _now()
    revision = 1
    hash_input = {
        "id": tid,
        "workflow_id": workflow_id,
        "sku_id": sku.get("sku_id", ""),
        "revision": revision,
        "content": content,
    }
    payload_hash = _sha256(hash_input)
    return {
        "id": tid,
        "workflow_id": workflow_id,
        "sku_id": sku.get("sku_id", ""),
        "sku_name": sku.get("name", ""),
        "title": title,
        "target": target,
        "actor_name": actor_name,
        "status": "WAITING_APPROVAL",
        "revision": revision,
        "payload_hash": payload_hash,
        "content": content,
        "note": "",
        "decided_by": "",
        "decided_at": "",
        "im_channel_id": "",
        "im_message_id": "",
        "is_demo_sample": True,
        "created_at": now,
        "updated_at": now,
        "history": [
            {
                "revision": revision,
                "status": "WAITING_APPROVAL",
                "payload_hash": payload_hash,
                "note": "首次生成，等待负责人哈希锁审批",
                "at": now,
            }
        ],
    }


def revise_demo_deliverable(item: dict[str, Any], new_content: str, reason: str = "") -> dict[str, Any]:
    now = _now()
    old_rev = int(item.get("revision") or 1)
    # 标记旧版本哈希作废
    hist = list(item.get("history") or [])
    if hist and hist[-1].get("status") == "WAITING_APPROVAL":
        hist[-1]["status"] = "INVALIDATED"
        hist[-1]["note"] = f"因改稿自动作废（原哈希锁定失效）"
    new_rev = old_rev + 1
    new_hash = _sha256(
        {
            "id": item["id"],
            "workflow_id": item["workflow_id"],
            "sku_id": item.get("sku_id", ""),
            "revision": new_rev,
            "content": new_content,
        }
    )
    hist.append(
        {
            "revision": new_rev,
            "status": "WAITING_APPROVAL",
            "payload_hash": new_hash,
            "note": reason.strip() or f"修订第 {new_rev} 版，重新锁定 SHA-256 哈希待审",
            "at": now,
        }
    )
    item["revision"] = new_rev
    item["payload_hash"] = new_hash
    item["content"] = new_content
    item["status"] = "WAITING_APPROVAL"
    item["note"] = reason.strip()
    item["decided_by"] = ""
    item["decided_at"] = ""
    item["updated_at"] = now
    item["history"] = hist
    return item


def decide_demo_deliverable(
    item: dict[str, Any],
    *,
    decision: str,
    decided_by: str,
    payload_hash: str = "",
    note: str = "",
) -> tuple[bool, str]:
    if item.get("status") != "WAITING_APPROVAL":
        return False, f"当前状态为 {item.get('status')}，不可重复审批"
    if payload_hash and payload_hash != item.get("payload_hash"):
        return False, "草稿内容已发生修改，旧审批哈希已失效，请刷新查看最新版后再审批"
    now = _now()
    new_status = "APPROVED" if decision == "approve" else "REJECTED"
    item["status"] = new_status
    item["decided_by"] = decided_by
    item["decided_at"] = now
    item["note"] = note.strip() or ("负责人已批准，准予交付执行" if decision == "approve" else "已驳回，请按意见修改后重审")
    item["updated_at"] = now
    hist = list(item.get("history") or [])
    if hist:
        hist[-1]["status"] = new_status
        hist[-1]["note"] = f"{decided_by}：{item['note']}"
        hist[-1]["at"] = now
    item["history"] = hist
    return True, "ok"
