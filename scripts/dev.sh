#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

# Postgres + Redis (no systemd in this environment)
if ! pg_isready -h 127.0.0.1 >/dev/null 2>&1; then
  sudo mkdir -p /var/run/postgresql
  sudo chown postgres:postgres /var/run/postgresql || true
  sudo -u postgres /usr/lib/postgresql/16/bin/pg_ctl -D /var/lib/postgresql/16/main \
    -o "-c config_file=/etc/postgresql/16/main/postgresql.conf" start || true
fi
if ! redis-cli ping >/dev/null 2>&1; then
  redis-server --daemonize yes --bind 127.0.0.1 --port 6379 --protected-mode no
fi

# Local dev only. Production must set real values; the API and scan service refuse to start otherwise.
export VULA_ENV="${VULA_ENV:-development}"
export VULA_DEMO="${VULA_DEMO:-true}"
export SPRING_PROFILES_ACTIVE="${SPRING_PROFILES_ACTIVE:-dev}"
export JWT_SECRET="${JWT_SECRET:-vula-dev-jwt-secret-change-me-32b-min!!}"
export QR_HMAC_SECRET="${QR_HMAC_SECRET:-vula-dev-qr-hmac-secret-change-me}"
export DB_URL="${DB_URL:-jdbc:postgresql://127.0.0.1:5432/vula}"
export SCAN_DB_URL="${SCAN_DB_URL:-postgres://vula:vula_dev@127.0.0.1:5432/vula?sslmode=disable}"

echo "Starting Azantix API on :18080"
cd "$ROOT/api"
./gradlew bootRun --no-daemon &
API_PID=$!

echo "Starting Azantix scan service on :18081"
cd "$ROOT/scan"
DB_URL="$SCAN_DB_URL" go run . &
SCAN_PID=$!

echo "Starting Azantix wallet signer on :18082"
cd "$ROOT/wallet"
npm start &
WALLET_PID=$!

echo "Starting Azantix live-gate on :18083"
cd "$ROOT/live"
npm start &
LIVE_PID=$!

echo "Starting Azantix web on :43123"
cd "$ROOT/web"
npm run dev &
WEB_PID=$!

trap 'kill $API_PID $SCAN_PID $WALLET_PID $LIVE_PID $WEB_PID 2>/dev/null || true' INT TERM
wait
