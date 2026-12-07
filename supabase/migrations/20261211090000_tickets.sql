-- P08: tickets (RG-05, RG-11, SEC-18, doc 09 §9).
--
--   A ticket is created when a file is paid and becomes ACTIVE only when the file is `validated` (payment confirmed or free,
--   papers validated, rules accepted: RG-05). A refund or a cancellation revokes it; a reissue revokes the old one and
--   issues a new one (RG-11); the first scan marks it `used` (P09).
--   The signed token itself is built by the server (Ed25519, private key outside the database): the database keeps only the
--   state of the ticket and, once the first token is shown, the SHA-256 of that token. Nothing here holds a personal datum.
--   One ticket per participant and per session; not transferable (no column can change the participant).

create type public.ticket_status as enum ('pending', 'active', 'used', 'revoked');
create type public.ticket_revocation_reason as enum ('reissued', 'refunded', 'cancelled', 'fraud', 'correction');

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete restrict,
  event_id uuid not null references public.events (id) on delete restrict,
  session_id uuid not null,
  participant_id uuid not null references public.participants (id) on delete restrict,
  status public.ticket_status not null default 'pending',
  -- SHA-256 (hex) of the first token shown for this ticket. Set once, never the token itself.
  token_hash text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  issued_at timestamptz not null default now(),
  activated_at timestamptz,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (session_id, event_id) references public.event_sessions (id, event_id) on delete restrict,
  constraint tickets_revoked_shape check ((status = 'revoked') = (revoked_at is not null)),
  constraint tickets_used_shape check ((status = 'used') = (used_at is not null))
);
-- RG-11: one live ticket per participant and session (a revoked one does not count: it was replaced or voided).
create unique index tickets_one_live on public.tickets (participant_id, session_id) where status <> 'revoked';
create index tickets_registration_idx on public.tickets (registration_id, issued_at desc);
create index tickets_event_idx on public.tickets (event_id, status);
create trigger tickets_touch before update on public.tickets
  for each row execute function private.touch_updated_at();

create table public.ticket_revocations (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete restrict,
  reason public.ticket_revocation_reason not null,
  note text check (note is null or char_length(note) <= 300),
  revoked_by uuid references public.profiles (id),
  replaced_by uuid references public.tickets (id),
  at timestamptz not null default now()
);
create unique index ticket_revocations_one on public.ticket_revocations (ticket_id);

-- A ticket never changes identity, and its state moves along the allowed lines only.
create function private.ticket_transition_allowed(p_from public.ticket_status, p_to public.ticket_status)
returns boolean
language sql immutable set search_path = '' as $$
  select (p_from::text, p_to::text) in (
    ('pending', 'active'), ('pending', 'revoked'),
    ('active', 'used'), ('active', 'revoked'),
    ('used', 'revoked')
  )
$$;

create function private.tickets_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'tickets are never deleted' using errcode = 'insufficient_privilege';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.activated_at is not null or new.used_at is not null or new.revoked_at is not null then
      raise exception 'a ticket starts pending' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.registration_id is distinct from old.registration_id
     or new.event_id is distinct from old.event_id or new.session_id is distinct from old.session_id
     or new.participant_id is distinct from old.participant_id or new.issued_at is distinct from old.issued_at then
    raise exception 'ticket_identity_is_fixed' using errcode = 'P0001';
  end if;
  if old.token_hash is not null and new.token_hash is distinct from old.token_hash then
    raise exception 'token_hash_is_fixed' using errcode = 'P0001';
  end if;
  if new.status is distinct from old.status and not private.ticket_transition_allowed(old.status, new.status) then
    raise exception 'invalid_ticket_transition' using errcode = 'P0001', detail = old.status::text || ' -> ' || new.status::text;
  end if;
  return new;
end $$;
create trigger tickets_guard before insert or update or delete on public.tickets
  for each row execute function private.tickets_guard();

