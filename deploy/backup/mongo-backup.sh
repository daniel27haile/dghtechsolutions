#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# DGH Tech Solutions — encrypted MongoDB backup (works with Atlas M0/Flex, which have no
# Atlas backups of their own). Run by cron on the droplet; see DEPLOYMENT.md "Backups".
#
#   mongodump (read-only user) ─gzip─▶ age (public key) ─▶ $BACKUP_DIR ─▶ S3 (optional, write-only key)
#
# - The droplet only holds the age PUBLIC key. Backups can be decrypted only with the private key,
#   which stays off the server (password manager). A compromised droplet can't read old backups.
# - Read-only database user, write-only S3 key: the backup job can't change data or delete backups.
# - Deletes nothing but its own local archives older than BACKUP_LOCAL_RETENTION_DAYS.
#   Off-site retention is an S3 lifecycle rule, never this script.
# - Uses local mongodump / aws binaries when installed, otherwise the official Docker images.
# - Optional dead-man's switch: BACKUP_PING_URL (e.g. a free healthchecks.io check) gets
#   /start, success or /fail, and alerts you when a run fails or doesn't happen at all.
#
# Config: /opt/dghtechsolutions/backup.env (override with BACKUP_CONFIG). Template: backup.env.example
# Usage:  mongo-backup.sh            (normally from cron)
# ─────────────────────────────────────────────────────────────────────────────
set -Eeuo pipefail
umask 077

