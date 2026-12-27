"""三层独立模型管理、个人/企业自有 API（BYOK）解耦与多模型/多模态策略路由器（Batch 2 · #6）。

三层解耦架构：
1. 第一层 · 模型来源（计费归属完全独立）：
   - `platform` -> 平台提供模型（消耗平台积分，billing_source='platform_credits'）
   - `tenant`   -> 企业自有 API（租户管理员配置，企业自担费用，billing_source='tenant_byok'，免扣平台积分）
   - `personal` -> 个人自有 API / BYOK（用户自配 Key，用户自担费用，billing_source='user_byok'，0 积分可用）
2. 第二层 · 多模型调度策略：
   - `auto`（智能自动）/ `cost`（成本优先）/ `quality`（质量优先）/ `speed`（速度优先）
   - `manual`（手动指定模型）/ `custom`（自定义多模态分工组合）
3. 第三层 · 多模态能力分工：
   - `text_chat` / `deep_reasoning` / `vision_image` / `video` / `audio_speech` / `embedding`

硬性验收红线：
- 普通用户即使积分为 0，只要配置了可用的个人 API（或所属企业启用了企业自有 API），全链路可正常对话、调用数字员工和执行任务；
- 个人/企业 API 未配置或调用失败时必须明确报错提示，未经用户显式开启 `allow_platform_fallback` 绝不静默切换到平台付费积分模型。
"""
from __future__ import annotations

import threading
import time
import uuid
from typing import Any

from app.core.errors import err
from app.core.rbac import DEFAULT_TENANT_ID

STRATEGY_CATALOG: list[dict[str, str]] = [
    {"id": "auto", "name": "智能自动选择", "desc": "按任务复杂度自动匹配性价比或深度推理模型"},
    {"id": "cost", "name": "成本优先", "desc": "优先选择单价最低、低倍率或免费/轻量模型"},
    {"id": "quality", "name": "质量优先", "desc": "优先选择旗舰推理/长文高质模型（如 R1 / Pro / Claude / GPT-4o）"},
    {"id": "speed", "name": "速度优先", "desc": "优先选择极速响应模型（如 Flash / Mini / Turbo / Haiku）"},
    {"id": "manual", "name": "手动指定模型", "desc": "始终使用你明确选定的单个模型"},
    {"id": "custom", "name": "自定义多模态组合", "desc": "按文本、推理、读图生图、视频、语音、向量分别绑定不同模型"},
]

MULTIMODAL_SLOTS_META: list[dict[str, str]] = [
    {"id": "text_chat", "name": "文本对话与日常协作", "desc": "常规问答、文案起草、工具调用与数字员工回复"},
    {"id": "deep_reasoning", "name": "深度推理与复杂规划", "desc": "多步代码、商业分析、多智能体主控拆解"},
    {"id": "vision_image", "name": "图片理解与图像生成", "desc": "商品图识别、截图诊断、营销海报/封面生成"},
    {"id": "video", "name": "视频理解与分镜生成", "desc": "短视频脚本、画面拆解与多模态视频任务"},
    {"id": "audio_speech", "name": "语音识别与语音合成", "desc": "ASR 语音转文字、口播配音与会议纪要"},
    {"id": "embedding", "name": "向量模型与知识检索", "desc": "三层知识库语义检索与项目文档召回"},
]

# 内网代理动态路由表（供 Hermes 容器经 /internal/llm/v1/* 动态走个人/企业/策略模型，容器内依然零真实 Key）
_ROUTE_LOCK = threading.Lock()
_DYNAMIC_ROUTES: dict[str, dict[str, Any]] = {}
_ROUTE_TTL_S = 1800.0


