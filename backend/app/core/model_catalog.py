"""模型供应商预设、开源 LobeHub 图标元数据与拉取模型智能识别。"""
from __future__ import annotations

import re
from typing import Any

# 对应前端 `@lobehub/icons-static-svg` 开源模型品牌图标库（MIT）
ICON_CATALOG: list[dict[str, str]] = [
    {"id": "deepseek", "label": "DeepSeek"},
    {"id": "openai", "label": "OpenAI / GPT"},
    {"id": "claude", "label": "Claude"},
    {"id": "anthropic", "label": "Anthropic"},
    {"id": "gemini", "label": "Google Gemini"},
    {"id": "google", "label": "Google"},
    {"id": "qwen", "label": "通义千问 Qwen"},
    {"id": "alibabacloud", "label": "阿里云百炼"},
    {"id": "zhipu", "label": "智谱 AI"},
    {"id": "chatglm", "label": "ChatGLM"},
    {"id": "kimi", "label": "Kimi"},
    {"id": "moonshot", "label": "Moonshot 月之暗面"},
    {"id": "doubao", "label": "豆包 Doubao"},
    {"id": "volcengine", "label": "火山引擎方舟"},
    {"id": "siliconcloud", "label": "硅基流动 SiliconFlow"},
    {"id": "openrouter", "label": "OpenRouter"},
    {"id": "minimax", "label": "MiniMax"},
    {"id": "grok", "label": "Grok"},
    {"id": "xai", "label": "xAI"},
    {"id": "mistral", "label": "Mistral"},
    {"id": "meta", "label": "Meta Llama"},
    {"id": "groq", "label": "Groq"},
    {"id": "ollama", "label": "Ollama 本地"},
    {"id": "vllm", "label": "vLLM"},
    {"id": "lmstudio", "label": "LM Studio"},
    {"id": "newapi", "label": "NewAPI / 中转站"},
    {"id": "azureai", "label": "Azure OpenAI"},
    {"id": "bedrock", "label": "AWS Bedrock"},
    {"id": "vertexai", "label": "Vertex AI"},
    {"id": "hunyuan", "label": "腾讯混元"},
    {"id": "wenxin", "label": "百度文心"},
    {"id": "spark", "label": "讯飞星火"},
    {"id": "stepfun", "label": "阶跃星辰"},
    {"id": "baichuan", "label": "百川智能"},
    {"id": "yi", "label": "零一万物 Yi"},
    {"id": "internlm", "label": "书生浦语"},
    {"id": "cohere", "label": "Cohere"},
    {"id": "perplexity", "label": "Perplexity"},
    {"id": "nvidia", "label": "NVIDIA NIM"},
    {"id": "together", "label": "Together AI"},
    {"id": "fireworks", "label": "Fireworks AI"},
    {"id": "huggingface", "label": "Hugging Face"},
    {"id": "modelscope", "label": "魔搭 ModelScope"},
    {"id": "cloudflare", "label": "Cloudflare AI"},
]