-- The session a file's ticket is for: its own session, or the first session of the event when the file covers the whole event.
create function private.ticket_session_of(p_registration_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(r.session_id, (select s.id from public.event_sessions s where s.event_id = r.event_id order by s.starts_at, s.position limit 1))
    from public.registrations r where r.id = p_registration_id
$$;
revoke all on function private.ticket_session_of(uuid) from public;
grant execute on function private.ticket_session_of(uuid) to service_role;

create function private.revoke_ticket_core(
  p_ticket_id uuid, p_reason public.ticket_revocation_reason, p_note text, p_by uuid, p_replaced_by uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.tickets;
  v_org uuid;
begin
  select * into t from public.tickets where id = p_ticket_id for update;
  if not found or t.status = 'revoked' then
    return;
  end if;
  update public.tickets set status = 'revoked', revoked_at = now() where id = t.id;
  insert into public.ticket_revocations (ticket_id, reason, note, revoked_by, replaced_by)
  values (t.id, p_reason, nullif(left(trim(coalesce(p_note, '')), 300), ''), p_by, p_replaced_by);
  select e.organization_id into v_org from public.events e where e.id = t.event_id;
  perform private.write_audit('registrations', 'ticket.revoked', 'ticket', t.id::text, jsonb_build_object('status', t.status),
    jsonb_build_object('status', 'revoked', 'reason', p_reason), v_org);
end $$;
revoke all on function private.revoke_ticket_core(uuid, public.ticket_revocation_reason, text, uuid, uuid) from public;
grant execute on function private.revoke_ticket_core(uuid, public.ticket_revocation_reason, text, uuid, uuid) to service_role;

-- The ticket follows the file (RG-05): created at `paid`, active at `validated`, used at `present`, voided when the file is
-- cancelled or refunded. It is the only way a ticket appears or changes state besides the reissue and the revocation below.
create function private.tickets_follow_registration() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t public.tickets;
  v_session uuid;
  v_org uuid;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status in ('cancelled', 'refunded') then
    for t in select * from public.tickets where registration_id = new.id and status <> 'revoked' loop
      perform private.revoke_ticket_core(t.id, case new.status when 'refunded' then 'refunded' else 'cancelled' end::public.ticket_revocation_reason, null, auth.uid());
    end loop;
    return new;
  end if;
  if new.status not in ('paid', 'documents_review', 'rejected', 'validated', 'present') then
    return new;
  end if;
  select * into t from public.tickets where registration_id = new.id and status <> 'revoked' order by issued_at desc limit 1;
  if not found then
    v_session := private.ticket_session_of(new.id);
    if v_session is null then
      return new; -- an event without any session has nothing to attend
    end if;
    insert into public.tickets (registration_id, event_id, session_id, participant_id)
    values (new.id, new.event_id, v_session, new.participant_id) returning * into t;
    select e.organization_id into v_org from public.events e where e.id = new.event_id;
    perform private.write_audit('registrations', 'ticket.issued', 'ticket', t.id::text, null, jsonb_build_object('status', 'pending'), v_org);
  end if;
  if new.status = 'validated' and t.status = 'pending' then
    update public.tickets set status = 'active', activated_at = now() where id = t.id;
    select e.organization_id into v_org from public.events e where e.id = new.event_id;
    perform private.write_audit('registrations', 'ticket.activated', 'ticket', t.id::text, null, jsonb_build_object('status', 'active'), v_org);
  elsif new.status = 'present' and t.status = 'active' then
    update public.tickets set status = 'used', used_at = now() where id = t.id;
  end if;
  return new;
end $$;
create trigger registrations_ticket_follow after update of status on public.registrations
  for each row execute function private.tickets_follow_registration();

-- Files already paid when this migration runs get their ticket.
insert into public.tickets (registration_id, event_id, session_id, participant_id)
select r.id, r.event_id, private.ticket_session_of(r.id), r.participant_id
  from public.registrations r
 where r.status in ('paid', 'documents_review', 'rejected', 'validated', 'present')
   and private.ticket_session_of(r.id) is not null
on conflict do nothing;
update public.tickets t set status = 'active', activated_at = now()
  from public.registrations r where r.id = t.registration_id and r.status in ('validated', 'present') and t.status = 'pending';
update public.tickets t set status = 'used', used_at = now()
  from public.registrations r where r.id = t.registration_id and r.status = 'present' and t.status = 'active';

-- ---------------------------------------------------------------------
-- Reissue (RG-11): the old ticket is voided for good, a new one takes its place in the same state. The owner may do it
-- three times a day; the desk and the manager of the event may do it for a person without a phone. A used ticket is not reissued.
-- ---------------------------------------------------------------------
create function public.reissue_ticket(p_registration_id uuid)
returns table (ok boolean, code text, ticket_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.registrations;
  t public.tickets;
  n public.tickets;
  v_staff boolean;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into r from public.registrations x where x.id = p_registration_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_staff := private.is_event_staff(r.event_id, array['door_agent', 'event_manager']::public.app_role[]);
  if not (v_staff or r.created_by = v_uid or private.can_act_for(r.participant_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into t from public.tickets x where x.registration_id = r.id and x.status <> 'revoked' order by x.issued_at desc limit 1 for update;
  if not found then
    return query select false, 'AUCUN_BILLET'::text, null::uuid;
    return;
  end if;
  if t.status = 'used' then
    return query select false, 'DEJA_UTILISE'::text, null::uuid;
    return;
  end if;
  if not v_staff and not (select l.allowed from public.rate_limit_consume('ticket_reissue_day', r.id::text, 3, 86400) l) then
    return query select false, 'TROP_DE_DEMANDES'::text, null::uuid;
    return;
  end if;
  -- Revoke first: the unique index allows one live ticket per participant and session.
  update public.tickets set status = 'revoked', revoked_at = now() where id = t.id;
  insert into public.tickets (registration_id, event_id, session_id, participant_id)
  values (t.registration_id, t.event_id, t.session_id, t.participant_id) returning * into n;
  if t.status = 'active' then
    update public.tickets set status = 'active', activated_at = now() where id = n.id;
  end if;
  insert into public.ticket_revocations (ticket_id, reason, revoked_by, replaced_by) values (t.id, 'reissued', v_uid, n.id);
  select e.organization_id into v_org from public.events e where e.id = t.event_id;
  perform private.write_audit('registrations', 'ticket.reissued', 'ticket', t.id::text, jsonb_build_object('status', t.status),
    jsonb_build_object('replaced_by', n.id, 'by_staff', v_staff), v_org);
  return query select true, 'OK'::text, n.id;
end $$;
revoke all on function public.reissue_ticket(uuid) from public, anon;
grant execute on function public.reissue_ticket(uuid) to authenticated;

-- A manager voids a ticket (fraud, correction), with a reason that stays in the audit log.
create function public.revoke_ticket(p_ticket_id uuid, p_reason public.ticket_revocation_reason, p_note text)
returns table (ok boolean, code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  t public.tickets;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into t from public.tickets x where x.id = p_ticket_id;
  if not found or not private.can_manage_event(t.event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_reason not in ('fraud', 'correction') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_note, ''))) < 5 then
    return query select false, 'MOTIF_REQUIS'::text;
    return;
  end if;
  if t.status = 'revoked' then
    return query select false, 'DEJA_REVOQUE'::text;
    return;
  end if;
  perform private.revoke_ticket_core(t.id, p_reason, p_note, v_uid);
  return query select true, 'OK'::text;
end $$;
revoke all on function public.revoke_ticket(uuid, public.ticket_revocation_reason, text) from public, anon;
grant execute on function public.revoke_ticket(uuid, public.ticket_revocation_reason, text) to authenticated;

-- ---------------------------------------------------------------------
-- Server only (service key): remember the hash of the first token shown, and answer "what is this ticket worth now?" for
-- the online check of a scanned token (T22, T23). The session in the token must be the ticket's own session.
-- ---------------------------------------------------------------------
create function public.record_ticket_token(p_ticket_id uuid, p_token_hash text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.tickets set token_hash = p_token_hash where id = p_ticket_id and token_hash is null;
end $$;
revoke all on function public.record_ticket_token(uuid, text) from public, anon, authenticated;
grant execute on function public.record_ticket_token(uuid, text) to service_role;

create function public.ticket_check(p_ticket_id uuid, p_session_id uuid)
returns table (found boolean, status public.ticket_status, session_matches boolean, event_id uuid, registration_status public.registration_status)
language sql stable security definer set search_path = '' as $$
  select true, t.status, t.session_id = p_session_id, t.event_id, r.status
    from public.tickets t join public.registrations r on r.id = t.registration_id
   where t.id = p_ticket_id
  union all
  select false, null, null, null, null where not exists (select 1 from public.tickets x where x.id = p_ticket_id)
$$;
revoke all on function public.ticket_check(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ticket_check(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------
-- Access (RLS). The owner (or the linked parent) reads their tickets; the staff of the event that scans them reads the event's.
-- Nothing is written from a browser.
-- ---------------------------------------------------------------------
alter table public.tickets enable row level security;
alter table public.ticket_revocations enable row level security;
revoke all on public.tickets, public.ticket_revocations from anon, authenticated;
grant select on public.tickets, public.ticket_revocations to authenticated;

create policy tickets_select_owner on public.tickets for select to authenticated
  using (exists (select 1 from public.registrations r where r.id = registration_id
                 and (r.created_by = (select auth.uid()) or (select private.can_act_for(r.participant_id)))));
create policy tickets_select_staff on public.tickets for select to authenticated
  using ((select private.is_event_staff(event_id, array['door_agent', 'event_manager']::public.app_role[])) or (select private.is_platform_admin()));
create policy ticket_revocations_select_staff on public.ticket_revocations for select to authenticated
  using (exists (select 1 from public.tickets t where t.id = ticket_id
                 and ((select private.is_event_staff(t.event_id, array['event_manager']::public.app_role[])) or (select private.is_platform_admin()))));
