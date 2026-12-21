"""Token 估算与模型调用成本估算（单位：人民币 CNY / 百万 Token）。"""
from __future__ import annotations

import math
from typing import Any

# 参考各主流大模型公开均价（CNY / 1M tokens）：(input_per_1m, output_per_1m)
MODEL_PRICING_CNY: list[tuple[str, tuple[float, float]]] = [
    ("deepseek-reasoner", (4.0, 16.0)),
    ("deepseek-r1", (4.0, 16.0)),
    ("deepseek", (2.0, 8.0)),
    ("gpt-4o-mini", (1.1, 4.4)),
    ("gpt-4o", (18.0, 72.0)),
    ("gpt-4.1-mini", (2.9, 11.6)),
    ("gpt-4.1", (14.5, 58.0)),
    ("claude-3-5-sonnet", (21.6, 108.0)),
    ("claude", (21.6, 108.0)),
    ("qwen-max", (2.4, 9.6)),
    ("qwen-plus", (0.8, 2.0)),
    ("qwen-turbo", (0.3, 0.6)),
    ("qwen", (1.0, 3.0)),
    ("glm-4-flash", (0.1, 0.1)),
    ("glm-4", (5.0, 5.0)),
    ("moonshot", (12.0, 12.0)),
    ("kimi", (4.0, 16.0)),
    ("ollama", (0.0, 0.0)),
]

DEFAULT_PRICE_CNY = (2.0, 8.0)


def estimate_tokens(text: str) -> int:
    """中英混合文本轻量 Token 估算（仅在上游未返回精确 usage 时兜底）。"""
    if not text:
        return 0
    cjk = sum(1 for ch in text if "\u4e00" <= ch <= "\u9fff")
    other = len(text) - cjk
    return max(1, int(math.ceil(cjk * 0.72 + other * 0.28)))


def resolve_pricing_cny(model: str) -> tuple[float, float]:
    m = (model or "").strip().lower()
    for prefix, rates in MODEL_PRICING_CNY:
        if prefix in m:
            return rates
    return DEFAULT_PRICE_CNY


def estimate_cost_cny(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    in_rate, out_rate = resolve_pricing_cny(model)
    cost = (max(0, prompt_tokens) * in_rate + max(0, completion_tokens) * out_rate) / 1_000_000.0
    return round(cost, 6)


def normalize_usage(
    raw_usage: dict[str, Any] | None,
    *,
    prompt_text: str = "",
    completion_text: str = "",
    model: str = "",
) -> dict[str, Any]:
    raw = raw_usage or {}
    p_tok = int(raw.get("prompt_tokens") or raw.get("input_tokens") or 0)
    c_tok = int(raw.get("completion_tokens") or raw.get("output_tokens") or 0)
    t_tok = int(raw.get("total_tokens") or 0)
    estimated = False
    if p_tok == 0 and c_tok == 0 and t_tok == 0:
        p_tok = estimate_tokens(prompt_text)
        c_tok = estimate_tokens(completion_text)
        t_tok = p_tok + c_tok
        estimated = True
    elif t_tok == 0:
        t_tok = p_tok + c_tok
    elif p_tok == 0 and c_tok == 0:
        p_tok = int(t_tok * 0.6)
        c_tok = t_tok - p_tok
    return {
        "prompt_tokens": p_tok,
        "completion_tokens": c_tok,
        "total_tokens": t_tok,
        "cost_cny": estimate_cost_cny(model, p_tok, c_tok),
        "estimated": estimated,
    }
