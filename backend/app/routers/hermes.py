"""Hermes 运行状态、日志与 31 项底层参数实时配置面板路由。"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.container import Container
from app.core.errors import err
from app.core.hermes_params import HERMES_MAP
from app.routers.deps import get_container

router = APIRouter(prefix="/api/hermes", tags=["Hermes 运行参数"])


class PatchHermesParamsBody(BaseModel):
    values: dict[str, Any]


@router.get("/status")
def hermes_status(ctn: Container = Depends(get_container)):
    return ctn.hermes.status()


@router.get("/logs")
def hermes_logs(lines: int = 80, ctn: Container = Depends(get_container)):
    return ctn.hermes.logs(lines=lines)


@router.get("/params")
def get_hermes_params(ctn: Container = Depends(get_container)):
    items = ctn.hermes.params_view()
    status = ctn.hermes.status()
    return {"items": items, "total": len(items), "available": status["available"], "config_file_exists": status["config_file_exists"]}


@router.patch("/params")
def patch_hermes_params(body: PatchHermesParamsBody, ctn: Container = Depends(get_container)):
    if not body.values:
        raise err("CONFIG_INVALID", "未提供待修改的参数")
    written: list[dict[str, Any]] = []
    for key, value in body.values.items():
        hermes_key = HERMES_MAP.get(key, key)
        res = ctn.hermes.set_config(hermes_key, value)
        written.append(res)
    return {"written": written, "items": ctn.hermes.params_view()}
