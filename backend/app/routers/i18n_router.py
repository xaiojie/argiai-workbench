"""多语言批量翻译与缓存接口（限流保护 + MySQL i18n_translations 持久缓存）。"""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.i18n import normalize_lang, translate_texts_with_cache
from app.routers.deps import get_client_ip, get_container

router = APIRouter(prefix="/api/i18n", tags=["多语言国际化"])

_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_MAX_REQ_PER_MIN = 30
_MAX_ITEMS_PER_BATCH = 24
_MAX_TEXT_LEN = 320


def _check_rate_limit(ip: str) -> None:
    now = time.monotonic()
    with _RATE_LOCK:
        bucket = _RATE_BUCKETS[ip or "unknown"]
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= _MAX_REQ_PER_MIN:
            raise err("RATE_LIMITED")
        bucket.append(now)


class TranslateBatchBody(BaseModel):
    target_lang: str = Field(..., min_length=2, max_length=12)
    texts: list[str] = Field(default_factory=list, max_length=64)


@router.post("/translate")
def translate_batch(
    body: TranslateBatchBody,
    request: Request,
    ctn: Container = Depends(get_container),
):
    lang = normalize_lang(body.target_lang)
    if lang == "zh":
        return {"lang": "zh", "translations": {t: t for t in body.texts if t}, "cached_count": len(body.texts)}

    clean_texts: list[str] = []
    seen: set[str] = set()
    for raw in body.texts:
        s = str(raw or "").strip()
        if not s or len(s) > _MAX_TEXT_LEN or s in seen:
            continue
        seen.add(s)
        clean_texts.append(s)
        if len(clean_texts) >= _MAX_ITEMS_PER_BATCH:
            break

    if not clean_texts:
        return {"lang": lang, "translations": {}, "cached_count": 0}

    cached_before = ctn.store.get_i18n_translations_bulk(lang, clean_texts)
    if len(cached_before) == len(clean_texts):
        return {"lang": lang, "translations": cached_before, "cached_count": len(cached_before)}

    _check_rate_limit(get_client_ip(request))
    translations = translate_texts_with_cache(ctn, clean_texts, lang, is_rich_body=False)
    return {
        "lang": lang,
        "translations": translations,
        "cached_count": len(cached_before),
    }
