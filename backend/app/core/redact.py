"""敏感凭证与 API Key 自动脱敏模块（防御提示词注入诱导终端回显密钥）。"""
from __future__ import annotations

import os
import re
from typing import Iterable

_GENERIC_KEY_PATTERNS: tuple[re.Pattern[str], ...] = (
    # OpenAI / DeepSeek / Moonshot / SiliconFlow / OpenRouter 风格 sk- 密钥
    re.compile(r"\bsk-(?:proj-|or-v1-|ant-)?[A-Za-z0-9_-]{16,}\b"),
    # 常见数据库 DSN 密码段 mysql://user:PASS@host
    re.compile(r"(mysql(?:\+pymysql)?://[^:\s/@]+:)([^@\s]+)(@)"),
    # Bearer 高熵长密钥（>= 32 字符）
    re.compile(r"(Bearer\s+)([A-Za-z0-9._-]{32,})"),
)

_SENSITIVE_ENV_NAMES: tuple[str, ...] = (
    "DEEPSEEK_API_KEY",
    "OPENAI_API_KEY",
    "ZHIPU_API_KEY",
    "DASHSCOPE_API_KEY",
    "MOONSHOT_API_KEY",
    "SILICONFLOW_API_KEY",
    "OPENROUTER_API_KEY",
    "ANTHROPIC_API_KEY",
    "GEMINI_API_KEY",
    "ARGI_AUTH_SECRET",
    "ARGI_ADMIN_PASSWORD",
    "HERMES_BEARER",
    "HERMES_LLM_PROXY_KEY",
)


def collect_runtime_secrets(store=None) -> list[str]:
    """收集当前进程环境变量与数据库中已配置的所有上游 API Key（用于输出脱敏）。"""
    secrets: set[str] = set()
    for name in _SENSITIVE_ENV_NAMES:
        val = (os.environ.get(name) or "").strip()
        if len(val) >= 10:
            secrets.add(val)

    if store is not None:
        try:
            mc = store.get_settings("model_channel") or {}
            k = str(mc.get("api_key") or "").strip()
            if len(k) >= 10:
                secrets.add(k)
        except Exception:
            pass
        try:
            for p in store.list_model_providers(include_secret=True):
                k = str(p.get("api_key") or "").strip()
                if len(k) >= 10:
                    secrets.add(k)
        except Exception:
            pass
    return sorted(secrets, key=len, reverse=True)


def redact_secrets(text: str, extra_secrets: Iterable[str] = ()) -> str:
    """将文本中可能泄露的已知凭证与典型 API Key 模式替换为 ***REDACTED***。"""
    if not text:
        return text
    out = text
    for sec in extra_secrets:
        if sec and len(sec) >= 10 and sec in out:
            out = out.replace(sec, "***REDACTED***")
    for pat in _GENERIC_KEY_PATTERNS:
        if pat.groups >= 3:
            out = pat.sub(r"\1***REDACTED***\3", out)
        elif pat.groups == 2:
            out = pat.sub(r"\1***REDACTED***", out)
        else:
            out = pat.sub("***REDACTED***", out)
    return out
