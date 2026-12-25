#!/usr/bin/env bash
# Install or update the shop on this server. Usage, from anywhere:
#   deploy/deploy.sh                 take the newest version from GitHub and switch to it
#   deploy/deploy.sh --rollback      go back to the version before, if the database allows it
# Options: --no-pull (deploy what is checked out), --any-commit (do not ask GitHub whether the tests passed),
#          --skip-backup (only when the backup itself cannot run, e.g. the API is down)
#
# What can go wrong is found before the running shop is touched: settings, disk space, tests, backup, build. When the new
# version does not answer, the old one comes back by itself unless the database has already changed (docs/specs/operations.md, part 6).
set -euo pipefail

say() { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
warn() { printf '  ! %s\n' "$*" >&2; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }

IMAGES="api shop web"
ENV_FILE="${ENV_FILE:-deploy/.env}"
MIN_FREE_GB="${MIN_FREE_GB:-5}"
dc() { docker compose -f deploy/docker-compose.yml --env-file "$ENV_FILE" "$@"; }

# One value from deploy/.env, without running the file as a script (as in backup.sh).
setting() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -1 | sed -E 's/^#.*$//; s/[[:space:]]+#.*$//; s/[[:space:]]+$//; s/^"(.*)"$/\1/'; }

check_settings() {
  [ -f "$ENV_FILE" ] || die "$ENV_FILE is missing. Copy deploy/.env.example and fill it in."
  local bad=0 name value
  for name in SITE_ADDRESS PUBLIC_HOST PUBLIC_ORIGIN DJANGO_SECRET_KEY POSTGRES_PASSWORD; do
    value="$(setting "$name")"
    [ -n "$value" ] || { warn "$name is empty"; bad=1; }
    case "$value" in *example.com*) warn "$name still has the example address"; bad=1 ;; esac
  done
  value="$(setting DJANGO_SECRET_KEY)"; [ "${#value}" -ge 32 ] || { warn "DJANGO_SECRET_KEY needs 32 characters or more"; bad=1; }
  value="$(setting POSTGRES_PASSWORD)"; [[ "$value" =~ ^[A-Za-z0-9]*$ ]] || { warn "POSTGRES_PASSWORD may only have letters and digits"; bad=1; }
  value="$(setting PUBLIC_ORIGIN)"; [[ "$value" =~ ^https?://[^/]+$ ]] || { warn "PUBLIC_ORIGIN must look like https://shop.example.com, without a / at the end"; bad=1; }
  if [ "$(setting PAYMENTS_MODE)" = sandbox ] && [[ "$value" == https://* ]]; then warn "PAYMENTS_MODE=sandbox on a public address: customers could believe they had paid"; bad=1; fi
  [ "$bad" = 0 ] || die "Correct $ENV_FILE first."
  # New settings all have a default, so this is worth knowing but never a reason to stop.
  for name in $(sed -n 's/^\([A-Z][A-Z0-9_]*\)=.*/\1/p' deploy/.env.example); do
    grep -q "^$name=" "$ENV_FILE" || warn "$name is new, see deploy/.env.example. Its default is used until you set it."
  done
}

check_machine() {
  docker info >/dev/null 2>&1 || die "Docker is not running, or this user may not use it."
  local free; free=$(( $(df -Pk . | awk 'NR==2 {print $4}') / 1024 / 1024 ))
  [ "$free" -ge "$MIN_FREE_GB" ] || die "Only $free GB free on this disk, $MIN_FREE_GB needed to build. Remove old backups or run: docker builder prune"
}

# The tests of exactly this commit must have passed. The newest commit on main may still be running, or be broken.
check_tests() {
  local commit="$1" repo answer
  repo="$(git remote get-url origin | sed -E 's#^(git@github\.com:|https://([^@/]*@)?github\.com/)##; s#\.git$##')"
  answer="$(curl -fsS -m 20 ${GITHUB_TOKEN:+-H "Authorization: Bearer $GITHUB_TOKEN"} "https://api.github.com/repos/$repo/actions/workflows/ci.yml/runs?head_sha=$commit&per_page=1")" \
    || die "Could not ask GitHub whether the tests of ${commit:0:7} passed (a private repository needs GITHUB_TOKEN). To go on without knowing: --any-commit"
  if grep -Eq '"conclusion": *"success"' <<<"$answer"; then return; fi
  if grep -Eq '"status": *"(queued|in_progress|waiting|pending|requested)"' <<<"$answer"; then die "The tests of ${commit:0:7} are still running. Try again in a few minutes."; fi
  die "The tests of ${commit:0:7} did not pass: https://github.com/$repo/actions. Nothing was changed."
}

running() { [ -n "$(dc ps -q --status running "$1" 2>/dev/null)" ]; }
image_id() { docker image inspect --format '{{.Id}}' "$1" 2>/dev/null || true; }

# One request the way a visitor makes it, through Caddy on this machine, whatever the DNS says.
visit() {
  local origin host port; origin="$(setting PUBLIC_ORIGIN)"; host="${origin#*://}"; port="${host##*:}"; host="${host%%:*}"
  [ "$port" != "$host" ] || { [[ "$origin" == https://* ]] && port=443 || port=80; }
  curl -sS -m 15 --resolve "$host:$port:127.0.0.1" "$@" "$origin$path"
}

# Everything a visitor and the staff need answers, with the version that was just built.
works() {
  local path code tries service container
  for path in /api/health / /products /admin/ /api/shipping/methods ${SMOKE_EXTRA:-}; do
    code=000
    for tries in $(seq 1 "${SMOKE_TRIES:-30}"); do            # the first time, Caddy still has to get its certificate
      code="$(visit -o /dev/null -w '%{http_code}' 2>/dev/null || true)"
      [ "$code" = 200 ] && break
      sleep 3
    done
    [ "$code" = 200 ] || { warn "$path answers $code"; return 1; }
  done
  path=/api/health; code="$(visit 2>/dev/null || true)"
  grep -q "\"version\": *\"$1\"" <<<"$code" || { warn "the API that answers is not version $1"; return 1; }
  path=/media/private/x; code="$(visit -o /dev/null -w '%{http_code}' 2>/dev/null || true)"
  [ "$code" = 404 ] || { warn "private files must not be reachable, but $path answers $code"; return 1; }
  for service in worker scheduler; do                          # no address to ask: they must be up and not restarting
    container="$(dc ps -q "$service")"
    [ -n "$container" ] && [ "$(docker inspect --format '{{.State.Status}} {{.RestartCount}}' "$container")" = "running 0" ] || { warn "$service does not keep running"; return 1; }
  done
}

# One after the other, and never `up` for everything at once: Compose then takes the front door (web) away first and keeps visitors
# out until all the rest is healthy, about half a minute. A service whose image and settings are the same is left alone.
start() {
  local service
  for service in api shop "worker scheduler" web; do dc up -d --no-build --no-deps --wait --wait-timeout 180 $service || return 1; done
}
record() { printf '%s\t%s\t%s\tmigrations=%s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" "$2" "$3" >> deploy/deployments.log; }

back_to_previous() {
  local name
  for name in $IMAGES; do [ -n "$(image_id "maehai-$name:previous")" ] || die "There is no earlier version of $name on this server."; done
  for name in $IMAGES; do
    docker tag "maehai-$name:latest" "maehai-$name:failed"
    docker tag "maehai-$name:previous" "maehai-$name:latest"
  done
  start
}

rollback() {
  local last; last="$(tail -1 deploy/deployments.log 2>/dev/null || true)"
  [[ "$last" == *$'\tok\t'* ]] || die "The last deployment in deploy/deployments.log is not one to go back from."
  [[ "$last" == *"migrations=0" ]] || die "The last version changed the database, and the earlier one may not work with it. Correct the problem and deploy again, or restore the backup made before it (deploy/README.md)."
  say "Going back to the version before"
  back_to_previous
  record "$(version_running)" rolled-back 0
  say "Back on $(version_running)"
}
keep_running_version() {
  local name
  for name in $IMAGES; do [ -z "$(image_id "maehai-$name:candidate-old")" ] || docker tag "maehai-$name:candidate-old" "maehai-$name:latest"; done
}
# Nothing was started yet, so only the names go back: a later start by hand must not pick up the version that failed.
old_images_back() { local name; for name in $IMAGES; do docker tag "maehai-$name:previous" "maehai-$name:latest"; done; }
version_running() { dc exec -T api printenv APP_VERSION 2>/dev/null || echo unknown; }

main() {
  local pull=1 tests=1 backup=1 back=0 arg
  for arg in "$@"; do
    case "$arg" in
      --no-pull) pull=0 ;; --any-commit) tests=0 ;; --skip-backup) backup=0 ;; --rollback) back=1 ;;
      *) die "Unknown option $arg. See the top of deploy/deploy.sh." ;;
    esac
  done
  mkdir deploy/.deploying 2>/dev/null || die "Another deployment is running. If it was cut off, remove the folder deploy/.deploying."
  trap 'rmdir deploy/.deploying 2>/dev/null || true' EXIT

  check_machine; check_settings
  if [ "$back" = 1 ]; then rollback; return; fi

  [ -z "$(git status --porcelain --untracked-files=no)" ] || die "Files of the project were changed on this server: git status. The version would not be the one that was tested."
  if [ "$pull" = 1 ]; then
    say "Looking for a newer version"
    git fetch --quiet origin main
    [ "$tests" = 0 ] || check_tests "$(git rev-parse origin/main)"
    git merge --ff-only --quiet origin/main
    # This file may be a newer one now: start it again rather than go on half old, half new.
    rmdir deploy/.deploying; trap - EXIT
    local again=(--no-pull --any-commit); [ "$backup" = 1 ] || again+=(--skip-backup)
    exec deploy/deploy.sh "${again[@]}"
  fi
  [ "$tests" = 0 ] || check_tests "$(git rev-parse HEAD)"

  local version first=0 name; version="$(git rev-parse --short=12 HEAD)"
  docker volume inspect maehai_pgdata >/dev/null 2>&1 || first=1
  dc up -d --wait db redis

  if [ "$first" = 0 ] && [ "$backup" = 1 ]; then
    say "Backing up"
    ENV_FILE="$ENV_FILE" deploy/backup.sh || die "The backup failed, so nothing was changed. If the API is down and this version repairs it: --skip-backup"
  fi

  say "Building $version (the shop keeps running)"
  for name in $IMAGES; do [ -z "$(image_id "maehai-$name:latest")" ] || docker tag "maehai-$name:latest" "maehai-$name:candidate-old"; done
  # One at a time: three builds together do not fit in the memory of a small server. Without attestations, which hold the time of
  # the build, an image with nothing new in it stays the same image and its container is not replaced.
  for name in $IMAGES; do
    if ! APP_VERSION="$version" BUILDX_NO_DEFAULT_ATTESTATIONS=1 dc build --quiet "$name"; then
      keep_running_version
      die "The build failed. The shop still runs the version before."
    fi
  done
  # What ran until now is what to go back to, unless it was a version that failed.
  for name in $IMAGES; do
    [ -n "$(image_id "maehai-$name:candidate-old")" ] || continue
    [[ "$(tail -1 deploy/deployments.log 2>/dev/null || true)" == *$'\tfailed\t'* ]] && [ -n "$(image_id "maehai-$name:previous")" ] || docker tag "maehai-$name:candidate-old" "maehai-$name:previous"
    docker image rm "maehai-$name:candidate-old" >/dev/null
  done

  local pending=new plan
  if [ "$first" = 0 ]; then
    plan="$(dc run --rm --no-deps -T api python manage.py showmigrations --plan)" || { old_images_back; die "The new version cannot read the database. The shop still runs the version before."; }
    pending="$(grep -c '^\[ \]' <<<"$plan" || true)"
    say "Changes to the database: $pending"
  fi

  if ! dc run --rm --no-deps -T migrate; then
    record "$version" failed "$pending"
    [ "$first" = 1 ] || old_images_back
    die "The change to the database failed. $([ "$first" = 1 ] || echo 'The shop still runs the version before. ')See the log above."
  fi

  say "Switching to $version"
  if start && works "$version"; then
    record "$version" ok "$pending"
    docker image prune --force --filter label=project=maehai >/dev/null || true       # only images of the shop that nothing uses
    docker builder prune --force --filter until=336h >/dev/null || true
    say "Done: $version is live"
    return
  fi

  record "$version" failed "$pending"
  dc ps -a >&2 || true
  dc logs --tail 40 api shop web worker scheduler >&2 || true
  [ "$first" = 0 ] || die "The first start failed. See the log above."
  [ "$pending" = 0 ] || die "$version does not work, and it came with changes to the database, so the version before is not put back by itself. Correct the problem and deploy again, or restore the backup made a moment ago (deploy/README.md)."
  say "$version does not work: going back"
  back_to_previous
  die "The shop is back on $(version_running). Send the log above to whoever looks after the code."
}

cd "$(dirname "$0")/.."
main "$@"; exit
