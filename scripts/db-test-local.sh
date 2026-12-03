#!/usr/bin/env bash
# Runs migrations + pgTAP tests on a throwaway local PostgreSQL cluster, without Docker.
# Usage: pnpm db:test:local   (requires PostgreSQL 15+ binaries, pgTAP and pg_prove)
# With Docker available, prefer the real thing: pnpm db:start && pnpm db:test
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v pg_ctl 2>/dev/null || ls /usr/lib/postgresql/*/bin/pg_ctl | tail -1)")}"
DATA="$ROOT/.pg/data"
PORT="${PGPORT_TEST:-54329}"
SOCK="$ROOT/.pg"

cleanup() { "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; }
trap cleanup EXIT

rm -rf "$ROOT/.pg" && mkdir -p "$DATA"
"$PGBIN/initdb" -D "$DATA" -U postgres --auth=trust >/dev/null
"$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k $SOCK -c listen_addresses='' -c max_connections=400" -l "$ROOT/.pg/log" start >/dev/null

PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h "$SOCK" -p "$PORT" -U postgres)
"${PSQL[@]}" -d postgres -c "create database event_sport_test" >/dev/null
"${PSQL[@]}" -d event_sport_test -f "$ROOT/scripts/db/supabase-shim.sql" >/dev/null

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migrate  $(basename "$f")"
  "${PSQL[@]}" -d event_sport_test -f "$f" >/dev/null
done
if [ -f "$ROOT/supabase/seed.sql" ]; then
  echo "seed     seed.sql"
  "${PSQL[@]}" -d event_sport_test -f "$ROOT/supabase/seed.sql" >/dev/null
fi

pg_prove -h "$SOCK" -p "$PORT" -U postgres -d event_sport_test "$ROOT"/supabase/tests/*.test.sql

# SEC-06: the real parallel test (200 requests for 20 seats, one connection each).
PGHOST="$SOCK" PGPORT="$PORT" PGUSER=postgres PGDATABASE=event_sport_test bash "$ROOT/scripts/db/concurrency-test.sh"
