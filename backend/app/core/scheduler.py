"""二期：Cron 定时任务与自动推送引擎。

支持标准 5 段 Cron 表达式（分 时 日 月 周），后台守护线程每 30 秒巡检触发：
1. 调用当前生效的大模型（含机器人人设与上下文）生成定时简报/巡检报告；
2. 自动推送至指定的 IM 群聊频道（以对应 @bot 身份发言）；
3. 写入统一消息中心（notifications）通知租户成员；
4. 可选同时推送至外部 Webhook（飞书 / 企微 / 钉钉 / 自定义 JSON Webhook）。
"""
from __future__ import annotations

import logging
import threading
import time
from datetime import UTC, datetime
from typing import Any

import httpx

from app.core.billing import settle_simple_chat_call
from app.core.im_connectors import send_connector_message

logger = logging.getLogger("argiai.scheduler")


def _match_field(expr: str, value: int, min_v: int, max_v: int) -> bool:
    expr = expr.strip()
    if expr == "*":
        return True
    for part in expr.split(","):
        part = part.strip()
        if not part:
            continue
        if "/" in part:
            base, step_s = part.split("/", 1)
            step = max(1, int(step_s))
            if base == "*":
                if (value - min_v) % step == 0:
                    return True
            elif "-" in base:
                lo, hi = (int(x) for x in base.split("-", 1))
                if lo <= value <= hi and (value - lo) % step == 0:
                    return True
            else:
                start = int(base)
                if value >= start and (value - start) % step == 0:
                    return True
        elif "-" in part:
            lo, hi = (int(x) for x in part.split("-", 1))
            if lo <= value <= hi:
                return True
        else:
            if int(part) == value:
                return True
    return False


def cron_matches(cron_expr: str, dt: datetime) -> bool:
    parts = cron_expr.strip().split()
    if len(parts) != 5:
        return False
    m_s, h_s, dom_s, mon_s, dow_s = parts
    # Python weekday: Mon=0..Sun=6 -> cron dow: Sun=0, Mon=1..Sat=6
    cron_dow = (dt.weekday() + 1) % 7
    try:
        return (
            _match_field(m_s, dt.minute, 0, 59)
            and _match_field(h_s, dt.hour, 0, 23)
            and _match_field(dom_s, dt.day, 1, 31)
            and _match_field(mon_s, dt.month, 1, 12)
            and (_match_field(dow_s, cron_dow, 0, 6) or (cron_dow == 0 and _match_field(dow_s, 7, 0, 7)))
        )
    except Exception:
        return False


def validate_cron(cron_expr: str) -> bool:
    parts = (cron_expr or "").strip().split()
    if len(parts) != 5:
        return False
    try:
        cron_matches(cron_expr, datetime.now())
        return True
    except Exception:
        return False


