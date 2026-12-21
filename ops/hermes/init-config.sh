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
PROXY_URL="${HERMES_LLM_PROXY_URL:-http://backend:4182/internal/llm/v1}"
PROXY_KEY="${HERMES_LLM_PROXY_KEY:-argiai-internal-llm-proxy-token-2026}"

mkdir -p "$DATA_DIR" "$DATA_DIR/skills/argiai-custom" /workspace

# 清理瞬态锁文件
rm -f "$DATA_DIR/gateway.pid" "$DATA_DIR/gateway.lock" "$DATA_DIR/gateway.sock" 2>/dev/null || true
rm -f "$DATA_DIR/state"/*.sock 2>/dev/null || true

if [ ! -f "$DATA_DIR/config.yaml" ]; then
  cat > "$DATA_DIR/config.yaml" <<EOF
model:
  provider: deepseek
  default: deepseek-flash
  base_url: $PROXY_URL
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
  echo "[hermes-init] generated default $DATA_DIR/config.yaml (keyless proxy)"
else
  # 强制将既有 config.yaml 中的上游直连 base_url 切换为内网无 Key 代理，确保不泄露真实 API Key
  sed -i "s|base_url:.*|base_url: $PROXY_URL|g" "$DATA_DIR/config.yaml" || true
  echo "[hermes-init] ensured keyless proxy base_url in $DATA_DIR/config.yaml"
fi

# 每次启动强制重写无真实上游 Key 的 .env（仅存内网代理 Token，彻底清除历史残留真实 sk- Key）
cat > "$DATA_DIR/.env" <<EOF
DEEPSEEK_API_KEY=$PROXY_KEY
DEEPSEEK_BASE_URL=$PROXY_URL
OPENAI_API_KEY=$PROXY_KEY
OPENAI_BASE_URL=$PROXY_URL
API_SERVER_KEY=$KEY
API_SERVER_PORT=$PORT
API_SERVER_HOST=0.0.0.0
EOF
chmod 600 "$DATA_DIR/.env" || true
echo "[hermes-init] refreshed keyless proxy $DATA_DIR/.env"

chmod -R a+rwX "$DATA_DIR/skills" /workspace 2>/dev/null || true
chmod a+rw "$DATA_DIR/config.yaml" 2>/dev/null || true
echo "[hermes-init] done"
