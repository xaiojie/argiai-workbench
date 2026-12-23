"""三期行业工具包真实协议适配层：
1. 飞书知识库 / 云文档 Open API 真实客户端（鉴权 + 空间节点遍历 + 文档正文拉取）
2. 邮件管家真实 IMAP 收信 / SMTP 发信客户端（Python 标准库 imaplib + smtplib + MIME 解码）
3. Odoo ERP 真实 JSON-RPC 客户端（common.authenticate + object.execute_kw，查数直通、写回强制审批）
4. 轻量进化实验室沙箱 A/B 对比与人工一键发布/回滚引擎（严格禁止修改任何源码文件）
"""
from __future__ import annotations

import email
import imaplib
import json
import os
import random
import smtplib
import socket
import struct
import time
from email.header import decode_header
from email.mime.text import MIMEText
from email.utils import formataddr
from typing import Any

import httpx

# ==============================================================================
# 1. 飞书 Open API 知识库/云文档同步客户端
# ==============================================================================
DEFAULT_FEISHU_CONFIG: dict[str, Any] = {
    "enabled": False,
    "app_id": "",
    "app_secret": "",
    "base_url": "https://open.feishu.cn/open-apis",
}


class FeishuClient:
    def __init__(self, app_id: str, app_secret: str, base_url: str = "https://open.feishu.cn/open-apis"):
        self.app_id = app_id.strip()
        self.app_secret = app_secret.strip()
        self.base_url = base_url.rstrip("/") or "https://open.feishu.cn/open-apis"

    def get_tenant_access_token(self) -> str:
        if not self.app_id or not self.app_secret:
            raise RuntimeError("请先在后台配置飞书 App ID 与 App Secret")
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(
                f"{self.base_url}/auth/v3/tenant_access_token/internal",
                json={"app_id": self.app_id, "app_secret": self.app_secret},
            )
            data = resp.json()
            if resp.status_code != 200 or data.get("code") != 0:
                raise RuntimeError(f"飞书鉴权失败：{data.get('msg') or resp.text[:160]}")
            return str(data["tenant_access_token"])

    def test_connection(self) -> dict[str, Any]:
        t0 = time.monotonic()
        try:
            tok = self.get_tenant_access_token()
            with httpx.Client(timeout=12.0) as client:
                r = client.get(f"{self.base_url}/wiki/v2/spaces?page_size=20", headers={"Authorization": f"Bearer {tok}"})
                d = r.json()
            ms = int((time.monotonic() - t0) * 1000)
            spaces = (d.get("data") or {}).get("items") or []
            return {"ok": True, "ms": ms, "spaces_count": len(spaces), "spaces": [{"space_id": s.get("space_id"), "name": s.get("name")} for s in spaces[:20]]}
        except Exception as exc:
            return {"ok": False, "ms": int((time.monotonic() - t0) * 1000), "error": str(exc)}

    def fetch_wiki_documents(self, space_id: str, parent_node_token: str = "", limit: int = 20) -> list[dict[str, Any]]:
        tok = self.get_tenant_access_token()
        hdrs = {"Authorization": f"Bearer {tok}"}
        params: dict[str, Any] = {"page_size": max(1, min(50, limit))}
        if parent_node_token:
            params["parent_node_token"] = parent_node_token
        docs: list[dict[str, Any]] = []
        with httpx.Client(timeout=15.0) as client:
            r = client.get(f"{self.base_url}/wiki/v2/spaces/{space_id}/nodes", params=params, headers=hdrs)
            data = r.json()
            if r.status_code != 200 or data.get("code") != 0:
                raise RuntimeError(f"读取飞书知识库节点失败：{data.get('msg') or r.text[:180]}")
            nodes = (data.get("data") or {}).get("items") or []
            for n in nodes[:limit]:
                obj_token = str(n.get("obj_token") or "")
                obj_type = str(n.get("obj_type") or "")
                title = str(n.get("title") or obj_token or "未命名飞书文档")
                raw_content = ""
                if obj_type in ("docx", "doc") and obj_token:
                    cr = client.get(f"{self.base_url}/docx/v1/documents/{obj_token}/raw_content", headers=hdrs)
                    if cr.status_code == 200 and cr.json().get("code") == 0:
                        raw_content = str((cr.json().get("data") or {}).get("content") or "")
                docs.append({
                    "external_id": obj_token or str(n.get("node_token") or ""),
                    "title": title,
                    "content": raw_content or f"飞书节点（{obj_type}）：{title}",
                    "external_url": f"https://feishu.cn/wiki/{n.get('node_token')}" if n.get("node_token") else "",
                })
        return docs


