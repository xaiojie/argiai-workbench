"""Hermes 执行引擎参数唯一事实源（复用并整理自 argiai-legacy 实测参数表）。"""
from __future__ import annotations

from typing import Any

PARAMS: list[dict[str, Any]] = [
    # ---------- 模型 ----------
    {"key": "model_provider", "hermes": "model.provider", "group": "模型通道", "label": "模型供应商", "type": "select",
     "default": "deepseek", "options": ["deepseek", "openrouter", "anthropic", "openai", "custom"]},
    {"key": "model_default", "hermes": "model.default", "group": "模型通道", "label": "默认模型", "type": "text", "default": "deepseek-chat"},
    {"key": "model_base_url", "hermes": "model.base_url", "group": "模型通道", "label": "接口地址（OpenAI 兼容）", "type": "text", "default": ""},
    # ---------- Agent ----------
    {"key": "reasoning_effort", "hermes": "agent.reasoning_effort", "group": "推理与轮次", "label": "思考深度", "type": "select",
     "default": "medium", "options": ["none", "minimal", "low", "medium", "high", "xhigh"]},
    {"key": "max_turns", "hermes": "agent.max_turns", "group": "推理与轮次", "label": "单任务最大轮次", "type": "number", "default": 500},
    {"key": "gateway_timeout", "hermes": "agent.gateway_timeout", "group": "推理与轮次", "label": "执行空闲超时（秒）", "type": "number", "default": 1800},
    {"key": "delegation_max_iterations", "hermes": "delegation.max_iterations", "group": "推理与轮次", "label": "子代理最大迭代", "type": "number", "default": 250},
    # ---------- 记忆 ----------
    {"key": "memory_enabled", "hermes": "memory.memory_enabled", "group": "记忆与技能", "label": "启用 Agent 记忆", "type": "bool", "default": True},
    {"key": "user_profile_enabled", "hermes": "memory.user_profile_enabled", "group": "记忆与技能", "label": "启用用户画像", "type": "bool", "default": True},
    {"key": "memory_char_limit", "hermes": "memory.memory_char_limit", "group": "记忆与技能", "label": "记忆字符上限", "type": "number", "default": 2200},
    {"key": "user_char_limit", "hermes": "memory.user_char_limit", "group": "记忆与技能", "label": "用户画像字符上限", "type": "number", "default": 1375},
    {"key": "nudge_interval", "hermes": "memory.nudge_interval", "group": "记忆与技能", "label": "记忆提醒间隔（轮）", "type": "number", "default": 10},
    {"key": "creation_nudge_interval", "hermes": "skills.creation_nudge_interval", "group": "记忆与技能", "label": "技能沉淀提醒（轮）", "type": "number", "default": 15},
    # ---------- 终端与脚本 ----------
    {"key": "approvals_mode", "hermes": "approvals.mode", "group": "终端与沙箱", "label": "高危命令审批模式", "type": "select",
     "default": "manual", "options": ["manual", "smart", "off"]},
    {"key": "terminal_backend", "hermes": "terminal.backend", "group": "终端与沙箱", "label": "终端后端", "type": "select",
     "default": "local", "options": ["local", "docker", "ssh"]},
    {"key": "terminal_timeout", "hermes": "terminal.timeout", "group": "终端与沙箱", "label": "终端命令超时（秒）", "type": "number", "default": 180},
    {"key": "terminal_cwd", "hermes": "terminal.cwd", "group": "终端与沙箱", "label": "终端工作目录", "type": "text", "default": "."},
    {"key": "terminal_container_cpu", "hermes": "terminal.container_cpu", "group": "终端与沙箱", "label": "容器 CPU 核数", "type": "number", "default": 1},
    {"key": "terminal_container_memory", "hermes": "terminal.container_memory", "group": "终端与沙箱", "label": "容器内存上限（MB）", "type": "number", "default": 5120},
    {"key": "code_execution_timeout", "hermes": "code_execution.timeout", "group": "终端与沙箱", "label": "脚本执行超时（秒）", "type": "number", "default": 300},
    {"key": "code_execution_max_tool_calls", "hermes": "code_execution.max_tool_calls", "group": "终端与沙箱", "label": "脚本内工具调用上限", "type": "number", "default": 50},
    # ---------- 上下文压缩 ----------
    {"key": "compression_enabled", "hermes": "compression.enabled", "group": "上下文压缩", "label": "上下文自动压缩", "type": "bool", "default": True},
    {"key": "compression_threshold", "hermes": "compression.threshold", "group": "上下文压缩", "label": "压缩触发阈值（0-1）", "type": "number", "default": 0.5},
    {"key": "compression_target_ratio", "hermes": "compression.target_ratio", "group": "上下文压缩", "label": "压缩保留比例（0-1）", "type": "number", "default": 0.2},
    {"key": "compression_protect_last", "hermes": "compression.protect_last_n", "group": "上下文压缩", "label": "保护最近消息数", "type": "number", "default": 20},
    {"key": "compression_protect_first", "hermes": "compression.protect_first_n", "group": "上下文压缩", "label": "保护最前消息数", "type": "number", "default": 3},
    # ---------- 显示与网关 ----------
    {"key": "display_reasoning", "hermes": "display.show_reasoning", "group": "显示与网关", "label": "显示推理过程", "type": "bool", "default": True},
    {"key": "display_personality", "hermes": "display.personality", "group": "显示与网关", "label": "回复风格", "type": "text", "default": "none"},
    {"key": "streaming_enabled", "hermes": "streaming.enabled", "group": "显示与网关", "label": "网关流式输出", "type": "bool", "default": True},
    {"key": "browser_inactivity_timeout", "hermes": "browser.inactivity_timeout", "group": "显示与网关", "label": "浏览器空闲关闭（秒）", "type": "number", "default": 120},
    {"key": "prompt_caching_cache_ttl", "hermes": "prompt_caching.cache_ttl", "group": "显示与网关", "label": "提示缓存时长", "type": "select",
     "default": "5m", "options": ["5m", "1h"]},
    {"key": "hermes_timezone", "hermes": "timezone", "group": "显示与网关", "label": "时区（留空用本机）", "type": "text", "default": "Asia/Shanghai"},
]

BY_KEY: dict[str, dict[str, Any]] = {p["key"]: p for p in PARAMS}
BY_HERMES: dict[str, dict[str, Any]] = {p["hermes"]: p for p in PARAMS}
HERMES_MAP: dict[str, str] = {p["key"]: p["hermes"] for p in PARAMS}
WRITABLE: frozenset[str] = frozenset(HERMES_MAP.values())


def coerce(param: dict[str, Any], value: Any) -> Any:
    ptype = param["type"]
    if value is None:
        return param.get("default")
    if ptype == "bool":
        if isinstance(value, bool):
            return value
        return str(value).strip().lower() in ("true", "1", "yes", "on")
    if ptype == "number":
        try:
            f = float(value)
            return int(f) if f.is_integer() else f
        except (TypeError, ValueError):
            return param.get("default")
    return str(value)
