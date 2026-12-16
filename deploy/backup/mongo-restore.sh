#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# DGH Tech Solutions — restore an encrypted backup made by mongo-backup.sh into a NEW database,
# then verify it against the backup's manifest. See DEPLOYMENT.md "Backups" and "Disaster recovery".
#
#   mongo-restore.sh --file dgh-mongo-<db>-<time>.archive.gz.age \
#                    --identity ~/dgh-backup-key.txt \
#                    --target-uri mongodb://127.0.0.1:27017 \
#                    --target-db dgh_restore_check
#
# Safety rules (built in, not optional):
# - The target database name must contain "restore" or "test", and it must be empty.
# - The target must be local (localhost / 127.0.0.1 / ::1) unless RESTORE_ALLOW_REMOTE=1.
# - Never drops anything (no --drop). It only adds collections to the new, empty database.
# Restoring into the production database is a manual decision documented in DEPLOYMENT.md;
# this script deliberately can't do it.
#
# Needs: age, mongorestore and mongosh (macOS: brew install age mongodb-database-tools mongosh).
# Run it on your own computer: the private key never goes on the server.
# ─────────────────────────────────────────────────────────────────────────────
set -Eeuo pipefail
umask 077

log() { printf '%s [restore] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { log "ERROR: $*"; exit 1; }
usage() { sed -n '3,19p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

FILE="" IDENTITY="" TARGET_URI="" TARGET_DB="" SOURCE_DB=""
while [ $# -gt 0 ]; do
  case "$1" in
    --file)       FILE="${2:-}"; shift 2 ;;
    --identity)   IDENTITY="${2:-}"; shift 2 ;;
    --target-uri) TARGET_URI="${2:-}"; shift 2 ;;
    --target-db)  TARGET_DB="${2:-}"; shift 2 ;;
    --source-db)  SOURCE_DB="${2:-}"; shift 2 ;;
    -h|--help)    usage 0 ;;
    *)            log "unknown option: $1"; usage 1 ;;
  esac
done

[ -n "$FILE" ] && [ -n "$TARGET_URI" ] && [ -n "$TARGET_DB" ] || usage 1
[ -r "$FILE" ] || die "backup file not found: $FILE"
for tool in mongorestore mongosh; do command -v "$tool" >/dev/null || die "$tool is not installed"; done

# Source database name: from --source-db or from the file name dgh-mongo-<db>-<YYYYMMDDTHHMMSSZ>…
if [ -z "$SOURCE_DB" ]; then
  SOURCE_DB="$(basename "$FILE" | sed -nE 's/^dgh-mongo-(.+)-[0-9]{8}T[0-9]{6}Z\.archive\.gz(\.age)?$/\1/p')"
  [ -n "$SOURCE_DB" ] || die "can't read the database name from the file name; pass --source-db"
fi

[[ "$TARGET_DB" =~ ^[A-Za-z0-9_-]+$ ]] || die "--target-db must be a plain database name"
[[ "$TARGET_DB" =~ [Rr][Ee][Ss][Tt][Oo][Rr][Ee]|[Tt][Ee][Ss][Tt] ]] \
  || die "--target-db must contain 'restore' or 'test' (got '$TARGET_DB'); this script never restores over a live database"
[ "$TARGET_DB" != "$SOURCE_DB" ] || die "--target-db must differ from the source database '$SOURCE_DB'"

HOSTPART="$(printf '%s' "$TARGET_URI" | sed -E 's#^mongodb(\+srv)?://([^@/]*@)?##; s#[/?].*$##')"
if [ "${RESTORE_ALLOW_REMOTE:-0}" != 1 ]; then
  IFS=',' read -r -a HOSTS <<< "$HOSTPART"
  for h in "${HOSTS[@]}"; do
    case "$h" in
      localhost|localhost:*|127.0.0.1|127.0.0.1:*|"[::1]"|"[::1]:"*) ;;
      *) die "target host '$h' is not local. Restore into a local or isolated test database; set RESTORE_ALLOW_REMOTE=1 only for an isolated, non-production cluster." ;;
    esac
  done
else
  log "RESTORE_ALLOW_REMOTE=1 — make sure '$HOSTPART' is NOT the production cluster"
fi

EXISTING=$(mongosh "$TARGET_URI" --quiet --norc --eval "db.getSiblingDB('$TARGET_DB').getCollectionNames().length")
[ "$EXISTING" = "0" ] || die "target database '$TARGET_DB' already has $EXISTING collections; pick a new name"

decrypt() {
  case "$FILE" in
    *.age) command -v age >/dev/null || die "age is not installed"
           [ -n "$IDENTITY" ] && [ -r "$IDENTITY" ] || die "--identity <age private key file> is required for .age files"
           age -d -i "$IDENTITY" "$FILE" ;;
    *)     cat "$FILE" ;;
  esac
}

RESTORELOG="$(mktemp)"
trap 'rm -f "$RESTORELOG"' EXIT

log "restoring $SOURCE_DB → $TARGET_DB on $HOSTPART"
decrypt | mongorestore --uri="$TARGET_URI" --archive --gzip \
  --nsInclude="$SOURCE_DB.*" --nsFrom="$SOURCE_DB.*" --nsTo="$TARGET_DB.*" 2>"$RESTORELOG" \
  || { tail -n 20 "$RESTORELOG"; die "mongorestore failed"; }

SUMMARY="$(grep -E 'document\(s\) restored successfully' "$RESTORELOG" | tail -n1 | cut -f2-)"
log "${SUMMARY:-mongorestore finished}"
FAILED="$(printf '%s' "$SUMMARY" | sed -nE 's/.* ([0-9]+) document\(s\) failed to restore.*/\1/p')"
[ "${FAILED:-0}" = 0 ] || die "$FAILED documents failed to restore"

# ── Verification: document counts per collection vs. the manifest written at backup time ──────
ACTUAL="$(mongosh "$TARGET_URI" --quiet --norc --eval "
  const d = db.getSiblingDB('$TARGET_DB');
  d.getCollectionNames().sort().forEach(c => print(c + '\t' + d.getCollection(c).countDocuments({})));
")"

MANIFEST="$FILE.manifest"
if [ ! -r "$MANIFEST" ]; then
  log "no manifest next to the backup ($MANIFEST); restored collections:"
  printf '%s\n' "$ACTUAL" | awk -F'\t' '{printf "  %-32s %s\n", $1, $2}'
  log "restore finished (unverified: download the .manifest file too to compare counts)"
  exit 0
fi

MISMATCH=0
printf '  %-32s %10s %10s\n' collection backup restored
while IFS=$'\t' read -r coll want; do
  [ -n "$coll" ] || continue
  got="$(printf '%s\n' "$ACTUAL" | awk -F'\t' -v c="$coll" '$1==c {print $2}')"
  mark=""; [ "${got:-missing}" = "$want" ] || { mark="  ← differs"; MISMATCH=1; }
  printf '  %-32s %10s %10s%s\n' "$coll" "$want" "${got:-missing}" "$mark"
done < "$MANIFEST"

if [ "$MISMATCH" = 0 ]; then
  log "VERIFIED: every collection matches the backup manifest. Inspect it, then drop '$TARGET_DB' when done."
else
  die "counts differ from the manifest (see above)"
fi
