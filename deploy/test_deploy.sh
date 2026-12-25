#!/usr/bin/env bash
# What deploy.sh does when things go wrong, with a pretend docker and curl. Takes seconds and touches nothing: CI runs it on
# every push, next to the job that really installs and updates the shop.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
export FAKE="$T/fake" MIN_FREE_GB=0 SMOKE_TRIES=1; mkdir -p "$T/bin" "$FAKE/tags"

cat > "$T/bin/docker" <<'D'
#!/usr/bin/env bash
# Images are files in $FAKE/tags holding the version they were built from; $FAKE/live is what runs.
echo "docker $*" >> "$FAKE/calls"
tag() { echo "$FAKE/tags/$1"; }
case "$1 ${2:-}" in
  "info "*|"image prune"|"builder prune") exit 0 ;;
  "volume inspect") [ -f "$FAKE/live" ] ;;
  "image inspect") for last; do :; done; cat "$(tag "$last")" 2>/dev/null ;;
  "image rm") rm -f "$(tag "$3")" ;;
  "tag "*) cp "$(tag "$2")" "$(tag "$3")" ;;
  "inspect "*) echo "running 0" ;;
  "compose "*)
    shift 5
    case "$1" in
      build) for last; do :; done; [ "${FAIL_BUILD:-}" != "$last" ] || exit 1; echo "$APP_VERSION" > "$(tag "maehai-$last:latest")" ;;
      up) case " $* " in *" db redis "*) exit ;; esac; cp "$(tag maehai-api:latest)" "$FAKE/live" ;;
      ps) [ -f "$FAKE/live" ] && echo container; exit 0 ;;
      run) case " $* " in *" migrate "*|*" migrate") exit "${FAIL_MIGRATE:-0}" ;; esac; for ((i = 0; i < ${PENDING:-0}; i++)); do echo "[ ]  orders.0001"; done; echo "[X]  old.0001" ;;
      exec) cat "$FAKE/live" ;;
    esac ;;
esac
D
cat > "$T/bin/curl" <<'D'
#!/usr/bin/env bash
for url; do :; done
live="$(cat "$FAKE/live" 2>/dev/null || true)"
case "$url" in
  https://api.github.com/*) echo "{ \"status\": \"${CI_STATUS:-completed}\", \"conclusion\": \"${CI_RESULT:-success}\" }"; exit ;;
  */media/private/*) code=404 ;;
  *) code=200; [ "${BROKEN:-}" != "$live" ] || code=502 ;;
esac
case " $* " in *http_code*) printf %s "$code" ;; *) echo "{\"status\": \"ok\", \"version\": \"$live\"}" ;; esac
D
chmod +x "$T/bin/"*; export PATH="$T/bin:$PATH"

# A server: a clone of a small "GitHub" with the real script and a backup that only leaves a note.
git init -q -b main "$T/hub"; cd "$T/hub"; git config user.email t@example.org; git config user.name t
mkdir deploy; cp "$HERE/deploy.sh" "$HERE/.env.example" deploy/
printf '#!/bin/sh\n[ -z "${FAIL_BACKUP:-}" ] || exit 1\necho backup >> "$FAKE/calls"\n' > deploy/backup.sh; chmod +x deploy/*.sh
printf 'deploy/.env\ndeploy/deployments.log\ndeploy/.deploying/\n' > .gitignore
git add -A; git commit -qm 1; git clone -q "$T/hub" "$T/server"; cd "$T/server"
sed -e 's/maehai\.example\.com/shop.test/' -e "s/^DJANGO_SECRET_KEY=.*/DJANGO_SECRET_KEY=$(printf 'k%.0s' {1..40})/" -e 's/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=abc123/' "$HERE/.env.example" > deploy/.env

