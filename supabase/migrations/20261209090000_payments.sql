-- P07 (1/2): payments, webhook idempotence, numbered receipts, cash sessions, refund requests (doc 02 §7, doc 09 §8).
--
-- Rules carried by this file (and tested in supabase/tests/0016_payments.test.sql):
--   RG-04  a seat is counted from the hold, then for good after payment; the end of the hold frees it.
--   RG-07  amounts are integers in FCFA.
--   RG-08  one unique reference per transaction; a notification received again has no further effect; an amount that
--          differs puts the payment in `mismatch` and the file stays unpaid until Finance decides.
--   RG-09  a payment not confirmed after 15 minutes is `expired`; one confirmed after that is credited when the seat is
--          still free, otherwise a priority refund request is opened.
--   SEC-14..17  amounts and status come from the database only; a page or a screenshot is no proof; a state machine
--          orders every move; raw answers are kept; nothing here stores a card number or a secret code.
-- The aggregator is not chosen (D-002): the application talks to a `PaymentProvider` interface and only `mock` exists.

create type public.refund_status as enum ('requested', 'awaiting_second', 'approved', 'rejected', 'refunded');
create type public.refund_reason as enum (
  'late_no_seat', 'double_payment', 'registration_closed', 'amount_mismatch', 'event_cancelled', 'medical', 'error', 'other'
);

-- ---------------------------------------------------------------------
-- Finance parameters of an organization. Defaults are placeholders to be fixed by the financial direction (D-084).
-- ---------------------------------------------------------------------
create table public.payment_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  -- Above this amount a refund needs two different Finance accounts (doc 09 §8.3, T20).
  refund_double_validation_fcfa integer not null default 25000 check (refund_double_validation_fcfa between 0 and 10000000),
  -- Total of the refunds approved in one day (Libreville) that no approval can go over.
  refund_daily_cap_fcfa integer not null default 200000 check (refund_daily_cap_fcfa between 0 and 100000000),
  -- A cash count that differs from the book by this much or more is reported to the manager and Finance.
  cash_gap_alert_fcfa integer not null default 1000 check (cash_gap_alert_fcfa between 0 and 10000000),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

create function private.payment_limits(p_event_id uuid)
returns table (double_validation_fcfa integer, daily_cap_fcfa integer, cash_gap_alert_fcfa integer)
language sql stable security definer set search_path = '' as $$
  select coalesce(s.refund_double_validation_fcfa, 25000), coalesce(s.refund_daily_cap_fcfa, 200000), coalesce(s.cash_gap_alert_fcfa, 1000)
    from public.events e
    left join public.payment_settings s on s.organization_id = e.organization_id
   where e.id = p_event_id
$$;
revoke all on function private.payment_limits(uuid) from public;
grant execute on function private.payment_limits(uuid) to service_role;

-- ---------------------------------------------------------------------
-- Cash sessions: an agent opens one, collects, and ANOTHER person closes it after counting (doc 09 §8.3, T21).
-- ---------------------------------------------------------------------
create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  agent_id uuid not null references public.profiles (id) on delete restrict,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id) on delete restrict,
  -- What the book says (receipts of the session) and what the closer counted, in FCFA.
  expected_fcfa integer check (expected_fcfa is null or expected_fcfa >= 0),
  counted_fcfa integer check (counted_fcfa is null or counted_fcfa >= 0),
  note text check (note is null or char_length(note) <= 500),
  constraint cash_sessions_close_shape check (
    (closed_at is null and closed_by is null and counted_fcfa is null and expected_fcfa is null)
    or (closed_at is not null and closed_by is not null and counted_fcfa is not null and expected_fcfa is not null)),
  -- The person who collected never closes their own cash (also checked in the closing function, with a clear answer).
  constraint cash_sessions_other_closer check (closed_by is null or closed_by <> agent_id)
);
-- One open session per agent: a second one would hide receipts from the first count.
create unique index cash_sessions_one_open on public.cash_sessions (agent_id) where closed_at is null;
create index cash_sessions_event_idx on public.cash_sessions (event_id, opened_at desc);

