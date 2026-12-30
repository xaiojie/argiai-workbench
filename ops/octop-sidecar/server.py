"""可选独立 Octop Harness Sidecar 桥接服务（MIT · 对接 TencentCloud/octop-harness）。

启用方式：
  在独立容器或虚拟环境中安装 `octop-harness`，启动本服务监听 8765 端口，
  再在 ArgiAI 管理后台「模型 / Skill / MCP → 执行引擎」填入 `http://argiai-octop:8765` 即可零重启热切换。
"""
from __future__ import annotations

import json
import os
from typing import Any

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

app = FastAPI(title="ArgiAI Octop Harness Sidecar", version="1.0.0")
BEARER = (os.environ.get("OCTOP_BEARER") or "").strip()


class ChatStreamBody(BaseModel):
    thread_id: str = ""
    user_id: str = "owner"
    tenant_id: str = "default"
    system: str = ""
    prompt: str
    history: list[dict[str, Any]] = []
    file_refs: list[str] = []
    model: str = ""
    base_url: str = ""


def _check_auth(authorization: str | None) -> None:
    if not BEARER:
        return
    if not authorization or authorization.strip() != f"Bearer {BEARER}":
        raise HTTPException(status_code=401, detail="Invalid Octop sidecar bearer")


@app.get("/health")
def health():
    try:
        import octop_harness  # type: ignore  # noqa: F401
        has_pkg = True
    except Exception:
        has_pkg = False
    return {"ok": True, "octop_harness_installed": has_pkg}


@app.post("/v1/chat/stream")
async def chat_stream(body: ChatStreamBody, authorization: str | None = Header(default=None)):
    _check_auth(authorization)

    async def gen():
        try:
            from octop_harness.agent import HarnessAgent  # type: ignore
            from octop_harness.config import HarnessAgentConfig  # type: ignore
            from octop_harness.request import ChatRequest  # type: ignore

            cfg = HarnessAgentConfig(
                model=body.model or os.environ.get("OCTOP_DEFAULT_MODEL", "deepseek-chat"),
                system_prompt=body.system,
            )
            agent = HarnessAgent(cfg)
            await agent.init()
            req = ChatRequest(message=body.prompt, thread_id=body.thread_id or "default", user_id=body.user_id)
            async for event in agent.stream(req):
                text = getattr(event, "text", None) or getattr(event, "content", None) or ""
                if text:
                    yield f"data: {json.dumps({'type': 'delta', 'text': str(text)}, ensure_ascii=False)}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'type': 'delta', 'text': f'Octop Sidecar 尚未安装 octop-harness 包或执行失败：{exc}'}, ensure_ascii=False)}\n\n"
            yield "data: [DONE]\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream")