def register_dynamic_proxy_route(route: dict[str, Any]) -> str:
    """注册一次短期动态上游路由句柄，返回给 Hermes 的虚拟模型名 `route::<token>`。"""
    token = f"route::{uuid.uuid4().hex[:16]}"
    now = time.time()
    entry = {
        "base_url": str(route.get("base_url") or "").rstrip("/"),
        "api_key": str(route.get("api_key") or ""),
        "model": str(route.get("model") or ""),
        "provider_id": str(route.get("provider_id") or ""),
        "billing_source": str(route.get("billing_source") or "platform_credits"),
        "user_id": str(route.get("user_id") or ""),
        "tenant_id": str(route.get("tenant_id") or DEFAULT_TENANT_ID),
        "expires_at": now + _ROUTE_TTL_S,
    }
    with _ROUTE_LOCK:
        # 顺手清理过期句柄
        expired = [k for k, v in _DYNAMIC_ROUTES.items() if float(v.get("expires_at") or 0) < now]
        for k in expired:
            _DYNAMIC_ROUTES.pop(k, None)
        _DYNAMIC_ROUTES[token] = entry
    return token


def lookup_dynamic_proxy_route(model_alias: str) -> dict[str, Any] | None:
    if not model_alias or not model_alias.startswith("route::"):
        return None
    now = time.time()
    with _ROUTE_LOCK:
        entry = _DYNAMIC_ROUTES.get(model_alias)
        if not entry:
            return None
        if float(entry.get("expires_at") or 0) < now:
            _DYNAMIC_ROUTES.pop(model_alias, None)
            return None
        return dict(entry)


def _score_model(model_id: str, strategy: str, *, cost_hint: float = 1.0, prompt_hint: str = "") -> float:
    mid = (model_id or "").lower()
    is_fast = any(k in mid for k in ("flash", "mini", "turbo", "haiku", "lite", "small", "fast", "chat"))
    is_quality = any(k in mid for k in ("reasoner", "r1", "opus", "sonnet", "gpt-4o", "gpt-5", "pro", "o1", "o3", "max", "72b", "405b"))
    is_vision = any(k in mid for k in ("vl", "vision", "4o", "gemini", "claude-3", "claude-4", "image", "flux"))

    if strategy == "cost":
        # 越便宜分数越高
        return (10.0 / max(0.05, cost_hint)) + (3.0 if is_fast else 0.0)
    if strategy == "speed":
        return (8.0 if is_fast else 2.0) + (2.0 / max(0.2, cost_hint))
    if strategy == "quality":
        return (10.0 if is_quality else 3.0) + (1.0 if is_vision else 0.0)
    # auto：短常规提问偏极速性价比，复杂分析/长文本/代码偏质量
    complex_prompt = len(prompt_hint or "") > 180 or any(
        w in (prompt_hint or "").lower() for w in ("架构", "分析", "代码", "方案", "策划", "推导", "对比", "sql", "python", "report")
    )
    if complex_prompt:
        return (8.0 if is_quality else 4.0) + (1.0 if is_fast else 0.0)
    return (7.0 if is_fast else 4.0) + (2.0 / max(0.2, cost_hint))


def _resolve_user_id(ctn, *, user_id: str = "", username: str = "") -> str:
    if user_id and user_id.strip():
        return user_id.strip()
    if username and username.strip():
        u = ctn.store.get_user_by_username(username.strip())
        if u:
            return u["id"]
    return ""


