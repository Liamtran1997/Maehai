#!/usr/bin/env bash
# Back up the database and uploaded files (product photos and payment slips).
# Usage (from the repo root):  deploy/backup.sh [keep_days]     Run daily from cron, e.g.:
#   15 3 * * *  cd /srv/maehai && deploy/backup.sh 14 >> deploy/backups/backup.log 2>&1
#
# With BACKUP_REMOTE in deploy/.env every file is also encrypted and copied off this server with rclone. The back office
# only counts a backup as done when everything here has worked, the copy included (see docs/specs/operations.md, part 2).
set -euo pipefail
cd "$(dirname "$0")/.."
KEEP_DAYS="${1:-14}"
[[ "$KEEP_DAYS" =~ ^[1-9][0-9]*$ ]] || { echo "keep_days must be a number from 1 up" >&2; exit 2; }
DIR="${BACKUP_DIR:-deploy/backups}"; STAMP="$(date +%Y%m%d-%H%M%S)"; ENV_FILE="${ENV_FILE:-deploy/.env}"
COMPOSE=(docker compose -f deploy/docker-compose.yml --env-file "$ENV_FILE")
mkdir -p "$DIR"; umask 077

# One value from deploy/.env, without running the file as a script. A comment after the value needs a space before its #.
setting() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -1 | sed -E 's/^#.*$//; s/[[:space:]]+#.*$//; s/[[:space:]]+$//; s/^"(.*)"$/\1/'; }
REMOTE="$(setting BACKUP_REMOTE)"; PASSPHRASE="$(setting BACKUP_PASSPHRASE)"
if [ -n "$REMOTE" ]; then            # find out now, not after an hour of copying
  [ "${#PASSPHRASE}" -ge 20 ] || { echo "BACKUP_REMOTE needs a BACKUP_PASSPHRASE of 20 characters or more" >&2; exit 2; }
  for tool in rclone gpg; do command -v "$tool" >/dev/null || { echo "BACKUP_REMOTE needs $tool on this server" >&2; exit 2; }; done
fi

DB="$DIR/db-$STAMP.dump"; MEDIA="$DIR/media-$STAMP.tar.gz"; PRIVATE="$DIR/private-$STAMP.tar.gz"
echo "[$STAMP] dumping database"
"${COMPOSE[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$DB"
echo "[$STAMP] archiving uploads"
"${COMPOSE[@]}" exec -T api tar -C /data/media -czf - . > "$MEDIA"
echo "[$STAMP] archiving payment slips"
"${COMPOSE[@]}" exec -T api tar -C /data/private -czf - . > "$PRIVATE"

echo "[$STAMP] reading them back"
# grep -c reads to the end. grep -q would stop at the first match, cut pg_restore off, and a good backup would count as broken.
"${COMPOSE[@]}" exec -T db pg_restore --list < "$DB" | grep -c "TABLE DATA" >/dev/null || { echo "the database backup cannot be read: $DB" >&2; exit 1; }
for f in "$MEDIA" "$PRIVATE"; do tar -tzf "$f" >/dev/null || { echo "the archive cannot be read: $f" >&2; exit 1; }; done

if [ -n "$REMOTE" ]; then
  echo "[$STAMP] copying off this server"
  # Its own gpg folder, so this works from cron and leaves nothing in anybody's keyring.
  OUT="$(mktemp -d)"; GNUPGHOME="$(mktemp -d)"; export GNUPGHOME
  trap 'gpgconf --kill gpg-agent 2>/dev/null || true; rm -rf "$OUT" "$GNUPGHOME"' EXIT
  for f in "$DB" "$MEDIA" "$PRIVATE"; do
    gpg --batch --quiet --yes --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 --output "$OUT/$(basename "$f").gpg" "$f" 3<<<"$PASSPHRASE"
  done
  rclone copy "$OUT" "$REMOTE"
  rclone check "$OUT" "$REMOTE" --one-way        # what arrived is what was sent
  rclone delete "$REMOTE" --min-age "${KEEP_DAYS}d" --include 'db-*.dump.gpg' --include 'media-*.tar.gz.gpg' --include 'private-*.tar.gz.gpg'
fi

find "$DIR" -type f \( -name 'db-*.dump' -o -name 'media-*.tar.gz' -o -name 'private-*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete
"${COMPOSE[@]}" exec -T api python manage.py beat backup
echo "[$STAMP] done: $(find "$DIR" -type f -name '*-*' | wc -l | tr -d ' ') files kept$([ -n "$REMOTE" ] && echo ', copied off this server' || echo '. NOT copied off this server: set BACKUP_REMOTE')"
