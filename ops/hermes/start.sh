#!/usr/bin/env bash
# 启动本机 Hermes Agent Gateway（复用并增强自 argiai-legacy/ops/hermes/start.sh）
# 幂等：已在跑且健康则直接退出；未跑则自动初始化 config.yaml 与 .env 并拉起容器。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
if [ -f "$ROOT/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
fi

DATA="${ARGI_HERMES_DATA:-$ROOT/var/hermes}"
case "$DATA" in
  /*) ;;
  *) DATA="$ROOT/$DATA" ;;
esac
WORKSPACE="${ARGI_WORKSPACE:-$ROOT/workspace}"
case "$WORKSPACE" in
  /*) ;;
  *) WORKSPACE="$ROOT/$WORKSPACE" ;;
esac

KEY="${HERMES_BEARER:-argiai-hermes-2026-localkey}"
PORT="${HERMES_PORT:-8642}"
NAME="${HERMES_CONTAINER:-argiai-hermes}"
IMAGE="${HERMES_IMAGE:-nousresearch/hermes-agent:latest}"

# 1) 已在线且健康直接退出
if curl -fsS --noproxy '*' -m 3 "http://127.0.0.1:$PORT/v1/health" -H "Authorization: Bearer $KEY" 2>/dev/null | grep -qi 'ok'; then
  echo "[hermes] already healthy on :$PORT"
  exit 0
fi

# 2) 清理旧容器与瞬态锁文件
docker rm -f "$NAME" >/dev/null 2>&1 || true
rm -f "$DATA/gateway.pid" "$DATA/gateway.lock" "$DATA/gateway.sock" 2>/dev/null || true
rm -f "$DATA/state"/*.sock 2>/dev/null || true

# 3) 首次初始化 Hermes 配置
mkdir -p "$DATA" "$WORKSPACE"
if [ ! -f "$DATA/config.yaml" ]; then
  PROVIDER="deepseek"
  DEFAULT_MODEL="deepseek-chat"
  BASE_URL="https://api.deepseek.com/v1"
  if [ -n "${OPENAI_BASE_URL:-}" ]; then
    PROVIDER="custom"
    BASE_URL="$OPENAI_BASE_URL"
  fi
  cat > "$DATA/config.yaml" <<EOF
model:
  provider: $PROVIDER
  default: $DEFAULT_MODEL
  base_url: $BASE_URL
toolsets:
  - hermes-cli
terminal:
  cwd: /workspace
approvals:
  mode: manual
streaming:
  enabled: true
platforms:
  api_server:
    enabled: true
    port: $PORT
    host: 0.0.0.0
EOF
fi

if [ ! -f "$DATA/.env" ]; then
  cat > "$DATA/.env" <<EOF
DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY:-}
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
OPENAI_API_KEY=${OPENAI_API_KEY:-}
OPENAI_BASE_URL=${OPENAI_BASE_URL:-}
API_SERVER_KEY=$KEY
API_SERVER_PORT=$PORT
API_SERVER_HOST=0.0.0.0
EOF
  chmod 600 "$DATA/.env"
fi

# 4) 启动容器（同时挂载 workspace 供 Hermes 真实操作项目文件）
docker run -d --name "$NAME" \
  --restart unless-stopped \
  -p "127.0.0.1:$PORT:$PORT" \
  -v "$DATA:/opt/data" \
  -v "$WORKSPACE:/workspace" \
  --env-file "$DATA/.env" \
  -e HERMES_HOME=/opt/data \
  -e HERMES_WRITE_SAFE_ROOT=/workspace:/opt/data \
  "$IMAGE" gateway run --no-supervise -v >/dev/null

# 5) 等待健康就绪
for i in $(seq 1 40); do
  if curl -fsS --noproxy '*' -m 2 "http://127.0.0.1:$PORT/v1/health" -H "Authorization: Bearer $KEY" 2>/dev/null | grep -qi 'ok'; then
    echo "[hermes] healthy on :$PORT after ${i}s"
    exit 0
  fi
  sleep 1
done

echo "[hermes] ERROR: health check timeout; recent logs:" >&2
docker logs "$NAME" 2>&1 | tail -n 30 >&2
exit 1
