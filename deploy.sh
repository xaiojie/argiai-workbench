#!/usr/bin/env bash
# ArgiAI 一体化一键部署与启动脚本（阿吉社区 `/` + 智能工作台 `/workbench/` + 管理后台 `/admin/`）
# 兼容 Linux 云服务器与 macOS / Windows Docker Desktop，自动检测 MySQL 8.0+ / 随机安全密钥
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "============================================================="
echo "  ArgiAI · 三端一体化部署（社区 / 工作台 / 多租户管理后台）"
echo "============================================================="

if ! command -v docker >/dev/null 2>&1; then
  echo "[ERROR] 未检测到 docker，请先安装 Docker Engine（Linux）或 Docker Desktop（Mac/Win）。" >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker 守护进程未运行，请先启动 Docker 后重试。" >&2
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  if command -v openssl >/dev/null 2>&1; then
    RAND_SECRET="$(openssl rand -hex 32)"
    if [ "$(uname -s)" = "Darwin" ]; then
      sed -i '' "s|^ARGI_AUTH_SECRET=.*|ARGI_AUTH_SECRET=${RAND_SECRET}|" .env
    else
      sed -i "s|^ARGI_AUTH_SECRET=.*|ARGI_AUTH_SECRET=${RAND_SECRET}|" .env
    fi
  fi
  echo "[INFO] 已自动初始化 .env 并生成随机 64 位 ARGI_AUTH_SECRET。"
  echo "       请务必在生产上线前修改 ARGI_ADMIN_PASSWORD 并配置 ARGI_DB_URL（MySQL 8.0+）与模型 API Key。"
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

if [ "${ARGI_AUTH_SECRET:-}" = "change-me-to-a-strong-random-secret" ] || [ -z "${ARGI_AUTH_SECRET:-}" ]; then
  echo "[WARN] 检测到 ARGI_AUTH_SECRET 仍为默认占位值，生产环境请替换为 openssl rand -hex 32！"
fi

if [[ "${ARGI_DB_URL:-}" == mysql://* ]]; then
  echo "[INFO] 数据库模式：MySQL 8.0+（已配置 ARGI_DB_URL）"
else
  echo "[INFO] 数据库模式：本地 SQLite WAL（如需切换生产 MySQL，请在 .env 设置 ARGI_DB_URL=mysql://...）"
fi

mkdir -p var/hermes/skills/argiai-custom var/backups workspace/tenants
# Linux 宿主机挂载卷兼容：与 Hermes / Backend 容器统一采用 UID/GID 10000
if [ "$(uname -s)" = "Linux" ]; then
  chown -R 10000:10000 var workspace 2>/dev/null || true
fi

echo "[INFO] 正在构建并启动 Hermes + Backend + Frontend（含 /、/workbench/、/admin/）..."
docker compose up -d --build

WEB_PORT="${ARGI_WEB_PORT:-5180}"
echo "[INFO] 等待服务就绪（http://127.0.0.1:${WEB_PORT}/health）..."
for i in $(seq 1 45); do
  if curl -fsS --noproxy '*' -m 2 "http://127.0.0.1:${WEB_PORT}/healthz" >/dev/null 2>&1; then
    echo ""
    echo "[OK] ArgiAI 全栈服务已启动就绪！"
    echo "     阿吉社区门户：http://127.0.0.1:${WEB_PORT}/"
    echo "     智能工作台  ：http://127.0.0.1:${WEB_PORT}/workbench/"
    echo "     管理后台    ：http://127.0.0.1:${WEB_PORT}/admin/"
    echo "     默认超管账号：${ARGI_ADMIN_USER:-owner}"
    echo "     查看日志    ：docker compose logs -f --tail=100"
    exit 0
  fi
  sleep 1
done

echo "[WARN] 服务仍在初始化中，请稍候查看日志：docker compose logs --tail=50"
exit 0
