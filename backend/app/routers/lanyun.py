"""小蓝云 AI 协同与专业服务网关（供 ailanyun.com 与 Argi 工作台「专业服务」共用底层 AI 与外包工单协同）。"""
from __future__ import annotations

import secrets
import time
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.billing import settle_simple_chat_call
from app.core.container import Container
from app.core.errors import err
from app.core.file_parser import build_multimodal_user_content, extract_file_for_ai, format_files_prompt_block
from app.core.model_routing import resolve_effective_model
from app.core.rbac import Principal
from app.routers.deps import get_container, get_principal
from app.store.sqlite_store import utcnow

router = APIRouter(prefix="/api/lanyun", tags=["小蓝云 AI · 专业服务"])

_MODE_PROMPTS: dict[str, str] = {
    "find_job": (
        "当前模式：【找活 / 智能匹配附近工单】。\n"
        "请根据用户的技能、证书、时间和所在城市/距离，推荐最匹配的 3 类优先接单方向，给出合理日薪/计量单价参考、接单注意事项和快速提升中标率的建议。"
    ),
    "post_job": (
        "当前模式：【发单 / AI 生成标准外包工单草稿与估价】。\n"
        "请直接输出一份清晰、可直接发给小蓝云专业师傅/团队的标准工单草稿，必须包含：\n"
        "1. 工单标题与行业归类\n2. 所需岗位/人数/资质要求\n3. 标准作业事项与计量清单\n4. 市场参考报价区间（含估价依据）\n5. 现场验收标准与质保节点\n6. 建议工期与风控提示。"
    ),
    "guide": (
        "当前模式：【干活指导 / 现场工艺与图纸验收问答】。\n"
        "请像经验丰富的资深总工/行业导师一样，用清晰分步骤给出：施工/操作核心要点、常见返工坑点、标准验收检查项（Checklist）与安全规范。如附带现场照片或清单文件，请结合内容具体指出问题与改法。"
    ),
    "learn": (
        "当前模式：【技能学习 / 按实际工单推荐提升路径】。\n"
        "请结合用户的目标岗位或当前遇到的真实工单难点，给出 3 步即学即用的实操学习路径、必掌握标准工艺/工具，以及学完可直接承接的高单价工单类型。"
    ),
    "auto": (
        "请先自动判断用户意图（找活 / 发单估价 / 干活工艺指导 / 技能学习），然后给出结构清晰、务实可落地的专业回复。"
    ),
}


class LanyunAiAssistBody(BaseModel):
    prompt: str = Field(default="", max_length=4000)
    mode: str = Field(default="auto", pattern=r"^(auto|find_job|post_job|guide|learn)$")
    file_refs: list[str] = Field(default_factory=list)
    industry: str = Field(default="", max_length=64)
    city: str = Field(default="", max_length=64)


class LanyunOrderBody(BaseModel):
    title: str = Field(..., min_length=2, max_length=140)
    industry: str = Field(default="工程施工", max_length=64)
    city: str = Field(default="深圳市南山区", max_length=64)
    budget_text: str = Field(default="待核价", max_length=64)
    requirement: str = Field(default="", max_length=4000)
    ai_draft: str = Field(default="", max_length=8000)
    source_portal: str = Field(default="workbench", max_length=32)


def _orders_bucket(ctn: Container, tenant_id: str) -> list[dict[str, Any]]:
    data = ctn.store.get_settings(f"lanyun_orders_{tenant_id}") or {}
    items = data.get("items")
    return list(items) if isinstance(items, list) else []


def _save_orders_bucket(ctn: Container, tenant_id: str, items: list[dict[str, Any]]) -> None:
    ctn.store.set_setting(f"lanyun_orders_{tenant_id}", "items", items[:200])


