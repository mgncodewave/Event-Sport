#!/usr/bin/env bash
# SEC-06 / T08: real parallel seat reservation. TOTAL accounts ask for a seat in a category that has QUOTA seats, at the
# same instant, each on its own database connection. Exactly QUOTA must win; nobody may get an error.
#
# How "at the same instant": every worker connects first and waits on a shared advisory lock held by one session;
# when all of them are waiting, that session ends, the lock is released and every worker runs reserve_place together.
#
# Usage (standard libpq variables select the database; the role must be able to `set role authenticated`):
#   PGHOST=127.0.0.1 PGPORT=54322 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=postgres bash scripts/db/concurrency-test.sh
# Variables: TOTAL (default 200), QUOTA (default 20), PARALLEL (default: as many as the server accepts, at most TOTAL).
# The data it creates is removed at the end (and at the start, if a previous run was cut short).
set -euo pipefail

TOTAL="${TOTAL:-200}"
QUOTA="${QUOTA:-20}"
LOCK_KEY=777
EVENT_ID='eeeeeeee-0000-0000-0000-00000000c0c0'
ORG_ID='aaaaaaaa-0000-0000-0000-00000000c0c0'
CATEGORY_ID='cccccccc-0000-0000-0000-00000000c0c0'
RULES_ID='bbbbbbbb-0000-0000-0000-00000000c0c0'
PSQL=(psql -X -q -t -A -v ON_ERROR_STOP=1)

WORK="$(mktemp -d)"
cleanup_files() { rm -rf "$WORK"; }

user_id() { printf 'b0000000-0000-0000-0000-%012d' "$1"; }

cleanup_data() {
  "${PSQL[@]}" >/dev/null 2>&1 <<SQL || true
delete from public.registrations where event_id = '$EVENT_ID';
delete from public.events where id = '$EVENT_ID';
delete from public.participants where account_id::text like 'b0000000-0000-0000-0000-%';
delete from public.organizations where id = '$ORG_ID';
delete from auth.users where id::text like 'b0000000-0000-0000-0000-%';
SQL
}
cleanup() { cleanup_data; cleanup_files; }
trap cleanup EXIT

# How many connections can we really open at once?
FREE="$("${PSQL[@]}" -c "select current_setting('max_connections')::int - current_setting('superuser_reserved_connections')::int - (select count(*) from pg_stat_activity)::int")"
PARALLEL="${PARALLEL:-$TOTAL}"
LIMIT=$((FREE - 15))
if [ "$PARALLEL" -gt "$LIMIT" ]; then
  echo "note: the server has room for $LIMIT more connections: running $LIMIT at the same time ($TOTAL requests in all)."
  PARALLEL="$LIMIT"
fi

cleanup_data
echo "Setup: $TOTAL accounts, one category with $QUOTA seats."
"${PSQL[@]}" >/dev/null <<SQL
insert into auth.users (id, phone)
select ('b0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, '2416399' || lpad(n::text, 4, '0')
from generate_series(1, $TOTAL) n;
update public.profiles set first_name = 'Concurrence', last_name = 'Test ' || right(id::text, 4),
  birth_date = current_date - interval '30 years 3 months', sex = 'male'
where id::text like 'b0000000-0000-0000-0000-%';
insert into public.participants (id, account_id, profile_id, first_name, last_name, birth_date, sex)
select ('f' || right(id::text, 35))::uuid, id, id, first_name, last_name, birth_date, sex
from public.profiles where id::text like 'b0000000-0000-0000-0000-%';
insert into public.organizations (id, name, slug) values ('$ORG_ID', 'Concurrence Org', 'concurrence-org');
insert into public.events (id, organization_id, name, slug, sport, registration_opens_at, registration_closes_at)
values ('$EVENT_ID', '$ORG_ID', 'Concurrence', 'concurrence', 'Football', now() - interval '1 day', now() + interval '5 days');
insert into public.event_sessions (event_id, name, starts_at, ends_at)
values ('$EVENT_ID', 'Concurrence', now() + interval '8 days', now() + interval '8 days 6 hours');
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa)
values ('$CATEGORY_ID', '$EVENT_ID', 'Adultes', 18, 40, $QUOTA, 2000);
insert into public.event_rules (id, event_id, version, body, is_active) values ('$RULES_ID', '$EVENT_ID', 1, 'Règlement', true);
update public.events set status = 'public' where id = '$EVENT_ID';
-- One draft per account, rules already accepted (what the form does before the button).
insert into public.registrations (id, event_id, participant_id, category_id, created_by, amount_fcfa, age_at_reference,
                                  rules_id, rules_accepted_at)
select ('d' || right(p.id::text, 35))::uuid, '$EVENT_ID', p.id, '$CATEGORY_ID', p.account_id, 2000, 30, '$RULES_ID', now()
from public.participants p where p.account_id::text like 'b0000000-0000-0000-0000-%';
SQL