# ==============================================================================
# 2. 邮件管家真实 IMAP / SMTP 客户端 + 域名/DNS MX 自动推导 + 平台兜底代发
# ==============================================================================
DEFAULT_PLATFORM_SMTP: dict[str, Any] = {
    "enabled": False,
    "provider_label": "ArgiAI 平台发信通道",
    "from_name": "ArgiAI 助理",
    "from_email": "",
    "smtp_host": "",
    "smtp_port": 465,
    "username": "",
    "password": "",
    "use_ssl": True,
    "allow_user_relay": True,
}

# 常见个人/企业邮箱域名直查表（零网络延迟）
_KNOWN_MAIL_DOMAINS: dict[str, dict[str, Any]] = {
    "qq.com": {
        "provider_id": "qq",
        "provider_name": "QQ 邮箱",
        "imap_host": "imap.qq.com",
        "imap_port": 993,
        "smtp_host": "smtp.qq.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请前往 QQ 邮箱「设置 → 账户 → POP3/IMAP/SMTP」开启服务并获取 16 位授权码",
    },
    "foxmail.com": {
        "provider_id": "qq",
        "provider_name": "Foxmail / QQ 邮箱",
        "imap_host": "imap.qq.com",
        "imap_port": 993,
        "smtp_host": "smtp.qq.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "Foxmail 共用 QQ 邮箱通道，请使用 QQ 邮箱生成的 16 位授权码登录",
    },
    "163.com": {
        "provider_id": "netease",
        "provider_name": "网易 163 邮箱",
        "imap_host": "imap.163.com",
        "imap_port": 993,
        "smtp_host": "smtp.163.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请在 163 邮箱「设置 → POP3/SMTP/IMAP」开启并新增客户端授权密码",
    },
    "126.com": {
        "provider_id": "netease",
        "provider_name": "网易 126 邮箱",
        "imap_host": "imap.126.com",
        "imap_port": 993,
        "smtp_host": "smtp.126.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请在 126 邮箱「设置 → POP3/SMTP/IMAP」开启并新增客户端授权密码",
    },
    "yeah.net": {
        "provider_id": "netease",
        "provider_name": "网易 Yeah 邮箱",
        "imap_host": "imap.yeah.net",
        "imap_port": 993,
        "smtp_host": "smtp.yeah.net",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请在 Yeah 邮箱设置中开启 IMAP/SMTP 并使用客户端授权密码",
    },
    "gmail.com": {
        "provider_id": "gmail",
        "provider_name": "Gmail",
        "imap_host": "imap.gmail.com",
        "imap_port": 993,
        "smtp_host": "smtp.gmail.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请开启 Google 两步验证后，在「安全性 → 应用专用密码」生成 16 位密码",
    },
    "googlemail.com": {
        "provider_id": "gmail",
        "provider_name": "Gmail",
        "imap_host": "imap.gmail.com",
        "imap_port": 993,
        "smtp_host": "smtp.gmail.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请使用 Google 应用专用密码（App Password）登录",
    },
    "outlook.com": {
        "provider_id": "outlook",
        "provider_name": "Outlook / Microsoft 365",
        "imap_host": "outlook.office365.com",
        "imap_port": 993,
        "smtp_host": "smtp.office365.com",
        "smtp_port": 587,
        "use_ssl": True,
        "auth_tip": "Outlook 推荐使用端口 587（STARTTLS）及 Microsoft 账号应用密码",
    },
    "hotmail.com": {
        "provider_id": "outlook",
        "provider_name": "Outlook / Hotmail",
        "imap_host": "outlook.office365.com",
        "imap_port": 993,
        "smtp_host": "smtp.office365.com",
        "smtp_port": 587,
        "use_ssl": True,
        "auth_tip": "Hotmail 使用 Microsoft 365 通道（SMTP 587 STARTTLS）",
    },
    "live.com": {
        "provider_id": "outlook",
        "provider_name": "Outlook / Live",
        "imap_host": "outlook.office365.com",
        "imap_port": 993,
        "smtp_host": "smtp.office365.com",
        "smtp_port": 587,
        "use_ssl": True,
        "auth_tip": "Microsoft Live 使用 Office 365 通道（SMTP 587 STARTTLS）",
    },
    "aliyun.com": {
        "provider_id": "aliyun",
        "provider_name": "阿里云邮箱",
        "imap_host": "imap.aliyun.com",
        "imap_port": 993,
        "smtp_host": "smtp.aliyun.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请使用阿里云邮箱账号密码或独立客户端授权密码",
    },
    "feishu.cn": {
        "provider_id": "feishu",
        "provider_name": "飞书邮箱",
        "imap_host": "imap.feishu.cn",
        "imap_port": 993,
        "smtp_host": "smtp.feishu.cn",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请在飞书邮箱「设置 → 第三方客户端登录」中生成专属客户端密码",
    },
    "larksuite.com": {
        "provider_id": "feishu",
        "provider_name": "Lark 飞书国际版邮箱",
        "imap_host": "imap.larksuite.com",
        "imap_port": 993,
        "smtp_host": "smtp.larksuite.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请在 Lark 邮箱设置中开启第三方客户端并生成专属密码",
    },
    "dingtalk.com": {
        "provider_id": "aliyun",
        "provider_name": "钉钉邮箱",
        "imap_host": "imap.qiye.aliyun.com",
        "imap_port": 993,
        "smtp_host": "smtp.qiye.aliyun.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "钉钉邮箱底层使用阿里企业邮，请在邮箱设置中开启三方客户端密码",
    },
    "icloud.com": {
        "provider_id": "icloud",
        "provider_name": "Apple iCloud 邮箱",
        "imap_host": "imap.mail.me.com",
        "imap_port": 993,
        "smtp_host": "smtp.mail.me.com",
        "smtp_port": 587,
        "use_ssl": True,
        "auth_tip": "请在 appleid.apple.com 生成「App 专用密码」",
    },
    "sina.com": {
        "provider_id": "sina",
        "provider_name": "新浪邮箱",
        "imap_host": "imap.sina.com",
        "imap_port": 993,
        "smtp_host": "smtp.sina.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请在新浪邮箱设置中开启 IMAP/SMTP 并生成授权码",
    },
    "139.com": {
        "provider_id": "139",
        "provider_name": "中国移动 139 邮箱",
        "imap_host": "imap.139.com",
        "imap_port": 993,
        "smtp_host": "smtp.139.com",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请在 139 邮箱设置中开启客户端授权码",
    },
    "189.cn": {
        "provider_id": "189",
        "provider_name": "中国电信 189 邮箱",
        "imap_host": "imap.189.cn",
        "imap_port": 993,
        "smtp_host": "smtp.189.cn",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "请在 189 邮箱设置中开启客户端授权码",
    },
}

