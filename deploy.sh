#!/usr/bin/env bash
# ArgiAI 四端一体化一键部署与启动脚本（阿吉社区 `/` + Argi IM `/im/` + 智能工作台 `/workbench/` + 多租户管理后台 `/admin/`）
# 兼容 Linux 云服务器与 macOS / Windows Docker Desktop：
# - 自动生成随机 ARGI_AUTH_SECRET、HERMES_LLM_PROXY_KEY 与 HERMES_BEARER
# - 自动初始化持久化目录（含 var/avatars、var/cms_media、var/hermes、workspace/tenants）与 10000:10000 权限
# - 自动校验 MySQL 8.0+/8.4 配置与容器健康就绪（自动升级至 Schema v13 · 71 张 InnoDB 表）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "====================================================================="
echo "  ArgiAI · 四端一体化部署（社区 / Argi IM / 工作台 / 多租户管理后台）"
echo "====================================================================="

if ! command -v docker >/dev/null 2>&1; then
  echo "[ERROR] 未检测到 docker，请先安装 Docker Engine（Linux）或 Docker Desktop（Mac/Win）。" >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker 守护进程未运行，请先启动 Docker 后重试。" >&2
  exit 1
fi

replace_env_var() {
  local key="$1"
  local val="$2"
  if [ "$(uname -s)" = "Darwin" ]; then
    sed -i '' "s|^${key}=.*|${key}=${val}|" .env
  else
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  fi
}

if [ ! -f .env ]; then
  cp .env.example .env
  if command -v openssl >/dev/null 2>&1; then
    replace_env_var "ARGI_AUTH_SECRET" "$(openssl rand -hex 32)"
    replace_env_var "HERMES_LLM_PROXY_KEY" "argi-proxy-$(openssl rand -hex 24)"
    replace_env_var "HERMES_BEARER" "argi-hermes-$(openssl rand -hex 16)"
  fi
  echo "[INFO] 已自动初始化 .env 并生成随机安全密钥（ARGI_AUTH_SECRET / HERMES_LLM_PROXY_KEY / HERMES_BEARER）。"
  echo "       请务必在生产上线前修改 ARGI_ADMIN_PASSWORD，并配置 ARGI_DB_URL（MySQL 8.0+）与模型 API Key。"
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

if [ "${ARGI_AUTH_SECRET:-}" = "change-me-to-a-strong-random-secret" ] || [ -z "${ARGI_AUTH_SECRET:-}" ]; then
  echo "[WARN] 检测到 ARGI_AUTH_SECRET 仍为默认占位值，生产环境请替换为 openssl rand -hex 32！"
fi

if [ "${ARGI_ADMIN_PASSWORD:-}" = "change-me-strong-password" ] || [ "${ARGI_ADMIN_PASSWORD:-}" = "argiai-local" ]; then
  echo "[WARN] 检测到 ARGI_ADMIN_PASSWORD 为初始默认密码，生产部署请尽快替换或在后台修改密码！"
fi

if [ "${HERMES_LLM_PROXY_KEY:-}" = "argiai-internal-llm-proxy-token-2026" ] || [ -z "${HERMES_LLM_PROXY_KEY:-}" ]; then
  echo "[WARN] 检测到 HERMES_LLM_PROXY_KEY 为默认占位值，建议替换为随机密钥保护内网无 Key 代理。"
fi

if [[ "${ARGI_DB_URL:-}" == mysql://* ]] || [[ "${ARGI_DB_URL:-}" == mysql+pymysql://* ]]; then
  echo "[INFO] 数据库模式：MySQL 8.0+ / 8.4（已配置 ARGI_DB_URL，启动时自动初始化/升级 Schema v13 共 71 张表）"
else
  echo "[INFO] 数据库模式：本地 SQLite WAL（生产环境请在 .env 设置 ARGI_DB_URL=mysql://...）"
fi

echo "[INFO] C 端无 Shell 沙箱策略：ARGI_NON_ADMIN_SANDBOX=${ARGI_NON_ADMIN_SANDBOX:-on}"

mkdir -p \
  var/hermes/skills/argiai-custom \
  var/avatars \
  var/cms_media \
  var/backups \
  workspace/tenants

# Linux 宿主机挂载卷兼容：与 Hermes / Backend 容器统一采用 UID/GID 10000
if [ "$(uname -s)" = "Linux" ]; then
  chown -R 10000:10000 var workspace 2>/dev/null || true
fi

echo "[INFO] 正在构建并启动 Hermes（最小权限加固）+ Backend + Frontend（含 /、/im/、/workbench/、/admin/）..."
docker compose up -d --build

WEB_PORT="${ARGI_WEB_PORT:-5180}"
echo "[INFO] 等待服务就绪（http://127.0.0.1:${WEB_PORT}/healthz）..."
for i in $(seq 1 60); do
  if curl -fsS --noproxy '*' -m 2 "http://127.0.0.1:${WEB_PORT}/healthz" >/dev/null 2>&1; then
    echo ""
    echo "[OK] ArgiAI 全栈服务已启动就绪！"
    echo "     阿吉社区门户：http://127.0.0.1:${WEB_PORT}/"
    echo "     Argi IM 独立端：http://127.0.0.1:${WEB_PORT}/im/"
    echo "     智能工作台  ：http://127.0.0.1:${WEB_PORT}/workbench/"
    echo "     管理后台    ：http://127.0.0.1:${WEB_PORT}/admin/ （前台不暴露入口，仅通过此 URL 直达）"
    echo "     默认超管账号：${ARGI_ADMIN_USER:-owner}"
    echo "     健康诊断接口：curl -s http://127.0.0.1:${WEB_PORT}/health"
    echo "     查看实时日志：docker compose logs -f --tail=100"
    exit 0
  fi
  sleep 1
done

echo "[WARN] 服务仍在初始化中，请稍候查看日志：docker compose logs --tail=50"
exit 0
