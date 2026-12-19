.PHONY: help setup backend frontend hermes up down logs test build

help:
	@echo "ArgiAI 一期 MVP 常用命令："
	@echo "  make setup     - 初始化 .env、Python 虚拟环境与前端依赖"
	@echo "  make hermes    - 启动本机 Hermes Agent 容器 (默认端口 8642)"
	@echo "  make backend   - 启动后端 FastAPI 开发服务 (端口 4182)"
	@echo "  make frontend  - 启动前端 Vite 开发服务 (端口 5180)"
	@echo "  make test      - 运行后端 pytest 自动化测试与前端类型检查"
	@echo "  make build     - 构建前端生产包"
	@echo "  make up        - Docker Compose 一键启动全套服务 (Hermes + Backend + Frontend)"
	@echo "  make down      - 停止并清理 Docker Compose 服务"
	@echo "  make logs      - 查看 Docker Compose 实时日志"

setup:
	@test -f .env || cp .env.example .env
	cd backend && uv venv --python 3.12 && uv pip install -r requirements.txt pytest
	cd frontend && pnpm install

hermes:
	bash ops/hermes/start.sh

backend:
	cd backend && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port $${ARGI_PORT:-4182} --reload

frontend:
	cd frontend && pnpm dev

test:
	cd backend && .venv/bin/pytest -q
	cd frontend && pnpm typecheck

build:
	cd frontend && pnpm build

up:
	@test -f .env || cp .env.example .env
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f --tail=100