# The starting gun: one session holds the lock, then waits until PARALLEL workers are queued behind it.
"${PSQL[@]}" >"$WORK/holder.out" 2>&1 <<SQL &
select pg_advisory_lock($LOCK_KEY);
do \$\$
declare
  v_deadline timestamptz := clock_timestamp() + interval '120 seconds';
begin
  loop
    exit when (select count(*) from pg_locks where locktype = 'advisory' and objid = $LOCK_KEY and not granted) >= $PARALLEL;
    if clock_timestamp() > v_deadline then
      raise exception 'workers did not all arrive';
    end if;
    perform pg_sleep(0.05);
  end loop;
end \$\$;
SQL
HOLDER=$!
# Wait until the lock is really held before any worker starts.
for _ in $(seq 1 100); do
  if [ "$("${PSQL[@]}" -c "select count(*) from pg_locks where locktype = 'advisory' and objid = $LOCK_KEY and granted")" -ge 1 ]; then break; fi
  sleep 0.1
done

worker() {
  local n="$1" uid rid
  uid="$(user_id "$n")"
  # Same layout as the registration ids built in the setup: 'd' + the last 35 characters of the account id.
  rid="d$(printf '%s' "$uid" | tail -c 35)"
  psql -X -q -t -A -v ON_ERROR_STOP=1 >"$WORK/out.$n" 2>"$WORK/err.$n" <<SQL || echo "FAILED" >>"$WORK/out.$n"
select pg_advisory_lock_shared($LOCK_KEY);
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"$uid","role":"authenticated","aal":"aal1"}', false);
select ok::text || ',' || code from public.reserve_place('$rid');
SQL
}
export -f worker user_id
export WORK LOCK_KEY

echo "Go: $PARALLEL requests at the same instant."
START=$(date +%s.%N)
seq 1 "$TOTAL" | xargs -P "$PARALLEL" -I{} bash -c 'worker {}' &
WORKERS=$!
wait "$HOLDER" || { echo "FAIL: the starting gun did not fire:"; cat "$WORK/holder.out"; kill "$WORKERS" 2>/dev/null || true; exit 1; }
wait "$WORKERS" || true
END=$(date +%s.%N)

GRANTED="$(cat "$WORK"/out.* | grep -c '^true,OK$' || true)"
FULL="$(cat "$WORK"/out.* | grep -c '^false,PLACE_INDISPONIBLE$' || true)"
OTHER=$((TOTAL - GRANTED - FULL))
awk -v s="$START" -v e="$END" -v g="$GRANTED" -v f="$FULL" -v o="$OTHER" 'BEGIN { printf "Done in %.1f s: %s granted, %s told \"full\", %s other.\n", e - s, g, f, o }'

FAIL=0
if [ "$GRANTED" -ne "$QUOTA" ]; then echo "FAIL: $GRANTED seats granted, expected exactly $QUOTA (over-booking or lost seats)."; FAIL=1; fi
if [ "$OTHER" -ne 0 ]; then
  echo "FAIL: $OTHER answers that are neither OK nor PLACE_INDISPONIBLE:"
  cat "$WORK"/out.* | grep -v '^true,OK$' | grep -v '^false,PLACE_INDISPONIBLE$' | sort | uniq -c | head
  cat "$WORK"/err.* | sort | uniq -c | head
  FAIL=1
fi

# What the database itself says, with no reference to what the workers reported.
STORED="$("${PSQL[@]}" -c "select count(*) from public.registrations where category_id = '$CATEGORY_ID' and status = 'pending_payment' and reserved_until > now()")"
DRAFTS="$("${PSQL[@]}" -c "select count(*) from public.registrations where category_id = '$CATEGORY_ID' and status = 'draft'")"
TAKEN="$("${PSQL[@]}" -c "select private.category_taken('$CATEGORY_ID')")"
HISTORY="$("${PSQL[@]}" -c "select count(*) from public.registration_status_history h join public.registrations r on r.id = h.registration_id where r.event_id = '$EVENT_ID' and h.to_status = 'pending_payment'")"
echo "Database: $STORED live holds, $TAKEN seats counted, $DRAFTS drafts left, $HISTORY moves in the history."
[ "$STORED" -eq "$QUOTA" ] || { echo "FAIL: $STORED holds stored, expected $QUOTA."; FAIL=1; }
[ "$TAKEN" -eq "$QUOTA" ] || { echo "FAIL: $TAKEN seats counted, expected $QUOTA."; FAIL=1; }
[ "$DRAFTS" -eq $((TOTAL - QUOTA)) ] || { echo "FAIL: $DRAFTS drafts left, expected $((TOTAL - QUOTA))."; FAIL=1; }
[ "$HISTORY" -eq "$QUOTA" ] || { echo "FAIL: $HISTORY history rows, expected $QUOTA."; FAIL=1; }

if [ "$FAIL" -ne 0 ]; then exit 1; fi
echo "OK: exactly $QUOTA seats for $TOTAL simultaneous requests."
