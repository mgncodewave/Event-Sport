-- =====================================================================
-- Event Sport · P05 Registration and seat reservation
-- Registrations with a state machine enforced by the database, atomic seat
-- reservation (no over-booking: SEC-06), category and price computed by the
-- server only (SEC-05), consents stamped by the server, health data kept apart.
-- RLS pattern: docs/DECISIONS.md D-013. Decisions: D-065 to D-070.
-- =====================================================================

-- ---------------------------------------------------------------------
-- How long a seat is held for a payment at the desk (cash). Per event: a
-- column, not a constant (P05 task 6). The online hold is always 15 minutes (RG-04).
-- ---------------------------------------------------------------------
alter table public.events
  add column cash_hold_hours integer not null default 48 check (cash_hold_hours between 1 and 336);
grant insert (cash_hold_hours) on public.events to authenticated;
grant update (cash_hold_hours) on public.events to authenticated;

-- ---------------------------------------------------------------------
-- registrations: one file of one participant for one event (doc 02 §4.1).
-- Nothing here comes from the browser except identifiers and ticked boxes:
-- price, category and age are written by the functions below (SEC-05).
-- ---------------------------------------------------------------------
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  participant_id uuid not null references public.participants (id) on delete restrict,
  category_id uuid not null,
  -- Null = the whole event. A ticket per session is an open question (Q3): the column keeps RG-03 exact.
  session_id uuid,
  -- The account that started the file (the participant, or the parent for a child).
  created_by uuid not null references public.profiles (id) on delete restrict,
  status public.registration_status not null default 'draft',
  -- End of the hold while the file waits for a payment. Elapsed = expired, computed when read (RG-04).
  reserved_until timestamptz,
  -- Snapshot of what the server computed at the last check: amount due (RG-07) and age at the reference date.
  amount_fcfa integer not null check (amount_fcfa between 0 and 10000000),
  age_at_reference integer not null check (age_at_reference between 0 and 120),
  -- Acceptances, stamped by the server (M04-08, RG-15). The rules point at the exact version accepted.
  rules_id uuid references public.event_rules (id),
  rules_accepted_at timestamptz,
  consent_participation_at timestamptz,
  consent_image_at timestamptz,
  consent_health_at timestamptz,
  -- Same name and birth date already registered for this event (M04-06): flagged for staff, never blocking.
  duplicate_suspected boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, event_id) references public.categories (id, event_id) on delete restrict,
  foreign key (session_id, event_id) references public.event_sessions (id, event_id) on delete restrict,
  constraint registrations_hold_has_deadline check (status not in ('pending_payment', 'reserved_cash') or reserved_until is not null),
  constraint registrations_rules_pair check ((rules_id is null) = (rules_accepted_at is null))
);
-- RG-03: one active registration per participant, event and session. An expired file stays active: it can be resumed.
create unique index registrations_one_active on public.registrations
  (participant_id, event_id, coalesce(session_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status not in ('cancelled', 'refunded', 'abandoned');
create index registrations_category_idx on public.registrations (category_id, status);
create index registrations_creator_idx on public.registrations (created_by, updated_at desc);
create index registrations_participant_idx on public.registrations (participant_id);
create index registrations_event_idx on public.registrations (event_id);
create index registrations_holds_idx on public.registrations (reserved_until) where status in ('pending_payment', 'reserved_cash');
create trigger registrations_touch before update on public.registrations
  for each row execute function private.touch_updated_at();

-- Health information (doc 09 §10.3): optional, explicit consent, its own table so that no broad read ever reaches it.
-- Only the account that manages the participant reads it. Staff roles for it are decided with the console (P11).
create table public.registration_health (
  registration_id uuid primary key references public.registrations (id) on delete cascade,
  info text not null check (char_length(info) between 1 and 500),
  consent_at timestamptz not null,
  updated_at timestamptz not null default now()
);

-- Every status change, who made it and why (doc 01 §6). Written by the transition function only.
create table public.registration_status_history (
  id bigint generated always as identity primary key,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  from_status public.registration_status,
  to_status public.registration_status not null,
  actor_id uuid,
  reason text check (reason is null or char_length(reason) <= 200),
  created_at timestamptz not null default now()
);
create index registration_history_idx on public.registration_status_history (registration_id, id);

-- ---------------------------------------------------------------------
-- State machine (doc 01 §6). One list of allowed moves, enforced by the only function that changes a status.
-- Moves that belong to later phases (payment P07, documents P06, tickets P08) are already in the list:
-- the order of a file must not depend on which phase is deployed.
-- ---------------------------------------------------------------------
create function private.registration_transition_allowed(p_from public.registration_status, p_to public.registration_status)
returns boolean
language sql immutable set search_path = '' as $$
  select (p_from::text, p_to::text) in (
    ('draft', 'pending_payment'), ('draft', 'reserved_cash'), ('draft', 'abandoned'),
    ('pending_payment', 'paid'), ('pending_payment', 'expired'),
    ('reserved_cash', 'paid'), ('reserved_cash', 'expired'),
    ('expired', 'pending_payment'), ('expired', 'reserved_cash'),
    ('paid', 'documents_review'), ('paid', 'validated'), ('paid', 'refunded'),
    ('documents_review', 'validated'), ('documents_review', 'rejected'),
    ('rejected', 'documents_review'),
    ('validated', 'present'), ('validated', 'cancelled'),
    ('cancelled', 'refunded')
  )
$$;

-- A seat is taken by a paid file (documents in review or refused included) and by a live hold (RG-04).
create function private.registration_holds_seat(p_status public.registration_status, p_reserved_until timestamptz)
returns boolean
language sql stable set search_path = '' as $$
  select p_status in ('paid', 'documents_review', 'rejected', 'validated', 'present')
      or (p_status in ('pending_payment', 'reserved_cash') and p_reserved_until > now())
$$;

-- A hold that ran out reads as expired without waiting for any job (RG-04, P05 task 1).
create function private.registration_effective_status(p_status public.registration_status, p_reserved_until timestamptz)
returns public.registration_status
language sql stable set search_path = '' as $$
  select case when p_status in ('pending_payment', 'reserved_cash') and p_reserved_until <= now()
              then 'expired'::public.registration_status else p_status end
$$;

-- Seats taken in a category. Replaces the placeholder of P04: every screen and counter follows without a change.
create or replace function private.category_taken(p_category_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.registrations r
  where r.category_id = p_category_id and private.registration_holds_seat(r.status, r.reserved_until)
$$;

-- The one way a status changes: row locked, move checked against the list, history written, audited (identifiers only).
create function private.transition_registration(
  p_id uuid,
  p_to public.registration_status,
  p_reason text default null,
  p_reserved_until timestamptz default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
  v_org uuid;
begin
  select * into r from public.registrations where id = p_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.registration_transition_allowed(r.status, p_to) then
    raise exception 'invalid_transition' using errcode = 'P0001', detail = r.status::text || ' -> ' || p_to::text;
  end if;
  if p_to in ('pending_payment', 'reserved_cash') and p_reserved_until is null then
    raise exception 'reserved_until_required' using errcode = 'P0001';
  end if;
  perform set_config('app.registration_transition', 'on', true);
  update public.registrations
     set status = p_to,
         reserved_until = case when p_to in ('pending_payment', 'reserved_cash') then p_reserved_until else null end
   where id = p_id;
  perform set_config('app.registration_transition', 'off', true);
  insert into public.registration_status_history (registration_id, from_status, to_status, actor_id, reason)
  values (p_id, r.status, p_to, auth.uid(), p_reason);
  select e.organization_id into v_org from public.events e where e.id = r.event_id;
  perform private.write_audit('registrations', 'registration.status_changed', 'registration', p_id::text,
    jsonb_build_object('status', r.status), jsonb_build_object('status', p_to), v_org);
end $$;
revoke all on function private.transition_registration(uuid, public.registration_status, text, timestamptz) from public;
grant execute on function private.transition_registration(uuid, public.registration_status, text, timestamptz) to service_role;

-- No status is ever written by anything but the transition function, and a file never changes owner or event.
create function private.registrations_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_open boolean := coalesce(current_setting('app.registration_transition', true), 'off') = 'on';
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' and not v_open then
      raise exception 'status_change_forbidden' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.status is distinct from old.status and not v_open then
    raise exception 'status_change_forbidden' using errcode = 'P0001';
  end if;
  if new.event_id is distinct from old.event_id
     or new.participant_id is distinct from old.participant_id
     or new.created_by is distinct from old.created_by then
    raise exception 'registration_locked_field' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger registrations_guard before insert or update on public.registrations
  for each row execute function private.registrations_guard();

-- ---------------------------------------------------------------------
-- A category cannot be removed or reshaped under people who already hold a seat in it.
-- ---------------------------------------------------------------------
create function private.categories_registration_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.registrations r where r.category_id = old.id
               and r.status not in ('draft', 'abandoned', 'expired')) then
      raise exception 'category_has_registrations' using errcode = 'P0001';
    end if;
    -- Files that never took a seat only point at it: they go with it.
    delete from public.registrations r where r.category_id = old.id and r.status in ('draft', 'abandoned', 'expired');
    return old;
  end if;
  if (new.age_min is distinct from old.age_min or new.age_max is distinct from old.age_max or new.sex is distinct from old.sex)
     and exists (select 1 from public.registrations r where r.category_id = old.id
                 and private.registration_holds_seat(r.status, r.reserved_until)) then
    raise exception 'category_locked_by_registrations' using errcode = 'P0001';
  end if;
  if new.quota < old.quota and new.quota < private.category_taken(old.id) then
    raise exception 'quota_below_registrations' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger categories_registration_guard before update or delete on public.categories
  for each row execute function private.categories_registration_guard();

-- ---------------------------------------------------------------------
-- Who may register whom (RG-02, SEC-04, SEC-05). A minor is registered by a linked guardian, an adult by themself.
-- Anything else answers "not found": nothing tells a stranger that the participant exists.
-- ---------------------------------------------------------------------
create function private.assert_can_register(p_participant_id uuid) returns public.participants
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  p public.participants;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into p from public.participants where id = p_participant_id;
  -- The account that created a participant record may know it exists even without a link (it is told what is missing).
  if not found or not (private.can_act_for(p_participant_id) or p.account_id = v_uid) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if private.is_minor(p.birth_date) then
    if not exists (select 1 from public.guardian_links g
                   where g.participant_id = p.id and g.guardian_id = v_uid and g.status in ('pending_verification', 'verified')) then
      raise exception 'guardian_required' using errcode = 'P0001';
    end if;
  elsif p.profile_id is distinct from v_uid then
    raise exception 'adult_registers_self' using errcode = 'P0001';
  end if;
  return p;
end $$;
revoke all on function private.assert_can_register(uuid) from public;
grant execute on function private.assert_can_register(uuid) to authenticated, service_role;

-- Categories this participant can register in for this event, with the price and the seats left (all computed here).
-- Only events that accept registrations are answered: nothing about a draft leaks through this door.
create function public.eligible_categories(p_event_id uuid, p_participant_id uuid)
returns table (category_id uuid, label text, price_fcfa integer, age integer, remaining integer, is_open boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.participants;
begin
  p := private.assert_can_register(p_participant_id);
  if not exists (select 1 from public.events e where e.id = p_event_id and e.status in ('public', 'private')) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
    select c.id, c.label, c.price_fcfa, cc.age,
           greatest(c.quota - private.category_taken(c.id), 0)::integer,
           (c.registration_deadline is null or now() < c.registration_deadline)
    from public.compute_category(p_event_id, p.birth_date, p.sex) cc
    join public.categories c on c.id = cc.category_id
    order by c.position, c.label;
end $$;
revoke all on function public.eligible_categories(uuid, uuid) from public, anon;
grant execute on function public.eligible_categories(uuid, uuid) to authenticated;

-- Starts a file (draft), or returns the one that is already there and can be resumed. The price is the category's.
create function public.create_registration(p_event_id uuid, p_participant_id uuid, p_category_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  p public.participants;
  e public.events;
  c public.categories;
  v_age integer;
  v_id uuid;
  v_existing public.registrations;
begin
  p := private.assert_can_register(p_participant_id);
  select * into e from public.events where id = p_event_id and status in ('public', 'private');
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if public.event_registration_state(p_event_id) <> 'open' then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  select * into v_existing from public.registrations
   where participant_id = p.id and event_id = p_event_id and session_id is null
     and status not in ('cancelled', 'refunded', 'abandoned');
  if found then
    if v_existing.status in ('draft', 'pending_payment', 'reserved_cash', 'expired') then
      return v_existing.id; -- resume what is there instead of piling up files
    end if;
    raise exception 'already_registered' using errcode = 'P0001', detail = v_existing.id::text;
  end if;
  select cc.age into v_age from public.compute_category(p_event_id, p.birth_date, p.sex) cc where cc.category_id = p_category_id;
  if not found then
    raise exception 'category_not_eligible' using errcode = 'P0001';
  end if;
  select * into c from public.categories where id = p_category_id and event_id = p_event_id;
  if c.registration_deadline is not null and now() >= c.registration_deadline then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  if not (select r.allowed from public.rate_limit_consume('registration_draft_1h', v_uid::text, 20, 3600) r) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.registrations (event_id, participant_id, category_id, created_by, amount_fcfa, age_at_reference, duplicate_suspected)
  values (p_event_id, p.id, c.id, v_uid, c.price_fcfa, v_age,
          exists (select 1 from public.registrations o join public.participants q on q.id = o.participant_id
                  where o.event_id = p_event_id and q.id <> p.id
                    and o.status not in ('cancelled', 'refunded', 'abandoned')
                    and lower(q.first_name) = lower(p.first_name) and lower(q.last_name) = lower(p.last_name)
                    and q.birth_date = p.birth_date))
  returning id into v_id;
  insert into public.registration_status_history (registration_id, from_status, to_status, actor_id, reason)
  values (v_id, null, 'draft', v_uid, 'created');
  perform private.write_audit('registrations', 'registration.created', 'registration', v_id::text, null, null, e.organization_id);
  return v_id;
exception when unique_violation then
  -- Two taps at once: the second one finds the file the first one made.
  select r.id into v_id from public.registrations r
   where r.participant_id = p_participant_id and r.event_id = p_event_id and r.session_id is null
     and r.status not in ('cancelled', 'refunded', 'abandoned');
  if v_id is null then
    raise;
  end if;
  return v_id;
end $$;
revoke all on function public.create_registration(uuid, uuid, uuid) from public, anon;
grant execute on function public.create_registration(uuid, uuid, uuid) to authenticated;

-- Saves the steps of a draft: category, acceptances, health information. Each box is a bare yes or no; the date and
-- the version of the rules are written here. Unticking removes the consent (and the health text with it).
create function public.save_registration_draft(
  p_registration_id uuid,
  p_category_id uuid,
  p_accept_rules boolean,
  p_consent_participation boolean,
  p_consent_image boolean,
  p_consent_health boolean,
  p_health_info text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
  p public.participants;
  c public.categories;
  v_age integer;
  v_rules uuid;
  v_health text := nullif(btrim(coalesce(p_health_info, '')), '');
begin
  select * into r from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  p := private.assert_can_register(r.participant_id);
  -- An expired file holds no seat: the acceptances can be given again before taking a new hold (e.g. new rules).
  if r.status not in ('draft', 'expired') then
    raise exception 'not_a_draft' using errcode = 'P0001';
  end if;
  if v_health is not null and char_length(v_health) > 500 then
    raise exception 'health_info_too_long' using errcode = '22001';
  end if;
  select cc.age into v_age from public.compute_category(r.event_id, p.birth_date, p.sex) cc where cc.category_id = p_category_id;
  if not found then
    raise exception 'category_not_eligible' using errcode = 'P0001';
  end if;
  select * into c from public.categories where id = p_category_id and event_id = r.event_id;
  select er.id into v_rules from public.event_rules er where er.event_id = r.event_id and er.is_active;
  update public.registrations set
    category_id = c.id,
    amount_fcfa = c.price_fcfa,
    age_at_reference = v_age,
    rules_id = case when p_accept_rules then v_rules else null end,
    rules_accepted_at = case when p_accept_rules and v_rules is not null
                             then case when r.rules_id = v_rules then coalesce(r.rules_accepted_at, now()) else now() end end,
    consent_participation_at = case when p_consent_participation and private.is_minor(p.birth_date)
                                    then coalesce(r.consent_participation_at, now()) end,
    consent_image_at = case when p_consent_image then coalesce(r.consent_image_at, now()) end,
    consent_health_at = case when p_consent_health and v_health is not null then coalesce(r.consent_health_at, now()) end
  where id = r.id;
  if p_consent_health and v_health is not null then
    insert into public.registration_health (registration_id, info, consent_at)
    values (r.id, v_health, now())
    on conflict (registration_id) do update set info = excluded.info, updated_at = now();
  else
    delete from public.registration_health where registration_id = r.id;
  end if;
end $$;
revoke all on function public.save_registration_draft(uuid, uuid, boolean, boolean, boolean, boolean, text) from public, anon;
grant execute on function public.save_registration_draft(uuid, uuid, boolean, boolean, boolean, boolean, text) to authenticated;

-- A draft (or an expired file) moves to another category the person is eligible for, e.g. when the first one is full.
-- Only the category follows: the price and the age come from the database again (SEC-05, T07), and the acceptances
-- already given are kept. A file that holds a seat does not move: it would free and take seats at the same time.
create function public.change_registration_category(p_registration_id uuid, p_category_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
  p public.participants;
  c public.categories;
  v_age integer;
begin
  select * into r from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  p := private.assert_can_register(r.participant_id);
  if r.status in ('pending_payment', 'reserved_cash') and r.reserved_until <= now() then
    perform private.transition_registration(r.id, 'expired', 'hold_elapsed'); -- the lapsed hold is recorded, as in reserve_place
    r.status := 'expired';
  end if;
  if r.status not in ('draft', 'expired') then
    raise exception 'not_a_draft' using errcode = 'P0001';
  end if;
  select cc.age into v_age from public.compute_category(r.event_id, p.birth_date, p.sex) cc where cc.category_id = p_category_id;
  if not found then
    raise exception 'category_not_eligible' using errcode = 'P0001';
  end if;
  select * into c from public.categories where id = p_category_id and event_id = r.event_id;
  if c.registration_deadline is not null and now() >= c.registration_deadline then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  update public.registrations set category_id = c.id, amount_fcfa = c.price_fcfa, age_at_reference = v_age where id = r.id;
end $$;
revoke all on function public.change_registration_category(uuid, uuid) from public, anon;
grant execute on function public.change_registration_category(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Seat reservation (RG-04, SEC-06). The category row is locked, so two requests for the same category queue up
-- and the count each one reads includes every hold already granted: no over-booking, whatever the load.
-- Refusals are answered as a row (never an exception) so that the rate-limit count survives them.
-- Idempotent: a live hold is returned as it is (a repeated tap or a retry after a lost answer costs nothing).
-- ---------------------------------------------------------------------
create function public.reserve_place(p_registration_id uuid, p_cash boolean default false)
returns table (ok boolean, code text, action text, reserved_until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.registrations;
  p public.participants;
  e public.events;
  c public.categories;
  v_age integer;
  v_rules uuid;
  v_until timestamptz;
begin
  select * into r from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  p := private.assert_can_register(r.participant_id);

  if r.status in ('pending_payment', 'reserved_cash') and r.reserved_until > now() then
    return query select true, 'OK'::text, null::text, r.reserved_until;
    return;
  end if;
  if r.status not in ('draft', 'pending_payment', 'reserved_cash', 'expired') then
    return query select false, 'STATUT_INVALIDE'::text, null::text, null::timestamptz;
    return;
  end if;
  if r.status in ('pending_payment', 'reserved_cash') then
    -- The hold ran out: it is recorded now, whatever the answer below (the file stays resumable).
    perform private.transition_registration(r.id, 'expired', 'hold_elapsed');
    r.status := 'expired';
  end if;

  select * into e from public.events where id = r.event_id;
  if e.status not in ('public', 'private') or public.event_registration_state(e.id) <> 'open' then
    return query select false, 'INSCRIPTIONS_FERMEES'::text, null::text, null::timestamptz;
    return;
  end if;
  -- The category is computed again here: a changed birth date or category never slips through (SEC-05).
  select cc.age into v_age from public.compute_category(r.event_id, p.birth_date, p.sex) cc where cc.category_id = r.category_id;
  if not found then
    return query select false, 'CATEGORIE_INVALIDE'::text, null::text, null::timestamptz;
    return;
  end if;
  select * into c from public.categories where id = r.category_id;
  if c.registration_deadline is not null and now() >= c.registration_deadline then
    return query select false, 'INSCRIPTIONS_FERMEES'::text, null::text, null::timestamptz;
    return;
  end if;
  select er.id into v_rules from public.event_rules er where er.event_id = r.event_id and er.is_active;
  if r.rules_accepted_at is null or r.rules_id is distinct from v_rules then
    return query select false, 'REGLEMENT_REQUIS'::text, null::text, null::timestamptz;
    return;
  end if;
  if private.is_minor(p.birth_date) and r.consent_participation_at is null then
    return query select false, 'CONSENTEMENT_REQUIS'::text, null::text, null::timestamptz;
    return;
  end if;
  -- 10 attempts an hour and per account (doc 09 §7.4): every request that reaches the seat check costs one.
  if not (select l.allowed from public.rate_limit_consume('registration_1h', v_uid::text, 10, 3600) l) then
    return query select false, 'LIMITE_ATTEINTE'::text, null::text, null::timestamptz;
    return;
  end if;

  -- The lock that makes the count below trustworthy. Taken after the cheap checks to keep the queue short.
  select * into c from public.categories where id = r.category_id for update;
  if private.category_taken(c.id) >= c.quota then
    return query select false, 'PLACE_INDISPONIBLE'::text, 'liste_attente'::text, null::timestamptz;
    return;
  end if;

  v_until := case when p_cash then now() + make_interval(hours => e.cash_hold_hours) else now() + interval '15 minutes' end;
  update public.registrations set amount_fcfa = c.price_fcfa, age_at_reference = v_age where id = r.id;
  perform private.transition_registration(r.id, case when p_cash then 'reserved_cash' else 'pending_payment' end::public.registration_status,
                                          case when p_cash then 'reserved_at_desk' else 'reserved_online' end, v_until);
  return query select true, 'OK'::text, null::text, v_until;
end $$;
revoke all on function public.reserve_place(uuid, boolean) from public, anon;
grant execute on function public.reserve_place(uuid, boolean) to authenticated;

-- The participant drops a draft they no longer want.
create function public.abandon_registration(p_registration_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.registrations;
begin
  select * into r from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.assert_can_register(r.participant_id);
  perform private.transition_registration(r.id, 'abandoned', 'dropped_by_owner');
end $$;
revoke all on function public.abandon_registration(uuid) from public, anon;
grant execute on function public.abandon_registration(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- What a participant sees: their files and those of the people they manage (a parent sees their children's only).
-- A function rather than a view on the events table: the event of a closed or cancelled file is no longer public,
-- but its owner still has to read its name and dates.
-- ---------------------------------------------------------------------
create function public.my_registrations(p_registration_id uuid default null)
returns table (
  id uuid, status public.registration_status, effective_status public.registration_status,
  reserved_until timestamptz, amount_fcfa integer, age_at_reference integer,
  event_id uuid, event_name text, event_slug text, event_sport text, event_venue text, event_status public.event_status,
  first_session_at timestamptz, category_id uuid, category_label text,
  participant_id uuid, participant_first_name text, participant_last_name text, participant_is_minor boolean,
  rules_accepted_at timestamptz, consent_participation_at timestamptz, consent_image_at timestamptz, consent_health_at timestamptz,
  has_health_info boolean, duplicate_suspected boolean, created_at timestamptz, updated_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.status, private.registration_effective_status(r.status, r.reserved_until), r.reserved_until,
         r.amount_fcfa, r.age_at_reference,
         e.id, e.name, e.slug, e.sport, e.venue, e.status,
         (select min(s.starts_at) from public.event_sessions s where s.event_id = e.id),
         c.id, c.label,
         p.id, p.first_name, p.last_name, private.is_minor(p.birth_date),
         r.rules_accepted_at, r.consent_participation_at, r.consent_image_at, r.consent_health_at,
         exists (select 1 from public.registration_health h where h.registration_id = r.id),
         r.duplicate_suspected, r.created_at, r.updated_at
  from public.registrations r
  join public.events e on e.id = r.event_id
  join public.categories c on c.id = r.category_id
  join public.participants p on p.id = r.participant_id
  where auth.uid() is not null
    and (r.created_by = auth.uid() or private.can_act_for(r.participant_id))
    and (p_registration_id is null or r.id = p_registration_id)
  order by r.updated_at desc
$$;
revoke all on function public.my_registrations(uuid) from public, anon;
grant execute on function public.my_registrations(uuid) to authenticated;

-- What the owner entered as health information (never part of the list above).
create function public.my_registration_health(p_registration_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select h.info from public.registration_health h
  join public.registrations r on r.id = h.registration_id
  where h.registration_id = p_registration_id and auth.uid() is not null and private.can_act_for(r.participant_id)
$$;
revoke all on function public.my_registration_health(uuid) from public, anon;
grant execute on function public.my_registration_health(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Housekeeping (hourly job, service role). Reading never depends on it: expiry is computed when read.
-- A hold that ran out becomes `expired`; a draft untouched for 24 h becomes `abandoned` (doc 01 §6).
-- ---------------------------------------------------------------------
create function public.registrations_cleanup() returns table (expired integer, abandoned integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_expired integer := 0;
  v_abandoned integer := 0;
begin
  for v_id in
    select r.id from public.registrations r
    where r.status in ('pending_payment', 'reserved_cash') and r.reserved_until <= now()
    order by r.reserved_until limit 500 for update skip locked
  loop
    perform private.transition_registration(v_id, 'expired', 'hold_elapsed');
    v_expired := v_expired + 1;
  end loop;
  for v_id in
    select r.id from public.registrations r
    where r.status = 'draft' and r.updated_at < now() - interval '24 hours'
    order by r.updated_at limit 500 for update skip locked
  loop
    perform private.transition_registration(v_id, 'abandoned', 'inactive_24h');
    v_abandoned := v_abandoned + 1;
  end loop;
  return query select v_expired, v_abandoned;
end $$;
revoke all on function public.registrations_cleanup() from public, anon, authenticated;
grant execute on function public.registrations_cleanup() to service_role;

-- ---------------------------------------------------------------------
-- RLS (SEC-04). Reads: the person who manages the participant (self, or guardian). Nobody writes through the API:
-- every change goes through the functions above. Staff reads of registrations arrive with the console (P11).
-- ---------------------------------------------------------------------
alter table public.registrations enable row level security;
alter table public.registration_health enable row level security;
alter table public.registration_status_history enable row level security;
revoke all on public.registrations, public.registration_health, public.registration_status_history from anon, authenticated;

grant select on public.registrations to authenticated;
create policy registrations_select_own on public.registrations for select to authenticated
  using (created_by = (select auth.uid()) or (select private.can_act_for(participant_id)));
create policy registrations_select_admin on public.registrations for select to authenticated
  using ((select private.is_platform_admin()));

grant select on public.registration_status_history to authenticated;
create policy registration_history_select on public.registration_status_history for select to authenticated
  using (exists (select 1 from public.registrations r where r.id = registration_id));

grant select on public.registration_health to authenticated;
create policy registration_health_select_own on public.registration_health for select to authenticated
  using (exists (select 1 from public.registrations r where r.id = registration_id and (select private.can_act_for(r.participant_id))));
