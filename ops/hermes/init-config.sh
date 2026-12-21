#!/bin/sh
# Hermes 容器首次启动自动初始化脚本（幂等）
# 职责：
# 1. 清理残留的瞬态 gateway pid/lock/sock，避免容器重启误触发 takeover；
# 2. 首次部署自动生成 /opt/data/config.yaml 与 /opt/data/.env；
# 3. 绝不覆盖用户已经修改过的 config.yaml。
set -eu

DATA_DIR="${HERMES_HOME:-/opt/data}"
PORT="${API_SERVER_PORT:-8642}"
KEY="${API_SERVER_KEY:-argiai-hermes-2026-localkey}"

mkdir -p "$DATA_DIR" "$DATA_DIR/skills/argiai-custom" /workspace

# 清理瞬态锁文件
rm -f "$DATA_DIR/gateway.pid" "$DATA_DIR/gateway.lock" "$DATA_DIR/gateway.sock" 2>/dev/null || true
rm -f "$DATA_DIR/state"/*.sock 2>/dev/null || true

if [ ! -f "$DATA_DIR/config.yaml" ]; then
  PROVIDER="deepseek"
  DEFAULT_MODEL="deepseek-chat"
  BASE_URL="https://api.deepseek.com/v1"
  if [ -n "${OPENAI_BASE_URL:-}" ]; then
    PROVIDER="custom"
    BASE_URL="$OPENAI_BASE_URL"
  fi
  cat > "$DATA_DIR/config.yaml" <<EOF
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
  echo "[hermes-init] generated default $DATA_DIR/config.yaml"
else
  echo "[hermes-init] keeping existing $DATA_DIR/config.yaml"
fi

if [ ! -f "$DATA_DIR/.env" ]; then
  cat > "$DATA_DIR/.env" <<EOF
DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY:-}
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
OPENAI_API_KEY=${OPENAI_API_KEY:-}
OPENAI_BASE_URL=${OPENAI_BASE_URL:-}
API_SERVER_KEY=$KEY
API_SERVER_PORT=$PORT
API_SERVER_HOST=0.0.0.0
EOF
  chmod 600 "$DATA_DIR/.env" || true
  echo "[hermes-init] generated $DATA_DIR/.env"
fi

chmod -R a+rwX "$DATA_DIR/skills" /workspace 2>/dev/null || true
chmod a+rw "$DATA_DIR/config.yaml" 2>/dev/null || true
echo "[hermes-init] done"