@router.post("/ai-assist")
def lanyun_ai_assist(
    body: LanyunAiAssistBody,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    """小蓝云 AI 统一智能体入口：支持文字/语音转写/拍照与文件解析，赋能找活、发单、干活指导与技能学习。"""
    clean_refs = list(dict.fromkeys([str(x).strip() for x in (body.file_refs or []) if str(x).strip()]))[:5]
    prompt = body.prompt.strip()
    if not prompt and clean_refs:
        prompt = "请结合我上传的照片/文件，帮我分析需求并给出可落地的专业建议或标准工单草稿。"
    if not prompt:
        raise err("CONFIG_INVALID", "请输入你的需求或上传照片/文件")

    parsed_files = []
    file_ctx = ""
    if clean_refs:
        try:
            fs = ctn.files_for_tenant(principal.tenant_id)
            parsed_files = [extract_file_for_ai(fs, rel, max_chars=9000, include_image_data=True) for rel in clean_refs]
            block = format_files_prompt_block(parsed_files, header="【用户拍照/上传的现场资料与文件】")
            if block:
                file_ctx = f"\n\n{block}"
        except Exception:
            file_ctx = ""

    mode_prompt = _MODE_PROMPTS.get(body.mode, _MODE_PROMPTS["auto"])
    extra_ctx = []
    if body.industry:
        extra_ctx.append(f"关注行业：{body.industry}")
    if body.city:
        extra_ctx.append(f"所在城市/项目地：{body.city}")
    ctx_line = ("\n" + " · ".join(extra_ctx)) if extra_ctx else ""

    sys_prompt = (
        "你是『小蓝云 AI』（由珠海市晓蓝科技运营，与 ARGI 平台共享底层 AI 能力）。\n"
        "你的定位是：让每一个专业工作者拥有 AI 辅助能力，把找活、发单、报价、干活指导、验收和技能成长变得简单高效。\n"
        f"{mode_prompt}{ctx_line}{file_ctx}\n\n"
        "请用简洁、务实、可直接执行的中文 Markdown 回复，避免空泛套话。"
    )

    user_content = build_multimodal_user_content(prompt, parsed_files)
    messages = [
        {"role": "system", "content": sys_prompt},
        {"role": "user", "content": user_content},
    ]

    t0 = time.time()
    try:
        resolved = resolve_effective_model(
            ctn,
            tenant_id=principal.tenant_id,
            username=principal.username,
            prompt_hint=prompt,
            strict_personal=True,
        )
        if resolved.get("api_key") and resolved.get("base_url"):
            mc = ctn.make_model_client(
                {"base_url": resolved["base_url"], "api_key": resolved["api_key"], "model": resolved["model"]},
                tenant_id=principal.tenant_id,
            )
            try:
                resp = mc.chat(messages=messages, max_tokens=1100)
            except Exception as img_exc:
                if isinstance(user_content, list) and (
                    "400" in str(img_exc) or "image" in str(img_exc).lower() or "vision" in str(img_exc).lower()
                ):
                    messages[-1] = {
                        "role": "user",
                        "content": f"{prompt}\n\n（注：用户附带了现场照片，当前模型不支持视觉看图，请先基于文字说明给出专业方案并提示切换视觉模型可自动识图）",
                    }
                    resp = mc.chat(messages=messages, max_tokens=1100)
                else:
                    raise
            reply = (resp.get("content") or "").strip()
            if reply:
                elapsed_ms = int((time.time() - t0) * 1000)
                model_used = str(resp.get("model") or resolved["model"] or "")
                try:
                    settle_simple_chat_call(
                        ctn,
                        tenant_id=principal.tenant_id,
                        username=principal.username,
                        model_key=resolved.get("model_key") or "",
                        model=model_used,
                        raw_usage=resp.get("usage"),
                        prompt_text=prompt,
                        completion_text=reply,
                        latency_ms=elapsed_ms,
                        source_scene="lanyun_ai",
                        billing_source=resolved.get("billing_source") or "platform_credits",
                    )
                except Exception:
                    pass
                return {
                    "ok": True,
                    "mode": body.mode,
                    "reply": reply,
                    "model": model_used,
                    "elapsed_ms": elapsed_ms,
                    "file_refs": clean_refs,
                }
    except Exception:
        pass

    # 无模型 Key 时的结构化兜底输出（保证离线与单测同样可用）
    fallback = (
        f"### 小蓝云 AI 标准建议草稿\n\n"
        f"- **需求概述**：{prompt[:240]}\n"
        f"- **行业 / 地点**：{body.industry or '通用专业服务'} · {body.city or '附近优先'}\n"
        f"- **建议行动**：\n"
        f"  1. 明确核心作业事项、工程量/交付标准与到场时间；\n"
        f"  2. 结合小蓝云标准事项库核对参考估价并筛选附近高信用认证人员；\n"
        f"  3. 履约过程通过 Argi IM 留痕并按验收清单逐项确认结算。"
    )
    return {
        "ok": True,
        "mode": body.mode,
        "reply": fallback,
        "model": "rule-fallback",
        "elapsed_ms": int((time.time() - t0) * 1000),
        "file_refs": clean_refs,
    }


@router.get("/orders")
def list_lanyun_orders(
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    """列出当前工作区关联到小蓝云的专业服务外包订单（用于 Argi 工作台跟踪进度）。"""
    items = _orders_bucket(ctn, principal.tenant_id)
    return {"items": items, "total": len(items)}


@router.post("/orders")
def create_lanyun_order(
    body: LanyunOrderBody,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    """在 Argi 工作台「专业服务」或小蓝云 AI 中创建并记录一条专业服务委托单。"""
    items = _orders_bucket(ctn, principal.tenant_id)
    item = {
        "id": f"LY-{secrets.token_hex(3).upper()}",
        "title": body.title.strip(),
        "industry": body.industry.strip() or "工程施工",
        "city": body.city.strip() or "深圳市南山区",
        "budget_text": body.budget_text.strip() or "待核价",
        "requirement": body.requirement.strip(),
        "ai_draft": body.ai_draft.strip(),
        "source_portal": body.source_portal.strip() or "workbench",
        "status": "matching",
        "status_label": "匹配附近专业人员中",
        "created_by": principal.display_name or principal.username,
        "created_at": utcnow(),
    }
    items.insert(0, item)
    _save_orders_bucket(ctn, principal.tenant_id, items)
    return {"ok": True, "item": item}
