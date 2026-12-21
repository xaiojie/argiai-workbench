#!/usr/bin/env bash
# ArgiAI MySQL 8.4 自动定时滚动备份脚本（纯 Bash 零依赖，默认保留最近 7 天 gzip 备份）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="${ARGI_BACKUP_DIR:-${ROOT}/var/backups}"
RETENTION_DAYS="${ARGI_BACKUP_RETENTION_DAYS:-7}"
MYSQL_CONTAINER="${ARGI_MYSQL_CONTAINER:-xiaoshitanji-admin-mysql}"

mkdir -p "$BACKUP_DIR"

if [ -f "${ROOT}/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT}/.env"
  set +a
fi

DB_URL="${ARGI_DB_URL:-}"
if [[ "$DB_URL" != mysql://* ]]; then
  echo "[SKIP] ARGI_DB_URL 未配置为 mysql://，跳过 MySQL 备份"
  exit 0
fi

# 纯 Bash 解析 mysql://user:pass@host:port/dbname?query
NO_SCHEME="${DB_URL#mysql://}"
CREDS="${NO_SCHEME%%@*}"
HOST_PATH="${NO_SCHEME#*@}"
DB_USER="${CREDS%%:*}"
DB_PASS="${CREDS#*:}"
PATH_PART="${HOST_PATH#*/}"
DB_NAME="${PATH_PART%%\?*}"
DB_NAME="${DB_NAME:-argiai}"

STAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/${DB_NAME}_${STAMP}.sql.gz"

docker exec -e "MYSQL_PWD=${DB_PASS}" "${MYSQL_CONTAINER}" \
  mysqldump -u "${DB_USER}" --no-tablespaces --single-transaction --routines --triggers --hex-blob "${DB_NAME}" \
  | gzip -9 > "${OUT_FILE}"

chmod 600 "${OUT_FILE}"
find "${BACKUP_DIR}" -name "${DB_NAME}_*.sql.gz" -type f -mtime +"${RETENTION_DAYS}" -delete

SIZE="$(du -h "${OUT_FILE}" | awk '{print $1}')"
echo "[OK] MySQL 备份成功：${OUT_FILE} (${SIZE})，滚动保留 ${RETENTION_DAYS} 天"
