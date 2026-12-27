"""内网无 Key 大模型转发代理（/internal/llm/v1/*）。

安全设计：
- 仅监听在 Docker 内部网络（Nginx 仅反代 /api/* 与 /health，公网物理不可达 /internal/*）；
- 使用独立内网代理 Token（HERMES_LLM_PROXY_KEY）鉴权，Hermes 容器不再持有真实上游 API Key；
- 转发时由后端动态从 MySQL/配置读取真实上游 base_url 与 api_key，透传流式 SSE 与非流式响应。
"""
from __future__ import annotations

import hmac
import json
from typing import Any

import httpx
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, StreamingResponse

from app.adapters.openai_client import _pick_proxy
from app.core.billing import record_proxy_llm_usage
from app.core.container import Container
from app.routers.deps import get_container

router = APIRouter(prefix="/internal/llm/v1", tags=["内网无Key模型代理"], include_in_schema=False)


def _verify_proxy_token(request: Request, ctn: Container) -> bool:
    expected = ctn.hermes_proxy_key()
    if not expected:
        return False
    auth = (request.headers.get("authorization") or "").strip()
    supplied = auth[7:].strip() if auth.lower().startswith("bearer ") else (request.headers.get("x-api-key") or "").strip()
    if not supplied:
        return False
    return hmac.compare_digest(supplied, expected)


def _resolve_upstream(ctn: Container, requested_model: str = "") -> tuple[str, str, str]:
    """根据请求模型解析真实上游 (base_url, api_key, real_model)，支持按次动态 BYOK/策略路由句柄。"""
    raw_m = (requested_model or "").strip()
    if raw_m.startswith("route::"):
        from app.core.model_routing import lookup_dynamic_proxy_route

        dyn = lookup_dynamic_proxy_route(raw_m)
        if dyn and dyn.get("base_url"):
            return str(dyn["base_url"]).rstrip("/"), str(dyn.get("api_key") or ""), str(dyn.get("model") or raw_m)
    if raw_m:
        # 优先匹配模型库中已配置的对应模型
        for pm in ctn.store.list_provider_models(enabled_only=True):
            if pm["model_id"] == raw_m or pm["id"] == raw_m:
                prov = ctn.store.get_model_provider(pm["provider_id"], include_secret=True)
                if prov and prov.get("enabled") and prov.get("base_url"):
                    return prov["base_url"].rstrip("/"), str(prov.get("api_key") or ""), pm["model_id"]
    cfg = ctn.model_config()
    return str(cfg["base_url"]).rstrip("/"), str(cfg["api_key"] or ""), raw_m or str(cfg["model"])


@router.get("/models")
def internal_list_models(request: Request, ctn: Container = Depends(get_container)):
    if not _verify_proxy_token(request, ctn):
        return JSONResponse({"error": {"message": "Unauthorized internal proxy token", "type": "auth_error"}}, status_code=401)
    cat = ctn.available_models_catalog()
    data = [
        {"id": m["model_id"], "object": "model", "owned_by": m["provider_id"]}
        for m in cat.get("items") or []
    ]
    if not data:
        cfg = ctn.model_config()
        data = [{"id": cfg["model"], "object": "model", "owned_by": cfg["provider_id"]}]
    return {"object": "list", "data": data}


@router.post("/chat/completions")
async def internal_chat_completions(request: Request, ctn: Container = Depends(get_container)):
    if not _verify_proxy_token(request, ctn):
        return JSONResponse({"error": {"message": "Unauthorized internal proxy token", "type": "auth_error"}}, status_code=401)

    try:
        payload: dict[str, Any] = await request.json()
    except Exception:
        return JSONResponse({"error": {"message": "Invalid JSON body", "type": "invalid_request_error"}}, status_code=400)

    req_model = str(payload.get("model") or "").strip()
    base_url, api_key, real_model = _resolve_upstream(ctn, req_model)
    if not base_url:
        return JSONResponse({"error": {"message": "Upstream base_url not configured", "type": "server_error"}}, status_code=503)

    payload["model"] = real_model
    is_stream = bool(payload.get("stream"))
    headers: dict[str, str] = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    proxy = _pick_proxy(base_url)
    target_url = f"{base_url}/chat/completions"
    timeout = httpx.Timeout(connect=15.0, read=240.0, write=30.0, pool=15.0)

    if not is_stream:
        try:
            async with httpx.AsyncClient(timeout=timeout, trust_env=False, proxy=proxy) as client:
                r = await client.post(target_url, json=payload, headers=headers)
            body_out = r.json() if "json" in (r.headers.get("content-type") or "").lower() else {"raw": r.text}
            if isinstance(body_out, dict) and isinstance(body_out.get("usage"), dict):
                u = body_out["usage"]
                record_proxy_llm_usage(
                    model=real_model,
                    prompt_tokens=int(u.get("prompt_tokens") or u.get("input_tokens") or 0),
                    completion_tokens=int(u.get("completion_tokens") or u.get("output_tokens") or 0),
                )
            return JSONResponse(content=body_out, status_code=r.status_code)
        except Exception as exc:
            return JSONResponse(
                {"error": {"message": f"Upstream proxy error: {type(exc).__name__}", "type": "upstream_error"}},
                status_code=502,
            )

    async def _stream_gen():
        buf = ""
        try:
            async with httpx.AsyncClient(timeout=timeout, trust_env=False, proxy=proxy) as client:
                async with client.stream("POST", target_url, json=payload, headers=headers) as resp:
                    if resp.status_code >= 400:
                        err_bytes = await resp.aread()
                        yield err_bytes
                        return
                    async for chunk in resp.aiter_bytes():
                        if chunk:
                            try:
                                buf += chunk.decode("utf-8", errors="ignore")
                                while "\n" in buf:
                                    line, buf = buf.split("\n", 1)
                                    ls = line.strip()
                                    if ls.startswith("data:") and '"usage"' in ls:
                                        p = ls[5:].strip()
                                        if p and p != "[DONE]":
                                            obj = json.loads(p)
                                            u = obj.get("usage") if isinstance(obj, dict) else None
                                            if isinstance(u, dict):
                                                record_proxy_llm_usage(
                                                    model=real_model,
                                                    prompt_tokens=int(u.get("prompt_tokens") or u.get("input_tokens") or 0),
                                                    completion_tokens=int(u.get("completion_tokens") or u.get("output_tokens") or 0),
                                                )
                            except Exception:
                                pass
                            yield chunk
        except Exception as exc:
            yield f'data: {{"error": {{"message": "Upstream stream interrupted: {type(exc).__name__}"}}}}\n\ndata: [DONE]\n\n'.encode("utf-8")

    return StreamingResponse(
        _stream_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