CONFIG="${BACKUP_CONFIG:-/opt/dghtechsolutions/backup.env}"
log() { printf '%s [backup] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { log "ERROR: $*"; exit 1; }

[ -r "$CONFIG" ] || die "config file $CONFIG not found or not readable"
set -a
# shellcheck source=/dev/null
. "$CONFIG"
set +a

: "${BACKUP_MONGO_URI:?set BACKUP_MONGO_URI in $CONFIG}"
: "${BACKUP_DB:?set BACKUP_DB in $CONFIG}"
: "${BACKUP_AGE_RECIPIENT:?set BACKUP_AGE_RECIPIENT (age public key) in $CONFIG}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/dgh}"
BACKUP_LOCAL_RETENTION_DAYS="${BACKUP_LOCAL_RETENTION_DAYS:-7}"
BACKUP_S3_PREFIX="${BACKUP_S3_PREFIX:-backups/mongo}"
BACKUP_S3_STORAGE_CLASS="${BACKUP_S3_STORAGE_CLASS:-STANDARD}"
BACKUP_MONGO_IMAGE="${BACKUP_MONGO_IMAGE:-mongo:8}"
BACKUP_AWS_IMAGE="${BACKUP_AWS_IMAGE:-amazon/aws-cli:latest}"

[[ "$BACKUP_DB" =~ ^[A-Za-z0-9_-]+$ ]] || die "BACKUP_DB must be a plain database name"
[[ "$BACKUP_AGE_RECIPIENT" == age1* ]] || die "BACKUP_AGE_RECIPIENT must be an age public key (age1…)"
[[ "$BACKUP_LOCAL_RETENTION_DAYS" =~ ^[0-9]+$ ]] && [ "$BACKUP_LOCAL_RETENTION_DAYS" -ge 1 ] \
  || die "BACKUP_LOCAL_RETENTION_DAYS must be a whole number ≥ 1"
command -v age >/dev/null || die "age is not installed (Ubuntu: sudo apt install age)"

ping() {   # ping [start|fail|""] [message]
  [ -n "${BACKUP_PING_URL:-}" ] || return 0
  local url="$BACKUP_PING_URL${1:+/$1}"
  curl -fsS -m 10 --retry 3 --data-raw "${2:-}" "$url" >/dev/null 2>&1 || log "warning: could not reach BACKUP_PING_URL"
}

use_docker() { [ "${BACKUP_USE_DOCKER:-0}" = 1 ] || ! command -v "$1" >/dev/null; }

run_mongodump() {   # reads the YAML config (with the URI) on stdin, writes the archive to stdout
  if use_docker mongodump; then
    # In the mongo image mongodump can't open /dev/stdin directly, so the config is copied to a
    # file inside the throwaway container first (never onto the host's disk).
    # shellcheck disable=SC2016  # $@ is expanded by the container's shell
    docker run --rm -i ${BACKUP_DOCKER_NETWORK:+--network "$BACKUP_DOCKER_NETWORK"} "$BACKUP_MONGO_IMAGE" \
      sh -c 'umask 077; cat > /tmp/dump.yaml; exec mongodump --config=/tmp/dump.yaml "$@"' sh "$@"
  else
    mongodump --config=/dev/stdin "$@"
  fi
}

run_aws() {   # credentials come from BACKUP_AWS_* and are passed by name, never on the command line
  local -a endpoint=()
  [ -n "${BACKUP_S3_ENDPOINT:-}" ] && endpoint=(--endpoint-url "$BACKUP_S3_ENDPOINT")
  if use_docker aws; then
    AWS_ACCESS_KEY_ID="$BACKUP_AWS_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$BACKUP_AWS_SECRET_ACCESS_KEY" \
    AWS_DEFAULT_REGION="${BACKUP_AWS_REGION:-us-east-1}" \
      docker run --rm -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e AWS_DEFAULT_REGION \
        ${BACKUP_DOCKER_NETWORK:+--network "$BACKUP_DOCKER_NETWORK"} \
        -v "$BACKUP_DIR:$BACKUP_DIR:ro" "$BACKUP_AWS_IMAGE" "${endpoint[@]}" "$@"
  else
    AWS_ACCESS_KEY_ID="$BACKUP_AWS_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$BACKUP_AWS_SECRET_ACCESS_KEY" \
    AWS_DEFAULT_REGION="${BACKUP_AWS_REGION:-us-east-1}" aws "${endpoint[@]}" "$@"
  fi
}

mkdir -p "$BACKUP_DIR"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
NAME="dgh-mongo-$BACKUP_DB-$TS.archive.gz.age"
OUT="$BACKUP_DIR/$NAME"
PARTIAL="$OUT.partial"
DUMPLOG="$BACKUP_DIR/.mongodump-$TS.log"

on_error() {
  local line="$1"
  rm -f "$PARTIAL" "$OUT.manifest.partial"
  local detail=""
  [ -f "$DUMPLOG" ] && detail="$(tail -n 20 "$DUMPLOG" | sed -E 's#mongodb(\+srv)?://[^ ]*#<uri>#g')"
  log "FAILED at line $line"
  [ -n "$detail" ] && printf '%s\n' "$detail"
  ping fail "DGH backup failed at line $line on $(hostname). ${detail}"
  rm -f "$DUMPLOG"
}
trap 'on_error $LINENO' ERR

log "starting backup of database '$BACKUP_DB'"
ping start

# The URI (with its password) goes to mongodump on stdin as a config file, so it never appears in
# the process list. stdout carries the gzipped archive straight into age; nothing unencrypted
# touches the disk.
printf "uri: '%s'\n" "${BACKUP_MONGO_URI//\'/\'\'}" \
  | run_mongodump --db="$BACKUP_DB" --archive --gzip 2>"$DUMPLOG" \
  | age -r "$BACKUP_AGE_RECIPIENT" -o "$PARTIAL"

# Manifest: document counts per collection, as reported by mongodump. Used to verify restores.
MANIFEST="$OUT.manifest"
# (mongodump writes `db.collection` in backticks; strip them first.)
tr -d '`' < "$DUMPLOG" \
  | sed -nE "s/.*done dumping $BACKUP_DB\.([^ ]+) \(([0-9]+) documents?\).*/\1\t\2/p" \
  | sort > "$MANIFEST.partial"
COLLECTIONS=$(wc -l < "$MANIFEST.partial" | tr -d ' ')
DOCS=$(awk -F'\t' '{s+=$2} END {print s+0}' "$MANIFEST.partial")
[ "$COLLECTIONS" -gt 0 ] || { log "mongodump reported no collections (wrong BACKUP_DB or permissions?)"; false; }
[ "$(head -c 21 "$PARTIAL")" = "age-encryption.org/v1" ] || { log "archive is not an age file"; false; }

mv "$PARTIAL" "$OUT"
mv "$MANIFEST.partial" "$MANIFEST"
rm -f "$DUMPLOG"
SIZE=$(du -h "$OUT" | cut -f1)
log "wrote $NAME ($SIZE, $COLLECTIONS collections, $DOCS documents)"

if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  : "${BACKUP_AWS_ACCESS_KEY_ID:?set BACKUP_AWS_ACCESS_KEY_ID for the S3 upload}"
  : "${BACKUP_AWS_SECRET_ACCESS_KEY:?set BACKUP_AWS_SECRET_ACCESS_KEY for the S3 upload}"
  DEST="s3://$BACKUP_S3_BUCKET/${BACKUP_S3_PREFIX%/}"
  run_aws s3 cp "$OUT"      "$DEST/$NAME"          --only-show-errors --storage-class "$BACKUP_S3_STORAGE_CLASS"
  run_aws s3 cp "$MANIFEST" "$DEST/$NAME.manifest" --only-show-errors --storage-class "$BACKUP_S3_STORAGE_CLASS"
  log "uploaded to $DEST/"
else
  log "warning: BACKUP_S3_BUCKET is not set — this backup exists only on this server"
fi

# Local retention: only this script's own files, only in BACKUP_DIR.
find "$BACKUP_DIR" -maxdepth 1 -type f \
  \( -name 'dgh-mongo-*.archive.gz.age' -o -name 'dgh-mongo-*.archive.gz.age.manifest' \) \
  -mtime +"$BACKUP_LOCAL_RETENTION_DAYS" -print -delete | sed 's/^/  removed old local copy: /'

trap - ERR
ping "" "DGH backup OK: $NAME ($SIZE, $COLLECTIONS collections, $DOCS documents)"
log "done"