PROVIDER_PRESETS: list[dict[str, Any]] = [
    {
        "id": "deepseek",
        "name": "DeepSeek 官方",
        "provider_type": "deepseek",
        "icon": "deepseek",
        "base_url": "https://api.deepseek.com/v1",
        "env_key": "DEEPSEEK_API_KEY",
        "description": "DeepSeek 官方 OpenAI 兼容接口，支持 V3 与 R1 深度思考",
        "default_models": ["deepseek-chat", "deepseek-reasoner"],
    },
    {
        "id": "openai",
        "name": "OpenAI 官方",
        "provider_type": "openai",
        "icon": "openai",
        "base_url": "https://api.openai.com/v1",
        "env_key": "OPENAI_API_KEY",
        "description": "OpenAI 官方接口（GPT-4o / GPT-4.1 / o3 / o4-mini）",
        "default_models": ["gpt-4o", "gpt-4o-mini"],
    },
    {
        "id": "qwen",
        "name": "阿里云百炼 / 通义千问",
        "provider_type": "qwen",
        "icon": "qwen",
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "env_key": "DASHSCOPE_API_KEY",
        "description": "阿里云 DashScope OpenAI 兼容模式（Qwen-Max / Qwen-Plus / QwQ）",
        "default_models": ["qwen-max", "qwen-plus"],
    },
    {
        "id": "zhipu",
        "name": "智谱 BigModel",
        "provider_type": "zhipu",
        "icon": "zhipu",
        "base_url": "https://open.bigmodel.cn/api/paas/v4",
        "env_key": "ZHIPU_API_KEY",
        "description": "智谱开放平台（GLM-4-Plus / GLM-4-Air / GLM-Z1）",
        "default_models": ["glm-4-plus", "glm-4-flash"],
    },
    {
        "id": "moonshot",
        "name": "Moonshot / Kimi",
        "provider_type": "moonshot",
        "icon": "kimi",
        "base_url": "https://api.moonshot.cn/v1",
        "env_key": "MOONSHOT_API_KEY",
        "description": "月之暗面开放平台（Kimi K2 / moonshot-v1）",
        "default_models": ["kimi-k2-0711-preview", "moonshot-v1-128k"],
    },
    {
        "id": "doubao",
        "name": "火山引擎 · 豆包方舟",
        "provider_type": "doubao",
        "icon": "doubao",
        "base_url": "https://ark.cn-beijing.volces.com/api/v3",
        "env_key": "ARK_API_KEY",
        "description": "字节跳动火山方舟大模型平台",
        "default_models": ["doubao-1-5-pro-32k-250115"],
    },
    {
        "id": "siliconcloud",
        "name": "硅基流动 SiliconFlow",
        "provider_type": "siliconcloud",
        "icon": "siliconcloud",
        "base_url": "https://api.siliconflow.cn/v1",
        "env_key": "SILICONFLOW_API_KEY",
        "description": "国内高速聚合平台，一站式拉取 DeepSeek / Qwen / GLM 等开源旗舰",
        "default_models": ["deepseek-ai/DeepSeek-V3", "deepseek-ai/DeepSeek-R1"],
    },
    {
        "id": "openrouter",
        "name": "OpenRouter",
        "provider_type": "openrouter",
        "icon": "openrouter",
        "base_url": "https://openrouter.ai/api/v1",
        "env_key": "OPENROUTER_API_KEY",
        "description": "全球统一聚合路由，支持拉取 Claude / Gemini / GPT / Llama 全系模型",
        "default_models": ["anthropic/claude-3.7-sonnet", "google/gemini-2.5-pro"],
    },
    {
        "id": "gemini",
        "name": "Google Gemini",
        "provider_type": "gemini",
        "icon": "gemini",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai",
        "env_key": "GEMINI_API_KEY",
        "description": "Google Gemini OpenAI 兼容接口",
        "default_models": ["gemini-2.5-pro", "gemini-2.5-flash"],
    },
    {
        "id": "anthropic",
        "name": "Anthropic / Claude 兼容网关",
        "provider_type": "anthropic",
        "icon": "claude",
        "base_url": "https://api.anthropic.com/v1",
        "env_key": "ANTHROPIC_API_KEY",
        "description": "Claude 系列模型（建议配合 OpenAI 兼容中转网关地址）",
        "default_models": ["claude-3-7-sonnet-20250219"],
    },
    {
        "id": "minimax",
        "name": "MiniMax",
        "provider_type": "minimax",
        "icon": "minimax",
        "base_url": "https://api.minimax.chat/v1",
        "env_key": "MINIMAX_API_KEY",
        "description": "MiniMax 开放平台 OpenAI 兼容接口",
        "default_models": ["MiniMax-Text-01"],
    },
    {
        "id": "xai",
        "name": "xAI / Grok",
        "provider_type": "xai",
        "icon": "grok",
        "base_url": "https://api.x.ai/v1",
        "env_key": "XAI_API_KEY",
        "description": "xAI 官方 Grok 模型接口",
        "default_models": ["grok-3", "grok-3-mini"],
    },
    {
        "id": "ollama",
        "name": "Ollama 本地部署",
        "provider_type": "ollama",
        "icon": "ollama",
        "base_url": "http://127.0.0.1:11434/v1",
        "env_key": "",
        "description": "本地私有化 Ollama 服务（无需 API Key，支持一键拉取本地模型）",
        "default_models": [],
    },
    {
        "id": "newapi",
        "name": "自定义中转站 (NewAPI / OneAPI)",
        "provider_type": "custom",
        "icon": "newapi",
        "base_url": "",
        "env_key": "",
        "description": "任意兼容 OpenAI /v1/models 与 /v1/chat/completions 的自建或第三方中转站",
        "default_models": [],
    },
]

