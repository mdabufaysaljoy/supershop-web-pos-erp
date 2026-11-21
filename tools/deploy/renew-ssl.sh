#!/usr/bin/env bash
# Renew eligible Let's Encrypt certificates and make Nginx load the result.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env.production"
COMPOSE_FILE="${ROOT_DIR}/docker-compose.prod.yml"

if [ ! -f "${ENV_FILE}" ]; then
  echo "Error: ${ENV_FILE} not found." >&2
  exit 1
fi

COMPOSE=(docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}")
cd "${ROOT_DIR}"

"${COMPOSE[@]}" run --rm --entrypoint certbot certbot renew \
  --webroot --webroot-path /var/www/certbot --quiet
"${COMPOSE[@]}" exec -T nginx nginx -s reload
