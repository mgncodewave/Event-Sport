-- E2: manual Airtel / Moov payment. The participant pays from their own phone to the organizer's number, then DECLARES it
-- (transaction id, optional proof); a person of the organizer's team checks it and confirms, refuses it or asks for more.
--
-- It reuses the P07 machinery rather than a second one (D-122): a manual payment is a `payments` row (mode mobile_money,
-- provider 'manual'), so the amount, the seat, the registration status, the numbered receipt and the refund rules are the
-- ones already tested. The finer state lives in `manual_payments`:
--     awaiting_payment = a file on hold with no declaration yet
--     declared | needs_info   -> payments.status 'pending'
--     confirmed               -> payments.status 'confirmed' (through settle_core: seat, receipt, notifications)
--     rejected                -> payments.status 'failed'
-- Guards: one transaction id is usable once per event and operator; the amount is the server's figure; nobody confirms a
-- payment they declared themselves; 5 declarations an hour per person; every step is audited (identifiers only).

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  operator text not null check (operator in ('airtel', 'moov')),
  -- The number the participant pays to, as printed for them. A payment destination is public by nature.
  receiver_number text not null check (char_length(receiver_number) between 8 and 24),
  holder_name text not null check (char_length(holder_name) between 2 and 80),
  instructions text check (instructions is null or char_length(instructions) <= 400),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (event_id, operator)
);
alter table public.payment_methods enable row level security;
revoke all on public.payment_methods from anon, authenticated;
grant select on public.payment_methods to authenticated;
create policy payment_methods_read on public.payment_methods for select to authenticated
  using (active or private.is_event_staff(event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin());

create table public.manual_payments (
  payment_id uuid primary key references public.payments (id) on delete restrict,
  event_id uuid not null references public.events (id) on delete restrict,
  operator text not null check (operator in ('airtel', 'moov')),
  transaction_id text not null check (transaction_id ~ '^[A-Za-z0-9]{6,24}$'),
  proof_path text check (proof_path is null or char_length(proof_path) between 10 and 200),
  state text not null default 'declared' check (state in ('declared', 'needs_info', 'rejected', 'confirmed')),
  review_note text check (review_note is null or char_length(review_note) between 3 and 300),
  declared_by uuid not null references public.profiles (id),
  declared_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint manual_review_shape check ((state in ('declared')) or reviewed_by is not null)
);
-- The same operator transaction can never pay two files (fraud: one screenshot, many declarations).
create unique index manual_payments_transaction_once on public.manual_payments (event_id, operator, upper(transaction_id));
create index manual_payments_queue_idx on public.manual_payments (event_id, state, declared_at);
alter table public.manual_payments enable row level security;
revoke all on public.manual_payments from anon, authenticated;
grant select on public.manual_payments to authenticated;
create policy manual_payments_read on public.manual_payments for select to authenticated
  using (declared_by = (select auth.uid())
         or private.is_event_staff(event_id, array['finance', 'event_manager']::public.app_role[])
         or private.is_platform_admin());

-- Receipts get a code anyone can check (the printed receipt carries it): a fake receipt does not verify.
alter table public.receipts
  add column verification_code text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
  check (verification_code ~ '^[0-9a-f]{12}$');
create unique index receipts_verification_code_key on public.receipts (verification_code);

-- Private bucket for proofs: no storage policy, files go through the server (service role) and are read through
-- 5-minute signed links after a role check.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf'];
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Organizer: payment methods of an event.
-- ---------------------------------------------------------------------
create function public.save_payment_method(
  p_event_id uuid, p_operator text, p_receiver_number text, p_holder_name text, p_instructions text, p_active boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_org uuid;
begin
  if not (private.is_event_staff(p_event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_operator not in ('airtel', 'moov') then
    raise exception 'invalid_operator' using errcode = '22023';
  end if;
  insert into public.payment_methods (event_id, operator, receiver_number, holder_name, instructions, active)
  values (p_event_id, p_operator, trim(p_receiver_number), trim(p_holder_name), nullif(trim(p_instructions), ''), coalesce(p_active, true))
  on conflict (event_id, operator) do update
    set receiver_number = excluded.receiver_number, holder_name = excluded.holder_name,
        instructions = excluded.instructions, active = excluded.active, updated_at = now()
  returning id into v_id;
  select organization_id into v_org from public.events where id = p_event_id;
  perform private.write_audit('finance', 'payment_method.saved', 'payment_method', v_id::text, null,
    jsonb_build_object('operator', p_operator, 'active', coalesce(p_active, true)), v_org);
  return v_id;
end $$;
revoke all on function public.save_payment_method(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.save_payment_method(uuid, text, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Participant: declare, then complete when asked.
-- ---------------------------------------------------------------------
create function public.declare_manual_payment(
  p_registration_id uuid, p_operator text, p_transaction_id text, p_payer_masked text default null, p_proof_path text default null
) returns table (ok boolean, code text, payment_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.registrations;
  v_id uuid;
  v_org uuid;
  v_tx text := upper(trim(coalesce(p_transaction_id, '')));
  v_until timestamptz := now() + interval '72 hours';
  s record;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_operator not in ('airtel', 'moov') then
    raise exception 'invalid_operator' using errcode = '22023';
  end if;
  if v_tx !~ '^[A-Z0-9]{6,24}$' then
    return query select false, 'TRANSACTION_INVALIDE'::text, null::uuid;
    return;
  end if;
  select * into r from public.registrations x where x.id = p_registration_id for update;
  if not found or not (r.created_by = v_uid or private.can_act_for(r.participant_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if r.status in ('paid', 'documents_review', 'rejected', 'validated', 'present') then
    return query select false, 'DEJA_PAYE'::text, null::uuid;
    return;
  end if;
  if r.status not in ('pending_payment', 'reserved_cash') or r.reserved_until <= now() or r.amount_fcfa = 0 then
    return query select false, 'STATUT_INVALIDE'::text, null::uuid;
    return;
  end if;
  if not exists (select 1 from public.payment_methods m where m.event_id = r.event_id and m.operator = p_operator and m.active) then
    return query select false, 'MODE_INDISPONIBLE'::text, null::uuid;
    return;
  end if;
  if p_proof_path is not null and p_proof_path not like (r.id::text || '/%') then
    raise exception 'invalid_proof_path' using errcode = '22023';
  end if;
  if (select count(*) from public.manual_payments mp where mp.declared_by = v_uid and mp.declared_at > now() - interval '1 hour') >= 5 then
    return query select false, 'TROP_DE_DEMANDES'::text, null::uuid;
    return;
  end if;
  if exists (select 1 from public.payments x where x.registration_id = r.id and x.status = 'pending')
     or exists (select 1 from public.payments x where x.registration_id = r.id and x.status = 'mismatch') then
    return query select false, 'DEJA_EN_COURS'::text, null::uuid;
    return;
  end if;
  if exists (select 1 from public.manual_payments mp where mp.event_id = r.event_id and mp.operator = p_operator and upper(mp.transaction_id) = v_tx) then
    return query select false, 'TRANSACTION_DEJA_UTILISEE'::text, null::uuid;
    return;
  end if;

  insert into public.payments (registration_id, event_id, mode, operator, amount_fcfa, provider, payer_masked, expires_at, created_by)
  values (r.id, r.event_id, 'mobile_money', p_operator, r.amount_fcfa, 'manual', left(p_payer_masked, 40), v_until, v_uid)
  returning id into v_id;
  insert into public.manual_payments (payment_id, event_id, operator, transaction_id, proof_path, declared_by)
  values (v_id, r.event_id, p_operator, v_tx, p_proof_path, v_uid);
  -- The seat is kept while the organizer checks: the hold follows the declaration (72 h), not the 15-minute push window.
  perform set_config('app.registration_transition', 'on', true);
  update public.registrations set reserved_until = greatest(reserved_until, v_until) where id = r.id;
  perform set_config('app.registration_transition', 'off', true);
  select organization_id into v_org from public.events where id = r.event_id;
  perform private.write_audit('finance', 'manual_payment.declared', 'payment', v_id::text, null,
    jsonb_build_object('operator', p_operator, 'amount_fcfa', r.amount_fcfa, 'has_proof', p_proof_path is not null), v_org);
  for s in
    select distinct m.profile_id from public.members m
     where m.organization_id = v_org and m.role in ('finance', 'event_manager')
       and (m.event_id is null or m.event_id = r.event_id) and (m.expires_at is null or m.expires_at > now())
  loop
    perform private.notify_profile(s.profile_id, 'inapp.organizer.payment_declared', 'mp-declared:' || v_id::text, 'organizer',
      'Paiement à vérifier', 'Un paiement de ' || r.amount_fcfa || ' FCFA a été déclaré. Vérifie-le puis confirme ou refuse.',
      '/staff/evenements/' || r.event_id::text || '/paiements-manuels', r.event_id, null);
  end loop;
  return query select true, 'OK'::text, v_id;
end $$;
revoke all on function public.declare_manual_payment(uuid, text, text, text, text) from public, anon;
grant execute on function public.declare_manual_payment(uuid, text, text, text, text) to authenticated;

create function public.complete_manual_payment(p_payment_id uuid, p_transaction_id text, p_proof_path text default null)
returns table (ok boolean, code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  mp public.manual_payments;
  pay public.payments;
  v_tx text := upper(trim(coalesce(p_transaction_id, '')));
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into mp from public.manual_payments where payment_id = p_payment_id for update;
  if not found or mp.declared_by <> v_uid then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into pay from public.payments where id = p_payment_id;
  if mp.state <> 'needs_info' or pay.status <> 'pending' then
    return query select false, 'STATUT_INVALIDE'::text;
    return;
  end if;
  if v_tx !~ '^[A-Z0-9]{6,24}$' then
    return query select false, 'TRANSACTION_INVALIDE'::text;
    return;
  end if;
  if p_proof_path is not null and p_proof_path not like (pay.registration_id::text || '/%') then
    raise exception 'invalid_proof_path' using errcode = '22023';
  end if;
  if upper(mp.transaction_id) <> v_tx and exists (
       select 1 from public.manual_payments o where o.event_id = mp.event_id and o.operator = mp.operator and upper(o.transaction_id) = v_tx) then
    return query select false, 'TRANSACTION_DEJA_UTILISEE'::text;
    return;
  end if;
  update public.manual_payments
     set transaction_id = v_tx, proof_path = coalesce(p_proof_path, proof_path), state = 'declared',
         review_note = null, updated_at = now()
   where payment_id = p_payment_id;
  select organization_id into v_org from public.events where id = mp.event_id;
  perform private.write_audit('finance', 'manual_payment.completed', 'payment', p_payment_id::text, null,
    jsonb_build_object('has_proof', p_proof_path is not null), v_org);
  return query select true, 'OK'::text;
end $$;
revoke all on function public.complete_manual_payment(uuid, text, text) from public, anon;
grant execute on function public.complete_manual_payment(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Organizer: queue and decision.
-- ---------------------------------------------------------------------
create function public.manual_payments_queue(p_event_id uuid)
returns table (
  payment_id uuid, registration_id uuid, person text, operator text, amount_fcfa integer, transaction_id text,
  payer_masked text, state text, declared_at timestamptz, has_proof boolean, review_note text, own boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_event_staff(p_event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select mp.payment_id, p.registration_id, pa.first_name || ' ' || left(pa.last_name, 1) || '.', mp.operator, p.amount_fcfa,
           mp.transaction_id, p.payer_masked, mp.state, mp.declared_at, mp.proof_path is not null, mp.review_note,
           mp.declared_by = auth.uid()
      from public.manual_payments mp
      join public.payments p on p.id = mp.payment_id
      join public.registrations r on r.id = p.registration_id
      join public.participants pa on pa.id = r.participant_id
     where mp.event_id = p_event_id
     order by (mp.state in ('declared')) desc, mp.declared_at desc
     limit 200;
end $$;
revoke all on function public.manual_payments_queue(uuid) from public, anon;
grant execute on function public.manual_payments_queue(uuid) to authenticated;

-- Where the proof file is, for the owner of the payment or the team of the event (the server then signs a 5-minute link).
create function public.manual_payment_proof_path(p_payment_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  mp public.manual_payments;
begin
  select * into mp from public.manual_payments where payment_id = p_payment_id;
  if not found or mp.proof_path is null then
    return null;
  end if;
  if mp.declared_by = auth.uid()
     or private.is_event_staff(mp.event_id, array['finance', 'event_manager']::public.app_role[])
     or private.is_platform_admin() then
    return mp.proof_path;
  end if;
  return null;
end $$;
revoke all on function public.manual_payment_proof_path(uuid) from public, anon;
grant execute on function public.manual_payment_proof_path(uuid) to authenticated;

create function public.review_manual_payment(p_payment_id uuid, p_decision text, p_note text default null)
returns table (ok boolean, code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  mp public.manual_payments;
  pay public.payments;
  reg public.registrations;
  v_org uuid;
  v_decision text;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into mp from public.manual_payments where payment_id = p_payment_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not (private.is_event_staff(mp.event_id, array['finance', 'event_manager']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_decision not in ('confirm', 'reject', 'needs_info') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;
  -- Nobody confirms or refuses a payment they declared themselves.
  if mp.declared_by = v_uid then
    return query select false, 'AUTO_VALIDATION_INTERDITE'::text;
    return;
  end if;
  if mp.state <> 'declared' then
    return query select false, 'DEJA_TRAITE'::text;
    return;
  end if;
  if p_decision in ('reject', 'needs_info') and (v_note is null or char_length(v_note) < 3 or char_length(v_note) > 300) then
    return query select false, 'MOTIF_REQUIS'::text;
    return;
  end if;
  select * into pay from public.payments where id = p_payment_id;
  select * into reg from public.registrations where id = pay.registration_id;
  select organization_id into v_org from public.events where id = mp.event_id;
  v_owner := mp.declared_by;

  if p_decision = 'confirm' then
    select s.decision into v_decision
      from private.settle_core(pay.unique_reference, 'success', pay.amount_fcfa, 'XAF', 'manual:' || mp.transaction_id, 'manual', false) s;
    update public.manual_payments set state = 'confirmed', reviewed_by = v_uid, reviewed_at = now(), review_note = v_note, updated_at = now()
     where payment_id = p_payment_id;
    perform private.write_audit('finance', 'manual_payment.confirmed', 'payment', p_payment_id::text, jsonb_build_object('state', mp.state),
      jsonb_build_object('state', 'confirmed', 'decision', v_decision), v_org);
    perform private.notify_profile(v_owner, 'inapp.payment.confirmed', 'mp-state:' || p_payment_id::text || ':confirmed', 'payment',
      'Paiement confirmé', 'Ton paiement de ' || pay.amount_fcfa || ' FCFA est confirmé. Ton reçu est disponible.', '/inscriptions', mp.event_id, null);
  elsif p_decision = 'reject' then
    perform private.transition_payment(p_payment_id, 'failed', null, 'manual_rejected');
    update public.manual_payments set state = 'rejected', reviewed_by = v_uid, reviewed_at = now(), review_note = v_note, updated_at = now()
     where payment_id = p_payment_id;
    perform private.write_audit('finance', 'manual_payment.rejected', 'payment', p_payment_id::text, jsonb_build_object('state', mp.state),
      jsonb_build_object('state', 'rejected'), v_org);
    perform private.notify_profile(v_owner, 'inapp.payment.rejected', 'mp-state:' || p_payment_id::text || ':rejected', 'payment',
      'Paiement refusé', 'Ton paiement n''a pas pu être validé : ' || v_note, '/inscriptions', mp.event_id, null);
  else
    update public.manual_payments set state = 'needs_info', reviewed_by = v_uid, reviewed_at = now(), review_note = v_note, updated_at = now()
     where payment_id = p_payment_id;
    perform private.write_audit('finance', 'manual_payment.needs_info', 'payment', p_payment_id::text, jsonb_build_object('state', mp.state),
      jsonb_build_object('state', 'needs_info'), v_org);
    perform private.notify_profile(v_owner, 'inapp.payment.needs_info', 'mp-state:' || p_payment_id::text || ':needs_info:' || extract(epoch from now())::bigint::text,
      'payment', 'Informations à compléter', 'L''organisateur demande : ' || v_note, '/inscriptions', mp.event_id, null);
  end if;
  return query select true, 'OK'::text;
end $$;
revoke all on function public.review_manual_payment(uuid, text, text) from public, anon;
grant execute on function public.review_manual_payment(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Receipt checks (the server calls it with the service key and rate-limits it): the minimum, nothing about the person.
-- ---------------------------------------------------------------------
create function public.verify_receipt(p_code text)
returns table (valid boolean, receipt_number integer, event_name text, amount_fcfa integer, issued_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select true, r.number, e.name, r.amount_fcfa, r.issued_at
    from public.receipts r join public.events e on e.id = r.event_id
   where r.verification_code = lower(trim(p_code))
$$;
revoke all on function public.verify_receipt(text) from public, anon, authenticated;
grant execute on function public.verify_receipt(text) to service_role;
