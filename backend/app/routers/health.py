"""健康探针与系统元信息。"""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.container import Container
from app.routers.deps import get_container
from app.store.sqlite_store import utcnow

router = APIRouter(tags=["系统状态"])


@router.get("/healthz")
def healthz():
    return {"ok": True}


@router.get("/health")
def health(ctn: Container = Depends(get_container)):
    summary = ctn.health_summary()
    return {
        "ok": bool(summary["db"] and summary["files"]["ok"]),
        "name": ctn.config.get("app.name", "ArgiAI"),
        "version": ctn.config.get("app.version", "1.0.0-mvp"),
        "at": utcnow(),
        **summary,
    }


@router.get("/api/info")
def api_info(ctn: Container = Depends(get_container)):
    mcfg = ctn.model_config()
    return {
        "name": ctn.config.get("app.name", "ArgiAI"),
        "version": ctn.config.get("app.version", "1.0.0-mvp"),
        "governance": ctn.policy.name,
        "default_runner": ctn.default_runner(),
        "provider_id": mcfg["provider_id"],
        "model": mcfg["model"],
        "has_model_key": mcfg["has_key"],
        "schema_version": ctn.store.schema_version(),
        "stats": ctn.store.stats(),
    }