# 企业自定义域名 MX 记录特征反查表
_MX_PROVIDER_RULES: list[tuple[tuple[str, ...], dict[str, Any]]] = [
    (
        ("exmail.qq.com", "mxbiz1.qq.com", "mxbiz2.qq.com", "qq.com"),
        {
            "provider_id": "exmail",
            "provider_name": "腾讯企业邮 / 企微邮箱",
            "imap_host": "imap.exmail.qq.com",
            "imap_port": 993,
            "smtp_host": "smtp.exmail.qq.com",
            "smtp_port": 465,
            "use_ssl": True,
            "auth_tip": "已在企业微信/腾讯企业邮检测到 MX 记录，请使用微信扫码在邮箱设置中生成的客户端专用密码",
        },
    ),
    (
        ("mxhichina.com", "qiye.aliyun.com", "alibaba-inc.com", "aliyun.com"),
        {
            "provider_id": "aliyun",
            "provider_name": "阿里企业邮箱",
            "imap_host": "imap.qiye.aliyun.com",
            "imap_port": 993,
            "smtp_host": "smtp.qiye.aliyun.com",
            "smtp_port": 465,
            "use_ssl": True,
            "auth_tip": "已通过 MX 自动识别为阿里企业邮箱，请填写邮箱密码或三方客户端安全密码",
        },
    ),
    (
        ("feishu.cn", "larksuite.com"),
        {
            "provider_id": "feishu",
            "provider_name": "飞书企业邮箱",
            "imap_host": "imap.feishu.cn",
            "imap_port": 993,
            "smtp_host": "smtp.feishu.cn",
            "smtp_port": 465,
            "use_ssl": True,
            "auth_tip": "已通过 MX 自动识别为飞书企业邮箱，请在飞书邮箱设置中生成三方客户端专用密码",
        },
    ),
    (
        ("qiye.163.com", "ym.163.com", "mxmail.netease.com", "netease.com"),
        {
            "provider_id": "netease",
            "provider_name": "网易企业邮箱",
            "imap_host": "imaphz.qiye.163.com",
            "imap_port": 993,
            "smtp_host": "smtphz.qiye.163.com",
            "smtp_port": 465,
            "use_ssl": True,
            "auth_tip": "已通过 MX 自动识别为网易企业邮箱，请使用客户端授权密码登录",
        },
    ),
    (
        ("google.com", "googlemail.com", "aspmx.l.google.com"),
        {
            "provider_id": "gmail",
            "provider_name": "Google Workspace 邮箱",
            "imap_host": "imap.gmail.com",
            "imap_port": 993,
            "smtp_host": "smtp.gmail.com",
            "smtp_port": 465,
            "use_ssl": True,
            "auth_tip": "已通过 MX 自动识别为 Google Workspace，请开启两步验证后使用应用专用密码",
        },
    ),
    (
        ("protection.outlook.com", "outlook.com", "office365.com"),
        {
            "provider_id": "outlook",
            "provider_name": "Microsoft 365 企业邮箱",
            "imap_host": "outlook.office365.com",
            "imap_port": 993,
            "smtp_host": "smtp.office365.com",
            "smtp_port": 587,
            "use_ssl": True,
            "auth_tip": "已通过 MX 自动识别为 Microsoft 365（SMTP 587 STARTTLS）",
        },
    ),
    (
        ("zoho.com", "zoho.eu", "zoho.com.cn"),
        {
            "provider_id": "zoho",
            "provider_name": "Zoho 企业邮箱",
            "imap_host": "imap.zoho.com",
            "imap_port": 993,
            "smtp_host": "smtp.zoho.com",
            "smtp_port": 465,
            "use_ssl": True,
            "auth_tip": "已通过 MX 识别为 Zoho Mail，请在账号安全页开启 IMAP/SMTP 应用密码",
        },
    ),
]