-- ---------------------------------------------------------------------
-- payments. The amount comes from the registration (the server's computation), never from a browser.
-- ---------------------------------------------------------------------
create function private.new_payment_reference() returns text
language sql volatile set search_path = '' as $$
  select 'ES' || to_char(now() at time zone 'utc', 'YYMMDD') || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
$$;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete restrict,
  event_id uuid not null references public.events (id) on delete restrict,
  mode public.payment_mode not null,
  operator text check (operator is null or operator in ('airtel', 'moov')),
  amount_fcfa integer not null check (amount_fcfa between 0 and 10000000),
  currency text not null default 'XAF' check (currency = 'XAF'),
  -- Sent to the aggregator and found again in its notifications and reports (RG-08).
  unique_reference text not null unique default private.new_payment_reference() check (unique_reference ~ '^ES[0-9]{6}[0-9A-F]{10}$'),
  status public.payment_status not null default 'pending',
  -- Mobile Money only. `provider_ref` is the aggregator's own identifier, once known.
  provider text check (provider is null or provider ~ '^[a-z][a-z0-9_]{1,30}$'),
  provider_ref text check (provider_ref is null or char_length(provider_ref) <= 120),
  -- The payer's number as shown on screen ("+241 07 •• •• 45"): the full number is never stored (doc 09 §8, data minimisation).
  payer_masked text check (payer_masked is null or char_length(payer_masked) <= 40),
  -- Mobile Money waits 15 minutes (RG-09). Null for a payment that is final from the start (cash, free).
  expires_at timestamptz,
  confirmed_at timestamptz,
  -- Did this payment move the file to `paid`? A surplus or a late payment with no seat left does not (refund request).
  applied boolean not null default false,
  late boolean not null default false,
  failure_code text check (failure_code is null or char_length(failure_code) <= 60),
  -- What the aggregator says it collected, when it is not what was asked (`mismatch`).
  received_amount_fcfa integer check (received_amount_fcfa is null or received_amount_fcfa >= 0),
  last_checked_at timestamptz,
  cash_session_id uuid references public.cash_sessions (id) on delete restrict,
  received_by uuid references public.profiles (id) on delete restrict,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_mode_shape check (
    (mode = 'mobile_money' and operator is not null and provider is not null and cash_session_id is null and expires_at is not null)
    or (mode = 'cash' and operator is null and provider is null and cash_session_id is not null and received_by is not null)
    or (mode = 'free' and amount_fcfa = 0 and operator is null and provider is null)),
  constraint payments_confirmed_has_time check (status <> 'confirmed' or confirmed_at is not null),
  constraint payments_applied_is_confirmed check (not applied or status = 'confirmed')
);
-- One payment in flight per file: a second tap, or a second tab, finds the first one (double payment, doc 09 §8.3).
create unique index payments_one_pending on public.payments (registration_id) where status = 'pending';
create index payments_registration_idx on public.payments (registration_id, created_at desc);
create index payments_event_idx on public.payments (event_id, status, created_at desc);
create index payments_open_idx on public.payments (created_at) where status in ('pending', 'expired', 'mismatch');
create trigger payments_touch before update on public.payments
  for each row execute function private.touch_updated_at();

-- The order of a payment (doc 09 §8.1). `expired -> confirmed` and `failed -> confirmed` are the late credit (RG-09):
-- the aggregator is the authority on whether money moved. `mismatch -> ...` is Finance's decision (RG-08).
create function private.payment_transition_allowed(p_from public.payment_status, p_to public.payment_status)
returns boolean
language sql immutable set search_path = '' as $$
  select (p_from::text, p_to::text) in (
    ('pending', 'confirmed'), ('pending', 'failed'), ('pending', 'expired'), ('pending', 'mismatch'),
    ('expired', 'confirmed'), ('expired', 'mismatch'),
    ('failed', 'confirmed'), ('failed', 'mismatch'),
    ('mismatch', 'confirmed'), ('mismatch', 'failed')
  )
$$;

-- A payment is never deleted, its facts never change, and its status moves only through `private.transition_payment`.
create function private.payments_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_on boolean := coalesce(current_setting('app.payment_transition', true), 'off') = 'on';
begin
  if tg_op = 'DELETE' then
    raise exception 'payments are never deleted' using errcode = 'insufficient_privilege';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.applied or new.late or new.confirmed_at is not null then
      raise exception 'a payment starts pending' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.registration_id is distinct from old.registration_id
     or new.event_id is distinct from old.event_id or new.mode is distinct from old.mode
     or new.operator is distinct from old.operator or new.amount_fcfa is distinct from old.amount_fcfa
     or new.currency is distinct from old.currency or new.unique_reference is distinct from old.unique_reference
     or new.provider is distinct from old.provider or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at or new.expires_at is distinct from old.expires_at
     or new.cash_session_id is distinct from old.cash_session_id then
    raise exception 'payment_facts_are_fixed' using errcode = 'P0001';
  end if;
  if old.provider_ref is not null and new.provider_ref is distinct from old.provider_ref then
    raise exception 'provider_ref_is_fixed' using errcode = 'P0001';
  end if;
  if (new.status is distinct from old.status or new.applied is distinct from old.applied
      or new.late is distinct from old.late or new.confirmed_at is distinct from old.confirmed_at
      or new.received_amount_fcfa is distinct from old.received_amount_fcfa) and not v_on then
    raise exception 'status_only_by_transition' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger payments_guard before insert or update or delete on public.payments
  for each row execute function private.payments_guard();

