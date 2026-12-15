-- Lot E1, phase E2 (2/2): manual Airtel Money / Moov Money payment, checked by the organizer, and printable receipts
-- (D-124 to D-130). Provisional mode until an aggregator is signed (D-002): the `mock` flow of P07 stays as it was for
-- events that publish no manual number.
--
--   payment_methods     the organizer's number per operator and event, shown to participants.
--   payments (manual)   awaiting_payment -> declared -> confirmed | rejected | needs_info; needs_info and rejected go back
--                       to declared. "Expired" is never written: it is read from the file's hold (computed in queries).
--   payment_proofs      optional screenshot of the operator's SMS, private bucket, read through a 5-minute signed link.
--   receipts            numbered per event (Richard, 14/12: unchanged), now with a verification code, a frozen snapshot
--                       of the labels, and voiding (never deleted).
-- Every move goes through a function that checks the role, the event the payment belongs to, the starting state, and
-- writes audit_log.

-- ---------------------------------------------------------------------
-- Settings: how long a participant has to pay by transfer, and the organizer's own receipt mentions.
-- ---------------------------------------------------------------------
alter table public.payment_settings
  add column manual_payment_hours integer not null default 48 check (manual_payment_hours between 1 and 336),
  add column receipt_mentions text check (receipt_mentions is null or char_length(receipt_mentions) <= 400);

create function private.manual_payment_hours(p_event_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.manual_payment_hours from public.payment_settings s join public.events e on e.organization_id = s.organization_id
                    where e.id = p_event_id), 48)
$$;
revoke all on function private.manual_payment_hours(uuid) from public;

-- First session of an event: a hold never runs past it.
create function private.event_starts_at(p_event_id uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select min(s.starts_at) from public.event_sessions s where s.event_id = p_event_id
$$;
revoke all on function private.event_starts_at(uuid) from public;

-- ---------------------------------------------------------------------
-- payment_methods
-- ---------------------------------------------------------------------
create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  operator text not null check (operator in ('airtel', 'moov')),
  -- Gabonese number in E.164 (+241 and 8 digits). No prefix is assumed: the operators' ranges change.
  phone_e164 text not null check (phone_e164 ~ '^\+241[0-9]{8}$'),
  beneficiary_name text not null check (char_length(trim(beneficiary_name)) between 2 and 80),
  instructions text check (instructions is null or char_length(instructions) <= 600),
  active boolean not null default true,
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, operator)
);
create trigger payment_methods_touch before update on public.payment_methods
  for each row execute function private.touch_updated_at();

alter table public.payment_methods enable row level security;
revoke all on public.payment_methods from anon, authenticated;
grant select on public.payment_methods to authenticated;
-- A participant with a file in the event reads the active numbers; the event's finance and managers read all of them.
create policy payment_methods_select_participant on public.payment_methods for select to authenticated
  using (active and exists (select 1 from public.registrations r
                             where r.event_id = payment_methods.event_id
                               and (r.created_by = (select auth.uid()) or private.can_act_for(r.participant_id))));