class CronScheduler:
    def __init__(self, container):
        self.ctn = container
        self._stop_ev = threading.Event()
        self._thread: threading.Thread | None = None
        self._fired_minute_keys: set[str] = set()

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_ev.clear()
        self._thread = threading.Thread(target=self._loop, name="argiai-cron", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop_ev.set()

    def _loop(self) -> None:
        while not self._stop_ev.wait(30.0):
            try:
                self._tick()
            except Exception as exc:
                logger.warning("cron tick error: %s", exc)

    def _tick(self) -> None:
        try:
            self.ctn.store.expire_pack_intents()
        except Exception:
            logger.exception("行业包审批到期巡检失败")
        now = datetime.now()
        min_key = now.strftime("%Y%m%d%H%M")
        # 只保留当前分钟的防重记录
        if len(self._fired_minute_keys) > 500:
            self._fired_minute_keys = {k for k in self._fired_minute_keys if k.endswith(min_key)}
        jobs = self.ctn.store.list_scheduled_jobs(enabled_only=True)
        for job in jobs:
            tid = job.get("tenant_id") or "default"
            if not self.ctn.is_feature_enabled(tid, "scheduled_push"):
                continue
            dedup = f"{job['id']}:{min_key}"
            if dedup in self._fired_minute_keys:
                continue
            if cron_matches(job.get("cron_expr", ""), now):
                self._fired_minute_keys.add(dedup)
                threading.Thread(target=self.execute_job, args=(job["id"], "cron"), daemon=True).start()

    def execute_job(self, job_id: str, trigger: str = "manual") -> dict[str, Any]:
        job = self.ctn.store.get_scheduled_job(job_id)
        if not job:
            raise RuntimeError("定时推送任务不存在")
        tid = job.get("tenant_id") or "default"
        bot_handle = (job.get("target_bot_handle") or "argi").strip().lstrip("@")
        bot = self.ctn.store.get_im_bot(bot_handle, tenant_id=tid)
        bot_name = bot["name"] if bot else f"@{bot_handle}"
        bot_color = bot["avatar_color"] if bot else "#7C3AED"
        sys_prompt = (bot.get("system_prompt") if bot else "") or "你是 ArgiAI 定时汇报与巡检机器人，请给出条理清晰的中文简报。"

        # 调用大模型生成真实定时内容（无 Key 时给出结构化兜底提示）
        reply_text = ""
        status = "succeeded"
        try:
            cfg = self.ctn.model_config(tenant_id=tid)
            if cfg.get("has_key") and cfg.get("base_url"):
                mc = self.ctn.make_model_client(tenant_id=tid)
                resp = mc.chat(
                    messages=[
                        {"role": "system", "content": sys_prompt},
                        {"role": "user", "content": f"【定时推送任务：{job['name']}】\n{job['prompt']}"},
                    ],
                    max_tokens=1024,
                )
                reply_text = (resp.get("content") or "").strip()
                if reply_text:
                    try:
                        settle_simple_chat_call(
                            self.ctn,
                            tenant_id=tid,
                            username=job.get("created_by") or "owner",
                            model=resp.get("model") or cfg.get("model") or "",
                            raw_usage=resp.get("usage"),
                            prompt_text=job["prompt"],
                            completion_text=reply_text,
                            latency_ms=int(resp.get("ms") or 0),
                            source_scene="cron",
                        )
                    except Exception:
                        pass
            if not reply_text:
                reply_text = f"【定时推送 · {job['name']}】\n指令：{job['prompt']}\n（当前未检测到可用大模型 Key，已按规则完成定时触发记录）"
        except Exception as exc:
            status = "failed"
            reply_text = f"【定时推送异常 · {job['name']}】执行失败：{exc}"

        now_iso = datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        # 1. 推送至目标 IM 群聊
        posted_msg = None
        ch_id = (job.get("target_channel_id") or "").strip()
        if ch_id and self.ctn.store.get_im_channel(ch_id):
            posted_msg = self.ctn.store.add_im_message(
                tenant_id=tid,
                channel_id=ch_id,
                sender_type="bot",
                sender_id=bot["id"] if bot else f"BOT-{bot_handle}",
                sender_name=f"{bot_name} · 定时推送",
                sender_avatar=bot_color,
                content=reply_text,
                meta={"job_id": job["id"], "trigger": trigger},
            )

        # 2. 写入统一消息中心通知
        self.ctn.store.create_notification(
            tenant_id=tid,
            user_id="*",
            kind="scheduled_push",
            title=f"定时推送：{job['name']}",
            body=reply_text[:280],
            link=f"/workbench/?tab=im&channel={ch_id}" if ch_id else "/workbench/?tab=im",
        )

        # 3. 推送至绑定的外部 IM 渠道（用户/租户配置的飞书/企微/钉钉/Telegram/Slack/Discord/自定义通道）
        connector_status = ""
        conn_id = (job.get("target_connector_id") or "").strip()
        if conn_id:
            connector = self.ctn.store.get_im_connector(conn_id)
            if connector and connector.get("enabled"):
                res = send_connector_message(connector, title=job["name"], text=reply_text)
                connector_status = "OK" if res.get("ok") else f"ERR: {res.get('detail', '')}"
                self.ctn.store.add_im_connector_log(
                    tenant_id=connector["tenant_id"],
                    connector_id=connector["id"],
                    owner_id=connector.get("owner_id") or job.get("created_by") or "owner",
                    provider=connector["provider"],
                    direction="outbound",
                    status="ok" if res.get("ok") else "error",
                    external_user=f"cron:{job['id']}",
                    request_preview=f"[{job['name']}] {reply_text[:400]}",
                    response_preview=str(res.get("detail") or "")[:400],
                    error="" if res.get("ok") else str(res.get("detail") or ""),
                    latency_ms=int(res.get("ms") or 0),
                )
                self.ctn.store.update_im_connector(
                    connector["id"],
                    {
                        "last_status": "ok" if res.get("ok") else "error",
                        "last_error": "" if res.get("ok") else str(res.get("detail") or "")[:300],
                        "last_active_at": now_iso,
                        "outbound_count": int(connector.get("outbound_count") or 0) + (1 if res.get("ok") else 0),
                    },
                )

        # 4. 可选外部裸 Webhook（向后兼容旧配置）
        webhook_status = ""
        wh = (job.get("webhook_url") or "").strip()
        if wh.startswith(("http://", "https://")):
            try:
                payload = {
                    "msg_type": "text",
                    "msgtype": "text",
                    "content": {"text": f"[{job['name']}]\n{reply_text}"},
                    "text": {"content": f"[{job['name']}]\n{reply_text}"},
                    "job_id": job["id"],
                    "title": job["name"],
                    "body": reply_text,
                }
                with httpx.Client(timeout=10.0) as client:
                    r = client.post(wh, json=payload)
                webhook_status = f"HTTP {r.status_code}"
            except Exception as exc:
                webhook_status = f"ERR: {exc}"

        updated = self.ctn.store.update_scheduled_job(
            job["id"],
            {
                "last_run_at": now_iso,
                "last_status": status,
                "last_summary": reply_text[:240],
                "run_count": int(job.get("run_count") or 0) + 1,
            },
        )
        return {
            "ok": status == "succeeded",
            "job": updated,
            "message": posted_msg,
            "output": reply_text,
            "connector_status": connector_status,
            "webhook_status": webhook_status,
        }