def _pick_personal_candidate(
    providers: list[dict[str, Any]],
    *,
    explicit_model_key: str,
    strategy: str,
    modality: str,
    multimodal_slots: dict[str, str],
    prompt_hint: str,
) -> dict[str, Any] | None:
    enabled_provs = [p for p in providers if p.get("enabled") and p.get("base_url") and (p.get("api_key") or p.get("provider_type") == "ollama")]
    if not enabled_provs:
        return None

    # 展开全部可用个人模型候选
    candidates: list[dict[str, Any]] = []
    for p in enabled_provs:
        m_list = list(p.get("models") or [])
        if p.get("default_model") and p["default_model"] not in m_list:
            m_list.insert(0, p["default_model"])
        if not m_list:
            m_list = ["gpt-4o-mini"]
        for m in m_list:
            candidates.append(
                {
                    "model_key": f"user::{p['id']}::{m}",
                    "provider_id": p["id"],
                    "provider_name": p["name"],
                    "model": m,
                    "base_url": p["base_url"],
                    "api_key": p.get("api_key") or "",
                    "capabilities": p.get("capabilities") or ["text_chat"],
                    "is_default": bool(p.get("is_default") and m == (p.get("default_model") or m_list[0])),
                }
            )

    # 1. 显式指定模型（优先）
    raw = (explicit_model_key or "").strip()
    if raw:
        for c in candidates:
            if c["model_key"] == raw or c["model"] == raw or raw == f"user::{c['provider_id']}":
                return c

    # 2. 自定义多模态分工槽位
    slot_key = (multimodal_slots.get(modality) or "").strip()
    if (strategy == "custom" or modality != "text_chat") and slot_key:
        for c in candidates:
            if c["model_key"] == slot_key or c["model"] == slot_key:
                return c

    # 3. 过滤符合模态能力的候选（若有）
    mod_cands = [c for c in candidates if modality in (c.get("capabilities") or [])] or candidates
    if strategy == "manual":
        return next((c for c in mod_cands if c["is_default"]), mod_cands[0])

    scored = sorted(
        mod_cands,
        key=lambda c: (_score_model(c["model"], strategy, prompt_hint=prompt_hint), 1 if c["is_default"] else 0),
        reverse=True,
    )
    return scored[0]