create policy payment_methods_select_staff on public.payment_methods for select to authenticated
  using (private.is_event_staff(event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin());
-- No write policy: set_payment_method() below.

create function public.set_payment_method(
  p_event_id uuid, p_operator text, p_phone_e164 text, p_beneficiary text, p_instructions text, p_active boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_before jsonb;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not (private.is_event_staff(p_event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_operator not in ('airtel', 'moov') or p_phone_e164 !~ '^\+241[0-9]{8}$'
     or char_length(trim(coalesce(p_beneficiary, ''))) not between 2 and 80
     or char_length(coalesce(p_instructions, '')) > 600 then
    raise exception 'invalid_method' using errcode = '22023';
  end if;
  select to_jsonb(m) - 'updated_at' into v_before from public.payment_methods m where m.event_id = p_event_id and m.operator = p_operator;
  insert into public.payment_methods (event_id, operator, phone_e164, beneficiary_name, instructions, active, updated_by)
  values (p_event_id, p_operator, p_phone_e164, trim(p_beneficiary), nullif(trim(coalesce(p_instructions, '')), ''), p_active, v_uid)
  on conflict (event_id, operator) do update
    set phone_e164 = excluded.phone_e164, beneficiary_name = excluded.beneficiary_name,
        instructions = excluded.instructions, active = excluded.active, updated_by = v_uid
  returning id into v_id;
  select e.organization_id into v_org from public.events e where e.id = p_event_id;
  perform private.write_audit('finance', 'payment_method.saved', 'payment_method', v_id::text, v_before,
    jsonb_build_object('operator', p_operator, 'active', p_active), v_org);
  return v_id;
end $$;
revoke all on function public.set_payment_method(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.set_payment_method(uuid, text, text, text, text, boolean) to authenticated;

create function public.set_receipt_mentions(p_event_id uuid, p_mentions text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
begin
  if not (private.is_event_staff(p_event_id, array['finance']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(coalesce(p_mentions, '')) > 400 then
    raise exception 'invalid_mentions' using errcode = '22023';
  end if;
  select e.organization_id into v_org from public.events e where e.id = p_event_id;
  insert into public.payment_settings (organization_id, receipt_mentions, updated_by)
  values (v_org, nullif(trim(coalesce(p_mentions, '')), ''), auth.uid())
  on conflict (organization_id) do update set receipt_mentions = excluded.receipt_mentions, updated_by = excluded.updated_by, updated_at = now();
  perform private.write_audit('finance', 'receipt_mentions.saved', 'organization', v_org::text, null, null, v_org);
end $$;
revoke all on function public.set_receipt_mentions(uuid, text) from public, anon;
grant execute on function public.set_receipt_mentions(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- payments: the manual mode
-- ---------------------------------------------------------------------
alter table public.payments
  add column payment_method_id uuid references public.payment_methods (id) on delete restrict,
  add column transaction_id text check (transaction_id is null or transaction_id ~ '^[A-Z0-9][A-Z0-9.\-]{3,39}$'),
  add column sender_hash text check (sender_hash is null or sender_hash ~ '^[0-9a-f]{64}$'),
  add column declared_paid_at timestamptz,
  add column declared_at timestamptz,
  add column declaration_count integer not null default 0 check (declaration_count between 0 and 5),
  add column verified_by uuid references public.profiles (id) on delete restrict,
  add column verified_at timestamptz,
  add column decision_note text check (decision_note is null or char_length(decision_note) <= 500);

-- Manual references are made to be typed in an operator's "motif" field: ES-2026-7K3QF9, no 0/O, 1/I/L.
alter table public.payments drop constraint payments_unique_reference_check;
alter table public.payments add constraint payments_unique_reference_check
  check (unique_reference ~ '^ES[0-9]{6}[0-9A-F]{10}$' or unique_reference ~ '^ES-[0-9]{4}-[2-9A-HJKMNP-Z]{6}$');

alter table public.payments drop constraint payments_mode_shape;
alter table public.payments add constraint payments_mode_shape check (
  (mode = 'mobile_money' and operator is not null and provider is not null and cash_session_id is null and expires_at is not null)
  or (mode = 'cash' and operator is null and provider is null and cash_session_id is not null and received_by is not null)
  or (mode = 'free' and amount_fcfa = 0 and operator is null and provider is null)
  or (mode = 'manual' and provider is null and cash_session_id is null and expires_at is not null and amount_fcfa > 0
      and (status = 'awaiting_payment' or (operator is not null and transaction_id is not null and declared_at is not null))));

-- One transaction identifier serves one payment only, per event and operator (T: double use of a single transfer).
create unique index payments_transaction_unique on public.payments (event_id, operator, transaction_id) where transaction_id is not null;
-- One open manual payment per file.
create unique index payments_one_open_manual on public.payments (registration_id)
  where mode = 'manual' and status in ('awaiting_payment', 'declared', 'needs_info', 'rejected');
create index payments_to_verify_idx on public.payments (event_id, declared_at) where status = 'declared';
create index payments_sender_idx on public.payments (event_id, sender_hash) where sender_hash is not null;

create function private.new_manual_reference() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_code text := '';
  v_bytes bytea := extensions.gen_random_bytes(6);
begin
  for i in 0..5 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
  end loop;
  return 'ES-' || to_char(now() at time zone 'Africa/Libreville', 'YYYY') || '-' || v_code;
end $$;
revoke all on function private.new_manual_reference() from public;

create or replace function private.payment_transition_allowed(p_from public.payment_status, p_to public.payment_status)
returns boolean
language sql immutable set search_path = '' as $$
  select (p_from::text, p_to::text) in (
    ('pending', 'confirmed'), ('pending', 'failed'), ('pending', 'expired'), ('pending', 'mismatch'),
    ('expired', 'confirmed'), ('expired', 'mismatch'),
    ('failed', 'confirmed'), ('failed', 'mismatch'),
    ('mismatch', 'confirmed'), ('mismatch', 'failed'),
    -- Manual mode (E2): the participant declares, the organizer decides; a refusal or a question can be answered.
    ('awaiting_payment', 'declared'),
    ('declared', 'confirmed'), ('declared', 'rejected'), ('declared', 'needs_info'),
    ('needs_info', 'declared'), ('rejected', 'declared')
  )
$$;

-- Same guard as P07, plus: a manual payment starts awaiting, and its declaration fields change only with its status.
create or replace function private.payments_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_on boolean := coalesce(current_setting('app.payment_transition', true), 'off') = 'on';
begin
  if tg_op = 'DELETE' then
    raise exception 'payments are never deleted' using errcode = 'insufficient_privilege';
  end if;
  if tg_op = 'INSERT' then
    -- (parenthesised: inside an IF, the THEN of a CASE would end the condition)
    if new.status <> (case when new.mode = 'manual' then 'awaiting_payment'::public.payment_status else 'pending'::public.payment_status end)
       or new.applied or new.late or new.confirmed_at is not null or new.declaration_count <> 0 then
      raise exception 'a payment starts pending' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.registration_id is distinct from old.registration_id
     or new.event_id is distinct from old.event_id or new.mode is distinct from old.mode
     or new.amount_fcfa is distinct from old.amount_fcfa
     or new.currency is distinct from old.currency or new.unique_reference is distinct from old.unique_reference
     or new.provider is distinct from old.provider or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at or new.expires_at is distinct from old.expires_at
     or new.cash_session_id is distinct from old.cash_session_id
     or (old.mode <> 'manual' and new.operator is distinct from old.operator) then
    raise exception 'payment_facts_are_fixed' using errcode = 'P0001';
  end if;
  if old.provider_ref is not null and new.provider_ref is distinct from old.provider_ref then
    raise exception 'provider_ref_is_fixed' using errcode = 'P0001';
  end if;
  if (new.status is distinct from old.status or new.applied is distinct from old.applied
      or new.late is distinct from old.late or new.confirmed_at is distinct from old.confirmed_at
      or new.received_amount_fcfa is distinct from old.received_amount_fcfa
      or new.operator is distinct from old.operator or new.transaction_id is distinct from old.transaction_id
      or new.sender_hash is distinct from old.sender_hash or new.payer_masked is distinct from old.payer_masked
      or new.declared_paid_at is distinct from old.declared_paid_at or new.declared_at is distinct from old.declared_at
      or new.declaration_count is distinct from old.declaration_count or new.verified_by is distinct from old.verified_by
      or new.verified_at is distinct from old.verified_at or new.decision_note is distinct from old.decision_note
      or new.payment_method_id is distinct from old.payment_method_id) and not v_on then
    raise exception 'status_only_by_transition' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- The hold of a file moves with its manual payment (no status change): it is audited like a status.
create function private.set_hold(p_registration_id uuid, p_until timestamptz, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
  v_org uuid;
begin
  select * into r from public.registrations where id = p_registration_id for update;
  if r.status not in ('pending_payment', 'reserved_cash') then
    return;
  end if;
  update public.registrations set reserved_until = p_until where id = p_registration_id;
  select e.organization_id into v_org from public.events e where e.id = r.event_id;
  perform private.write_audit('registrations', 'registration.hold_moved', 'registration', p_registration_id::text,
    jsonb_build_object('reserved_until', r.reserved_until), jsonb_build_object('reserved_until', p_until, 'reason', p_reason), v_org);
end $$;
revoke all on function private.set_hold(uuid, timestamptz, text) from public;

-- A window to pay: the setting, never past the first session.
create function private.manual_deadline(p_event_id uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select least(now() + make_interval(hours => private.manual_payment_hours(p_event_id)),
               coalesce(private.event_starts_at(p_event_id), 'infinity'::timestamptz))
$$;
revoke all on function private.manual_deadline(uuid) from public;

-- ---------------------------------------------------------------------
-- 1. The participant chooses to pay by transfer: one open manual payment per file, its reference, its deadline.
-- ---------------------------------------------------------------------
create function public.start_manual_payment(p_registration_id uuid)
returns table (ok boolean, code text, payment_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.registrations;
  pay public.payments;
  v_id uuid;
  v_deadline timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into r from public.registrations x where x.id = p_registration_id for update;
  if not found or not (r.created_by = v_uid or private.can_act_for(r.participant_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into pay from public.payments x
   where x.registration_id = r.id and x.mode = 'manual' and x.status in ('awaiting_payment', 'declared', 'needs_info', 'rejected');
  if found then
    return query select true, 'DEJA_EN_COURS'::text, pay.id;
    return;
  end if;
  if r.status in ('paid', 'documents_review', 'rejected', 'validated', 'present') then
    return query select false, 'DEJA_PAYE'::text, null::uuid;
    return;
  end if;
  if r.status <> 'pending_payment' or r.reserved_until <= now() then
    return query select false, 'RESERVATION_EXPIREE'::text, null::uuid;
    return;
  end if;
  if r.amount_fcfa = 0 then
    return query select false, 'GRATUIT'::text, null::uuid;
    return;
  end if;
  if not exists (select 1 from public.payment_methods m where m.event_id = r.event_id and m.active) then
    return query select false, 'AUCUN_NUMERO'::text, null::uuid;
    return;
  end if;
  -- A Mobile Money request still waiting for the phone stops here: one way to pay at a time.
  if exists (select 1 from public.payments x where x.registration_id = r.id and x.status in ('pending', 'mismatch')) then
    return query select false, 'PAIEMENT_EN_COURS'::text, null::uuid;
    return;
  end if;
  v_deadline := greatest(r.reserved_until, private.manual_deadline(r.event_id));
  for i in 1..5 loop
    begin
      insert into public.payments (registration_id, event_id, mode, amount_fcfa, unique_reference, expires_at, status, created_by)
      values (r.id, r.event_id, 'manual', r.amount_fcfa, private.new_manual_reference(), v_deadline, 'awaiting_payment', v_uid)
      returning id into v_id;
      exit;
    exception when unique_violation then
      if i = 5 then raise; end if; -- a reference already taken (one chance in hundreds of millions): draw again
    end;
  end loop;
  perform private.set_hold(r.id, v_deadline, 'manual_payment');
  perform private.queue_notification('payment.instructions', v_id::text, r.id,
    jsonb_build_object('until', v_deadline), array['email']::text[], true, true);
  return query select true, 'OK'::text, v_id;
end $$;
revoke all on function public.start_manual_payment(uuid) from public, anon;
grant execute on function public.start_manual_payment(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. The participant declares the transfer. The server route hashes the sender's number with its secret (p_sender_hash)
--    and masks it (p_sender_masked); the full number never reaches the database.
-- ---------------------------------------------------------------------
create function public.declare_manual_payment(
  p_payment_id uuid, p_operator text, p_sender_masked text, p_sender_hash text, p_transaction_id text, p_paid_at timestamptz
) returns table (ok boolean, code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  pay public.payments;
  r public.registrations;
  v_txn text := upper(regexp_replace(trim(coalesce(p_transaction_id, '')), '\s+', '', 'g'));
  v_method uuid;
  v_starts timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into pay from public.payments x where x.id = p_payment_id for update;
  if not found or pay.mode <> 'manual' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into r from public.registrations x where x.id = pay.registration_id for update;
  if not (r.created_by = v_uid or private.can_act_for(r.participant_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if pay.status not in ('awaiting_payment', 'needs_info', 'rejected') then
    return query select false, (case when pay.status = 'declared' then 'DEJA_DECLARE' else 'STATUT_INVALIDE' end)::text;
    return;
  end if;
  -- Computed, never written by a job: the window to pay is the file's hold.
  if r.status <> 'pending_payment' or r.reserved_until <= now() then
    return query select false, 'DELAI_DEPASSE'::text;
    return;
  end if;
  if pay.declaration_count >= 5 then
    return query select false, 'TROP_DE_DECLARATIONS'::text;
    return;
  end if;
  if not (select l.allowed from public.rate_limit_consume('payment_declare_1h', v_uid::text, 10, 3600) l) then
    return query select false, 'LIMITE_ATTEINTE'::text;
    return;
  end if;
  select m.id into v_method from public.payment_methods m where m.event_id = pay.event_id and m.operator = p_operator and m.active;
  if v_method is null then
    return query select false, 'OPERATEUR_INVALIDE'::text;
    return;
  end if;
  if v_txn !~ '^[A-Z0-9][A-Z0-9.\-]{3,39}$' or p_sender_hash !~ '^[0-9a-f]{64}$'
     or char_length(coalesce(p_sender_masked, '')) not between 4 and 40 then
    return query select false, 'CHAMPS_INVALIDES'::text;
    return;
  end if;
  if p_paid_at is null or p_paid_at > now() + interval '10 minutes' or p_paid_at < pay.created_at - interval '1 day' then
    return query select false, 'DATE_INVALIDE'::text;
    return;
  end if;
  if exists (select 1 from public.payments x where x.event_id = pay.event_id and x.operator = p_operator
               and x.transaction_id = v_txn and x.id <> pay.id) then
    perform private.write_audit('finance', 'payment.transaction_reused', 'payment', pay.id::text, null,
      jsonb_build_object('operator', p_operator), (select e.organization_id from public.events e where e.id = pay.event_id));
    return query select false, 'TRANSACTION_DEJA_UTILISEE'::text;
    return;
  end if;

  perform set_config('app.payment_transition', 'on', true);
  update public.payments
     set status = 'declared', operator = p_operator, payment_method_id = v_method, transaction_id = v_txn,
         sender_hash = p_sender_hash, payer_masked = p_sender_masked, declared_paid_at = p_paid_at, declared_at = now(),
         declaration_count = declaration_count + 1
   where id = pay.id;
  perform set_config('app.payment_transition', 'off', true);
  perform private.write_audit('finance', 'payment.declared', 'payment', pay.id::text, jsonb_build_object('status', pay.status),
    jsonb_build_object('status', 'declared', 'operator', p_operator, 'declaration', pay.declaration_count + 1),
    (select e.organization_id from public.events e where e.id = pay.event_id));

  -- The seat is kept while the organizer checks (until the first session at most).
  v_starts := coalesce(private.event_starts_at(pay.event_id), now() + interval '30 days');
  perform private.set_hold(r.id, greatest(r.reserved_until, v_starts), 'payment_declared');
  perform private.queue_notification('payment.declared', pay.id::text || ':' || (pay.declaration_count + 1), r.id,
    '{}'::jsonb, array['email']::text[], true, true);
  perform private.notify_event_staff(pay.event_id, array['finance', 'event_manager']::public.app_role[],
    'organizer.payment_declared', pay.id::text || ':' || (pay.declaration_count + 1),
    jsonb_build_object('amount', pay.amount_fcfa), null);
  return query select true, 'OK'::text;
end $$;
revoke all on function public.declare_manual_payment(uuid, text, text, text, text, timestamptz) from public, anon;
grant execute on function public.declare_manual_payment(uuid, text, text, text, text, timestamptz) to authenticated;

-- ---------------------------------------------------------------------
-- 3. The organizer decides, after checking in the operator's own application.
--    confirm: p_received is what was really received. Equal: the file is paid. Different: refused unless
--    p_accept_difference; then less = partial (receipt for what was received, a new manual payment for the balance),
--    more = confirmed with the surplus recorded. reject / needs_info: a reason is required.
--    Nobody confirms a payment of their own file.
-- ---------------------------------------------------------------------
create function public.verify_manual_payment(
  p_payment_id uuid, p_decision text, p_received integer default null, p_note text default null,
  p_accept_difference boolean default false
) returns table (ok boolean, code text, decision text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  pay public.payments;
  r public.registrations;
  v_note text := trim(coalesce(p_note, ''));
  v_org uuid;
  v_decision text;
  v_balance_id uuid;
  v_deadline timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into pay from public.payments x where x.id = p_payment_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- Not found and not yours look the same (IDOR): a member of another event learns nothing.
  if not (private.is_event_staff(pay.event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if pay.mode <> 'manual' then
    return query select false, 'MODE_INVALIDE'::text, null::text;
    return;
  end if;
  select * into r from public.registrations x where x.id = pay.registration_id for update;
  if r.created_by = v_uid or private.can_act_for(r.participant_id) then
    return query select false, 'PROPRE_PAIEMENT'::text, null::text;
    return;
  end if;
  if pay.status <> 'declared' then
    return query select false, 'STATUT_INVALIDE'::text, null::text;
    return;
  end if;
  if p_decision not in ('confirm', 'reject', 'needs_info') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;
  select e.organization_id into v_org from public.events e where e.id = pay.event_id;

  if p_decision in ('reject', 'needs_info') then
    if char_length(v_note) < 5 or char_length(v_note) > 500 then
      return query select false, 'MOTIF_REQUIS'::text, null::text;
      return;
    end if;
    perform set_config('app.payment_transition', 'on', true);
    update public.payments
       set status = (case when p_decision = 'reject' then 'rejected' else 'needs_info' end)::public.payment_status,
           verified_by = v_uid, verified_at = now(), decision_note = v_note
     where id = pay.id;
    perform set_config('app.payment_transition', 'off', true);
    perform private.write_audit('finance', 'payment.' || p_decision, 'payment', pay.id::text, jsonb_build_object('status', pay.status),
      jsonb_build_object('status', case when p_decision = 'reject' then 'rejected' else 'needs_info' end, 'note', left(v_note, 300)), v_org);
    -- A refused transfer: the participant gets a new window to declare the right one (the seat stays meanwhile).
    if p_decision = 'reject' then
      perform private.set_hold(r.id, private.manual_deadline(pay.event_id), 'payment_rejected');
    end if;
    perform private.queue_notification(case when p_decision = 'reject' then 'payment.rejected' else 'payment.needs_info' end,
      pay.id::text || ':' || pay.declaration_count, r.id, jsonb_build_object('reason', v_note), array['email']::text[], true, true);
    return query select true, 'OK'::text, p_decision;
    return;
  end if;

  if p_received is null or p_received < 0 or p_received > 10000000 then
    return query select false, 'MONTANT_REQUIS'::text, null::text;
    return;
  end if;
  if p_received = 0 then
    return query select false, 'MONTANT_REQUIS'::text, null::text;
    return;
  end if;
  if p_received <> pay.amount_fcfa and not p_accept_difference then
    return query select false, 'MONTANT_DIFFERENT'::text, null::text;
    return;
  end if;

  perform set_config('app.payment_transition', 'on', true);
  update public.payments set verified_by = v_uid, verified_at = now(), decision_note = nullif(v_note, '') where id = pay.id;
  perform set_config('app.payment_transition', 'off', true);

  if p_received >= pay.amount_fcfa then
    -- The whole amount (or more): the P07 path, which pays the file, issues the receipt and notifies.
    select s.decision into v_decision
      from private.settle_core(pay.unique_reference, 'success', p_received, 'XAF', null, 'manual', true) s;
    perform private.write_audit('finance', 'payment.manual_confirmed', 'payment', pay.id::text, jsonb_build_object('status', 'declared'),
      jsonb_build_object('decision', v_decision, 'received_fcfa', p_received, 'expected_fcfa', pay.amount_fcfa), v_org);
    return query select true, 'OK'::text, (case when p_received > pay.amount_fcfa then 'surplus' else v_decision end);
    return;
  end if;

  -- Partial: what was received is confirmed and receipted; the balance is a new manual payment.
  perform private.transition_payment(pay.id, 'confirmed', null, null, false, false, p_received);
  perform private.issue_receipt(pay.id);
  v_deadline := greatest(r.reserved_until, private.manual_deadline(pay.event_id));
  insert into public.payments (registration_id, event_id, mode, amount_fcfa, unique_reference, expires_at, status, created_by)
  values (r.id, pay.event_id, 'manual', pay.amount_fcfa - p_received, private.new_manual_reference(), v_deadline,
          'awaiting_payment', v_uid)
  returning id into v_balance_id;
  perform private.write_audit('finance', 'payment.partial', 'payment', pay.id::text, jsonb_build_object('status', 'declared'),
    jsonb_build_object('received_fcfa', p_received, 'expected_fcfa', pay.amount_fcfa, 'balance_payment', v_balance_id), v_org);
  perform private.queue_notification('payment.instructions', v_balance_id::text, r.id,
    jsonb_build_object('until', v_deadline, 'amount', pay.amount_fcfa - p_received), array['email']::text[], true, true);
  return query select true, 'OK'::text, 'partial'::text;
end $$;
revoke all on function public.verify_manual_payment(uuid, text, integer, text, boolean) from public, anon;
grant execute on function public.verify_manual_payment(uuid, text, integer, text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- payment_proofs: the optional screenshot. Written by the server only (checked bytes, random name); read by the owner
-- and the event's checkers through a 5-minute signed link made by the server.
-- ---------------------------------------------------------------------
create table public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  storage_path text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{32}\.(jpg|png|webp)$'),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 1048576),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);
create index payment_proofs_payment_idx on public.payment_proofs (payment_id, created_at desc);
alter table public.payment_proofs enable row level security;
revoke all on public.payment_proofs from anon, authenticated;
grant select on public.payment_proofs to authenticated;
create policy payment_proofs_select_owner on public.payment_proofs for select to authenticated
  using (exists (select 1 from public.payments p join public.registrations r on r.id = p.registration_id
                  where p.id = payment_proofs.payment_id
                    and (r.created_by = (select auth.uid()) or private.can_act_for(r.participant_id))));
create policy payment_proofs_select_staff on public.payment_proofs for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_proofs.payment_id
                  and (private.is_event_staff(p.event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin())));

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('payment-proofs', 'payment-proofs', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
  end if;
end $$;

-- Called by the server after its own checks (magic bytes, size), with the service key.
create function public.record_payment_proof(p_payment_id uuid, p_user_id uuid, p_path text, p_content_type text, p_size integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pay public.payments;
  r public.registrations;
  v_id uuid;
begin
  select * into pay from public.payments x where x.id = p_payment_id;
  if not found or pay.mode <> 'manual' or pay.status not in ('awaiting_payment', 'declared', 'needs_info', 'rejected') then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into r from public.registrations x where x.id = pay.registration_id;
  if r.created_by <> p_user_id and not exists (
       select 1 from public.guardian_links g where g.participant_id = r.participant_id and g.guardian_id = p_user_id
          and g.status in ('verified', 'pending_verification'))
     and not exists (select 1 from public.participants pt where pt.id = r.participant_id and (pt.account_id = p_user_id or pt.profile_id = p_user_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.payment_proofs f where f.payment_id = pay.id) >= 5 then
    raise exception 'too_many_proofs' using errcode = 'P0001';
  end if;
  insert into public.payment_proofs (payment_id, storage_path, content_type, size_bytes, uploaded_by)
  values (pay.id, p_path, p_content_type, p_size, p_user_id) returning id into v_id;
  perform private.write_audit('finance', 'payment.proof_added', 'payment', pay.id::text, null, null,
    (select e.organization_id from public.events e where e.id = pay.event_id));
  return v_id;
end $$;
revoke all on function public.record_payment_proof(uuid, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.record_payment_proof(uuid, uuid, text, text, integer) to service_role;

-- The organizer's queue: declared payments of the events this account checks, oldest first, with what helps decide.
-- `same_sender` counts other files of the event declared from the same number (alert, not proof).
create function public.manual_payments_to_verify(p_event_id uuid default null, p_operator text default null, p_limit integer default 50)
returns table (
  payment_id uuid, event_id uuid, event_name text, registration_id uuid, participant_name text, registration_status text,
  documents_ok boolean, amount_fcfa integer, operator text, payer_masked text, transaction_id text, declared_paid_at timestamptz,
  declared_at timestamptz, declaration_count integer, unique_reference text, has_proof boolean, same_sender integer, self_file boolean
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.event_id, e.name, r.id, pt.first_name || ' ' || pt.last_name, r.status::text,
         not exists (select 1 from public.documents d where d.registration_id = r.id and d.status in ('pending', 'rejected', 'uploading')),
         p.amount_fcfa, p.operator, p.payer_masked, p.transaction_id, p.declared_paid_at, p.declared_at, p.declaration_count,
         p.unique_reference,
         exists (select 1 from public.payment_proofs f where f.payment_id = p.id),
         (select count(distinct o.registration_id)::integer from public.payments o
           where o.event_id = p.event_id and o.sender_hash = p.sender_hash and o.registration_id <> p.registration_id),
         (r.created_by = auth.uid() or private.can_act_for(r.participant_id))
    from public.payments p
    join public.events e on e.id = p.event_id
    join public.registrations r on r.id = p.registration_id
    join public.participants pt on pt.id = r.participant_id
   where p.status = 'declared' and p.mode = 'manual'
     and (p_event_id is null or p.event_id = p_event_id)
     and (p_operator is null or p.operator = p_operator)
     and (private.is_event_staff(p.event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin())
   order by p.declared_at asc
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;
revoke all on function public.manual_payments_to_verify(uuid, text, integer) from public, anon;
grant execute on function public.manual_payments_to_verify(uuid, text, integer) to authenticated;

-- ---------------------------------------------------------------------
-- Receipts: verification code, frozen labels, voiding. Numbering stays per event and without gap (Richard, 14/12).
-- ---------------------------------------------------------------------
create function private.new_receipt_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_code text := '';
  v_bytes bytea := extensions.gen_random_bytes(12);
begin
  for i in 0..11 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
  end loop;
  return v_code;
end $$;
revoke all on function private.new_receipt_code() from public;

create function private.receipt_snapshot(p_payment_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'participant', pt.first_name || ' ' || pt.last_name,
    'event', e.name,
    'venue', e.venue,
    'organization', o.name,
    'category', c.label,
    'reference', p.unique_reference,
    'mode', p.mode,
    'operator', p.operator,
    'expected_fcfa', r.amount_fcfa,
    'mentions', s.receipt_mentions)
  from public.payments p
  join public.registrations r on r.id = p.registration_id
  join public.participants pt on pt.id = r.participant_id
  join public.events e on e.id = p.event_id
  join public.organizations o on o.id = e.organization_id
  left join public.categories c on c.id = r.category_id
  left join public.payment_settings s on s.organization_id = e.organization_id
  where p.id = p_payment_id
$$;
revoke all on function private.receipt_snapshot(uuid) from public;

alter table public.receipts
  add column verification_code text,
  add column snapshot jsonb,
  add column status text not null default 'issued' check (status in ('issued', 'voided')),
  add column void_reason text check (void_reason is null or char_length(void_reason) between 5 and 500),
  add column voided_at timestamptz,
  add column voided_by uuid references public.profiles (id) on delete restrict;
update public.receipts x set verification_code = private.new_receipt_code(), snapshot = private.receipt_snapshot(x.payment_id);
alter table public.receipts
  alter column verification_code set not null,
  alter column snapshot set not null,
  add constraint receipts_code_shape check (verification_code ~ '^[2-9A-HJKMNP-Z]{12}$'),
  add constraint receipts_void_shape check ((status = 'voided') = (voided_at is not null and void_reason is not null));
create unique index receipts_verification_code_key on public.receipts (verification_code);

-- A receipt is never deleted; only its voiding fields change, through void_receipt().
create function private.receipts_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'receipts are never deleted' using errcode = 'insufficient_privilege';
  end if;
  if (to_jsonb(new) - array['status', 'void_reason', 'voided_at', 'voided_by'])
     is distinct from (to_jsonb(old) - array['status', 'void_reason', 'voided_at', 'voided_by'])
     or old.status = 'voided' then
    raise exception 'receipt_is_fixed' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger receipts_guard before update or delete on public.receipts
  for each row execute function private.receipts_guard();

-- Same numbering as P07; the amount is what was really received, and the labels are frozen at issue.
create or replace function private.issue_receipt(p_payment_id uuid) returns integer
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
  insert into public.receipts (event_id, number, payment_id, registration_id, amount_fcfa, issued_by, verification_code, snapshot)
  values (pay.event_id, v_number, pay.id, pay.registration_id, coalesce(pay.received_amount_fcfa, pay.amount_fcfa), auth.uid(),
          private.new_receipt_code(), private.receipt_snapshot(pay.id));
  return v_number;
end $$;

create function public.void_receipt(p_receipt_id uuid, p_reason text) returns table (ok boolean, code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  rc public.receipts;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into rc from public.receipts x where x.id = p_receipt_id for update;
  if not found or not (private.is_event_staff(rc.event_id, array['finance']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if rc.status = 'voided' then
    return query select false, 'DEJA_ANNULE'::text;
    return;
  end if;
  if char_length(v_reason) not between 5 and 500 then
    return query select false, 'MOTIF_REQUIS'::text;
    return;
  end if;
  update public.receipts set status = 'voided', void_reason = v_reason, voided_at = now(), voided_by = v_uid where id = rc.id;
  perform private.write_audit('finance', 'receipt.voided', 'receipt', rc.id::text, jsonb_build_object('status', 'issued'),
    jsonb_build_object('status', 'voided', 'number', rc.number, 'reason', left(v_reason, 300)),
    (select e.organization_id from public.events e where e.id = rc.event_id));
  return query select true, 'OK'::text;
end $$;
revoke all on function public.void_receipt(uuid, text) from public, anon;
grant execute on function public.void_receipt(uuid, text) to authenticated;

-- Public check of a receipt (QR on the paper): no personal data, only what proves the paper is genuine. Rate limited by
-- the route that calls it with the service key.
create function public.verify_receipt(p_code text)
returns table (valid boolean, number integer, amount_fcfa integer, event_name text, issued_at timestamptz, voided boolean)
language sql stable security definer set search_path = '' as $$
  select x.status = 'issued', x.number, x.amount_fcfa, x.snapshot ->> 'event', x.issued_at, x.status = 'voided'
    from public.receipts x where x.verification_code = upper(trim(p_code))
$$;
revoke all on function public.verify_receipt(text) from public, anon, authenticated;
grant execute on function public.verify_receipt(text) to service_role;

-- ---------------------------------------------------------------------
-- Reminders (worker, every minute): a declaration unanswered for 24 hours (organizer), a transfer window that ran out
-- (participant). Same function as lot E1, with these two blocks added.
-- ---------------------------------------------------------------------
create or replace function public.notifications_queue_reminders(p_at timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_n integer := 0;
  v_kind text;
  v_missing text;
begin
  for r in
    select x.id, x.status, e.timezone,
           ((s.starts_at at time zone e.timezone)::date - (p_at at time zone e.timezone)::date) as days_left
      from public.registrations x
      join public.events e on e.id = x.event_id and e.status in ('public', 'private', 'closed')
      join public.event_sessions s on s.id = private.ticket_session_of(x.id)
     where x.status in ('pending_payment', 'paid', 'validated')
       and s.starts_at > p_at
       and extract(hour from (p_at at time zone e.timezone)) between 8 and 19
  loop
    v_kind := null;
    if r.status = 'validated' then
      if r.days_left between 0 and 1 then v_kind := 'reminder.j1'; end if;
    else
      if r.days_left between 2 and 3 then v_kind := 'reminder.j3';
      elsif r.days_left between 4 and 7 then v_kind := 'reminder.j7'; end if;
      v_missing := case when r.status = 'pending_payment' then 'payment' else 'documents' end;
    end if;
    if v_kind is not null and private.queue_notification(v_kind, r.id::text, r.id,
         case when v_kind = 'reminder.j1' then '{}'::jsonb else jsonb_build_object('missing', v_missing) end,
         array['sms', 'email']::text[], true, true) > 0 then
      v_n := v_n + 1;
    end if;
  end loop;

  for r in
    select x.id, x.event_id from public.registrations x
     where x.status = 'documents_review'
       and (select max(h.created_at) from public.registration_status_history h where h.registration_id = x.id) < p_at - interval '48 hours'
  loop
    perform private.notify_event_staff(r.event_id, array['document_verifier', 'event_manager']::public.app_role[],
      'organizer.registration_stale', r.id::text, '{}'::jsonb, 15);
  end loop;

  -- E2: a declared transfer nobody answered for 24 hours (once per declaration).
  for r in
    select p.id, p.event_id, p.declaration_count, p.amount_fcfa from public.payments p
     where p.status = 'declared' and p.mode = 'manual' and p.declared_at < p_at - interval '24 hours'
  loop
    perform private.notify_event_staff(r.event_id, array['finance', 'event_manager']::public.app_role[],
      'organizer.payment_declared', r.id::text || ':' || r.declaration_count || ':late', jsonb_build_object('amount', r.amount_fcfa, 'late', true), null);
  end loop;

  -- E2: the window to transfer ran out (computed from the hold, nothing is written on the payment).
  for r in
    select p.id, p.registration_id from public.payments p
      join public.registrations x on x.id = p.registration_id
     where p.mode = 'manual' and p.status in ('awaiting_payment', 'rejected', 'needs_info')
       and x.reserved_until <= p_at and x.reserved_until > p_at - interval '2 days'
  loop
    if private.queue_notification('payment.expired', r.id::text, r.registration_id, '{}'::jsonb,
         array['sms', 'email']::text[], true, true) > 0 then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;
