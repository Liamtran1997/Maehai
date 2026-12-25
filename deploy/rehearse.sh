#!/usr/bin/env bash
# A real installation and a real update, on a machine that is thrown away afterwards: CI runs it on every push.
# Installs the version before, puts an order in it, updates to this version with deploy.sh while visitors keep coming, then makes an
# update fail on purpose. Never run it on the server: it writes deploy/.env and moves the checkout.   deploy/rehearse.sh <commit before>
set -euo pipefail
# Read whole before it starts: checking out another version replaces this very file.
main() {
[ "${CI:-}" = true ] || { echo "Only for CI: this overwrites deploy/.env" >&2; exit 2; }
NOW="$(git rev-parse HEAD)"; BEFORE="$1"; SITE=http://localhost:8080
step() { printf '\n===== %s\n' "$*"; }
dc() { docker compose -f deploy/docker-compose.yml --env-file deploy/.env "$@"; }
order() { curl -fsS "$SITE/api/orders" -H 'Content-Type: application/json' -d "{\"items\":[{\"sku\":\"naem-pork-1\",\"quantity\":1}],\"customer_name\":\"Rehearsal\",\"phone\":\"0812345678\",\"shipping_method\":\"pickup-srinarong\",\"requested_date\":\"$(curl -fsS "$SITE/api/shipping/schedule" | jq -r .earliest_date)\",\"accepted_terms\":true}"; }

sed -e 's#^SITE_ADDRESS=.*#SITE_ADDRESS=http://localhost#' -e 's/^PUBLIC_HOST=.*/PUBLIC_HOST=localhost/' -e "s#^PUBLIC_ORIGIN=.*#PUBLIC_ORIGIN=$SITE#" \
  -e 's/^HTTP_PORT=.*/HTTP_PORT=8080/' -e 's/^HTTPS_PORT=.*/HTTPS_PORT=8443/' -e "s/^DJANGO_SECRET_KEY=.*/DJANGO_SECRET_KEY=$(openssl rand -hex 32)/" \
  -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/" -e 's/^PROMPTPAY_ID=.*/PROMPTPAY_ID=0812345678/' deploy/.env.example > deploy/.env

step "The version before: ${BEFORE:0:7}"
git checkout -q "$BEFORE"
if [ -x deploy/deploy.sh ]; then deploy/deploy.sh --no-pull --any-commit; else dc up -d --build --quiet-pull; fi
for seed in seed_shipping seed_inventory seed_catalog; do dc exec -T api python manage.py "$seed" >/dev/null; done
OLD="$(order | jq -r '"\(.number)?token=\(.token)"')"; echo "ordered ${OLD%%\?*}"

step "Update to ${NOW:0:7} while visitors keep coming"
git checkout -q "$NOW"
VISITS="$(mktemp)"
( while :; do for u in / /api/health /admin/; do echo "$(date +%s) $u $(curl -s -m 30 -o /dev/null -w '%{http_code}' "$SITE$u" || true)" >> "$VISITS"; done; sleep 0.3; done ) & VISITOR=$!
trap 'kill $VISITOR 2>/dev/null || true' EXIT
deploy/deploy.sh --no-pull --any-commit
sleep 2; kill $VISITOR

step "What visitors noticed"
awk '{ n++ } $3 != 200 { bad++; if (!($1 in at)) { at[$1]; away++ } seen[$2 " " $3]++ }
     END { printf "%d visits, %d without an answer, in %d different seconds\n", n, bad, away; for (k in seen) print "  " k ": " seen[k]; exit (away > 5) }' "$VISITS" \
  || { echo "The shop was away for more than 5 seconds"; exit 1; }

step "Orders from before are still there, and new ones come in"
curl -fsS "$SITE/api/orders/$OLD" | jq -e '.status == "waiting_payment"' >/dev/null
order | jq -r '"ordered \(.number)"'
ls -l deploy/backups | tail -3

step "An update that does not work: the shop has to come back by itself"
if SMOKE_EXTRA=/no-such-page SMOKE_TRIES=2 deploy/deploy.sh --no-pull --any-commit; then echo "It should have been refused"; exit 1; fi
curl -fsS -o /dev/null "$SITE/"; curl -fsS "$SITE/api/orders/$OLD" >/dev/null
tail -1 deploy/deployments.log | grep -q failed
step "All good"; cat deploy/deployments.log
}
cd "$(dirname "$0")/.."
main "$@"; exit
