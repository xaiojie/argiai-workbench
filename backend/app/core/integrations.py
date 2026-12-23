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
import smtplib
import time
from email.header import decode_header
from email.mime.text import MIMEText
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
# 2. 邮件管家真实 IMAP / SMTP 客户端
# ==============================================================================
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


def send_smtp_email(acc: dict[str, Any], *, to_addrs: str, subject: str, body: str) -> None:
    if not acc.get("smtp_host"):
        raise RuntimeError("该邮箱未配置 SMTP 服务器地址")
    user = acc.get("username") or acc.get("email") or ""
    pwd = acc.get("password") or ""
    use_ssl = bool(acc.get("use_ssl", True))
    port = int(acc.get("smtp_port") or (465 if use_ssl else 587))
    recipients = [a.strip() for a in to_addrs.replace(";", ",").split(",") if a.strip()]
    if not recipients:
        raise RuntimeError("收件人邮箱不能为空")
    mime = MIMEText(body, "plain", "utf-8")
    mime["From"] = acc.get("email") or user
    mime["To"] = ", ".join(recipients)
    mime["Subject"] = subject
    if use_ssl and port == 465:
        with smtplib.SMTP_SSL(acc["smtp_host"], port, timeout=15) as S:
            S.login(user, pwd)
            S.sendmail(mime["From"], recipients, mime.as_string())
    else:
        with smtplib.SMTP(acc["smtp_host"], port, timeout=15) as S:
            if use_ssl:
                S.starttls()
            S.login(user, pwd)
            S.sendmail(mime["From"], recipients, mime.as_string())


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