-- The one way a payment changes status: row locked, move checked against the list, audited (identifiers only).
create function private.transition_payment(
  p_id uuid,
  p_to public.payment_status,
  p_provider_ref text default null,
  p_failure_code text default null,
  p_applied boolean default null,
  p_late boolean default null,
  p_received integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
  v_org uuid;
begin
  select * into pay from public.payments where id = p_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.payment_transition_allowed(pay.status, p_to) then
    raise exception 'invalid_transition' using errcode = 'P0001', detail = pay.status::text || ' -> ' || p_to::text;
  end if;
  perform set_config('app.payment_transition', 'on', true);
  update public.payments
     set status = p_to,
         provider_ref = coalesce(provider_ref, p_provider_ref),
         failure_code = case when p_to in ('failed', 'mismatch') then coalesce(p_failure_code, failure_code) else failure_code end,
         applied = coalesce(p_applied, applied),
         late = coalesce(p_late, late),
         received_amount_fcfa = coalesce(p_received, received_amount_fcfa),
         confirmed_at = case when p_to = 'confirmed' then now() else confirmed_at end
   where id = p_id;
  perform set_config('app.payment_transition', 'off', true);
  select e.organization_id into v_org from public.events e where e.id = pay.event_id;
  perform private.write_audit('finance', 'payment.status_changed', 'payment', p_id::text,
    jsonb_build_object('status', pay.status), jsonb_build_object('status', p_to), v_org);
end $$;
revoke all on function private.transition_payment(uuid, public.payment_status, text, text, boolean, boolean, integer) from public;
grant execute on function private.transition_payment(uuid, public.payment_status, text, text, boolean, boolean, integer) to service_role;

-- ---------------------------------------------------------------------
-- Journal: every raw notification and answer is kept as it came, with the decision taken (doc 02 §7.2, doc 09 §8.1).
-- Numbers are masked before they reach these tables (the application redacts the payload). Nothing is ever updated.
-- ---------------------------------------------------------------------
create table public.webhook_events (
  provider text not null,
  event_id text not null check (char_length(event_id) between 1 and 200),
  received_at timestamptz not null default now(),
  payment_id uuid references public.payments (id) on delete restrict,
  decision text not null default 'received',
  payload jsonb not null,
  -- Idempotence (RG-08, T18): an event already in the table is ignored without any effect.
  primary key (provider, event_id)
);
create index webhook_events_payment_idx on public.webhook_events (payment_id);

create table public.payment_journal (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  payment_id uuid references public.payments (id) on delete restrict,
  kind text not null check (kind in ('initiate', 'status', 'manual', 'expire', 'webhook_rejected')),
  decision text,
  raw jsonb not null default '{}'
);
create index payment_journal_payment_idx on public.payment_journal (payment_id, id);

create function private.payment_journal_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'payment_journal is append-only' using errcode = 'insufficient_privilege';
end $$;
create trigger payment_journal_no_change before update or delete on public.payment_journal
  for each statement execute function private.payment_journal_immutable();
create trigger payment_journal_no_truncate before truncate on public.payment_journal
  for each statement execute function private.payment_journal_immutable();

-- ---------------------------------------------------------------------
-- Receipts: numbering continuous per event, no gap (the number is taken in the transaction that confirms the payment).
-- ---------------------------------------------------------------------
create table public.receipt_counters (
  event_id uuid primary key references public.events (id) on delete restrict,
  last_number integer not null default 0
);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  number integer not null check (number > 0),
  payment_id uuid not null unique references public.payments (id) on delete restrict,
  registration_id uuid not null references public.registrations (id) on delete restrict,
  amount_fcfa integer not null check (amount_fcfa >= 0),
  issued_at timestamptz not null default now(),
  issued_by uuid references public.profiles (id),
  unique (event_id, number)
);
create index receipts_registration_idx on public.receipts (registration_id);