release() { git -C "$T/hub" commit -q --allow-empty -m next; git -C "$T/hub" rev-parse --short=12 HEAD; }
live() { cat "$FAKE/live"; }
run() { : > "$FAKE/calls"; OUT="$("$@" 2>&1)" && CODE=0 || CODE=$?; }
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: expected '$3', got '$2'"; echo "$OUT"; exit 1; }; echo "ok  $1"; }
says() { grep -qF -- "$2" <<<"$OUT" || { echo "FAILED: $1: does not say '$2'"; echo "$OUT"; exit 1; }; echo "ok  $1"; }
called() { grep -cF -- "$1" "$FAKE/calls" || true; }

one="$(git rev-parse --short=12 HEAD)"
run deploy/deploy.sh;                                     is "first install" "$CODE $(live)" "0 $one"; is "nothing to back up yet" "$(called backup)" 0
two="$(release)"
CI_RESULT=failure run deploy/deploy.sh;                   is "red tests: refused, nothing touched" "$CODE $(live) $(called ' build ')" "1 $one 0"; says "and why" "did not pass"
is "red tests: not even checked out" "$(git rev-parse --short=12 HEAD)" "$one"
CI_STATUS=in_progress CI_RESULT=null run deploy/deploy.sh; says "tests still running: wait" "still running"
FAIL_BACKUP=1 run deploy/deploy.sh;                       is "no backup, no update" "$CODE $(live)" "1 $one"
FAIL_BUILD=shop run deploy/deploy.sh --no-pull;           is "a build that fails leaves the shop alone" "$CODE $(live) $(cat "$FAKE/tags/maehai-api:latest")" "1 $one $one"
BROKEN="$two" run deploy/deploy.sh;                       is "a version that does not answer: the old one is back" "$CODE $(live)" "1 $one"
BROKEN="$two" run deploy/deploy.sh;                       is "and again, the same good one" "$CODE $(live)" "1 $one"
PENDING=1 FAIL_MIGRATE=1 run deploy/deploy.sh;            is "a database change that fails: the old one keeps running" "$CODE $(live) $(cat "$FAKE/tags/maehai-api:latest")" "1 $one $one"
PENDING=1 BROKEN="$two" run deploy/deploy.sh;             is "not by itself once the database changed" "$CODE $(live)" "1 $two"; says "but it says what to do" "restore the backup"
run deploy/deploy.sh;                                     is "the repaired version goes in" "$CODE $(live) $(called backup)" "0 $two 1"
is "and a failed one is never what to go back to" "$(cat "$FAKE/tags/maehai-api:previous")" "$one"
run deploy/deploy.sh --rollback;                          is "going back by hand" "$CODE $(live)" "0 $one"
run deploy/deploy.sh --rollback;                          is "only one step" "$CODE $(live)" "1 $one"
PENDING=2 run deploy/deploy.sh;                           is "an update that changes the database" "$CODE $(live)" "0 $two"
run deploy/deploy.sh --rollback;                          is "cannot be undone by going back" "$CODE $(live)" "1 $two"
echo x >> .gitignore; run deploy/deploy.sh; says "files changed on the server" "were changed on this server"; git checkout -q .gitignore
mkdir deploy/.deploying; run deploy/deploy.sh; says "one at a time" "Another deployment"; rmdir deploy/.deploying
is "the lock is always given back" "$([ -d deploy/.deploying ] && echo left || echo gone)" gone
for wrong in 's/^DJANGO_SECRET_KEY=.*/DJANGO_SECRET_KEY=short/' 's/^SITE_ADDRESS=.*/SITE_ADDRESS=/' 's#^PUBLIC_ORIGIN=.*#PUBLIC_ORIGIN=https://shop.test/#' 's/^PAYMENTS_MODE=.*/PAYMENTS_MODE=sandbox/' 's/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=a@b/'; do
  sed "$wrong" deploy/.env > "$T/bad.env"; ENV_FILE="$T/bad.env" run deploy/deploy.sh; says "settings: ${wrong:3:18}" "Correct $T/bad.env first"
done
sed '/^EXPIRY_WARNING_DAYS=/d' deploy/.env > "$T/old.env"; ENV_FILE="$T/old.env" run deploy/deploy.sh; is "an older .env still works" "$CODE" 0; says "and hears about new settings" "EXPIRY_WARNING_DAYS is new"
echo "all good"
