#!/usr/bin/env bash
# Validate local development configuration. MongoDB is provided by Atlas and no local runtime
# infrastructure is required for the API.
set -uo pipefail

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

say "Atlas configuration is ready. Next: npm run seed  →  npm run dev"