_ICON_RULES: list[tuple[str, str]] = [
    (r"deepseek", "deepseek"),
    (r"claude", "claude"),
    (r"anthropic", "anthropic"),
    (r"gemini|gemma", "gemini"),
    (r"(^|/|-)gpt|^o[134](-|$)|chatgpt|openai", "openai"),
    (r"qwen|qwq|qvq", "qwen"),
    (r"glm|chatglm|zhipu", "chatglm"),
    (r"kimi", "kimi"),
    (r"moonshot", "moonshot"),
    (r"doubao", "doubao"),
    (r"minimax|abab", "minimax"),
    (r"grok", "grok"),
    (r"mistral|mixtral|codestral|pixtral|ministral", "mistral"),
    (r"llama|meta-llama", "meta"),
    (r"hunyuan", "hunyuan"),
    (r"ernie|wenxin", "wenxin"),
    (r"spark", "spark"),
    (r"step-", "stepfun"),
    (r"baichuan", "baichuan"),
    (r"(^|/|-)yi-", "yi"),
    (r"internlm", "internlm"),
    (r"command-r|cohere", "cohere"),
    (r"sonar|perplexity", "perplexity"),
    (r"nemotron|nvidia", "nvidia"),
]


def infer_model_icon(model_id: str, fallback_icon: str = "openai") -> str:
    low = (model_id or "").strip().lower()
    for pat, slug in _ICON_RULES:
        if re.search(pat, low):
            return slug
    return (fallback_icon or "openai").strip().lower()


def infer_model_group(model_id: str, provider_name: str = "") -> str:
    icon = infer_model_icon(model_id, "")
    group_map = {
        "deepseek": "DeepSeek",
        "openai": "OpenAI",
        "claude": "Claude",
        "anthropic": "Claude",
        "gemini": "Gemini",
        "qwen": "通义千问",
        "chatglm": "智谱 GLM",
        "zhipu": "智谱 GLM",
        "kimi": "Kimi",
        "moonshot": "Moonshot",
        "doubao": "豆包",
        "minimax": "MiniMax",
        "grok": "Grok",
        "mistral": "Mistral",
        "meta": "Meta Llama",
        "hunyuan": "腾讯混元",
        "wenxin": "百度文心",
        "stepfun": "阶跃星辰",
        "yi": "零一万物",
    }
    if icon in group_map:
        return group_map[icon]
    return provider_name or "其他模型"


def infer_model_capabilities(model_id: str) -> list[str]:
    low = (model_id or "").strip().lower()
    caps = ["chat"]
    if any(k in low for k in ("reasoner", "-r1", "/r1", "o1", "o3", "o4", "qwq", "thinking", "z1", "k2-thinking")):
        caps.append("reasoning")
    if any(k in low for k in ("vision", "-vl", "4o", "4.1", "gemini-2", "gemini-1.5", "claude-3", "claude-4", "pixtral", "qvq")):
        caps.append("vision")
    if not any(k in low for k in ("embed", "rerank", "whisper", "tts", "dall-e", "flux", "sdxl", "moderation")):
        caps.append("tools")
    return caps


def is_likely_non_chat_model(model_id: str) -> bool:
    low = (model_id or "").strip().lower()
    return any(
        k in low
        for k in (
            "embedding",
            "text-embedding",
            "bge-",
            "rerank",
            "whisper",
            "tts-",
            "dall-e",
            "moderation",
            "transcribe",
            "speech",
            "flux",
            "stable-diffusion",
            "sdxl",
            "kolors",
        )
    )


def prettify_model_name(model_id: str) -> str:
    raw = (model_id or "").strip()
    known = {
        "deepseek-chat": "DeepSeek V3 (Chat)",
        "deepseek-reasoner": "DeepSeek R1 (深度思考)",
        "gpt-4o": "GPT-4o",
        "gpt-4o-mini": "GPT-4o mini",
        "gpt-4.1": "GPT-4.1",
        "o3-mini": "OpenAI o3-mini",
        "qwen-max": "通义千问 Qwen-Max",
        "qwen-plus": "通义千问 Qwen-Plus",
        "glm-4-plus": "智谱 GLM-4-Plus",
        "glm-4-flash": "智谱 GLM-4-Flash",
    }
    if raw in known:
        return known[raw]
    tail = raw.split("/")[-1]
    return tail or raw
