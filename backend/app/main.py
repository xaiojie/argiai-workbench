"""ArgiAI 一期 MVP FastAPI 主应用入口。"""
from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.container import Container
from app.core.errors import ArgiError, argi_error_handler, unhandled_error_handler
from app.core.rate_limit import SecurityGuardMiddleware
from app.core.security import AuthGateMiddleware
from app.routers import admin, approvals, auth, billing, capabilities, community, erpnext, evo_lab, files, health, hermes, i18n_router, im, im_p0, im_p1p2, internal_llm, lanyun, memory, pack_tasks, packs, phase3, platform, profile, projects, sessions, tasks, teams

logging.basicConfig(
    level=os.environ.get("ARGI_LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)


def _default_root() -> Path:
    env_root = os.environ.get("ARGI_ROOT")
    if env_root:
        return Path(env_root).resolve()
    # backend/app/main.py -> repo root = parents[2]
    return Path(__file__).resolve().parents[2]


def create_app(root: Path | str | None = None) -> FastAPI:
    project_root = Path(root).resolve() if root else _default_root()
    container = Container(project_root)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        # 仅确保工作区目录存在，不注入演示假任务或假能力数据
        container.files.root.mkdir(parents=True, exist_ok=True)
        container.scheduler.start()
        yield
        container.close()

    app = FastAPI(
        title="ArgiAI MVP API",
        version=str(container.config.get("app.version", "1.0.0-mvp")),
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )
    app.state.container = container

    # 顺序：外层 CORS -> SecurityGuard（限流/防刷/大包/安全头） -> AuthGate -> 路由
    app.add_middleware(AuthGateMiddleware, container=container)
    app.add_middleware(SecurityGuardMiddleware, guard=container.security_guard)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    for router in (
        health.router,
        auth.router,
        profile.router,
        profile.avatars_router,
        sessions.router,
        tasks.router,
        projects.router,
        teams.router,
        packs.router,
        pack_tasks.router,
        approvals.router,
        files.router,
        memory.router,
        capabilities.router,
        hermes.router,
        internal_llm.router,
        community.router,
        community.media_router,
        im.router,
        im_p0.router,
        im_p1p2.router,
        im.notifications_router,
        phase3.kb_router,
        phase3.mail_router,
        phase3.odoo_router,
        erpnext.router,
        phase3.evolution_router,
        evo_lab.router,
        platform.router,
        billing.router,
        billing.admin_router,
        lanyun.router,
        i18n_router.router,
        admin.router,
    ):
        app.include_router(router)

    app.add_exception_handler(ArgiError, argi_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)

    # 若以单容器或单进程模式启动且存在已构建前端，直接挂载静态壳
    dist_dir = project_root / "frontend" / "dist"
    if dist_dir.exists() and (dist_dir / "index.html").exists():
        app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="frontend")

    return app


app = create_app()
