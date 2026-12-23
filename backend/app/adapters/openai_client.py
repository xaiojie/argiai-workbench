"""OpenAI 兼容中转站与大模型客户端（支持真实 SSE 流式推理、DeepSeek reasoning_content 与连通性探测）。"""
from __future__ import annotations

import json
import os
import time
from typing import Any, Iterator

import httpx

from app.core.errors import ArgiError, err


def _pick_proxy(base_url: str) -> str | None:
    """安全获取代理地址，绕开 httpx 解析 macOS NO_PROXY 中裸 '::1' 导致的 InvalidURL Bug。"""
    low = base_url.lower()
    if any(h in low for h in ("127.0.0.1", "localhost", "::1", "api.deepseek.com", "bigmodel.cn", "aliyuncs.com", "moonshot.cn", "siliconflow.cn")):
        return None
    for env_name in ("HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"):
        val = (os.environ.get(env_name) or "").strip()
        if val.startswith(("http://", "https://", "socks5://", "socks5h://")):
            return val
    return None


def mask_key(key: str) -> str:
    if not key:
        return ""
    if len(key) <= 8:
        return "••••••"
    return f"{key[:4]}••••{key[-4:]}"


class OpenAICompatClient:
    name = "openai-compat"

    def __init__(self, base_url: str, api_key: str, default_model: str, timeout_s: int = 90):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.default_model = default_model or "deepseek-chat"
        self.timeout_s = max(10, int(timeout_s))

    def _headers(self) -> dict[str, str]:
        h = {"Content-Type": "application/json"}
        if self.api_key:
            h["Authorization"] = f"Bearer {self.api_key}"
        return h

    def _client(self, timeout: float | httpx.Timeout) -> httpx.Client:
        proxy = _pick_proxy(self.base_url)
        return httpx.Client(timeout=timeout, trust_env=False, proxy=proxy)

    def complete(
        self,
        messages: list[dict[str, Any]],
        *,
        model: str | None = None,
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> dict[str, Any]:
        if not self.base_url:
            raise err("MODEL_UNAVAILABLE", "尚未配置模型接口地址（Base URL）")
        mdl = model or self.default_model
        body: dict[str, Any] = {
            "model": mdl,
            "messages": messages,
            "temperature": temperature,
            "stream": False,
        }
        if tools:
            body["tools"] = tools
            body["tool_choice"] = "auto"
        t0 = time.time()
        try:
            with self._client(self.timeout_s) as client:
                resp = client.post(f"{self.base_url}/chat/completions", json=body, headers=self._headers())
            if resp.status_code >= 400:
                raise err("MODEL_UNAVAILABLE", f"模型接口返回 HTTP {resp.status_code}：{resp.text[:240]}")
            data = resp.json()
        except ArgiError:
            raise
        except Exception as exc:
            raise err("MODEL_UNAVAILABLE", f"模型调用失败：{type(exc).__name__}: {exc}") from exc

        choice = (data.get("choices") or [{}])[0]
        msg = choice.get("message") or {}
        tool_calls = []
        for tc in msg.get("tool_calls") or []:
            fn = tc.get("function") or {}
            try:
                parsed_args = json.loads(fn.get("arguments") or "{}")
            except Exception:
                parsed_args = {}
            tool_calls.append({
                "id": tc.get("id") or f"call_{int(time.time() * 1000)}",
                "name": fn.get("name") or "",
                "arguments": parsed_args,
            })
        return {
            "model": data.get("model") or mdl,
            "content": msg.get("content") or "",
            "reasoning": msg.get("reasoning_content") or "",
            "tool_calls": tool_calls,
            "ms": int((time.time() - t0) * 1000),
            "usage": data.get("usage") or {},
        }

    def chat(
        self,
        messages: list[dict[str, Any]],
        *,
        model: str | None = None,
        max_tokens: int | None = None,
        temperature: float = 0.3,
    ) -> dict[str, Any]:
        """简明非流式补全调用，供群聊机器人、定时汇报、邮件管家与进化实验室使用。"""
        if not self.base_url:
            raise err("MODEL_UNAVAILABLE", "尚未配置模型接口地址（Base URL）")
        mdl = model or self.default_model
        body: dict[str, Any] = {
            "model": mdl,
            "messages": messages,
            "temperature": temperature,
            "stream": False,
        }
        if max_tokens is not None:
            body["max_tokens"] = int(max_tokens)
        t0 = time.time()
        try:
            with self._client(self.timeout_s) as client:
                resp = client.post(f"{self.base_url}/chat/completions", json=body, headers=self._headers())
            if resp.status_code >= 400:
                raise err("MODEL_UNAVAILABLE", f"模型接口返回 HTTP {resp.status_code}：{resp.text[:200]}")
            data = resp.json()
        except ArgiError:
            raise
        except Exception as exc:
            raise err("MODEL_UNAVAILABLE", f"模型调用失败：{type(exc).__name__}: {exc}") from exc
        choice = (data.get("choices") or [{}])[0]
        msg = choice.get("message") or {}
        return {
            "model": data.get("model") or mdl,
            "content": msg.get("content") or "",
            "reasoning": msg.get("reasoning_content") or "",
            "ms": int((time.time() - t0) * 1000),
            "usage": data.get("usage") or {},
        }

    def stream_chat(
        self,
        messages: list[dict[str, Any]],
        *,
        model: str | None = None,
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> Iterator[dict[str, Any]]:
        """真 SSE 流式输出，逐块返回 reasoning / content / tool_calls。"""
        if not self.base_url:
            raise err("MODEL_UNAVAILABLE", "尚未配置模型接口地址（Base URL）")
        mdl = model or self.default_model
        body: dict[str, Any] = {
            "model": mdl,
            "messages": messages,
            "temperature": temperature,
            "stream": True,
            "stream_options": {"include_usage": True},
        }
        if tools:
            body["tools"] = tools
            body["tool_choice"] = "auto"

        tool_acc: dict[int, dict[str, Any]] = {}
        usage_acc: dict[str, Any] = {}
        try:
            with self._client(httpx.Timeout(connect=10, read=self.timeout_s, write=15, pool=10)) as client:
                def _do_stream(req_body: dict[str, Any]):
                    return client.stream("POST", f"{self.base_url}/chat/completions", json=req_body, headers=self._headers())

                with _do_stream(body) as resp:
                    if resp.status_code == 400:
                        text = resp.read().decode("utf-8", errors="replace")
                        if "stream_options" in text.lower():
                            fallback_body = {k: v for k, v in body.items() if k != "stream_options"}
                            with _do_stream(fallback_body) as resp2:
                                if resp2.status_code >= 400:
                                    t2 = resp2.read().decode("utf-8", errors="replace")
                                    raise err("MODEL_UNAVAILABLE", f"模型接口返回 HTTP {resp2.status_code}：{t2[:240]}")
                                for raw_line in resp2.iter_lines():
                                    if not raw_line or not raw_line.startswith("data:"):
                                        continue
                                    payload = raw_line[5:].strip()
                                    if payload == "[DONE]":
                                        break
                                    try:
                                        chunk = json.loads(payload)
                                    except json.JSONDecodeError:
                                        continue
                                    if isinstance(chunk.get("usage"), dict):
                                        usage_acc = chunk["usage"]
                                    choice = (chunk.get("choices") or [{}])[0]
                                    delta = choice.get("delta") or {}
                                    if delta.get("reasoning_content"):
                                        yield {"type": "reasoning", "text": str(delta["reasoning_content"])}
                                    if delta.get("content"):
                                        yield {"type": "content", "text": str(delta["content"])}
                                    for tc in delta.get("tool_calls") or []:
                                        idx = int(tc.get("index", 0))
                                        slot = tool_acc.setdefault(idx, {"id": "", "name": "", "arguments_raw": ""})
                                        if tc.get("id"):
                                            slot["id"] = str(tc["id"])
                                        fn = tc.get("function") or {}
                                        if fn.get("name"):
                                            slot["name"] += str(fn["name"])
                                        if fn.get("arguments"):
                                            slot["arguments_raw"] += str(fn["arguments"])
                        else:
                            raise err("MODEL_UNAVAILABLE", f"模型接口返回 HTTP {resp.status_code}：{text[:240]}")
                    elif resp.status_code >= 400:
                        text = resp.read().decode("utf-8", errors="replace")
                        raise err("MODEL_UNAVAILABLE", f"模型接口返回 HTTP {resp.status_code}：{text[:240]}")
                    else:
                        for raw_line in resp.iter_lines():
                            if not raw_line or not raw_line.startswith("data:"):
                                continue
                            payload = raw_line[5:].strip()
                            if payload == "[DONE]":
                                break
                            try:
                                chunk = json.loads(payload)
                            except json.JSONDecodeError:
                                continue
                            if isinstance(chunk.get("usage"), dict):
                                usage_acc = chunk["usage"]
                            choice = (chunk.get("choices") or [{}])[0]
                            delta = choice.get("delta") or {}
                            if delta.get("reasoning_content"):
                                yield {"type": "reasoning", "text": str(delta["reasoning_content"])}
                            if delta.get("content"):
                                yield {"type": "content", "text": str(delta["content"])}
                            for tc in delta.get("tool_calls") or []:
                                idx = int(tc.get("index", 0))
                                slot = tool_acc.setdefault(idx, {"id": "", "name": "", "arguments_raw": ""})
                                if tc.get("id"):
                                    slot["id"] = str(tc["id"])
                                fn = tc.get("function") or {}
                                if fn.get("name"):
                                    slot["name"] += str(fn["name"])
                                if fn.get("arguments"):
                                    slot["arguments_raw"] += str(fn["arguments"])
        except ArgiError:
            raise
        except Exception as exc:
            raise err("MODEL_UNAVAILABLE", f"流式模型调用中断：{type(exc).__name__}: {exc}") from exc

        if usage_acc:
            yield {"type": "usage", "usage": usage_acc}

        if tool_acc:
            calls = []
            for idx in sorted(tool_acc):
                slot = tool_acc[idx]
                try:
                    args = json.loads(slot["arguments_raw"] or "{}")
                except Exception:
                    args = {}
                calls.append({
                    "id": slot["id"] or f"call_{idx}",
                    "name": slot["name"],
                    "arguments": args,
                })
            yield {"type": "tool_calls", "tool_calls": calls}

    def list_models(self, timeout_s: float = 15.0) -> dict[str, Any]:
        """向 OpenAI 兼容接口发起 GET /models 真实拉取可用模型列表。"""
        t0 = time.time()
        if not self.base_url:
            return {"ok": False, "models": [], "total": 0, "ms": 0, "error": "Base URL 不能为空"}
        try:
            with self._client(timeout_s) as client:
                r = client.get(f"{self.base_url}/models", headers=self._headers())
            ms = int((time.time() - t0) * 1000)
            if r.status_code >= 400:
                return {"ok": False, "models": [], "total": 0, "ms": ms, "error": f"HTTP {r.status_code}: {r.text[:240]}"}
            data = r.json()
            raw_list = data.get("data") if isinstance(data, dict) else None
            if not isinstance(raw_list, list) and isinstance(data, dict):
                raw_list = data.get("models")
            if not isinstance(raw_list, list) and isinstance(data, list):
                raw_list = data
            if not isinstance(raw_list, list):
                return {"ok": False, "models": [], "total": 0, "ms": ms, "error": "返回格式未包含 data/models 列表"}

            seen: set[str] = set()
            items: list[dict[str, Any]] = []
            for row in raw_list:
                if isinstance(row, str):
                    mid = row.strip()
                    owned_by = ""
                    ctx_len = 0
                elif isinstance(row, dict):
                    mid = str(row.get("id") or row.get("name") or row.get("model") or "").strip()
                    owned_by = str(row.get("owned_by") or row.get("provider") or "").strip()
                    ctx_len = int(row.get("context_length") or row.get("context_window") or 0)
                else:
                    continue
                if not mid or mid in seen:
                    continue
                seen.add(mid)
                items.append({
                    "id": mid,
                    "owned_by": owned_by,
                    "context_length": ctx_len,
                })
            return {"ok": True, "models": items, "total": len(items), "ms": ms}
        except Exception as exc:
            return {"ok": False, "models": [], "total": 0, "ms": int((time.time() - t0) * 1000), "error": f"{type(exc).__name__}: {exc}"}

    def probe(self, model: str | None = None, timeout_s: float = 20.0) -> dict[str, Any]:
        """真实发起一次极简 chat/completions 探测，验证 Base URL + Key + Model 全通。"""
        t0 = time.time()
        mdl = model or self.default_model
        if not self.base_url:
            return {"ok": False, "model": mdl, "ms": 0, "error": "Base URL 不能为空"}
        body = {
            "model": mdl,
            "messages": [{"role": "user", "content": "Reply with OK only."}],
            "max_tokens": 8,
            "temperature": 0,
            "stream": False,
        }
        try:
            with self._client(timeout_s) as client:
                r = client.post(f"{self.base_url}/chat/completions", json=body, headers=self._headers())
            ms = int((time.time() - t0) * 1000)
            if r.status_code >= 400:
                return {"ok": False, "model": mdl, "ms": ms, "error": f"HTTP {r.status_code}: {r.text[:240]}"}
            data = r.json()
            msg = ((data.get("choices") or [{}])[0]).get("message") or {}
            reply = (msg.get("content") or msg.get("reasoning_content") or "").strip()
            return {
                "ok": True,
                "model": data.get("model") or mdl,
                "ms": ms,
                "reply": reply[:60] or "OK",
                "tokens": int((data.get("usage") or {}).get("total_tokens", 0)),
            }
        except Exception as exc:
            return {"ok": False, "model": mdl, "ms": int((time.time() - t0) * 1000), "error": f"{type(exc).__name__}: {exc}"}

    def summarize_title(self, prompt: str, timeout_s: float = 20.0) -> str:
        """根据首轮用户消息快速生成一个简短自然的对话标题（兼容思考模型 reasoning_content，失败时静默返回空串）。"""
        text = (prompt or "").strip()
        if not text or not self.base_url:
            return ""
        body = {
            "model": self.default_model,
            "messages": [
                {
                    "role": "system",
                    "content": "你是对话标题生成助手。请根据用户的第一句话，提炼一个简洁、自然的中文标题（4到14个字）。不要加引号、书名号、序号或末尾标点，不要解释，直接输出标题本身。",
                },
                {"role": "user", "content": text[:500]},
            ],
            "max_tokens": 384,
            "temperature": 0.2,
            "stream": False,
        }
        try:
            with self._client(timeout_s) as client:
                r = client.post(f"{self.base_url}/chat/completions", json=body, headers=self._headers())
            if r.status_code >= 400:
                return ""
            data = r.json()
            msg = ((data.get("choices") or [{}])[0]).get("message") or {}
            content = (msg.get("content") or "").strip()
            if not content:
                return ""
            raw = content.splitlines()[0].strip()
            cleaned = raw.strip(" \"'“”‘’《》【】[]「」()（）:：。.!！?？,，-—·")
            if not cleaned:
                return ""
            return cleaned[:24]
        except Exception:
            return ""
