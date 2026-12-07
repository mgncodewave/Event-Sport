-- P07 (2/2): cash at the desk, closing by another person, refunds with double validation, Finance decisions.
--
-- T20  a refund above the threshold approved by one Finance account alone stays pending.
-- T21  the cash of an agent is never closed by that agent.
-- Doc 09 §8.3: numbered receipts, closing with a contradictory count, complicit refund (double validation, manager
-- notified, daily cap), cash embezzlement (every receipt is a row; the count is compared with the book).

-- ---------------------------------------------------------------------
-- Finance parameters (threshold of double validation, daily cap, cash gap alert). The manager of the organization sets them.
-- ---------------------------------------------------------------------
create function public.set_payment_settings(
  p_organization_id uuid,
  p_double_validation_fcfa integer,
  p_daily_cap_fcfa integer,
  p_cash_gap_alert_fcfa integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_before jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not (private.has_org_role(p_organization_id, array['event_manager']::public.app_role[]) or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select to_jsonb(s) - 'updated_by' - 'updated_at' into v_before from public.payment_settings s where s.organization_id = p_organization_id;
  insert into public.payment_settings (organization_id, refund_double_validation_fcfa, refund_daily_cap_fcfa, cash_gap_alert_fcfa, updated_by)
  values (p_organization_id, p_double_validation_fcfa, p_daily_cap_fcfa, p_cash_gap_alert_fcfa, v_uid)
  on conflict (organization_id) do update
    set refund_double_validation_fcfa = excluded.refund_double_validation_fcfa,
        refund_daily_cap_fcfa = excluded.refund_daily_cap_fcfa,
        cash_gap_alert_fcfa = excluded.cash_gap_alert_fcfa,
        updated_by = v_uid, updated_at = now();
  perform private.write_audit('finance', 'payment.settings_changed', 'organization', p_organization_id::text, v_before,
    jsonb_build_object('refund_double_validation_fcfa', p_double_validation_fcfa, 'refund_daily_cap_fcfa', p_daily_cap_fcfa,
                       'cash_gap_alert_fcfa', p_cash_gap_alert_fcfa), p_organization_id);
end $$;
revoke all on function public.set_payment_settings(uuid, integer, integer, integer) from public, anon;
grant execute on function public.set_payment_settings(uuid, integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------------
-- Cash desk (S15)
-- ---------------------------------------------------------------------

-- The short code a participant shows at the desk (printed on the reservation): the last 8 characters of the file's identifier.
create function private.desk_code(p_registration_id uuid) returns text
language sql immutable set search_path = '' as $$
  select upper(substr(replace(p_registration_id::text, '-', ''), 25, 8))
$$;

-- Finding a file to collect: by its desk code, or by the start of a name. Staff of the desk only, ten answers at most,
-- and only what the agent needs to hand over the right receipt (first name, initial, category, amount, state).
create function public.desk_lookup(p_event_id uuid, p_query text)
returns table (registration_id uuid, desk_code text, participant_label text, category_label text, amount_fcfa integer, status public.registration_status, reserved_until timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_q text := lower(trim(coalesce(p_query, '')));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not private.is_event_staff(p_event_id, array['door_agent', 'finance', 'event_manager']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(v_q) < 3 then
    return;
  end if;
  return query
    select r.id, private.desk_code(r.id),
           p.first_name || ' ' || left(p.last_name, 1) || '.', c.label, r.amount_fcfa, r.status, r.reserved_until
      from public.registrations r
      join public.participants p on p.id = r.participant_id
      join public.categories c on c.id = r.category_id
     where r.event_id = p_event_id
       and r.status in ('reserved_cash', 'pending_payment', 'expired')
       and (lower(private.desk_code(r.id)) = v_q or lower(p.last_name) like v_q || '%' or lower(p.first_name) like v_q || '%')
     order by r.updated_at desc
     limit 10;
end $$;
revoke all on function public.desk_lookup(uuid, text) from public, anon;
grant execute on function public.desk_lookup(uuid, text) to authenticated;

create function public.open_cash_session(p_event_id uuid)
returns table (ok boolean, code text, session_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.cash_sessions;
  v_id uuid;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not private.is_event_staff(p_event_id, array['door_agent', 'finance', 'event_manager']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into s from public.cash_sessions x where x.agent_id = v_uid and x.closed_at is null;
  if found then
    -- Already open: the same one is returned; one open at another event must be closed first.
    return query select (s.event_id = p_event_id), (case when s.event_id = p_event_id then 'OK' else 'AUTRE_CAISSE_OUVERTE' end)::text, s.id;
    return;
  end if;
  insert into public.cash_sessions (event_id, agent_id) values (p_event_id, v_uid) returning id into v_id;
  select e.organization_id into v_org from public.events e where e.id = p_event_id;
  perform private.write_audit('finance', 'cash.session_opened', 'cash_session', v_id::text, null, null, v_org);
  return query select true, 'OK'::text, v_id;
end $$;
revoke all on function public.open_cash_session(uuid) from public, anon;
grant execute on function public.open_cash_session(uuid) to authenticated;

-- Collecting cash: the amount is the file's, never typed. The payment, the file, the numbered receipt: one transaction.
create function public.record_cash_payment(p_registration_id uuid)
returns table (ok boolean, code text, payment_id uuid, receipt_number integer, amount_fcfa integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.cash_sessions;
  r public.registrations;
  mobile public.payments;
  v_plan text;
  v_id uuid;
  v_ref text;
  v_decision text;
  v_receipt integer;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into s from public.cash_sessions x where x.agent_id = v_uid and x.closed_at is null;
  if not found then
    return query select false, 'AUCUNE_CAISSE'::text, null::uuid, null::integer, null::integer;
    return;
  end if;
  if not private.is_event_staff(s.event_id, array['door_agent', 'finance', 'event_manager']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into r from public.registrations x where x.id = p_registration_id for update;
  if not found or r.event_id <> s.event_id then
    return query select false, 'DOSSIER_INCONNU'::text, null::uuid, null::integer, null::integer;
    return;
  end if;
  if r.status in ('paid', 'documents_review', 'rejected', 'validated', 'present') then
    return query select false, 'DEJA_PAYE'::text, null::uuid, null::integer, null::integer;
    return;
  end if;
  if r.amount_fcfa = 0 then
    return query select false, 'GRATUIT'::text, null::uuid, null::integer, null::integer;
    return;
  end if;
  if exists (select 1 from public.payments x where x.registration_id = r.id and x.status = 'mismatch') then
    return query select false, 'ECART_EN_COURS'::text, null::uuid, null::integer, null::integer;
    return;
  end if;
  -- A request is waiting on the participant's phone: collecting cash now could make them pay twice.
  select * into mobile from public.payments x where x.registration_id = r.id and x.status = 'pending';
  if found then
    if mobile.expires_at > now() then
      return query select false, 'PAIEMENT_EN_COURS'::text, null::uuid, null::integer, null::integer;
      return;
    end if;
    perform private.transition_payment(mobile.id, 'expired');
  end if;
  v_plan := private.registration_credit_plan(r);
  if v_plan = 'no_seat' then
    return query select false, 'PLACE_INDISPONIBLE'::text, null::uuid, null::integer, null::integer;
    return;
  elsif v_plan not in ('hold', 'seat') then
    return query select false, 'STATUT_INVALIDE'::text, null::uuid, null::integer, null::integer;
    return;
  end if;

  insert into public.payments (registration_id, event_id, mode, amount_fcfa, cash_session_id, received_by, created_by)
  values (r.id, r.event_id, 'cash', r.amount_fcfa, s.id, v_uid, v_uid)
  returning id, unique_reference into v_id, v_ref;
  select d.decision into v_decision from private.settle_core(v_ref, 'success', r.amount_fcfa, 'XAF', null, 'cash') d;
  if v_decision not in ('confirmed', 'late_credited') then
    raise exception 'cash_not_credited' using errcode = 'P0001', detail = v_decision;
  end if;
  select rc.number into v_receipt from public.receipts rc where rc.payment_id = v_id;
  select e.organization_id into v_org from public.events e where e.id = r.event_id;
  perform private.write_audit('finance', 'cash.collected', 'payment', v_id::text, null,
    jsonb_build_object('cash_session_id', s.id, 'amount_fcfa', r.amount_fcfa, 'receipt_number', v_receipt), v_org);
  return query select true, 'OK'::text, v_id, v_receipt, r.amount_fcfa;
end $$;
revoke all on function public.record_cash_payment(uuid) from public, anon;
grant execute on function public.record_cash_payment(uuid) to authenticated;

-- The book of a session: what the agent collected, receipt by receipt. The agent, Finance and the manager read it.
create function public.cash_session_book(p_session_id uuid)
returns table (receipt_number integer, payment_id uuid, amount_fcfa integer, collected_at timestamptz, participant_label text, desk_code text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.cash_sessions;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into s from public.cash_sessions x where x.id = p_session_id;
  if not found or not (s.agent_id = v_uid or private.is_finance_of_event(s.event_id) or private.can_manage_event(s.event_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
    select rc.number, p.id, p.amount_fcfa, p.confirmed_at,
           pa.first_name || ' ' || left(pa.last_name, 1) || '.', private.desk_code(p.registration_id)
      from public.payments p
      join public.receipts rc on rc.payment_id = p.id
      join public.registrations r on r.id = p.registration_id
      join public.participants pa on pa.id = r.participant_id
     where p.cash_session_id = s.id and p.status = 'confirmed'
     order by rc.number;
end $$;
revoke all on function public.cash_session_book(uuid) from public, anon;
grant execute on function public.cash_session_book(uuid) to authenticated;

-- The receipt to print (S15): its number, amount, date and the file it belongs to. Whoever collected it, Finance, the
-- manager and the payer read it; nobody else.
create function public.receipt_for_print(p_payment_id uuid)
returns table (number integer, event_name text, amount_fcfa integer, issued_at timestamptz, mode public.payment_mode,
               unique_reference text, participant_label text, category_label text, desk_code text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  pay public.payments;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into pay from public.payments x where x.id = p_payment_id;
  if not found or not (
       pay.received_by = v_uid
    or private.is_finance_of_event(pay.event_id) or private.can_manage_event(pay.event_id)
    or exists (select 1 from public.registrations r where r.id = pay.registration_id and (r.created_by = v_uid or private.can_act_for(r.participant_id)))) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
    select rc.number, ev.name, rc.amount_fcfa, rc.issued_at, pay.mode, pay.unique_reference,
           pa.first_name || ' ' || pa.last_name, c.label, private.desk_code(pay.registration_id)
      from public.receipts rc
      join public.events ev on ev.id = rc.event_id
      join public.registrations r on r.id = rc.registration_id
      join public.participants pa on pa.id = r.participant_id
      join public.categories c on c.id = r.category_id
     where rc.payment_id = pay.id;
end $$;
revoke all on function public.receipt_for_print(uuid) from public, anon;
grant execute on function public.receipt_for_print(uuid) to authenticated;

-- Closing the cash (T21): a count by someone else than the agent, compared with the book. The gap is kept, never hidden.
create function public.close_cash_session(p_session_id uuid, p_counted_fcfa integer, p_note text default null)
returns table (ok boolean, code text, expected_fcfa integer, counted_fcfa integer, gap_fcfa integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.cash_sessions;
  v_expected integer;
  v_gap integer;
  v_alert integer;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into s from public.cash_sessions x where x.id = p_session_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- The desk agents do not count the cash: Finance or the manager of the event does.
  if not (private.is_event_staff(s.event_id, array['finance', 'event_manager']::public.app_role[])) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select e.organization_id into v_org from public.events e where e.id = s.event_id;
  if s.agent_id = v_uid then
    perform private.write_audit('security', 'cash.close_refused_same_agent', 'cash_session', s.id::text, null, null, v_org);
    return query select false, 'CLOTURE_PAR_AUTRE'::text, null::integer, null::integer, null::integer;
    return;
  end if;
  if s.closed_at is not null then
    return query select false, 'DEJA_CLOTUREE'::text, s.expected_fcfa, s.counted_fcfa, s.counted_fcfa - s.expected_fcfa;
    return;
  end if;
  if p_counted_fcfa is null or p_counted_fcfa < 0 then
    raise exception 'invalid_count' using errcode = '22023';
  end if;
  select coalesce(sum(p.amount_fcfa), 0)::integer into v_expected
    from public.payments p where p.cash_session_id = s.id and p.status = 'confirmed';
  update public.cash_sessions set closed_at = now(), closed_by = v_uid, expected_fcfa = v_expected,
         counted_fcfa = p_counted_fcfa, note = nullif(left(trim(coalesce(p_note, '')), 500), '')
   where id = s.id;
  v_gap := p_counted_fcfa - v_expected;
  perform private.write_audit('finance', 'cash.session_closed', 'cash_session', s.id::text, null,
    jsonb_build_object('expected_fcfa', v_expected, 'counted_fcfa', p_counted_fcfa, 'gap_fcfa', v_gap), v_org);
  select l.cash_gap_alert_fcfa into v_alert from private.payment_limits(s.event_id) l;
  if abs(v_gap) >= greatest(v_alert, 1) then
    perform private.notify_staff(s.event_id, array['finance', 'event_manager']::public.app_role[], 'cash.gap',
      jsonb_build_object('cash_session_id', s.id, 'gap_fcfa', v_gap));
  end if;
  return query select true, 'OK'::text, v_expected, p_counted_fcfa, v_gap;
end $$;
revoke all on function public.close_cash_session(uuid, integer, text) from public, anon;
grant execute on function public.close_cash_session(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------
-- Finance decisions on a payment (RG-08): a notification that never came, an amount that differs.
-- ---------------------------------------------------------------------
create function public.finance_settle_payment(p_payment_id uuid, p_action text, p_reason text, p_provider_ref text default null)
returns table (ok boolean, code text, decision text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  pay public.payments;
  v_reason text := trim(coalesce(p_reason, ''));
  v_ref text := nullif(trim(coalesce(p_provider_ref, '')), '');
  v_decision text;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into pay from public.payments x where x.id = p_payment_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.is_event_staff(pay.event_id, array['finance']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if pay.mode <> 'mobile_money' then
    return query select false, 'MODE_INVALIDE'::text, null::text;
    return;
  end if;
  if p_action not in ('confirm', 'fail') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  -- A manual decision always says why: the reason is the audit trail (doc 09 §8.4).
  if char_length(v_reason) < 10 then
    return query select false, 'MOTIF_REQUIS'::text, null::text;
    return;
  end if;
  select e.organization_id into v_org from public.events e where e.id = pay.event_id;

  if p_action = 'confirm' then
    if pay.status = 'confirmed' then
      return query select false, 'DEJA_CONFIRME'::text, null::text;
      return;
    end if;
    -- Money the aggregator never reported: Finance must have seen it in the operator's own portal (its reference).
    if pay.status in ('pending', 'expired', 'failed') and v_ref is null then
      return query select false, 'REFERENCE_REQUISE'::text, null::text;
      return;
    end if;
    select s.decision into v_decision from private.settle_core(pay.unique_reference, 'success', pay.amount_fcfa, 'XAF', v_ref, 'manual', true) s;
    perform private.write_audit('finance', 'payment.manual_confirm', 'payment', pay.id::text, jsonb_build_object('status', pay.status),
      jsonb_build_object('decision', v_decision, 'reason', left(v_reason, 300), 'received_fcfa', pay.received_amount_fcfa), v_org);
  else
    if pay.status not in ('pending', 'mismatch') then
      return query select false, 'STATUT_INVALIDE'::text, null::text;
      return;
    end if;
    perform private.transition_payment(pay.id, 'failed', null, 'finance_decision');
    v_decision := 'failed';
    -- What was received is owed back (the file stays unpaid).
    if pay.status = 'mismatch' and coalesce(pay.received_amount_fcfa, 0) > 0 then
      insert into public.refund_requests (payment_id, registration_id, event_id, amount_fcfa, reason, note, priority, requested_by)
      values (pay.id, pay.registration_id, pay.event_id, pay.received_amount_fcfa, 'amount_mismatch', left(v_reason, 500), true, v_uid)
      on conflict do nothing;
    end if;
    perform private.write_audit('finance', 'payment.manual_fail', 'payment', pay.id::text, jsonb_build_object('status', pay.status),
      jsonb_build_object('reason', left(v_reason, 300)), v_org);
  end if;
  insert into public.payment_journal (payment_id, kind, decision, raw)
  values (pay.id, 'manual', v_decision, jsonb_build_object('action', p_action, 'by', v_uid, 'reason', left(v_reason, 300), 'provider_ref', v_ref));
  return query select true, 'OK'::text, v_decision;
end $$;
revoke all on function public.finance_settle_payment(uuid, text, text, text) from public, anon;
grant execute on function public.finance_settle_payment(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Refunds (doc 09 §8.3). Only Finance acts; above the threshold two different accounts are needed; nobody approves what
-- they asked for; a daily cap holds whatever the approvers say; the transfer itself is made by hand and recorded here.
-- ---------------------------------------------------------------------
create function public.request_refund(p_payment_id uuid, p_reason public.refund_reason, p_note text default null, p_amount integer default null)
returns table (ok boolean, code text, refund_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  pay public.payments;
  r public.registrations;
  v_amount integer;
  v_id uuid;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into pay from public.payments x where x.id = p_payment_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.is_event_staff(pay.event_id, array['finance']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if pay.status <> 'confirmed' or pay.mode = 'free' then
    return query select false, 'STATUT_INVALIDE'::text, null::uuid;
    return;
  end if;
  -- A refund of a file that is still valid would leave the participant with their place AND their money.
  select * into r from public.registrations x where x.id = pay.registration_id;
  if pay.applied and r.status not in ('paid', 'cancelled') then
    return query select false, 'DOSSIER_ENCORE_VALIDE'::text, null::uuid;
    return;
  end if;
  v_amount := coalesce(p_amount, pay.received_amount_fcfa, pay.amount_fcfa);
  if v_amount <= 0 or v_amount > coalesce(pay.received_amount_fcfa, pay.amount_fcfa) then
    return query select false, 'MONTANT_INVALIDE'::text, null::uuid;
    return;
  end if;
  if exists (select 1 from public.refund_requests x where x.payment_id = pay.id and x.status <> 'rejected') then
    return query select false, 'DEJA_DEMANDE'::text, null::uuid;
    return;
  end if;
  insert into public.refund_requests (payment_id, registration_id, event_id, amount_fcfa, reason, note, requested_by)
  values (pay.id, pay.registration_id, pay.event_id, v_amount, p_reason, nullif(left(trim(coalesce(p_note, '')), 500), ''), v_uid)
  returning id into v_id;
  select e.organization_id into v_org from public.events e where e.id = pay.event_id;
  perform private.write_audit('finance', 'refund.requested', 'refund', v_id::text, null,
    jsonb_build_object('payment_id', pay.id, 'amount_fcfa', v_amount, 'reason', p_reason), v_org);
  return query select true, 'OK'::text, v_id;
end $$;
revoke all on function public.request_refund(uuid, public.refund_reason, text, integer) from public, anon;
grant execute on function public.request_refund(uuid, public.refund_reason, text, integer) to authenticated;

create function public.approve_refund(p_refund_id uuid)
returns table (ok boolean, code text, status public.refund_status)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  rr public.refund_requests;
  v_limit integer;
  v_cap integer;
  v_threshold integer;
  v_today integer;
  v_org uuid;
  v_final boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into rr from public.refund_requests x where x.id = p_refund_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.is_event_staff(rr.event_id, array['finance']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if rr.status not in ('requested', 'awaiting_second') then
    return query select false, 'DEJA_TRAITEE'::text, rr.status;
    return;
  end if;
  -- Nobody approves their own request (complicit refund, doc 09 §8.3).
  if rr.requested_by = v_uid then
    return query select false, 'DEMANDEUR_INTERDIT'::text, rr.status;
    return;
  end if;
  select l.double_validation_fcfa, l.daily_cap_fcfa into v_threshold, v_cap from private.payment_limits(rr.event_id) l;
  select e.organization_id into v_org from public.events e where e.id = rr.event_id;

  if rr.amount_fcfa > v_threshold and rr.status = 'requested' then
    -- Above the threshold: this is the first of two approvals (T20). The refund stays pending.
    update public.refund_requests set first_approver = v_uid, first_approved_at = now(), status = 'awaiting_second' where id = rr.id;
    perform private.write_audit('finance', 'refund.first_approval', 'refund', rr.id::text, null,
      jsonb_build_object('amount_fcfa', rr.amount_fcfa, 'threshold_fcfa', v_threshold), v_org);
    perform private.notify_staff(rr.event_id, array['event_manager', 'finance']::public.app_role[], 'refund.awaiting_second',
      jsonb_build_object('refund_id', rr.id, 'amount_fcfa', rr.amount_fcfa));
    return query select true, 'SECONDE_VALIDATION_REQUISE'::text, 'awaiting_second'::public.refund_status;
    return;
  end if;
  if rr.status = 'awaiting_second' and rr.first_approver = v_uid then
    return query select false, 'DOUBLE_VALIDATION_REQUISE'::text, rr.status;
    return;
  end if;

  -- Final approval: the daily cap (Libreville day, whole organization) holds whatever the approvers say.
  select coalesce(sum(x.amount_fcfa), 0)::integer into v_today
    from public.refund_requests x
    join public.events ev on ev.id = x.event_id
   where ev.organization_id = v_org and x.status in ('approved', 'refunded')
     and (coalesce(x.second_approved_at, x.first_approved_at) at time zone 'Africa/Libreville')::date = (now() at time zone 'Africa/Libreville')::date;
  if v_today + rr.amount_fcfa > v_cap then
    perform private.write_audit('finance', 'refund.cap_reached', 'refund', rr.id::text, null,
      jsonb_build_object('approved_today_fcfa', v_today, 'amount_fcfa', rr.amount_fcfa, 'cap_fcfa', v_cap), v_org);
    return query select false, 'PLAFOND_JOURNALIER'::text, rr.status;
    return;
  end if;
  if rr.status = 'requested' then
    update public.refund_requests set first_approver = v_uid, first_approved_at = now(), status = 'approved' where id = rr.id;
  else
    update public.refund_requests set second_approver = v_uid, second_approved_at = now(), status = 'approved' where id = rr.id;
  end if;
  v_final := true;
  perform private.write_audit('finance', 'refund.approved', 'refund', rr.id::text, null,
    jsonb_build_object('amount_fcfa', rr.amount_fcfa, 'double_validation', rr.amount_fcfa > v_threshold), v_org);
  -- The manager is told of every approved refund (doc 09 §8.3).
  perform private.notify_staff(rr.event_id, array['event_manager']::public.app_role[], 'refund.approved',
    jsonb_build_object('refund_id', rr.id, 'amount_fcfa', rr.amount_fcfa));
  return query select v_final, 'OK'::text, 'approved'::public.refund_status;
end $$;
revoke all on function public.approve_refund(uuid) from public, anon;
grant execute on function public.approve_refund(uuid) to authenticated;

create function public.reject_refund(p_refund_id uuid, p_note text)
returns table (ok boolean, code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  rr public.refund_requests;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into rr from public.refund_requests x where x.id = p_refund_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.is_event_staff(rr.event_id, array['finance']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if rr.status not in ('requested', 'awaiting_second') then
    return query select false, 'DEJA_TRAITEE'::text;
    return;
  end if;
  if char_length(trim(coalesce(p_note, ''))) < 5 then
    return query select false, 'MOTIF_REQUIS'::text;
    return;
  end if;
  update public.refund_requests set status = 'rejected', rejected_by = v_uid, rejected_at = now(), rejection_note = left(trim(p_note), 500)
   where id = rr.id;
  select e.organization_id into v_org from public.events e where e.id = rr.event_id;
  perform private.write_audit('finance', 'refund.rejected', 'refund', rr.id::text, null, null, v_org);
  return query select true, 'OK'::text;
end $$;
revoke all on function public.reject_refund(uuid, text) from public, anon;
grant execute on function public.reject_refund(uuid, text) to authenticated;

-- The transfer was made by hand in the operator's portal: its reference closes the request. A paid file is voided with it
-- (its ticket is revoked by the ticket module), so that the money and the place never both stay with the participant.
create function public.mark_refunded(p_refund_id uuid, p_reference text)
returns table (ok boolean, code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  rr public.refund_requests;
  pay public.payments;
  r public.registrations;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into rr from public.refund_requests x where x.id = p_refund_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.is_event_staff(rr.event_id, array['finance']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if rr.status <> 'approved' then
    return query select false, 'NON_APPROUVEE'::text;
    return;
  end if;
  if char_length(trim(coalesce(p_reference, ''))) < 3 then
    return query select false, 'REFERENCE_REQUISE'::text;
    return;
  end if;
  select * into pay from public.payments x where x.id = rr.payment_id;
  select * into r from public.registrations x where x.id = rr.registration_id for update;
  if pay.applied then
    if r.status = 'paid' then
      perform private.transition_registration(r.id, 'refunded', 'refund_paid');
    elsif r.status = 'cancelled' then
      perform private.transition_registration(r.id, 'refunded', 'refund_paid');
    else
      return query select false, 'DOSSIER_ENCORE_VALIDE'::text;
      return;
    end if;
  end if;
  update public.refund_requests set status = 'refunded', refunded_by = v_uid, refunded_at = now(), refund_reference = left(trim(p_reference), 120)
   where id = rr.id;
  select e.organization_id into v_org from public.events e where e.id = rr.event_id;
  perform private.write_audit('finance', 'refund.paid', 'refund', rr.id::text, null,
    jsonb_build_object('amount_fcfa', rr.amount_fcfa), v_org);
  perform private.notify_registration_owner(rr.registration_id, 'refund.paid', jsonb_build_object('refund_id', rr.id, 'amount_fcfa', rr.amount_fcfa));
  return query select true, 'OK'::text;
end $$;
revoke all on function public.mark_refunded(uuid, text) from public, anon;
grant execute on function public.mark_refunded(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Live follow-up (S08): the owner's browser hears about its payment's changes. It is a hint to ask the server again,
-- never a proof (SEC-15). Where the realtime publication does not exist (local tests), nothing happens.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'payments') then
    alter publication supabase_realtime add table public.payments;
  end if;
end $$;
