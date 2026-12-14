#!/usr/bin/env bash
set -euo pipefail

# Automated encrypted PostgreSQL + PostGIS backup script for BloodLink.
# Required env: BACKUP_DATABASE_URL (or DATABASE_URL), BACKUP_ENCRYPTION_KEY
# Optional env: BACKUP_DIR=/var/backups/bloodlink, BACKUP_RETENTION_DAYS=30, BACKUP_ALERT_WEBHOOK_URL

BACKUP_DIR="${BACKUP_DIR:-/var/backups/bloodlink}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
DB_URL="${BACKUP_DATABASE_URL:-${DATABASE_URL:-}}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
RAW_DUMP="${BACKUP_DIR}/bloodlink_${TIMESTAMP}.dump"
ENC_DUMP="${RAW_DUMP}.enc"

alert_failure() {
  local msg="$1"
  echo "[ERROR] ${msg}" >&2
  if [[ -n "${BACKUP_ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -X POST -H "Content-Type: application/json" \
      -d "{\"text\":\"BloodLink database backup failed: ${msg}\"}" \
      "${BACKUP_ALERT_WEBHOOK_URL}" >/dev/null || true
  fi
}

if [[ -z "${DB_URL}" || -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  alert_failure "BACKUP_DATABASE_URL/DATABASE_URL and BACKUP_ENCRYPTION_KEY must be set"
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

if ! pg_dump -Fc -f "${RAW_DUMP}" "${DB_URL}"; then
  rm -f "${RAW_DUMP}"
  alert_failure "pg_dump failed at ${TIMESTAMP}"
  exit 1
fi

if ! openssl enc -aes-256-cbc -pbkdf2 -salt -in "${RAW_DUMP}" -out "${ENC_DUMP}" -pass env:BACKUP_ENCRYPTION_KEY; then
  rm -f "${RAW_DUMP}" "${ENC_DUMP}"
  alert_failure "backup encryption failed at ${TIMESTAMP}"
  exit 1
fi

rm -f "${RAW_DUMP}"
chmod 600 "${ENC_DUMP}"
find "${BACKUP_DIR}" -name "bloodlink_*.dump.enc" -type f -mtime +"${RETENTION_DAYS}" -delete
echo "[OK] Encrypted backup created: ${ENC_DUMP}"
