#!/usr/bin/env bash
# Backup the platform database and (with --verify) prove the backup restores correctly.
# Usage: scripts/backup.sh [--verify]
# Uses the podman/docker container from `npm run db:up`; set PG_CONTAINER / DB_RUNTIME to override.
set -euo pipefail
RUNTIME="${DB_RUNTIME:-$(command -v podman || command -v docker)}"
CONTAINER="${PG_CONTAINER:-sgi-postgres}"
DB="${PG_DB:-sgi}"
USER_="${PG_USER:-sgi_admin}"
OUT_DIR="$(cd "$(dirname "$0")/.." && pwd)/var/backups"
mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$OUT_DIR/${DB}-${STAMP}.dump"

"$RUNTIME" exec "$CONTAINER" pg_dump -U "$USER_" -d "$DB" -Fc --no-owner > "$FILE"
chmod 600 "$FILE"
echo "backup written: $FILE ($(du -h "$FILE" | cut -f1))"
# Original uploaded files (private object storage, local driver) are backed up alongside the database.
STORAGE_DIR="$(cd "$(dirname "$0")/.." && pwd)/var/storage"
if [[ -d "$STORAGE_DIR" ]]; then
  tar -czf "$OUT_DIR/storage-${STAMP}.tar.gz" -C "$STORAGE_DIR" .
  chmod 600 "$OUT_DIR/storage-${STAMP}.tar.gz"
  echo "originals archived: $OUT_DIR/storage-${STAMP}.tar.gz ($(tar -tzf "$OUT_DIR/storage-${STAMP}.tar.gz" | grep -vc '/$') files)"
fi

if [[ "${1:-}" == "--verify" ]]; then
  CHECK_DB="${DB}_restore_check"
  psql_() { "$RUNTIME" exec -i "$CONTAINER" psql -U "$USER_" -v ON_ERROR_STOP=1 -At "$@"; }
  psql_ -d postgres -c "DROP DATABASE IF EXISTS ${CHECK_DB}" >/dev/null
  psql_ -d postgres -c "CREATE DATABASE ${CHECK_DB}" >/dev/null
  "$RUNTIME" exec -i "$CONTAINER" pg_restore -U "$USER_" -d "$CHECK_DB" --no-owner --exit-on-error < "$FILE"
  # Compare exact row counts for every table (admin role bypasses RLS on both sides).
  COUNTS="SELECT string_agg(format('%s=%s', table_name, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM public.%I', table_name), false, true, '')))[1]::text), ',' ORDER BY table_name) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
  SRC="$(psql_ -d "$DB" -c "$COUNTS")"
  DST="$(psql_ -d "$CHECK_DB" -c "$COUNTS")"
  psql_ -d postgres -c "DROP DATABASE ${CHECK_DB}" >/dev/null
  if [[ "$SRC" == "$DST" ]]; then
    echo "restore verified: $(echo "$SRC" | tr ',' '\n' | wc -l) tables, identical row counts"
  else
    echo "RESTORE MISMATCH"; diff <(echo "$SRC" | tr ',' '\n') <(echo "$DST" | tr ',' '\n') || true; exit 1
  fi
fi
