#!/usr/bin/env bash
# Deploy gate: run before starting the Azantix API or scan service in production.
# Exits non-zero (and the deploy must stop) if a secret is missing, weak, a dev default, or demo mode is on.
set -euo pipefail
fail=0
env_name="${VULA_ENV:-production}"
case "${env_name,,}" in
  development|dev|local|test) echo "preflight: VULA_ENV=$env_name is a dev environment; skipping production checks"; exit 0 ;;
esac
check_secret() {
  local name="$1" value="${!1:-}"
  if [[ -z "$value" ]]; then echo "preflight: $name is missing"; fail=1
  elif [[ "$value" == *change-me* ]]; then echo "preflight: $name is still the public dev default"; fail=1
  elif (( ${#value} < 32 )); then echo "preflight: $name must be at least 32 bytes"; fail=1
  fi
}
check_secret JWT_SECRET
check_secret QR_HMAC_SECRET
if [[ -n "${JWT_SECRET:-}" && "${JWT_SECRET:-}" == "${QR_HMAC_SECRET:-}" ]]; then
  echo "preflight: JWT_SECRET and QR_HMAC_SECRET must be different"; fail=1
fi
if [[ "${VULA_DEMO:-false}" == "true" ]]; then echo "preflight: VULA_DEMO must be off in production"; fail=1; fi
if [[ -z "${CORS_ALLOWED_ORIGINS:-}" || "${CORS_ALLOWED_ORIGINS}" == "*" ]]; then
  echo "preflight: CORS_ALLOWED_ORIGINS must list the real web origins (e.g. https://azantix.co.za)"; fail=1
fi
if (( fail )); then echo "preflight: refusing to deploy"; exit 1; fi
echo "preflight: production secrets OK"