def _get_system_dns_servers() -> list[str]:
    servers: list[str] = []
    try:
        if os.path.exists("/etc/resolv.conf"):
            with open("/etc/resolv.conf", "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    s = line.strip()
                    if s.startswith("nameserver "):
                        ip = s.split()[1].strip()
                        if ":" not in ip and ip:  # IPv4 UDP
                            servers.append(ip)
    except Exception:
        pass
    for fb in ("223.5.5.5", "8.8.8.8"):
        if fb not in servers:
            servers.append(fb)
    return servers[:2]


def _read_dns_name(buf: bytes, offset: int) -> tuple[str, int]:
    labels: list[str] = []
    jumped = False
    orig_next = offset
    seen: set[int] = set()
    while offset < len(buf):
        if offset in seen:
            break
        seen.add(offset)
        length = buf[offset]
        if length == 0:
            if not jumped:
                orig_next = offset + 1
            break
        if (length & 0xC0) == 0xC0:
            if offset + 1 >= len(buf):
                break
            ptr = ((length & 0x3F) << 8) | buf[offset + 1]
            if not jumped:
                orig_next = offset + 2
                jumped = True
            offset = ptr
            continue
        offset += 1
        labels.append(buf[offset : offset + length].decode("ascii", errors="ignore"))
        offset += length
    return ".".join(labels).lower().rstrip("."), orig_next


def lookup_mx_hosts(domain: str, timeout: float = 1.5) -> list[str]:
    """零依赖纯 Python UDP DNS MX 查询，用于企业自定义域名邮箱自动反查服务商。"""
    domain = domain.strip().lower().rstrip(".")
    if not domain or "." not in domain:
        return []
    tid = random.randint(1, 65534)
    header = struct.pack("!HHHHHH", tid, 0x0100, 1, 0, 0, 0)
    qname = b"".join(bytes([len(p)]) + p.encode("ascii", errors="ignore") for p in domain.split(".") if p) + b"\x00"
    packet = header + qname + struct.pack("!HH", 15, 1)  # TYPE=MX (15), CLASS=IN (1)

    for ns in _get_system_dns_servers():
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(timeout)
        try:
            sock.sendto(packet, (ns, 53))
            resp, _ = sock.recvfrom(2048)
            if len(resp) < 12:
                continue
            r_tid, _flags, qdcount, ancount, _, _ = struct.unpack("!HHHHHH", resp[:12])
            if r_tid != tid or ancount == 0:
                continue
            pos = 12
            for _ in range(qdcount):
                _, pos = _read_dns_name(resp, pos)
                pos += 4
            results: list[tuple[int, str]] = []
            for _ in range(ancount):
                if pos >= len(resp):
                    break
                _, pos = _read_dns_name(resp, pos)
                if pos + 10 > len(resp):
                    break
                rtype, _rclass, _ttl, rdlength = struct.unpack("!HHIH", resp[pos : pos + 10])
                pos += 10
                rdata_end = pos + rdlength
                if rtype == 15 and rdlength >= 3 and rdata_end <= len(resp):
                    pref = struct.unpack("!H", resp[pos : pos + 2])[0]
                    mx_host, _ = _read_dns_name(resp, pos + 2)
                    if mx_host:
                        results.append((pref, mx_host))
                pos = rdata_end
            if results:
                results.sort(key=lambda x: x[0])
                return [h for _, h in results[:5]]
        except Exception:
            continue
        finally:
            try:
                sock.close()
            except Exception:
                pass
    return []


def detect_mail_server_config(email_addr: str, *, allow_mx_lookup: bool = True) -> dict[str, Any]:
    """根据邮箱地址自动推导 IMAP/SMTP 服务器配置：先命中常见域名，再对企业自建域名做 DNS MX 反查。"""
    raw = (email_addr or "").strip().lower()
    if "@" not in raw:
        return {"detected": False, "domain": "", "matched_by": "invalid", "mx_hosts": []}
    domain = raw.split("@", 1)[1].strip()
    if not domain or "." not in domain:
        return {"detected": False, "domain": domain, "matched_by": "invalid", "mx_hosts": []}

    if domain in _KNOWN_MAIL_DOMAINS:
        info = dict(_KNOWN_MAIL_DOMAINS[domain])
        return {"detected": True, "domain": domain, "matched_by": "domain", "mx_hosts": [], **info}

    mx_hosts = lookup_mx_hosts(domain) if allow_mx_lookup else []
    for mx in mx_hosts:
        for patterns, info in _MX_PROVIDER_RULES:
            if any(mx == p or mx.endswith("." + p) for p in patterns):
                return {"detected": True, "domain": domain, "matched_by": "mx", "mx_hosts": mx_hosts, **dict(info)}

    # 未命中已知大厂，提供标准企业自建邮局建议值
    return {
        "detected": False,
        "domain": domain,
        "matched_by": "fallback",
        "mx_hosts": mx_hosts,
        "provider_id": "custom",
        "provider_name": f"自定义域名邮局（{domain}）",
        "imap_host": f"imap.{domain}",
        "imap_port": 993,
        "smtp_host": f"smtp.{domain}",
        "smtp_port": 465,
        "use_ssl": True,
        "auth_tip": "未能从 MX 识别到常见大厂，已按标准惯例预填 imap/smtp 主机，请展开高级设置核对后保存",
    }


def _decode_mime_header(raw: str | None) -> str:
    if not raw:
        return ""
    parts = decode_header(raw)
    out = []
    for text, charset in parts:
        if isinstance(text, bytes):
            out.append(text.decode(charset or "utf-8", errors="replace"))
        else:
            out.append(str(text))
    return "".join(out).strip()


def _extract_email_body(msg: email.message.Message) -> str:
    if msg.is_multipart():
        for part in msg.walk():
            ct = part.get_content_type()
            disp = str(part.get("Content-Disposition") or "")
            if ct == "text/plain" and "attachment" not in disp.lower():
                payload = part.get_payload(decode=True)
                if payload:
                    return payload.decode(part.get_content_charset() or "utf-8", errors="replace")
        for part in msg.walk():
            if part.get_content_type() == "text/html":
                payload = part.get_payload(decode=True)
                if payload:
                    return payload.decode(part.get_content_charset() or "utf-8", errors="replace")
        return ""
    payload = msg.get_payload(decode=True)
    if payload:
        return payload.decode(msg.get_content_charset() or "utf-8", errors="replace")
    return str(msg.get_payload() or "")


def test_mail_account_connection(acc: dict[str, Any]) -> dict[str, Any]:
    res: dict[str, Any] = {"ok": False, "imap": None, "smtp": None}
    user = acc.get("username") or acc.get("email") or ""
    pwd = acc.get("password") or ""
    use_ssl = bool(acc.get("use_ssl", True))
    if acc.get("imap_host"):
        try:
            cls = imaplib.IMAP4_SSL if use_ssl else imaplib.IMAP4
            with cls(acc["imap_host"], int(acc.get("imap_port") or (993 if use_ssl else 143)), timeout=10) as M:
                M.login(user, pwd)
                M.select("INBOX", readonly=True)
                res["imap"] = {"ok": True, "detail": "IMAP 登录与收件箱读取正常"}
        except Exception as exc:
            res["imap"] = {"ok": False, "error": str(exc)}
    if acc.get("smtp_host"):
        try:
            port = int(acc.get("smtp_port") or (465 if use_ssl else 587))
            if use_ssl and port == 465:
                with smtplib.SMTP_SSL(acc["smtp_host"], port, timeout=10) as S:
                    S.login(user, pwd)
            else:
                with smtplib.SMTP(acc["smtp_host"], port, timeout=10) as S:
                    if use_ssl:
                        S.starttls()
                    S.login(user, pwd)
            res["smtp"] = {"ok": True, "detail": "SMTP 登录认证正常"}
        except Exception as exc:
            res["smtp"] = {"ok": False, "error": str(exc)}
    res["ok"] = bool((res["imap"] or {}).get("ok") or (res["smtp"] or {}).get("ok"))
    return res


def sync_imap_inbox(acc: dict[str, Any], limit: int = 15) -> list[dict[str, Any]]:
    if not acc.get("imap_host"):
        raise RuntimeError("该邮箱未配置 IMAP 服务器地址")
    user = acc.get("username") or acc.get("email") or ""
    pwd = acc.get("password") or ""
    use_ssl = bool(acc.get("use_ssl", True))
    cls = imaplib.IMAP4_SSL if use_ssl else imaplib.IMAP4
    fetched: list[dict[str, Any]] = []
    with cls(acc["imap_host"], int(acc.get("imap_port") or (993 if use_ssl else 143)), timeout=15) as M:
        M.login(user, pwd)
        M.select("INBOX", readonly=True)
        status, data = M.search(None, "ALL")
        if status != "OK" or not data or not data[0]:
            return []
        ids = data[0].split()[-max(1, min(30, limit)):]
        for uid_b in reversed(ids):
            st, msg_data = M.fetch(uid_b, "(RFC822)")
            if st != "OK" or not msg_data or not isinstance(msg_data[0], tuple):
                continue
            raw_bytes = msg_data[0][1]
            parsed = email.message_from_bytes(raw_bytes)
            body = _extract_email_body(parsed)[:12000]
            fetched.append({
                "message_uid": f"imap:{uid_b.decode('ascii', errors='ignore')}",
                "from_addr": _decode_mime_header(parsed.get("From")),
                "to_addrs": _decode_mime_header(parsed.get("To")),
                "subject": _decode_mime_header(parsed.get("Subject")) or "(无主题)",
                "body": body,
                "folder": "INBOX",
            })
    return fetched


def send_smtp_email(
    acc: dict[str, Any],
    *,
    to_addrs: str,
    subject: str,
    body: str,
    from_name: str = "",
    reply_to: str = "",
) -> None:
    if not acc.get("smtp_host"):
        raise RuntimeError("该邮箱未配置 SMTP 服务器地址")
    user = acc.get("username") or acc.get("email") or acc.get("from_email") or ""
    pwd = acc.get("password") or ""
    use_ssl = bool(acc.get("use_ssl", True))
    port = int(acc.get("smtp_port") or (465 if use_ssl else 587))
    recipients = [a.strip() for a in to_addrs.replace(";", ",").split(",") if a.strip()]
    if not recipients:
        raise RuntimeError("收件人邮箱不能为空")
    sender_email = (acc.get("email") or acc.get("from_email") or user).strip()
    mime = MIMEText(body, "plain", "utf-8")
    display_name = (from_name or acc.get("from_name") or "").strip()
    mime["From"] = formataddr((display_name, sender_email)) if display_name else sender_email
    mime["To"] = ", ".join(recipients)
    mime["Subject"] = subject
    if reply_to and reply_to.strip():
        mime["Reply-To"] = reply_to.strip()
    if use_ssl and port == 465:
        with smtplib.SMTP_SSL(acc["smtp_host"], port, timeout=15) as S:
            S.login(user, pwd)
            S.sendmail(sender_email, recipients, mime.as_string())
    else:
        with smtplib.SMTP(acc["smtp_host"], port, timeout=15) as S:
            if use_ssl:
                S.starttls()
            S.login(user, pwd)
            S.sendmail(sender_email, recipients, mime.as_string())


def test_platform_smtp_config(cfg: dict[str, Any], test_to: str = "") -> dict[str, Any]:
    """测试平台默认发信 SMTP 通道；如传入 test_to 则同时投递一封真实测试邮件。"""
    t0 = time.monotonic()
    smtp_host = str(cfg.get("smtp_host") or "").strip()
    from_email = str(cfg.get("from_email") or "").strip()
    user = str(cfg.get("username") or from_email).strip()
    pwd = str(cfg.get("password") or "")
    if not smtp_host or not user:
        return {"ok": False, "error": "请先填写发件邮箱与 SMTP 服务器地址"}
    try:
        acc = {
            "smtp_host": smtp_host,
            "smtp_port": int(cfg.get("smtp_port") or 465),
            "email": from_email or user,
            "username": user,
            "password": pwd,
            "use_ssl": bool(cfg.get("use_ssl", True)),
            "from_name": str(cfg.get("from_name") or "ArgiAI 助理"),
        }
        if test_to.strip():
            send_smtp_email(
                acc,
                to_addrs=test_to.strip(),
                subject="ArgiAI 平台发信通道连通测试邮件",
                body="您好，这是一封来自 ArgiAI 邮件管家平台发信通道（Platform SMTP）的自动测试邮件，收到即表示发信通道配置成功。",
                from_name=acc["from_name"],
            )
            ms = int((time.monotonic() - t0) * 1000)
            return {"ok": True, "ms": ms, "detail": f"SMTP 鉴权通过，已向 {test_to.strip()} 投递测试邮件（{ms}ms）"}
        res = test_mail_account_connection({"smtp_host": smtp_host, "smtp_port": acc["smtp_port"], "username": user, "email": acc["email"], "password": pwd, "use_ssl": acc["use_ssl"]})
        ms = int((time.monotonic() - t0) * 1000)
        if (res.get("smtp") or {}).get("ok"):
            return {"ok": True, "ms": ms, "detail": f"平台 SMTP 鉴权连通正常（{ms}ms）"}
        return {"ok": False, "ms": ms, "error": (res.get("smtp") or {}).get("error") or "SMTP 连接失败"}
    except Exception as exc:
        return {"ok": False, "ms": int((time.monotonic() - t0) * 1000), "error": str(exc)}


# ==============================================================================
# 3. Odoo ERP 真实 JSON-RPC 客户端（读自动放行，写必须审批）
# ==============================================================================
DEFAULT_ODOO_CONFIG: dict[str, Any] = {
    "enabled": False,
    "url": "",          # 例如 https://erp.yourcompany.com
    "db": "",           # Odoo 数据库名
    "username": "",     # 登录邮箱/账号
    "api_key": "",      # Odoo API Key 或密码
    "allowed_models": ["res.partner", "sale.order", "product.product", "stock.quant", "account.move", "crm.lead"],
    "require_approval_for_write": True,
}


class OdooJsonRpcClient:
    def __init__(self, url: str, db: str, username: str, api_key: str):
        self.url = url.rstrip("/")
        self.db = db.strip()
        self.username = username.strip()
        self.api_key = api_key.strip()
        self._uid: int | None = None

    def _call(self, service: str, method: str, args: list[Any]) -> Any:
        if not self.url or not self.db:
            raise RuntimeError("请先在后台配置 Odoo 服务地址（URL）与数据库名（DB）")
        payload = {
            "jsonrpc": "2.0",
            "method": "call",
            "params": {"service": service, "method": method, "args": args},
            "id": int(time.time() * 1000) % 1000000,
        }
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(f"{self.url}/jsonrpc", json=payload)
            resp.raise_for_status()
            data = resp.json()
        if "error" in data and data["error"]:
            msg = data["error"].get("data", {}).get("message") or data["error"].get("message") or json.dumps(data["error"])
            raise RuntimeError(f"Odoo JSON-RPC 错误：{msg}")
        return data.get("result")

    def authenticate(self) -> int:
        if self._uid:
            return self._uid
        uid = self._call("common", "authenticate", [self.db, self.username, self.api_key, {}])
        if not uid:
            raise RuntimeError("Odoo 认证失败，请检查账号、API Key 与数据库名")
        self._uid = int(uid)
        return self._uid

    def test_connection(self) -> dict[str, Any]:
        t0 = time.monotonic()
        try:
            ver = self._call("common", "version", [])
            uid = self.authenticate()
            ms = int((time.monotonic() - t0) * 1000)
            return {
                "ok": True,
                "ms": ms,
                "uid": uid,
                "server_version": (ver or {}).get("server_version") if isinstance(ver, dict) else str(ver),
            }
        except Exception as exc:
            return {"ok": False, "ms": int((time.monotonic() - t0) * 1000), "error": str(exc)}

    def search_read(self, model: str, domain: list[Any] | None = None, fields: list[str] | None = None, limit: int = 20) -> list[dict[str, Any]]:
        uid = self.authenticate()
        kwargs: dict[str, Any] = {"limit": max(1, min(100, int(limit)))}
        if fields:
            kwargs["fields"] = fields
        res = self._call("object", "execute_kw", [self.db, uid, self.api_key, model, "search_read", [domain or []], kwargs])
        return res if isinstance(res, list) else []

    def execute_write(self, model: str, action: str, values: dict[str, Any], record_ids: list[int] | None = None) -> Any:
        uid = self.authenticate()
        if action == "create":
            return self._call("object", "execute_kw", [self.db, uid, self.api_key, model, "create", [values]])
        if action == "write":
            if not record_ids:
                raise RuntimeError("Odoo write 操作必须指定 record_ids")
            return self._call("object", "execute_kw", [self.db, uid, self.api_key, model, "write", [record_ids, values]])
        raise RuntimeError(f"不支持的 Odoo 写操作：{action}")
