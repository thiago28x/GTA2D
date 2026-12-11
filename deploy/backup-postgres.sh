#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL backup for Turbo Vice (install via cron, e.g. 03:30 UTC daily)
BACKUP_DIR="${BACKUP_DIR:-/var/backups/turbovice}"
DB_NAME="${DB_NAME:-vicekey}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$BACKUP_DIR/${DB_NAME}_${STAMP}.sql.gz"

sudo -u postgres pg_dump --no-owner --no-privileges "$DB_NAME" | gzip -9 > "$OUT"
chmod 600 "$OUT"

find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete
echo "[backup] wrote $OUT"
