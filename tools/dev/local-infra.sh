#!/usr/bin/env bash
# Prepare local development infrastructure. MongoDB is provided by Atlas; this script starts
# only Redis, which BullMQ requires with maxmemory-policy=noeviction.
set -uo pipefail

REDIS_PORT="${REDIS_PORT:-6379}"

say() { printf '%s\n' "$*"; }
fail() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}
listening() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

if [ "${1:-}" = "--wait-api" ]; then
  API_PORT="${API_PORT:-4000}"
  for _ in $(seq 1 60); do
    listening "$API_PORT" && exit 0
    sleep 0.5
  done
  fail "api did not start on $API_PORT"
fi

[ "$(uname -s)" = "Darwin" ] || fail "macOS/Homebrew script. On other systems run: docker compose up -d --wait"

root="$(cd "$(dirname "$0")/../.." && pwd)"
if [ ! -f "$root/.env" ]; then
  cp "$root/.env.example" "$root/.env"
  say "created .env from .env.example; add your Atlas credentials before starting the API"
fi

mongo_uri="$(awk -F= '$1 == "MONGO_URI" { sub(/^[^=]*=/, ""); print; exit }' "$root/.env" | tr -d '\r')"
case "$mongo_uri" in
  *"<"* | *">"*) fail "replace the MONGO_URI username, password, and cluster placeholders in .env" ;;
  mongodb+srv://*) ;;
  *) fail "MONGO_URI in .env must be a MongoDB Atlas mongodb+srv:// connection string" ;;
esac

if listening "$REDIS_PORT"; then
  say "redis already listening on $REDIS_PORT"
else
  brew services start redis >/dev/null 2>&1 || fail "could not start Redis — install it with: brew install redis"
  for _ in $(seq 1 20); do
    listening "$REDIS_PORT" && break
    sleep 1
  done
  listening "$REDIS_PORT" || fail "Redis did not start"
  say "redis started on $REDIS_PORT"
fi

policy="$(redis-cli -p "$REDIS_PORT" config get maxmemory-policy 2>/dev/null | tail -1)"
[ "$policy" = "noeviction" ] || say "warning: Redis maxmemory-policy is '$policy'; BullMQ needs 'noeviction'"

say "Atlas and Redis configuration ready. Next: npm run seed  →  npm run dev"