def resolve_effective_model(
    ctn,
    *,
    tenant_id: str | None = None,
    user_id: str = "",
    username: str = "",
    explicit_model_key: str = "",
    modality: str = "text_chat",
    prompt_hint: str = "",
    strict_personal: bool = True,
) -> dict[str, Any]:
    """统一解析当前请求生效的模型通道、调度策略与计费来源（platform_credits / tenant_byok / user_byok）。"""
    tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
    uid = _resolve_user_id(ctn, user_id=user_id, username=username)
    prefs = ctn.store.get_user_model_preferences(uid, tid) if uid else {
        "source_mode": "platform",
        "strategy": "auto",
        "manual_model_key": "",
        "allow_platform_fallback": False,
        "multimodal_slots": {},
    }

    raw_key = (explicit_model_key or "").strip()
    strategy = str(prefs.get("strategy") or "auto")
    allow_fallback = bool(prefs.get("allow_platform_fallback", False))
    slots = prefs.get("multimodal_slots") or {}

    # 判断显式前缀覆盖（例如用户在对话框下拉里直接点了 `user::UMP-xxx::gpt-4o` 或 `tenant::...`）
    source_mode = str(prefs.get("source_mode") or "platform")
    if raw_key.startswith("user::"):
        source_mode = "personal"
    elif raw_key.startswith("tenant::"):
        source_mode = "tenant"
    elif raw_key and "::" in raw_key and not raw_key.startswith(("user::", "tenant::")):
        # 显式选择了具体平台模型（例如 `prov::deepseek-chat`）
        if source_mode != "personal":
            source_mode = "platform"

    # 若租户强制配置了企业自有 API（tenant override）且用户没有切到个人 BYOK
    tenant_cfg = ctn.model_config(tenant_id=tid)
    has_tenant_byok = tenant_cfg.get("scope") == "tenant" and bool(tenant_cfg.get("base_url")) and bool(tenant_cfg.get("has_key"))
    if source_mode == "platform" and has_tenant_byok and not raw_key:
        source_mode = "tenant"

    # ---------- 路径 A：个人自有 API（BYOK · 0 积分免扣费） ----------
    if source_mode == "personal":
        personal_provs = ctn.store.list_user_model_providers(uid, enabled_only=True, include_secret=True) if uid else []
        target_key = raw_key if raw_key.startswith("user::") else (prefs.get("manual_model_key") if strategy == "manual" else "")
        picked = _pick_personal_candidate(
            personal_provs,
            explicit_model_key=target_key,
            strategy=strategy,
            modality=modality,
            multimodal_slots=slots,
            prompt_hint=prompt_hint,
        )
        if picked:
            return {
                "model_key": picked["model_key"],
                "provider_id": picked["provider_id"],
                "provider_name": picked["provider_name"],
                "model": picked["model"],
                "base_url": picked["base_url"],
                "api_key": picked["api_key"],
                "use_hermes": False,
                "scope": "personal",
                "source_mode": "personal",
                "billing_source": "user_byok",
                "strategy": strategy,
                "modality": modality,
                "allow_platform_fallback": allow_fallback,
                "user_id": uid,
                "tenant_id": tid,
            }
        if strict_personal and not allow_fallback:
            raise err(
                "PERSONAL_API_NOT_CONFIGURED",
                "当前已选择「个人自有 API（免积分）」模式，但尚未配置可用的个人 API Key；为防止未经同意扣减平台积分，已阻止自动切换。请前往「能力与扩展 → 我的模型与 API」配置 Key，或手动切换为平台积分模式。",
                422,
            )

    # ---------- 路径 B：企业自有 API（Tenant BYOK · 免扣平台积分） ----------
    if source_mode == "tenant":
        if has_tenant_byok:
            return {
                "model_key": f"tenant::{tenant_cfg['model']}",
                "provider_id": tenant_cfg["provider_id"],
                "provider_name": f"企业自有通道 ({tenant_cfg['provider_id']})",
                "model": tenant_cfg["model"],
                "base_url": tenant_cfg["base_url"],
                "api_key": tenant_cfg["api_key"],
                "use_hermes": False,
                "scope": "tenant",
                "source_mode": "tenant",
                "billing_source": "tenant_byok",
                "strategy": strategy,
                "modality": modality,
                "allow_platform_fallback": allow_fallback,
                "user_id": uid,
                "tenant_id": tid,
            }
        if strict_personal and not allow_fallback:
            raise err(
                "TENANT_API_NOT_CONFIGURED",
                "当前已选择「企业自有 API」模式，但本企业尚未配置有效的企业自有通道；未经允许不会自动切换到平台积分扣费。",
                422,
            )

    # ---------- 路径 C：平台提供模型（消耗平台积分，支持多策略路由） ----------
    chosen_key = raw_key
    if not chosen_key and (strategy == "custom" or modality != "text_chat"):
        slot_val = str(slots.get(modality) or "").strip()
        if slot_val and not slot_val.startswith("user::"):
            chosen_key = slot_val
    if not chosen_key and strategy == "manual":
        mk = str(prefs.get("manual_model_key") or "").strip()
        if mk and not mk.startswith("user::"):
            chosen_key = mk

    if not chosen_key and strategy in ("auto", "cost", "quality", "speed"):
        enabled_models = ctn.store.list_provider_models(enabled_only=True)
        if enabled_models:
            scored = sorted(
                enabled_models,
                key=lambda m: (
                    _score_model(
                        m["model_id"],
                        strategy,
                        cost_hint=float(m.get("input_multiplier") or 1.0) + float(m.get("output_multiplier") or 1.0) * 0.5,
                        prompt_hint=prompt_hint,
                    ),
                    1 if m.get("is_default") else 0,
                ),
                reverse=True,
            )
            chosen_key = scored[0]["id"]

    resolved = ctn.resolve_model_selection(chosen_key, tenant_id=tid)
    return {
        **resolved,
        "provider_name": resolved.get("provider_id") or "平台模型",
        "source_mode": "platform",
        "billing_source": "platform_credits",
        "strategy": strategy,
        "modality": modality,
        "allow_platform_fallback": allow_fallback,
        "user_id": uid,
        "tenant_id": tid,
    }


def format_byok_failure_message(billing_source: str, raw_error: str) -> str:
    if billing_source == "user_byok":
        return (
            f"个人自有 API 调用失败（{raw_error}）。"
            "已按安全策略停止执行，本次未消耗任何平台积分，也不会在未经同意时自动切换到平台付费模型。"
            "请前往「能力与扩展 → 我的模型与 API」检查个人 API Key、Base URL 与模型名称。"
        )
    if billing_source == "tenant_byok":
        return (
            f"企业自有 API 调用失败（{raw_error}）。"
            "已按策略停止执行，本次未扣减平台积分，请联系企业管理员核查企业模型通道配置。"
        )
    return raw_error
