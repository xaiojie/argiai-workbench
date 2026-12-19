"""FastAPI 路由依赖。"""
from __future__ import annotations

from fastapi import Request

from app.core.container import Container


def get_container(request: Request) -> Container:
    return request.app.state.container


def get_subject(request: Request) -> str:
    return str(getattr(request.state, "subject", "") or "owner")
