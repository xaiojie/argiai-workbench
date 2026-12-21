#!/usr/bin/env bash
# ArgiAI 一期 MVP 一键部署与启动脚本（兼容 macOS / Linux 服务器）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "=============================================="
echo "  ArgiAI · Hermes 核心工作台（一期 MVP）"
echo "=============================================="

if ! command -v docker >/dev/null 2>&1; then
  echo "[ERROR] 未检测到 docker，请先安装 Docker Desktop（Mac/Win）或 Docker Engine（Linux）。" >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker 守护进程未运行，请先启动 Docker 后重试。" >&2
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "[INFO] 已自动创建 .env（默认账号 owner，默认密码 argiai-local；生产环境请务必修改密码与密钥）"
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

mkdir -p var/hermes/skills/argiai-custom workspace
# Linux 宿主机挂载卷兼容：与 Hermes 容器统一采用 UID/GID 10000，保证严格权限下的共享卷读写
if [ "$(uname -s)" = "Linux" ]; then
  chown -R 10000:10000 var workspace 2>/dev/null || true
fi

echo "[INFO] 正在构建并启动 Hermes + Backend + Frontend 容器..."
docker compose up -d --build

WEB_PORT="${ARGI_WEB_PORT:-5180}"
echo "[INFO] 等待服务就绪（http://127.0.0.1:${WEB_PORT}/healthz）..."
for i in $(seq 1 45); do
  if curl -fsS --noproxy '*' -m 2 "http://127.0.0.1:${WEB_PORT}/healthz" >/dev/null 2>&1; then
    echo ""
    echo "[OK] ArgiAI 已启动就绪！"
    echo "     工作台地址：http://127.0.0.1:${WEB_PORT}"
    echo "     默认账号：${ARGI_ADMIN_USER:-owner}"
    echo "     查看日志：docker compose logs -f --tail=100"
    exit 0
  fi
  sleep 1
done

echo "[WARN] 服务仍在初始化中，请稍候查看日志：docker compose logs --tail=50"
exit 0