create function private.issue_receipt(p_payment_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
  v_number integer;
begin
  select * into pay from public.payments where id = p_payment_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- The upsert locks the counter row: two confirmations of one event queue up and take consecutive numbers.
  insert into public.receipt_counters (event_id, last_number) values (pay.event_id, 1)
  on conflict (event_id) do update set last_number = public.receipt_counters.last_number + 1
  returning last_number into v_number;
  insert into public.receipts (event_id, number, payment_id, registration_id, amount_fcfa, issued_by)
  values (pay.event_id, v_number, pay.id, pay.registration_id, pay.amount_fcfa, auth.uid());
  return v_number;
end $$;
revoke all on function private.issue_receipt(uuid) from public;
grant execute on function private.issue_receipt(uuid) to service_role;

-- ---------------------------------------------------------------------
-- Refund requests (the minimal MVP case, RG-10 policy to be fixed by Direction): approved by Finance,
-- double validation above a threshold, daily cap, money sent by hand from the operator's portal (V1 automates it).
-- ---------------------------------------------------------------------
create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  registration_id uuid not null references public.registrations (id) on delete restrict,
  event_id uuid not null references public.events (id) on delete restrict,
  amount_fcfa integer not null check (amount_fcfa > 0 and amount_fcfa <= 10000000),
  reason public.refund_reason not null,
  note text check (note is null or char_length(note) <= 500),
  -- Money received that cannot be credited (late with no seat, double payment): these go first.
  priority boolean not null default false,
  status public.refund_status not null default 'requested',
  -- Null = opened by the platform itself.
  requested_by uuid references public.profiles (id),
  first_approver uuid references public.profiles (id),
  first_approved_at timestamptz,
  second_approver uuid references public.profiles (id),
  second_approved_at timestamptz,
  rejected_by uuid references public.profiles (id),
  rejected_at timestamptz,
  rejection_note text check (rejection_note is null or char_length(rejection_note) <= 500),
  refunded_by uuid references public.profiles (id),
  refunded_at timestamptz,
  -- The operator's own reference of the transfer made by hand.
  refund_reference text check (refund_reference is null or char_length(refund_reference) between 3 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint refunds_distinct_approvers check (second_approver is null or second_approver <> first_approver),
  constraint refunds_refunded_shape check ((status = 'refunded') = (refunded_at is not null and refund_reference is not null))
);
-- One live request per payment: nobody gets refunded twice for the same money.
create unique index refund_requests_one_live on public.refund_requests (payment_id) where status <> 'rejected';
create index refund_requests_event_idx on public.refund_requests (event_id, status, created_at desc);
create trigger refund_requests_touch before update on public.refund_requests
  for each row execute function private.touch_updated_at();

-- A refund is never more than the money received.
create function private.refund_amount_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  pay public.payments;
begin
  select * into pay from public.payments where id = new.payment_id;
  if new.amount_fcfa > coalesce(pay.received_amount_fcfa, pay.amount_fcfa) then
    raise exception 'refund_over_payment' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger refund_requests_amount before insert or update of amount_fcfa on public.refund_requests
  for each row execute function private.refund_amount_guard();

-- ---------------------------------------------------------------------
-- In-app notifications to the members of an event (e-mail / SMS delivery comes in P10). Identifiers only, no personal data.
-- ---------------------------------------------------------------------
create function private.notify_staff(p_event_id uuid, p_roles public.app_role[], p_kind text, p_payload jsonb)
returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (profile_id, kind, payload)
  select distinct m.profile_id, p_kind, p_payload
    from public.members m
    join public.events e on e.id = p_event_id
   where m.organization_id = e.organization_id
     and (m.event_id = p_event_id or m.event_id is null)
     and m.role = any (p_roles)
     and (m.expires_at is null or m.expires_at > now())
$$;
revoke all on function private.notify_staff(uuid, public.app_role[], text, jsonb) from public;
grant execute on function private.notify_staff(uuid, public.app_role[], text, jsonb) to service_role;

create function private.notify_registration_owner(p_registration_id uuid, p_kind text, p_payload jsonb)
returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (profile_id, kind, payload)
  select r.created_by, p_kind, p_payload from public.registrations r where r.id = p_registration_id
$$;
revoke all on function private.notify_registration_owner(uuid, text, jsonb) from public;
grant execute on function private.notify_registration_owner(uuid, text, jsonb) to service_role;

-- ---------------------------------------------------------------------
-- What a confirmed payment can do to its file (RG-04, RG-09). Takes the category lock when a seat must be counted.
--   hold      the hold is alive: the seat is already this file's
--   seat      the hold is gone but a seat is free: it is taken again
--   no_seat   the hold is gone and the category is full
--   already_paid / closed   the file cannot take this money
-- ---------------------------------------------------------------------
create function private.registration_credit_plan(r public.registrations) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c public.categories;
begin
  if r.status in ('paid', 'documents_review', 'rejected', 'validated', 'present') then
    return 'already_paid';
  end if;
  if r.status in ('pending_payment', 'reserved_cash') and r.reserved_until > now() then
    return 'hold';
  end if;
  if r.status in ('pending_payment', 'reserved_cash', 'expired') then
    select * into c from public.categories where id = r.category_id for update;
    if private.category_taken(c.id) < c.quota then
      return 'seat';
    end if;
    return 'no_seat';
  end if;
  return 'closed';
end $$;
revoke all on function private.registration_credit_plan(public.registrations) from public;
grant execute on function private.registration_credit_plan(public.registrations) to service_role;

-- ---------------------------------------------------------------------
-- The one place a result of the aggregator (or a Finance decision) turns into a payment status, a file status, a
-- receipt and notifications: a single transaction, so that nothing is half done (doc 09 §8.2 step 7).
-- p_outcome: 'success' | 'failed'. p_force: Finance accepts the payment whatever the amount received.
-- ---------------------------------------------------------------------
create function private.settle_core(
  p_reference text,
  p_outcome text,
  p_amount integer,
  p_currency text,
  p_provider_ref text,
  p_source text,
  p_force boolean default false
) returns table (decision text, payment_id uuid, registration_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
  reg public.registrations;
  v_org uuid;
  v_plan text;
  v_late boolean;
  v_reason public.refund_reason;
  v_receipt integer;
begin
  select * into pay from public.payments p where p.unique_reference = p_reference for update;
  if not found then
    return query select 'unknown_reference'::text, null::uuid, null::uuid;
    return;
  end if;
  select e.organization_id into v_org from public.events e where e.id = pay.event_id;

  if p_outcome = 'failed' then
    if pay.status = 'pending' then
      perform private.transition_payment(pay.id, 'failed', p_provider_ref, 'declined');
      perform private.notify_registration_owner(pay.registration_id, 'payment.failed', jsonb_build_object('payment_id', pay.id));
      return query select 'failed'::text, pay.id, pay.registration_id;
    else
      return query select ('ignored_' || pay.status::text)::text, pay.id, pay.registration_id;
    end if;
    return;
  end if;

  if p_outcome <> 'success' then
    raise exception 'invalid_outcome' using errcode = '22023';
  end if;
  if pay.status = 'confirmed' then
    return query select 'already_confirmed'::text, pay.id, pay.registration_id;
    return;
  end if;

  -- Amount and currency are checked against the database's figure, never against anything the browser sent (SEC-14).
  if not p_force and (p_currency is distinct from pay.currency or p_amount is distinct from pay.amount_fcfa) then
    if pay.status in ('pending', 'expired', 'failed') then
      perform private.transition_payment(pay.id, 'mismatch', p_provider_ref, 'amount_mismatch', null, null, p_amount);
      perform private.write_audit('finance', 'payment.mismatch', 'payment', pay.id::text, null,
        jsonb_build_object('expected_fcfa', pay.amount_fcfa, 'received_fcfa', p_amount, 'currency', p_currency), v_org);
      perform private.notify_staff(pay.event_id, array['finance', 'event_manager']::public.app_role[], 'payment.mismatch',
        jsonb_build_object('payment_id', pay.id, 'registration_id', pay.registration_id));
      return query select 'mismatch'::text, pay.id, pay.registration_id;
    end if;
    return query select 'ignored_mismatch'::text, pay.id, pay.registration_id;
    return;
  end if;

  select * into reg from public.registrations r where r.id = pay.registration_id for update;
  -- Late = the money came after the 15 minutes (the payment had expired, or is still pending past its time).
  -- A mismatch accepted by Finance is not late: the amount was reported on time and judged afterwards.
  v_late := pay.status = 'expired' or (pay.status = 'pending' and pay.expires_at is not null and pay.expires_at <= now());
  v_plan := private.registration_credit_plan(reg);

  if v_plan in ('hold', 'seat') then
    if v_plan = 'seat' then
      -- The hold ran out but the seat is free (RG-09): the file takes a short live hold, then it is paid.
      if reg.status in ('pending_payment', 'reserved_cash') then
        perform private.transition_registration(reg.id, 'expired', 'hold_elapsed');
      end if;
      perform private.transition_registration(reg.id, 'pending_payment', 'late_payment', now() + interval '1 minute');
    end if;
    perform private.transition_payment(pay.id, 'confirmed', p_provider_ref, null, true, v_late, nullif(p_amount, pay.amount_fcfa));
    perform private.transition_registration(reg.id, 'paid', case when v_late then 'late_payment_confirmed' else 'payment_confirmed' end);
    -- D-082: papers deposited before the payment (or none asked at all) move the file on at once.
    perform private.docs_advance(reg.id);
    v_receipt := private.issue_receipt(pay.id);
    perform private.notify_registration_owner(pay.registration_id, 'payment.confirmed',
      jsonb_build_object('payment_id', pay.id, 'registration_id', pay.registration_id, 'receipt_number', v_receipt));
    return query select (case when v_late then 'late_credited' else 'confirmed' end)::text, pay.id, pay.registration_id;
    return;
  end if;

  -- The money is in, but it cannot be credited: it is kept as received and a priority refund is opened (RG-09, doc 09 §8.3).
  v_reason := case v_plan when 'no_seat' then 'late_no_seat' when 'already_paid' then 'double_payment' else 'registration_closed' end;
  perform private.transition_payment(pay.id, 'confirmed', p_provider_ref, null, false, true, nullif(p_amount, pay.amount_fcfa));
  insert into public.refund_requests (payment_id, registration_id, event_id, amount_fcfa, reason, priority, requested_by)
  values (pay.id, pay.registration_id, pay.event_id, coalesce(p_amount, pay.amount_fcfa), v_reason, true, null)
  on conflict do nothing;
  perform private.write_audit('finance', 'payment.refund_opened', 'payment', pay.id::text, null,
    jsonb_build_object('reason', v_reason, 'amount_fcfa', pay.amount_fcfa), v_org);
  perform private.notify_staff(pay.event_id, array['finance']::public.app_role[], 'refund.priority',
    jsonb_build_object('payment_id', pay.id, 'registration_id', pay.registration_id, 'reason', v_reason));
  perform private.notify_registration_owner(pay.registration_id, 'payment.refund_opened', jsonb_build_object('payment_id', pay.id));
  return query select ('refund_' || v_plan)::text, pay.id, pay.registration_id;
end $$;
revoke all on function private.settle_core(text, text, integer, text, text, text, boolean) from public;
grant execute on function private.settle_core(text, text, integer, text, text, text, boolean) to service_role;

-- ---------------------------------------------------------------------
-- Entry points for the server (service key only): a notification, a status check, an initiation record.
-- ---------------------------------------------------------------------

-- Webhook (doc 09 §8.2). The event is recorded first, in the same transaction as its effect: whoever arrives second
-- finds the key taken and does nothing (T18).
create function public.apply_webhook_event(
  p_provider text,
  p_event_id text,
  p_reference text,
  p_outcome text,
  p_amount integer,
  p_currency text,
  p_provider_ref text,
  p_payload jsonb
) returns table (decision text, payment_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_inserted integer;
  v_decision text;
  v_payment uuid;
  v_registration uuid;
begin
  insert into public.webhook_events (provider, event_id, payload) values (p_provider, p_event_id, coalesce(p_payload, '{}'))
  on conflict (provider, event_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return query select 'duplicate'::text, null::uuid;
    return;
  end if;
  select s.decision, s.payment_id, s.registration_id into v_decision, v_payment, v_registration
    from private.settle_core(p_reference, p_outcome, p_amount, p_currency, p_provider_ref, 'webhook') s;
  update public.webhook_events w set decision = v_decision, payment_id = v_payment
   where w.provider = p_provider and w.event_id = p_event_id;
  return query select v_decision, v_payment;
end $$;
revoke all on function public.apply_webhook_event(text, text, text, text, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.apply_webhook_event(text, text, text, text, integer, text, text, jsonb) to service_role;

-- The reconciliation applies what the aggregator answers to a status request, with the same transitions as the webhook.
-- p_outcome: 'success' | 'failed' | 'pending'.
create function public.apply_status_check(
  p_reference text,
  p_outcome text,
  p_amount integer,
  p_currency text,
  p_provider_ref text,
  p_raw jsonb
) returns table (decision text, payment_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_decision text;
  v_payment uuid;
  v_registration uuid;
begin
  select p.id into v_payment from public.payments p where p.unique_reference = p_reference;
  if v_payment is null then
    return query select 'unknown_reference'::text, null::uuid;
    return;
  end if;
  update public.payments set last_checked_at = now() where id = v_payment;
  if p_outcome = 'pending' then
    v_decision := 'still_pending';
  else
    select s.decision, s.registration_id into v_decision, v_registration
      from private.settle_core(p_reference, p_outcome, p_amount, p_currency, p_provider_ref, 'reconcile') s;
  end if;
  insert into public.payment_journal (payment_id, kind, decision, raw) values (v_payment, 'status', v_decision, coalesce(p_raw, '{}'));
  return query select v_decision, v_payment;
end $$;
revoke all on function public.apply_status_check(text, text, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.apply_status_check(text, text, integer, text, text, jsonb) to service_role;

-- What the aggregator answered when the payment was initiated (or why it could not be).
create function public.record_payment_initiation(p_payment_id uuid, p_provider_ref text, p_failed boolean, p_failure_code text, p_raw jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
begin
  select * into pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.payment_journal (payment_id, kind, decision, raw)
  values (p_payment_id, 'initiate', case when p_failed then 'failed' else 'sent' end, coalesce(p_raw, '{}'));
  if p_failed then
    -- The request never reached the phone: the participant may try again at once.
    if pay.status = 'pending' then
      perform private.transition_payment(p_payment_id, 'failed', null, left(coalesce(p_failure_code, 'initiation_failed'), 60));
    end if;
  elsif p_provider_ref is not null and pay.provider_ref is null then
    update public.payments set provider_ref = p_provider_ref where id = p_payment_id;
  end if;
end $$;
revoke all on function public.record_payment_initiation(uuid, text, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_payment_initiation(uuid, text, boolean, text, jsonb) to service_role;

-- Payments the reconciliation must ask the aggregator about (doc 02 §7.2): pending ones from 5 minutes on, and the
-- ones that expired in the last day (a late confirmation is credited, RG-09), at most once an hour.
create function public.payments_to_reconcile(p_limit integer default 50)
returns table (payment_id uuid, unique_reference text, provider text, provider_ref text, amount_fcfa integer, status public.payment_status, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.unique_reference, p.provider, p.provider_ref, p.amount_fcfa, p.status, p.created_at
    from public.payments p
   where p.mode = 'mobile_money'
     and ((p.status = 'pending' and p.created_at <= now() - interval '5 minutes'
           and (p.last_checked_at is null or p.last_checked_at <= now() - interval '2 minutes'))
       or (p.status = 'expired' and p.expires_at >= now() - interval '24 hours'
           and (p.last_checked_at is null or p.last_checked_at <= p.expires_at + interval '1 minute'
                or p.last_checked_at <= now() - interval '1 hour')))
   order by p.created_at
   limit least(greatest(p_limit, 1), 200)
$$;
revoke all on function public.payments_to_reconcile(integer) from public, anon, authenticated;
grant execute on function public.payments_to_reconcile(integer) to service_role;

-- A payment that stays unanswered 15 minutes is expired (RG-09). Run after the status checks of the same round.
create function public.expire_pending_payments() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select p.id from public.payments p where p.status = 'pending' and p.expires_at is not null and p.expires_at <= now()
     order by p.expires_at for update skip locked
  loop
    perform private.transition_payment(v_id, 'expired');
    perform private.notify_registration_owner((select p.registration_id from public.payments p where p.id = v_id), 'payment.expired',
      jsonb_build_object('payment_id', v_id));
    insert into public.payment_journal (payment_id, kind, decision) values (v_id, 'expire', 'expired');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.expire_pending_payments() from public, anon, authenticated;
grant execute on function public.expire_pending_payments() to service_role;

-- A refused notification (bad signature, stale timestamp, unreadable body). It costs the attacker nothing to send
-- thousands, so the journal is bounded the same way as the refused document views (X1-04): the first 20 per 10 minutes
-- are logged, then one aggregated row per window. The 3rd refusal in 10 minutes raises an alert (T17).
create function public.record_webhook_rejection(p_provider text, p_reason text)
returns table (alert boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_log boolean;
  v_flood boolean := false;
  v_alert boolean := false;
begin
  if p_reason not in ('signature_missing', 'signature_invalid', 'timestamp_stale', 'timestamp_invalid', 'malformed') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  v_log := (select l.allowed from public.rate_limit_consume('payment_webhook_log_10m', p_provider, 20, 600) l);
  if not v_log then
    v_flood := (select l.allowed from public.rate_limit_consume('payment_webhook_flood_10m', p_provider, 1, 600) l);
  end if;
  if v_log or v_flood then
    perform private.write_audit('security', case when v_flood then 'payment.webhook_rejected_flood' else 'payment.webhook_rejected' end,
      'webhook', p_provider, null, case when v_flood then null else jsonb_build_object('reason', p_reason) end);
  end if;
  -- From the third refusal in the window, once per window.
  if not (select l.allowed from public.rate_limit_consume('payment_webhook_reject_10m', p_provider, 2, 600) l) then
    v_alert := (select l.allowed from public.rate_limit_consume('payment_webhook_alert_10m', p_provider, 1, 600) l);
  end if;
  if v_alert then
    perform private.write_audit('security', 'payment.webhook_alert', 'webhook', p_provider, null,
      jsonb_build_object('refusals_in_10_minutes', '3 or more'));
    insert into public.notifications (profile_id, kind, payload)
    select distinct m.profile_id, 'payment.webhook_alert', jsonb_build_object('provider', p_provider)
      from public.members m
     where m.role in ('finance', 'platform_admin') and (m.expires_at is null or m.expires_at > now());
  end if;
  return query select v_alert;
end $$;
revoke all on function public.record_webhook_rejection(text, text) from public, anon, authenticated;
grant execute on function public.record_webhook_rejection(text, text) to service_role;

-- ---------------------------------------------------------------------
-- Initiation (S07): the owner of a file asks to pay it. Everything that matters is read here, not sent by the browser.
-- ---------------------------------------------------------------------
create function public.create_payment(p_registration_id uuid, p_operator text, p_payer_masked text, p_provider text)
returns table (ok boolean, code text, payment_id uuid, unique_reference text, amount_fcfa integer, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.registrations;
  pay public.payments;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_operator not in ('airtel', 'moov') then
    raise exception 'invalid_operator' using errcode = '22023';
  end if;
  select * into r from public.registrations x where x.id = p_registration_id for update;
  if not found or not (r.created_by = v_uid or private.can_act_for(r.participant_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if r.status in ('paid', 'documents_review', 'rejected', 'validated', 'present') then
    return query select false, 'DEJA_PAYE'::text, null::uuid, null::text, null::integer, null::timestamptz;
    return;
  end if;
  if r.status not in ('pending_payment', 'reserved_cash') then
    return query select false, 'STATUT_INVALIDE'::text, null::uuid, null::text, null::integer, null::timestamptz;
    return;
  end if;
  if r.reserved_until <= now() then
    return query select false, 'RESERVATION_EXPIREE'::text, null::uuid, null::text, null::integer, null::timestamptz;
    return;
  end if;
  if r.amount_fcfa = 0 then
    return query select false, 'GRATUIT'::text, null::uuid, null::text, null::integer, null::timestamptz;
    return;
  end if;
  -- A payment already waiting for the phone is shown again, not doubled (doc 09 §8.3).
  select * into pay from public.payments x where x.registration_id = r.id and x.status = 'pending';
  if found then
    if pay.expires_at > now() then
      return query select true, 'DEJA_EN_COURS'::text, pay.id, pay.unique_reference, pay.amount_fcfa, pay.expires_at;
      return;
    end if;
    perform private.transition_payment(pay.id, 'expired');
  end if;
  -- Money already received and waiting for Finance: a second payment would only add to the problem.
  if exists (select 1 from public.payments x where x.registration_id = r.id and x.status = 'mismatch') then
    return query select false, 'ECART_EN_COURS'::text, null::uuid, null::text, null::integer, null::timestamptz;
    return;
  end if;
  insert into public.payments (registration_id, event_id, mode, operator, amount_fcfa, provider, payer_masked, expires_at, created_by)
  values (r.id, r.event_id, 'mobile_money', p_operator, r.amount_fcfa, p_provider, left(p_payer_masked, 40),
          now() + interval '15 minutes', v_uid)
  returning id into v_id;
  select * into pay from public.payments x where x.id = v_id;
  return query select true, 'OK'::text, pay.id, pay.unique_reference, pay.amount_fcfa, pay.expires_at;
end $$;
revoke all on function public.create_payment(uuid, text, text, text) from public, anon;
grant execute on function public.create_payment(uuid, text, text, text) to authenticated;

-- A free category needs no payment: the file is confirmed here, and the payment is recorded all the same (mode `free`).
create function public.confirm_free_registration(p_registration_id uuid)
returns table (ok boolean, code text, payment_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.registrations;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into r from public.registrations x where x.id = p_registration_id for update;
  if not found or not (r.created_by = v_uid or private.can_act_for(r.participant_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if r.amount_fcfa <> 0 then
    return query select false, 'PAYANT'::text, null::uuid;
    return;
  end if;
  if r.status not in ('pending_payment', 'reserved_cash') or r.reserved_until <= now() then
    return query select false, 'STATUT_INVALIDE'::text, null::uuid;
    return;
  end if;
  insert into public.payments (registration_id, event_id, mode, amount_fcfa, created_by)
  values (r.id, r.event_id, 'free', 0, v_uid) returning id into v_id;
  perform private.transition_payment(v_id, 'confirmed', null, null, true, false);
  perform private.transition_registration(r.id, 'paid', 'free_category');
  perform private.docs_advance(r.id); -- D-082
  perform private.notify_registration_owner(r.id, 'payment.confirmed', jsonb_build_object('payment_id', v_id, 'registration_id', r.id));
  return query select true, 'OK'::text, v_id;
end $$;
revoke all on function public.confirm_free_registration(uuid) from public, anon;
grant execute on function public.confirm_free_registration(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Access (RLS). The owner reads their payments and receipts; Finance reads the financial perimeter of its events;
-- nobody else, no role of the desk or of the document check. Nothing is written from a browser.
-- ---------------------------------------------------------------------
create function private.is_finance_of_event(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin() or private.is_event_staff(p_event_id, array['finance']::public.app_role[])
$$;
revoke all on function private.is_finance_of_event(uuid) from public;
grant execute on function private.is_finance_of_event(uuid) to authenticated, service_role;

create function private.is_finance_of_payment(p_payment_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.payments p where p.id = p_payment_id and private.is_finance_of_event(p.event_id))
$$;
revoke all on function private.is_finance_of_payment(uuid) from public;
grant execute on function private.is_finance_of_payment(uuid) to authenticated, service_role;

alter table public.payment_settings enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;
alter table public.payment_journal enable row level security;
alter table public.receipt_counters enable row level security;
alter table public.receipts enable row level security;
alter table public.refund_requests enable row level security;
revoke all on public.payment_settings, public.cash_sessions, public.payments, public.webhook_events, public.payment_journal,
  public.receipt_counters, public.receipts, public.refund_requests from anon, authenticated;

grant select on public.payments to authenticated;
create policy payments_select_owner on public.payments for select to authenticated
  using (exists (select 1 from public.registrations r where r.id = registration_id and (r.created_by = (select auth.uid()) or (select private.can_act_for(r.participant_id)))));
create policy payments_select_finance on public.payments for select to authenticated
  using ((select private.is_finance_of_event(event_id)));

grant select on public.receipts to authenticated;
create policy receipts_select_owner on public.receipts for select to authenticated
  using (exists (select 1 from public.registrations r where r.id = registration_id and (r.created_by = (select auth.uid()) or (select private.can_act_for(r.participant_id)))));
create policy receipts_select_finance on public.receipts for select to authenticated
  using ((select private.is_finance_of_event(event_id)));

grant select on public.refund_requests to authenticated;
create policy refunds_select_owner on public.refund_requests for select to authenticated
  using (exists (select 1 from public.registrations r where r.id = registration_id and (r.created_by = (select auth.uid()) or (select private.can_act_for(r.participant_id)))));
create policy refunds_select_finance on public.refund_requests for select to authenticated
  using ((select private.is_finance_of_event(event_id)));

grant select on public.webhook_events to authenticated;
create policy webhook_events_select_finance on public.webhook_events for select to authenticated
  using (payment_id is not null and (select private.is_finance_of_payment(payment_id)));

grant select on public.payment_journal to authenticated;
create policy payment_journal_select_finance on public.payment_journal for select to authenticated
  using (payment_id is not null and (select private.is_finance_of_payment(payment_id)));

-- Cash sessions: the agent reads their own, Finance and the event's manager read the event's.
grant select on public.cash_sessions to authenticated;
create policy cash_sessions_select_agent on public.cash_sessions for select to authenticated
  using (agent_id = (select auth.uid()));
create policy cash_sessions_select_staff on public.cash_sessions for select to authenticated
  using ((select private.is_finance_of_event(event_id)) or (select private.can_manage_event(event_id)));

grant select on public.payment_settings to authenticated;
create policy payment_settings_select on public.payment_settings for select to authenticated
  using ((select private.has_org_role(organization_id, array['finance', 'event_manager']::public.app_role[])) or (select private.is_platform_admin()));
