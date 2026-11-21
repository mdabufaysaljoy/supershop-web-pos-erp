#!/usr/bin/env bash
# Obtain the first Let's Encrypt certificate using an HTTP-only Nginx bootstrap.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env.production"
COMPOSE_FILE="${ROOT_DIR}/docker-compose.prod.yml"

if [ ! -f "${ENV_FILE}" ]; then
  echo "Error: ${ENV_FILE} not found. Copy .env.production.example and configure it first." >&2
  exit 1
fi

read_env() {
  awk -F= -v key="$1" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "${ENV_FILE}" | tr -d '\r'
}

DOMAINS="$(read_env DOMAINS)"
SSL_EMAIL="$(read_env SSL_EMAIL)"
CERT_NAME="$(read_env CERT_NAME)"
CERT_STAGING="$(read_env CERT_STAGING)"
CERT_NAME="${CERT_NAME:-sijdasupershop.com}"
CERT_STAGING="${CERT_STAGING:-0}"

if [ -z "${DOMAINS}" ] || [ -z "${SSL_EMAIL}" ]; then
  echo "Error: DOMAINS and SSL_EMAIL must be set in .env.production." >&2
  exit 1
fi

if [ "${CERT_NAME}" != "sijdasupershop.com" ]; then
  echo "Error: CERT_NAME must be sijdasupershop.com because Nginx uses that certificate path." >&2
  exit 1
fi

IFS=',' read -r -a DOMAIN_LIST <<< "${DOMAINS}"
CERTBOT_DOMAINS=()
for domain in "${DOMAIN_LIST[@]}"; do
  domain="${domain//[[:space:]]/}"
  if [ -n "${domain}" ]; then
    CERTBOT_DOMAINS+=("-d" "${domain}")
  fi
done

if [ "${#CERTBOT_DOMAINS[@]}" -eq 0 ]; then
  echo "Error: DOMAINS contains no valid hostnames." >&2
  exit 1
fi

COMPOSE=(docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}")
cd "${ROOT_DIR}"

echo "==> Validating production configuration"
"${COMPOSE[@]}" config --quiet

echo "==> Building application images"
"${COMPOSE[@]}" build api admin storefront

echo "==> Starting application services"
"${COMPOSE[@]}" up -d mongo redis api admin storefront

echo "==> Starting the HTTP certificate bootstrap"
NGINX_SITE_CONFIG=./tools/deploy/nginx/conf.d/bootstrap.conf \
  "${COMPOSE[@]}" up -d --force-recreate nginx

CERTBOT_ARGS=(
  certonly
  --webroot
  --webroot-path /var/www/certbot
  --cert-name "${CERT_NAME}"
  "${CERTBOT_DOMAINS[@]}"
  --email "${SSL_EMAIL}"
  --agree-tos
  --no-eff-email
  --non-interactive
)
if [ "${CERT_STAGING}" = "1" ]; then
  CERTBOT_ARGS+=(--staging)
fi

echo "==> Requesting the Let's Encrypt certificate for ${DOMAINS}"
"${COMPOSE[@]}" run --rm --entrypoint certbot certbot "${CERTBOT_ARGS[@]}"

echo "==> Enabling the production HTTPS virtual hosts"
"${COMPOSE[@]}" up -d --force-recreate nginx

echo "==> TLS is configured for ${DOMAINS}"
