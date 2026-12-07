#!/usr/bin/env bash
# Fails when the production build ships a server secret to the browser (P08: the ticket private key; same for the others).
# Run after `next build`, with the same environment as the build. Only public files are searched: `.next/static` and `public`.
# Names of variables may appear (the shared env schema is bundled); VALUES and server-only code must not.
set -euo pipefail
cd "$(dirname "$0")/.."
dirs=(.next/static public)
status=0
# 1. Strings that exist only in server-only code.
for needle in "ticket-dev-key:" "TICKET_SIGNING_KEY must be 32 bytes"; do
  if grep -rIlF -- "$needle" "${dirs[@]}" 2>/dev/null | grep -q .; then
    echo "Server-only code found in a public file: $needle" >&2
    status=1
  fi
done
# 2. The values of the secrets, when they are set in this environment.
for name in TICKET_SIGNING_KEY SUPABASE_SERVICE_ROLE_KEY SESSION_ACTIVITY_SECRET PAYMENT_WEBHOOK_SECRET DOCUMENT_LINK_SECRET CRON_SECRET RATE_LIMIT_PEPPER; do
  value="${!name:-}"
  if [ "${#value}" -ge 20 ] && grep -rIlF -- "$value" "${dirs[@]}" 2>/dev/null | grep -q .; then
    echo "The value of $name is in a public file." >&2
    status=1
  fi
done
[ "$status" -eq 0 ] && echo "No server secret in the browser bundle."
exit "$status"
