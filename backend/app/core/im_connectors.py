"""多渠道外部 IM 连接器插件化驱动（飞书 / 企业微信 / 钉钉 / Telegram / Slack / Discord / 自定义通用协议）。

支持：
- 每用户私有渠道 & 租户共享渠道凭证脱敏与安全合并
- 出站发送（群 Webhook 推送 + 自建应用/Bot 主动回复，支持飞书加签、钉钉加签、企微/飞书 access_token、Telegram/Slack/Discord API 与自定义模板）
- 入站回调验签、解密与消息解析：
  - 飞书：url_verification 握手 + Encrypt Key AES-256-CBC 解密 + Verification Token 校验 + im.message.receive_v1 解析
  - 企业微信：标准 WXBizMsgCrypt（SHA1 签名校验 + EncodingAESKey AES-256-CBC 解密），同时支持 GET URL 验证与 POST 加密/明文 XML 消息
  - 钉钉：Outgoing 机器人 HMAC-SHA256 签名校验 + sessionWebhook 实时回发
  - Telegram：X-Telegram-Bot-Api-Secret-Token 校验 + 1 键 setWebhook 注册 + sendMessage 回发
  - Slack：v0=HMAC-SHA256 验签 + url_verification 握手 + chat.postMessage 回发
  - Discord：Interaction PING 握手 + Bot Channel API / Webhook 回发
  - 自定义通用通道：Bearer / X-Argi-Token 鉴权 + 灵活 JSON 适配（兼容 Gewechat / Wechaty / OneBot / 内部系统）
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import struct
import time
import urllib.parse
import xml.etree.ElementTree as ET
from typing import Any

import httpx
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

SECRET_CONFIG_KEYS: frozenset[str] = frozenset(
    {
        "secret",
        "app_secret",
        "encrypt_key",
        "encoding_aes_key",
        "bot_token",
        "signing_secret",
        "verification_token",
        "inbound_token",
        "auth_header",
    }
)

DEFAULT_ALLOWED_PROVIDERS: list[str] = [
    "weixin_bridge",
    "wecom",
    "feishu",
    "dingtalk",
    "telegram",
    "slack",
    "discord",
    "custom",
]

PROVIDER_CATALOG: list[dict[str, Any]] = [
    {
        "id": "weixin_bridge",
        "name": "微信 / Hermes 微信桥接",
        "short": "微信桥接",
        "color": "#07C160",
        "tagline": "将工作台与 Argi IM 的同一数字员工统一接入微信（兼容 Hermes 微信插件 / Gewechat / Wechaty），共享身份、知识库与业务记忆",
        "modes": [
            {
                "id": "app",
                "label": "统一数字员工双向微信桥接（推荐）",
                "bidirectional": True,
                "fields": [
                    {"key": "webhook_url", "label": "微信桥接出站回调 URL（如 Hermes Weixin / Gewechat 发送接口）", "placeholder": "http://127.0.0.1:8788/weixin/send"},
                    {"key": "auth_header", "label": "出站鉴权 Header（可选）", "secret": True, "placeholder": "Bearer your-bridge-token"},
                    {"key": "inbound_token", "label": "入站校验口令（留空用渠道安全密钥）", "secret": True, "placeholder": "自定义入站 Token"},
                    {"key": "payload_template", "label": "自定义出站 JSON 模板（留空使用标准模板）", "placeholder": "{\"chat_id\": \"{{chat_id}}\", \"text\": \"{{text}}\"}"},
                ],
                "steps": [
                    "在下方选择要绑定到微信的「数字员工」（例如 @xiaoji 或 @marketer），系统会自动共享该员工在工作台和 Argi IM 的人设、知识库与记忆",
                    "在 Hermes 微信接入插件（或 Gewechat / Wechaty 桥接服务）中，将入站 Webhook 指向本页生成的专属回调地址并携带 X-Argi-Token",
                    "微信消息进入后自动走同一数字员工回复（并遵循你的个人 BYOK / 平台模型策略），历史对话自动回流工作台",
                ],
            },
        ],
    },
    {
        "id": "feishu",
        "name": "飞书 / Lark",
        "short": "飞书",
        "color": "#3370FF",
        "tagline": "群自定义机器人 10 秒推送，或飞书自建应用 @机器人 双向对话",
        "modes": [
            {
                "id": "webhook",
                "label": "群自定义机器人（推送）",
                "bidirectional": False,
                "fields": [
                    {"key": "webhook_url", "label": "Webhook 地址", "required": True, "placeholder": "https://open.feishu.cn/open-apis/bot/v2/hook/..."},
                    {"key": "secret", "label": "签名校验 Secret（可选）", "secret": True, "placeholder": "如在飞书机器人安全设置中勾选了签名校验请填写"},
                ],
                "steps": [
                    "在飞书目标群打开「群设置 → 群机器人 → 添加机器人 → 自定义机器人」",
                    "复制 Webhook 地址填入下方（如开启签名校验，一并填入 Secret）",
                    "保存后点击「发送测试消息」，飞书群即刻收到测试卡片",
                ],
            },
            {
                "id": "app",
                "label": "飞书自建应用（双向对话 + 推送）",
                "bidirectional": True,
                "fields": [
                    {"key": "app_id", "label": "App ID", "required": True, "placeholder": "cli_xxxxxxxxxx"},
                    {"key": "app_secret", "label": "App Secret", "required": True, "secret": True, "placeholder": "飞书应用凭证 App Secret"},
                    {"key": "verification_token", "label": "Verification Token（可选）", "secret": True, "placeholder": "事件订阅页 Verification Token"},
                    {"key": "encrypt_key", "label": "Encrypt Key（如开启加密）", "secret": True, "placeholder": "事件订阅页 Encrypt Key"},
                    {"key": "default_receive_id", "label": "默认推送群/用户 ID（可选）", "placeholder": "oc_xxx（群 chat_id）或 ou_xxx（open_id）"},
                    {"key": "receive_id_type", "label": "默认 ID 类型", "placeholder": "chat_id / open_id / user_id（默认 chat_id）"},
                    {"key": "base_url", "label": "开放平台域名（可选）", "placeholder": "默认 https://open.feishu.cn（国际版填 https://open.larksuite.com）"},
                ],
                "steps": [
                    "在飞书开放平台创建企业自建应用，开启「机器人」能力并授予 im:message 权限",
                    "先在本页保存渠道获取专属回调 URL，再贴到飞书「事件与回调 → 请求地址」，系统会自动通过 challenge 校验",
                    "订阅事件 im.message.receive_v1 并发布版本，即可在飞书私聊或群里 @机器人 与你的 ArgiAI 对话",
                ],
            },
        ],
    },
    {
        "id": "wecom",
        "name": "企业微信",
        "short": "企微",
        "color": "#07C160",
        "tagline": "企微群机器人极速推送，或企微自建应用 WXBizMsgCrypt 双向对话",
        "modes": [
            {
                "id": "webhook",
                "label": "企微群机器人（推送）",
                "bidirectional": False,
                "fields": [
                    {"key": "webhook_url", "label": "Webhook 地址", "required": True, "placeholder": "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..."},
                ],
                "steps": [
                    "在企业微信群聊右上角「群机器人 → 添加机器人」创建一个群机器人",
                    "复制 Webhook 地址粘贴到下方并保存",
                    "点击「发送测试消息」验证企微 Markdown 消息到达",
                ],
            },
            {
                "id": "app",
                "label": "企微自建应用（双向对话 + 推送）",
                "bidirectional": True,
                "fields": [
                    {"key": "corp_id", "label": "企业 ID (CorpID)", "required": True, "placeholder": "wwxxxxxxxxxxxx"},
                    {"key": "agent_id", "label": "应用 AgentId", "required": True, "placeholder": "1000002"},
                    {"key": "app_secret", "label": "应用 Secret", "required": True, "secret": True, "placeholder": "企微自建应用 Secret"},
                    {"key": "verification_token", "label": "接收消息 Token", "secret": True, "placeholder": "企微「接收消息」配置页生成的 Token"},
                    {"key": "encoding_aes_key", "label": "EncodingAESKey（43位）", "secret": True, "placeholder": "企微「接收消息」配置页生成的 43 位密钥"},
                    {"key": "default_touser", "label": "默认推送成员（可选）", "placeholder": "@all 或成员 UserID（竖线分隔）"},
                ],
                "steps": [
                    "在企业微信管理后台「应用管理 → 自建应用」创建应用并获取 CorpID / AgentId / Secret",
                    "将本页生成的专属回调 URL、Token 与 EncodingAESKey 填入企微「接收消息 → 设置 API 接收」",
                    "系统内置标准 WXBizMsgCrypt 加解密，保存后即可自动通过企微回调验证并开启双向对话",
                ],
            },
        ],
    },
    {
        "id": "dingtalk",
        "name": "钉钉",
        "short": "钉钉",
        "color": "#0089FF",
        "tagline": "支持钉钉加签群机器人推送与企业内部 Outgoing 机器人 @对话",
        "modes": [
            {
                "id": "webhook",
                "label": "自定义群机器人（推送）",
                "bidirectional": False,
                "fields": [
                    {"key": "webhook_url", "label": "Webhook 地址", "required": True, "placeholder": "https://oapi.dingtalk.com/robot/send?access_token=..."},
                    {"key": "secret", "label": "加签密钥 SEC...（可选）", "secret": True, "placeholder": "勾选「加签」时填写 SEC 开头的密钥"},
                ],
                "steps": [
                    "在钉钉群「群设置 → 机器人 → 添加机器人 → 自定义」创建机器人，安全设置建议勾选「加签」",
                    "填入 Webhook 地址与 SEC 加签密钥并保存",
                    "点击「发送测试消息」确认钉钉群收到通知",
                ],
            },
            {
                "id": "app",
                "label": "企业内部机器人（双向对话）",
                "bidirectional": True,
                "fields": [
                    {"key": "app_secret", "label": "机器人 AppSecret（验签用）", "secret": True, "placeholder": "钉钉开放平台机器人 AppSecret"},
                    {"key": "webhook_url", "label": "兜底推送 Webhook（可选）", "placeholder": "用于定时任务主动推送的群 Webhook 地址"},
                    {"key": "secret", "label": "兜底 Webhook 加签密钥（可选）", "secret": True, "placeholder": "SEC..."},
                ],
                "steps": [
                    "在钉钉开放平台创建企业内部机器人，消息接收模式选择「HTTP 模式」",
                    "将本页专属回调 URL 填入钉钉机器人「消息接收地址」，填入 AppSecret 开启签名校验",
                    "在钉钉群 @该机器人，系统会通过钉钉下发的 sessionWebhook 实时回复 AI 结果",
                ],
            },
        ],
    },
    {
        "id": "telegram",
        "name": "Telegram",
        "short": "TG",
        "color": "#26A5E4",
        "tagline": "填入 Bot Token 一键注册 Webhook，在 Telegram 私聊/群聊直连你的 ArgiAI",
        "modes": [
            {
                "id": "app",
                "label": "Telegram Bot（双向对话 + 推送）",
                "bidirectional": True,
                "fields": [
                    {"key": "bot_token", "label": "Bot Token", "required": True, "secret": True, "placeholder": "123456789:AAHxxxxxxxxxxxxxxxx"},
                    {"key": "chat_id", "label": "默认推送 Chat ID（可选）", "placeholder": "个人或群组数字 ID（如 123456789 或 -100xxxx）"},
                    {"key": "api_base", "label": "API 代理地址（可选）", "placeholder": "默认 https://api.telegram.org"},
                ],
                "steps": [
                    "在 Telegram 中私聊 @BotFather 发送 /newbot 创建机器人并复制 Bot Token",
                    "保存渠道后点击「一键注册 Telegram Webhook」，系统会自动绑定 HTTPS 回调地址与安全密钥",
                    "向你的 Bot 发送消息即可实时对话；填好 Chat ID 后也可接收定时推送",
                ],
            },
        ],
    },
    {
        "id": "slack",
        "name": "Slack",
        "short": "Slack",
        "color": "#4A154B",
        "tagline": "支持 Slack Incoming Webhook 推送或 Bot Events API 双向协作",
        "modes": [
            {
                "id": "webhook",
                "label": "Incoming Webhook（推送）",
                "bidirectional": False,
                "fields": [
                    {"key": "webhook_url", "label": "Incoming Webhook URL", "required": True, "placeholder": "https://hooks.slack.com/services/T000/B000/XXXX"},
                ],
                "steps": [
                    "在 Slack App 后台开启 Incoming Webhooks 并添加到目标频道",
                    "复制 Webhook URL 填入下方保存并测试发送",
                ],
            },
            {
                "id": "app",
                "label": "Slack App Bot（双向对话 + 推送）",
                "bidirectional": True,
                "fields": [
                    {"key": "bot_token", "label": "Bot User OAuth Token", "required": True, "secret": True, "placeholder": "xoxb-..."},
                    {"key": "signing_secret", "label": "Signing Secret", "secret": True, "placeholder": "Basic Information → Signing Secret"},
                    {"key": "channel_id", "label": "默认推送 Channel ID（可选）", "placeholder": "C0123456789"},
                ],
                "steps": [
                    "在 Slack API 创建 App，赋予 chat:write / app_mentions:read / im:history 权限并安装到工作区",
                    "开启 Event Subscriptions，把本页专属回调 URL 填入 Request URL（自动通过 url_verification）",
                ],
            },
        ],
    },
    {
        "id": "discord",
        "name": "Discord",
        "short": "Discord",
        "color": "#5865F2",
        "tagline": "支持 Discord 频道 Webhook 推送或 Bot 频道消息接入",
        "modes": [
            {
                "id": "webhook",
                "label": "频道 Webhook（推送）",
                "bidirectional": False,
                "fields": [
                    {"key": "webhook_url", "label": "Discord Webhook URL", "required": True, "placeholder": "https://discord.com/api/webhooks/..."},
                ],
                "steps": [
                    "在 Discord 频道「编辑频道 → 整合 → Webhook → 新建 Webhook」复制链接",
                    "填入下方保存后点击「发送测试消息」验证推送",
                ],
            },
            {
                "id": "app",
                "label": "Discord Bot / 网关桥接（双向）",
                "bidirectional": True,
                "fields": [
                    {"key": "bot_token", "label": "Bot Token", "required": True, "secret": True, "placeholder": "Discord Bot Token"},
                    {"key": "channel_id", "label": "默认推送 Channel ID", "placeholder": "Discord 频道数字 ID"},
                ],
                "steps": [
                    "填入 Discord Bot Token 与默认频道 ID 即可主动发消息",
                    "配合 Discord Interactions / Gateway 转发器将消息 POST 至本页专属回调 URL 即可双向回复",
                ],
            },
        ],
    },
    {
        "id": "custom",
        "name": "自定义渠道 / 微信桥接",
        "short": "自定义",
        "color": "#7C3AED",
        "tagline": "通用双向 Webhook 协议，轻松对接 Gewechat / Wechaty / OneBot 或企业内部系统",
        "modes": [
            {
                "id": "app",
                "label": "通用双向 Webhook（收发 + 同步返回）",
                "bidirectional": True,
                "fields": [
                    {"key": "webhook_url", "label": "出站推送 URL（可选）", "placeholder": "https://your-bridge.example.com/send"},
                    {"key": "auth_header", "label": "出站 Authorization 头（可选）", "secret": True, "placeholder": "Bearer your-token"},
                    {"key": "inbound_token", "label": "入站校验 Token（留空用系统密钥）", "secret": True, "placeholder": "自定义入站校验口令"},
                    {"key": "payload_template", "label": "出站 JSON 模板（可选）", "placeholder": "{\"title\": \"{{title}}\", \"text\": \"{{text}}\", \"chat_id\": \"{{chat_id}}\"}"},
                ],
                "steps": [
                    "任意第三方或微信桥接服务（如 Gewechat / Wechaty / OneBot）向本页回调 URL 发送 JSON：{\"text\": \"用户提问\", \"sender\": \"张三\", \"chat_id\": \"room_1\"}",
                    "请求头携带 X-Argi-Token: <安全密钥>（或 ?token=...），接口会直接返回 {\"ok\": true, \"reply\": \"AI回复\"}，如填写出站 URL 也会异步回推",
                ],
            },
        ],
    },
]

PROVIDER_BY_ID: dict[str, dict[str, Any]] = {p["id"]: p for p in PROVIDER_CATALOG}


def mask_secret_val(val: str) -> str:
    s = (val or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "••••••••"
    return f"{s[:4]}••••{s[-4:]}"


def mask_connector_config(cfg: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in (cfg or {}).items():
        if k in SECRET_CONFIG_KEYS and isinstance(v, str) and v.strip():
            out[k] = mask_secret_val(v)
        else:
            out[k] = v
    return out


def merge_connector_config(existing: dict[str, Any], incoming: dict[str, Any]) -> dict[str, Any]:
    merged = dict(existing or {})
    for k, v in (incoming or {}).items():
        if v is None:
            continue
        if isinstance(v, str):
            val = v.strip()
            if k in SECRET_CONFIG_KEYS and ("••••" in val or val == ""):
                # 掩码占位符或留空时保留原有密钥；如需显式清空可传 "__CLEAR__"
                if val == "__CLEAR__":
                    merged[k] = ""
                continue
            merged[k] = val
        else:
            merged[k] = v
    return merged


def serialize_connector(conn: dict[str, Any], *, callback_base: str = "", include_secret: bool = False) -> dict[str, Any]:
    item = dict(conn)
    cfg = dict(item.get("config") or {})
    item["has_secrets"] = {k: bool(str(cfg.get(k) or "").strip()) for k in SECRET_CONFIG_KEYS if k in cfg}
    if not include_secret:
        item["config"] = mask_connector_config(cfg)
    base = callback_base.rstrip("/")
    cid = item["id"]
    item["callback_url"] = f"{base}/api/im/connectors/{cid}/webhook" if base else f"/api/im/connectors/{cid}/webhook"
    spec = PROVIDER_BY_ID.get(item.get("provider", ""), {})
    item["provider_name"] = spec.get("name") or item.get("provider")
    item["provider_color"] = spec.get("color") or "#7C3AED"
    mode_meta = next((m for m in spec.get("modes", []) if m["id"] == item.get("mode")), None)
    item["bidirectional"] = bool(mode_meta.get("bidirectional")) if mode_meta else (item.get("mode") == "app")
    return item


# -------------------- 加解密与签名工具（飞书 / 企微 / 钉钉 / Slack） --------------------

def _feishu_sign(secret: str, timestamp: str) -> str:
    string_to_sign = f"{timestamp}\n{secret}".encode("utf-8")
    digest = hmac.new(string_to_sign, b"", digestmod=hashlib.sha256).digest()
    return base64.b64encode(digest).decode("utf-8")


def _feishu_decrypt(encrypt_key: str, encrypted_b64: str) -> dict[str, Any]:
    key = hashlib.sha256(encrypt_key.encode("utf-8")).digest()
    raw = base64.b64decode(encrypted_b64)
    iv, ct = raw[:16], raw[16:]
    decryptor = Cipher(algorithms.AES(key), modes.CBC(iv)).decryptor()
    padded = decryptor.update(ct) + decryptor.finalize()
    pad = padded[-1]
    if pad < 1 or pad > 16:
        raise ValueError("invalid feishu pkcs7 padding")
    plain = padded[:-pad].decode("utf-8")
    return json.loads(plain)


def _wecom_signature(token: str, timestamp: str, nonce: str, encrypt: str = "") -> str:
    parts = sorted([token, timestamp, nonce, encrypt]) if encrypt else sorted([token, timestamp, nonce])
    return hashlib.sha1("".join(parts).encode("utf-8")).hexdigest()


def _wecom_decrypt(encoding_aes_key: str, encrypted_b64: str, expected_corp_id: str = "") -> str:
    aes_key = base64.b64decode(encoding_aes_key.strip() + "=")
    iv = aes_key[:16]
    ct = base64.b64decode(encrypted_b64)
    decryptor = Cipher(algorithms.AES(aes_key), modes.CBC(iv)).decryptor()
    padded = decryptor.update(ct) + decryptor.finalize()
    pad = padded[-1]
    if pad < 1 or pad > 32:
        raise ValueError("invalid wecom padding")
    plain = padded[:-pad]
    msg_len = struct.unpack("!I", plain[16:20])[0]
    xml_bytes = plain[20 : 20 + msg_len]
    corp_id = plain[20 + msg_len :].decode("utf-8", errors="ignore")
    if expected_corp_id and corp_id and corp_id != expected_corp_id:
        raise ValueError("wecom corp_id mismatch")
    return xml_bytes.decode("utf-8")


def _dingtalk_sign(secret: str, timestamp_ms: str) -> str:
    s = f"{timestamp_ms}\n{secret}".encode("utf-8")
    digest = hmac.new(secret.encode("utf-8"), s, digestmod=hashlib.sha256).digest()
    return base64.b64encode(digest).decode("utf-8")


def _slack_verify(signing_secret: str, timestamp: str, raw_body: bytes, signature: str) -> bool:
    if not signing_secret or not timestamp or not signature:
        return False
    base = f"v0:{timestamp}:".encode("utf-8") + raw_body
    expected = "v0=" + hmac.new(signing_secret.encode("utf-8"), base, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


# -------------------- 出站消息发送（真实 HTTP 调用） --------------------

def send_connector_message(
    connector: dict[str, Any],
    *,
    title: str = "",
    text: str,
    reply_target: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """通过指定外部 IM 渠道发送消息，返回 {'ok': bool, 'status_code': int, 'detail': str}。"""
    provider = (connector.get("provider") or "").strip().lower()
    mode = (connector.get("mode") or "webhook").strip().lower()
    cfg = connector.get("config") or {}
    rt = reply_target or {}
    full_text = f"**{title}**\n\n{text}" if title else text
    plain_text = f"[{title}]\n{text}" if title else text

    t0 = time.time()
    try:
        with httpx.Client(timeout=12.0) as client:
            if provider == "feishu":
                if mode == "app" and cfg.get("app_id") and cfg.get("app_secret"):
                    base = (cfg.get("base_url") or "https://open.feishu.cn").rstrip("/")
                    tok_r = client.post(
                        f"{base}/open-apis/auth/v3/tenant_access_token/internal",
                        json={"app_id": cfg["app_id"], "app_secret": cfg["app_secret"]},
                    )
                    tok_data = tok_r.json()
                    token = tok_data.get("tenant_access_token")
                    if not token:
                        return {"ok": False, "status_code": tok_r.status_code, "detail": f"获取飞书 token 失败: {tok_data.get('msg') or tok_r.text[:160]}", "ms": int((time.time() - t0) * 1000)}
                    receive_id = rt.get("chat_id") or rt.get("open_id") or cfg.get("default_receive_id") or ""
                    receive_id_type = rt.get("receive_id_type") or ("chat_id" if rt.get("chat_id") else "open_id" if rt.get("open_id") else (cfg.get("receive_id_type") or "chat_id"))
                    if not receive_id:
                        return {"ok": False, "status_code": 400, "detail": "飞书自建应用发送缺少目标 receive_id（请填写默认推送群/用户 ID，或由飞书入站消息触发回复）", "ms": int((time.time() - t0) * 1000)}
                    r = client.post(
                        f"{base}/open-apis/im/v1/messages",
                        params={"receive_id_type": receive_id_type},
                        headers={"Authorization": f"Bearer {token}"},
                        json={
                            "receive_id": receive_id,
                            "msg_type": "interactive",
                            "content": json.dumps(
                                {
                                    "config": {"wide_screen_mode": True},
                                    "header": {"title": {"tag": "plain_text", "content": title or connector.get("name") or "ArgiAI 助理"}, "template": "purple"},
                                    "elements": [{"tag": "markdown", "content": text[:8000]}],
                                },
                                ensure_ascii=False,
                            ),
                        },
                    )
                    d = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
                    ok = r.status_code < 400 and (d.get("code", 0) == 0)
                    return {"ok": ok, "status_code": r.status_code, "detail": d.get("msg") or r.text[:240], "ms": int((time.time() - t0) * 1000)}
                wh = (cfg.get("webhook_url") or "").strip()
                if not wh:
                    return {"ok": False, "status_code": 400, "detail": "未配置飞书 Webhook 地址", "ms": 0}
                payload: dict[str, Any] = {
                    "msg_type": "interactive",
                    "card": {
                        "config": {"wide_screen_mode": True},
                        "header": {"title": {"tag": "plain_text", "content": title or connector.get("name") or "ArgiAI 通知"}, "template": "purple"},
                        "elements": [{"tag": "markdown", "content": text[:8000]}],
                    },
                }
                if cfg.get("secret"):
                    ts = str(int(time.time()))
                    payload["timestamp"] = ts
                    payload["sign"] = _feishu_sign(str(cfg["secret"]), ts)
                r = client.post(wh, json=payload)
                d = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
                ok = r.status_code < 400 and (d.get("code", d.get("StatusCode", 0)) == 0)
                return {"ok": ok, "status_code": r.status_code, "detail": d.get("msg") or d.get("StatusMessage") or r.text[:240], "ms": int((time.time() - t0) * 1000)}

            if provider == "wecom":
                if mode == "app" and cfg.get("corp_id") and cfg.get("app_secret") and cfg.get("agent_id"):
                    tok_r = client.get(
                        "https://qyapi.weixin.qq.com/cgi-bin/gettoken",
                        params={"corpid": cfg["corp_id"], "corpsecret": cfg["app_secret"]},
                    )
                    tok_d = tok_r.json()
                    token = tok_d.get("access_token")
                    if not token:
                        return {"ok": False, "status_code": tok_r.status_code, "detail": f"获取企微 access_token 失败: {tok_d.get('errmsg') or tok_r.text[:160]}", "ms": int((time.time() - t0) * 1000)}
                    touser = rt.get("from_user") or cfg.get("default_touser") or "@all"
                    r = client.post(
                        "https://qyapi.weixin.qq.com/cgi-bin/message/send",
                        params={"access_token": token},
                        json={
                            "touser": touser,
                            "msgtype": "markdown",
                            "agentid": int(str(cfg["agent_id"]).strip()),
                            "markdown": {"content": full_text[:2048]},
                        },
                    )
                    d = r.json()
                    ok = r.status_code < 400 and d.get("errcode", 0) == 0
                    return {"ok": ok, "status_code": r.status_code, "detail": d.get("errmsg") or r.text[:240], "ms": int((time.time() - t0) * 1000)}
                wh = (cfg.get("webhook_url") or "").strip()
                if not wh:
                    return {"ok": False, "status_code": 400, "detail": "未配置企业微信 Webhook 地址", "ms": 0}
                r = client.post(wh, json={"msgtype": "markdown", "markdown": {"content": full_text[:4096]}})
                d = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
                ok = r.status_code < 400 and d.get("errcode", 0) == 0
                return {"ok": ok, "status_code": r.status_code, "detail": d.get("errmsg") or r.text[:240], "ms": int((time.time() - t0) * 1000)}

            if provider == "dingtalk":
                session_wh = (rt.get("session_webhook") or "").strip()
                wh = session_wh or (cfg.get("webhook_url") or "").strip()
                if not wh:
                    return {"ok": False, "status_code": 400, "detail": "未配置钉钉 Webhook 地址（或缺少入站 sessionWebhook）", "ms": 0}
                url = wh
                if not session_wh and cfg.get("secret"):
                    ts_ms = str(int(time.time() * 1000))
                    sign = urllib.parse.quote_plus(_dingtalk_sign(str(cfg["secret"]), ts_ms))
                    sep = "&" if "?" in url else "?"
                    url = f"{url}{sep}timestamp={ts_ms}&sign={sign}"
                r = client.post(
                    url,
                    json={"msgtype": "markdown", "markdown": {"title": title or connector.get("name") or "ArgiAI", "text": full_text[:4000]}},
                )
                d = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
                ok = r.status_code < 400 and d.get("errcode", 0) == 0
                return {"ok": ok, "status_code": r.status_code, "detail": d.get("errmsg") or r.text[:240], "ms": int((time.time() - t0) * 1000)}

            if provider == "telegram":
                token = (cfg.get("bot_token") or "").strip()
                chat_id = str(rt.get("chat_id") or cfg.get("chat_id") or "").strip()
                if not token or not chat_id:
                    return {"ok": False, "status_code": 400, "detail": "Telegram 发送需要 Bot Token 与 Chat ID", "ms": 0}
                api_base = (cfg.get("api_base") or "https://api.telegram.org").rstrip("/")
                r = client.post(
                    f"{api_base}/bot{token}/sendMessage",
                    json={"chat_id": chat_id, "text": plain_text[:4096], "parse_mode": "Markdown"},
                )
                if r.status_code == 400:
                    # Markdown 语法转义失败时回退纯文本，保证必达
                    r = client.post(f"{api_base}/bot{token}/sendMessage", json={"chat_id": chat_id, "text": plain_text[:4096]})
                d = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
                return {"ok": r.status_code < 400 and bool(d.get("ok")), "status_code": r.status_code, "detail": d.get("description") or "OK", "ms": int((time.time() - t0) * 1000)}

            if provider == "slack":
                if mode == "app" and cfg.get("bot_token"):
                    channel_id = rt.get("channel_id") or cfg.get("channel_id") or ""
                    if not channel_id:
                        return {"ok": False, "status_code": 400, "detail": "Slack Bot 发送缺少 Channel ID", "ms": 0}
                    r = client.post(
                        "https://slack.com/api/chat.postMessage",
                        headers={"Authorization": f"Bearer {cfg['bot_token']}"},
                        json={"channel": channel_id, "text": plain_text[:4000]},
                    )
                    d = r.json()
                    return {"ok": r.status_code < 400 and bool(d.get("ok")), "status_code": r.status_code, "detail": d.get("error") or "OK", "ms": int((time.time() - t0) * 1000)}
                wh = (cfg.get("webhook_url") or "").strip()
                if not wh:
                    return {"ok": False, "status_code": 400, "detail": "未配置 Slack Webhook URL", "ms": 0}
                r = client.post(wh, json={"text": plain_text[:4000]})
                return {"ok": r.status_code < 400, "status_code": r.status_code, "detail": r.text[:240], "ms": int((time.time() - t0) * 1000)}

            if provider == "discord":
                if mode == "app" and cfg.get("bot_token") and (rt.get("channel_id") or cfg.get("channel_id")):
                    ch_id = rt.get("channel_id") or cfg.get("channel_id")
                    r = client.post(
                        f"https://discord.com/api/v10/channels/{ch_id}/messages",
                        headers={"Authorization": f"Bot {cfg['bot_token']}"},
                        json={"content": full_text[:1980]},
                    )
                    return {"ok": r.status_code < 400, "status_code": r.status_code, "detail": r.text[:240] or "OK", "ms": int((time.time() - t0) * 1000)}
                wh = (cfg.get("webhook_url") or "").strip()
                if not wh:
                    return {"ok": False, "status_code": 400, "detail": "未配置 Discord Webhook URL", "ms": 0}
                r = client.post(wh, json={"content": full_text[:1980]})
                return {"ok": r.status_code < 400, "status_code": r.status_code, "detail": r.text[:240] or "OK", "ms": int((time.time() - t0) * 1000)}

            # custom / generic HTTP webhook (supports Gewechat / Wechaty / OneBot / Enterprise bridge)
            wh = (cfg.get("webhook_url") or "").strip()
            if not wh:
                return {"ok": False, "status_code": 400, "detail": "未配置自定义出站 URL（同步入站调用将直接通过 HTTP 响应返回结果）", "ms": 0}
            headers: dict[str, str] = {"Content-Type": "application/json"}
            if cfg.get("auth_header"):
                headers["Authorization"] = str(cfg["auth_header"])
            tpl = (cfg.get("payload_template") or "").strip()
            if tpl:
                rendered = (
                    tpl.replace("{{title}}", json.dumps(title or connector.get("name") or "ArgiAI", ensure_ascii=False)[1:-1])
                    .replace("{{text}}", json.dumps(text, ensure_ascii=False)[1:-1])
                    .replace("{{chat_id}}", json.dumps(str(rt.get("chat_id") or ""), ensure_ascii=False)[1:-1])
                    .replace("{{sender}}", json.dumps(str(rt.get("sender") or ""), ensure_ascii=False)[1:-1])
                )
                try:
                    body_json = json.loads(rendered)
                except Exception:
                    body_json = {"title": title, "text": text, "chat_id": rt.get("chat_id") or ""}
            else:
                body_json = {
                    "connector_id": connector["id"],
                    "title": title or connector.get("name") or "ArgiAI",
                    "text": text,
                    "content": text,
                    "chat_id": rt.get("chat_id") or "",
                    "sender": rt.get("sender") or "",
                }
            r = client.post(wh, headers=headers, json=body_json)
            return {"ok": r.status_code < 400, "status_code": r.status_code, "detail": r.text[:240] or "OK", "ms": int((time.time() - t0) * 1000)}
    except Exception as exc:
        return {"ok": False, "status_code": 0, "detail": str(exc)[:300], "ms": int((time.time() - t0) * 1000)}


def register_telegram_webhook(connector: dict[str, Any], callback_url: str) -> dict[str, Any]:
    cfg = connector.get("config") or {}
    token = (cfg.get("bot_token") or "").strip()
    if not token:
        return {"ok": False, "detail": "请先填写 Telegram Bot Token"}
    api_base = (cfg.get("api_base") or "https://api.telegram.org").rstrip("/")
    try:
        with httpx.Client(timeout=12.0) as client:
            r = client.post(
                f"{api_base}/bot{token}/setWebhook",
                json={
                    "url": callback_url,
                    "secret_token": (connector.get("webhook_secret") or "")[:256],
                },
            )
            d = r.json()
            return {"ok": bool(d.get("ok")), "detail": d.get("description") or r.text[:240], "url": callback_url}
    except Exception as exc:
        return {"ok": False, "detail": str(exc)[:240], "url": callback_url}


# -------------------- 入站回调解析（统一输出标准动作） --------------------

def parse_inbound_webhook(
    connector: dict[str, Any],
    *,
    method: str,
    headers: dict[str, str],
    query: dict[str, str],
    raw_body: bytes,
) -> dict[str, Any]:
    """解析外部 IM 平台回调请求，返回统一动作字典：
    - {'action': 'challenge', 'content_type': 'application/json'|'text/plain', 'body': ...}
    - {'action': 'ignore', 'reason': ...}
    - {'action': 'unauthorized', 'reason': ...}
    - {'action': 'message', 'text': str, 'sender': str, 'reply_target': dict, 'sync_reply': bool}
    """
    provider = (connector.get("provider") or "").strip().lower()
    cfg = connector.get("config") or {}
    hdr = {k.lower(): v for k, v in headers.items()}

    # 1. 企业微信 GET URL 验证 & POST XML 回调
    if provider == "wecom":
        token = str(cfg.get("verification_token") or "")
        aes_key = str(cfg.get("encoding_aes_key") or "")
        corp_id = str(cfg.get("corp_id") or "")
        msg_sig = query.get("msg_signature", "")
        ts = query.get("timestamp", "")
        nonce = query.get("nonce", "")
        if method.upper() == "GET":
            echostr = query.get("echostr", "")
            if token and msg_sig:
                expected = _wecom_signature(token, ts, nonce, echostr)
                if not hmac.compare_digest(expected, msg_sig):
                    return {"action": "unauthorized", "reason": "企微回调签名校验失败"}
            if aes_key and echostr:
                try:
                    plain = _wecom_decrypt(aes_key, echostr, corp_id)
                    return {"action": "challenge", "content_type": "text/plain", "body": plain}
                except Exception as exc:
                    return {"action": "unauthorized", "reason": f"企微 echostr 解密失败: {exc}"}
            return {"action": "challenge", "content_type": "text/plain", "body": echostr or "ok"}

        xml_text = raw_body.decode("utf-8", errors="replace").strip()
        if not xml_text:
            return {"action": "ignore", "reason": "empty body"}
        try:
            root = ET.fromstring(xml_text)
        except Exception as exc:
            return {"action": "ignore", "reason": f"invalid xml: {exc}"}
        enc_el = root.find("Encrypt")
        if enc_el is not None and enc_el.text:
            if token and msg_sig:
                expected = _wecom_signature(token, ts, nonce, enc_el.text)
                if not hmac.compare_digest(expected, msg_sig):
                    return {"action": "unauthorized", "reason": "企微消息签名校验失败"}
            if not aes_key:
                return {"action": "unauthorized", "reason": "未配置企微 EncodingAESKey，无法解密加密消息"}
            try:
                inner_xml = _wecom_decrypt(aes_key, enc_el.text, corp_id)
                root = ET.fromstring(inner_xml)
            except Exception as exc:
                return {"action": "unauthorized", "reason": f"企微消息解密失败: {exc}"}
        msg_type = (root.findtext("MsgType") or "").strip().lower()
        if msg_type != "text":
            return {"action": "ignore", "reason": f"unsupported wecom msg_type={msg_type}"}
        text = (root.findtext("Content") or "").strip()
        from_user = (root.findtext("FromUserName") or "").strip()
        if not text:
            return {"action": "ignore", "reason": "empty text"}
        return {
            "action": "message",
            "text": text,
            "sender": from_user or "wecom_user",
            "reply_target": {"from_user": from_user},
            "sync_reply": False,
        }

    # 非 XML 平台统一解析 JSON
    if method.upper() == "GET":
        return {"action": "challenge", "content_type": "application/json", "body": {"ok": True, "connector_id": connector["id"], "provider": provider}}

    try:
        data = json.loads(raw_body.decode("utf-8") or "{}")
    except Exception:
        return {"action": "ignore", "reason": "invalid json payload"}

    # 2. 飞书
    if provider == "feishu":
        if "encrypt" in data:
            ek = str(cfg.get("encrypt_key") or "")
            if not ek:
                return {"action": "unauthorized", "reason": "收到飞书加密事件但未配置 Encrypt Key"}
            try:
                data = _feishu_decrypt(ek, str(data["encrypt"]))
            except Exception as exc:
                return {"action": "unauthorized", "reason": f"飞书事件解密失败: {exc}"}
        v_tok = str(cfg.get("verification_token") or "")
        in_tok = str(data.get("token") or (data.get("header") or {}).get("token") or "")
        if v_tok and in_tok and not hmac.compare_digest(v_tok, in_tok):
            return {"action": "unauthorized", "reason": "飞书 Verification Token 不匹配"}
        if data.get("type") == "url_verification" or "challenge" in data:
            return {"action": "challenge", "content_type": "application/json", "body": {"challenge": data.get("challenge", "")}}
        ev = data.get("event") or {}
        msg = ev.get("message") or {}
        if not msg:
            return {"action": "ignore", "reason": "non-message feishu event"}
        raw_c = msg.get("content") or ""
        try:
            parsed_c = json.loads(raw_c) if isinstance(raw_c, str) else raw_c
            text = str(parsed_c.get("text") or "").strip() if isinstance(parsed_c, dict) else str(raw_c).strip()
        except Exception:
            text = str(raw_c).strip()
        text = re.sub(r"@_user_\d+\s*", "", text).strip()
        if not text:
            return {"action": "ignore", "reason": "empty feishu message"}
        sender_id = ((ev.get("sender") or {}).get("sender_id") or {}).get("open_id") or "feishu_user"
        chat_id = msg.get("chat_id") or ""
        return {
            "action": "message",
            "text": text,
            "sender": str(sender_id),
            "reply_target": {"chat_id": chat_id, "open_id": sender_id, "receive_id_type": "chat_id" if chat_id else "open_id"},
            "sync_reply": False,
        }

    # 3. 钉钉 Outgoing Robot
    if provider == "dingtalk":
        app_sec = str(cfg.get("app_secret") or "")
        in_ts = hdr.get("timestamp", "")
        in_sign = hdr.get("sign", "")
        if app_sec and in_ts and in_sign:
            expected = _dingtalk_sign(app_sec, in_ts)
            if not hmac.compare_digest(expected, in_sign):
                return {"action": "unauthorized", "reason": "钉钉 Outgoing 签名校验失败"}
        text_obj = data.get("text") or {}
        text = str(text_obj.get("content") if isinstance(text_obj, dict) else data.get("content") or "").strip()
        if not text:
            return {"action": "ignore", "reason": "empty dingtalk text"}
        return {
            "action": "message",
            "text": text,
            "sender": str(data.get("senderNick") or data.get("senderStaffId") or "dingtalk_user"),
            "reply_target": {"session_webhook": str(data.get("sessionWebhook") or ""), "chat_id": str(data.get("conversationId") or "")},
            "sync_reply": False,
        }

    # 4. Telegram Webhook
    if provider == "telegram":
        expected_sec = (connector.get("webhook_secret") or "")[:256]
        in_sec = hdr.get("x-telegram-bot-api-secret-token", "")
        if expected_sec and in_sec and not hmac.compare_digest(expected_sec, in_sec):
            return {"action": "unauthorized", "reason": "Telegram Secret Token 不匹配"}
        msg = data.get("message") or data.get("edited_message") or {}
        text = str(msg.get("text") or "").strip()
        if not text:
            return {"action": "ignore", "reason": "non-text telegram update"}
        chat_id = str((msg.get("chat") or {}).get("id") or "")
        sender = str((msg.get("from") or {}).get("username") or (msg.get("from") or {}).get("first_name") or "tg_user")
        return {
            "action": "message",
            "text": text,
            "sender": sender,
            "reply_target": {"chat_id": chat_id},
            "sync_reply": False,
        }

    # 5. Slack Events API
    if provider == "slack":
        ss = str(cfg.get("signing_secret") or "")
        if ss and hdr.get("x-slack-signature"):
            if not _slack_verify(ss, hdr.get("x-slack-request-timestamp", ""), raw_body, hdr.get("x-slack-signature", "")):
                return {"action": "unauthorized", "reason": "Slack 签名校验失败"}
        if data.get("type") == "url_verification":
            return {"action": "challenge", "content_type": "application/json", "body": {"challenge": data.get("challenge", "")}}
        ev = data.get("event") or {}
        if ev.get("bot_id") or ev.get("subtype") == "bot_message":
            return {"action": "ignore", "reason": "ignore slack bot echo"}
        text = re.sub(r"<@[A-Z0-9]+>\s*", "", str(ev.get("text") or "")).strip()
        if not text:
            return {"action": "ignore", "reason": "empty slack event text"}
        return {
            "action": "message",
            "text": text,
            "sender": str(ev.get("user") or "slack_user"),
            "reply_target": {"channel_id": str(ev.get("channel") or "")},
            "sync_reply": False,
        }

    # 6. Discord
    if provider == "discord":
        if data.get("type") == 1:
            return {"action": "challenge", "content_type": "application/json", "body": {"type": 1}}
        text = str(data.get("content") or data.get("text") or "").strip()
        if not text:
            return {"action": "ignore", "reason": "empty discord text"}
        return {
            "action": "message",
            "text": text,
            "sender": str((data.get("author") or {}).get("username") if isinstance(data.get("author"), dict) else data.get("sender") or "discord_user"),
            "reply_target": {"channel_id": str(data.get("channel_id") or cfg.get("channel_id") or "")},
            "sync_reply": True,
        }

    # 7. 自定义通用通道（Gewechat / Wechaty / OneBot / 自建桥接）
    expected_tok = str(cfg.get("inbound_token") or connector.get("webhook_secret") or "").strip()
    auth_hdr = hdr.get("authorization", "")
    in_tok = (
        hdr.get("x-argi-token")
        or (auth_hdr[7:].strip() if auth_hdr.lower().startswith("bearer ") else "")
        or query.get("token", "")
        or str(data.get("token") or "")
    ).strip()
    if expected_tok and not hmac.compare_digest(expected_tok, in_tok):
        return {"action": "unauthorized", "reason": "自定义渠道入站 Token 校验失败（请传 X-Argi-Token 或 ?token=）"}
    text = str(data.get("text") or data.get("content") or data.get("message") or data.get("raw_message") or "").strip()
    if not text:
        return {"action": "ignore", "reason": "empty custom message"}
    return {
        "action": "message",
        "text": text,
        "sender": str(data.get("sender") or data.get("sender_name") or data.get("user_id") or "external_user"),
        "reply_target": {
            "chat_id": str(data.get("chat_id") or data.get("conversation_id") or data.get("room_id") or ""),
            "sender": str(data.get("sender") or data.get("user_id") or ""),
        },
        "sync_reply": True,
    }
