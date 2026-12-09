-- P09: door check-in (RG-12, RG-13, RG-24, SEC-19, SEC-20, SEC-21).
--
--   An enrolled device (one per agent session, revocable) downloads the manifest of the event, scans offline and sends its
--   scans in batches. The server is the authority: it re-checks every scan against the ticket (revoked, not validated,
--   minor without consent, wrong session, already used), the oldest scan of a ticket wins (RG-13) and every conflict
--   leaves an incident. Nothing here is written from a browser: agents call the functions below.

create type public.checkin_outcome as enum ('accepted', 'duplicate', 'refused', 'pending', 'override');
create type public.checkin_incident_kind as enum ('double_pass', 'override', 'unknown_ticket', 'clock_skew');

create table public.checkin_devices (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  agent_id uuid not null references public.profiles (id) on delete restrict,
  label text not null check (char_length(label) between 1 and 60),
  clock_offset_ms bigint,
  enrolled_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id)
);
create index checkin_devices_event_idx on public.checkin_devices (event_id, enrolled_at desc);

-- Supervisor PIN of the event (entry by waiver, offline): only a salted PBKDF2 hash, computed by the server.
create table public.checkin_settings (
  event_id uuid primary key references public.events (id) on delete cascade,
  supervisor_pin_hash text not null check (supervisor_pin_hash ~ '^[A-Za-z0-9_-]{20,128}$'),
  supervisor_pin_salt text not null check (supervisor_pin_salt ~ '^[A-Za-z0-9_-]{16,64}$'),
  iterations integer not null check (iterations between 100000 and 2000000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create table public.checkin_scans (
  scan_id uuid primary key, -- chosen by the device: sending it twice changes nothing
  device_id uuid not null references public.checkin_devices (id) on delete restrict,
  event_id uuid not null references public.events (id) on delete restrict,
  ticket_id uuid references public.tickets (id) on delete restrict,
  session_id uuid,
  gate text not null check (char_length(gate) between 1 and 40),
  agent_id uuid not null references public.profiles (id) on delete restrict,
  scanned_at timestamptz not null,
  received_at timestamptz not null default now(),
  outcome public.checkin_outcome not null,
  reason text check (reason is null or char_length(reason) <= 60),
  is_first boolean not null default false,
  note text check (note is null or char_length(note) <= 300),
  constraint checkin_scans_first_is_accepted check (not is_first or outcome = 'accepted')
);
create unique index checkin_scans_one_first on public.checkin_scans (ticket_id) where is_first;
create index checkin_scans_event_idx on public.checkin_scans (event_id, scanned_at);
create index checkin_scans_ticket_idx on public.checkin_scans (ticket_id);

create table public.checkin_incidents (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  kind public.checkin_incident_kind not null,
  ticket_id uuid references public.tickets (id) on delete restrict,
  scan_id uuid references public.checkin_scans (scan_id) on delete restrict,
  other_scan_id uuid references public.checkin_scans (scan_id) on delete restrict,
  device_id uuid references public.checkin_devices (id) on delete restrict,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id),
  resolution text check (resolution is null or char_length(resolution) <= 300)
);
create index checkin_incidents_event_idx on public.checkin_incidents (event_id, created_at desc);
create unique index checkin_incidents_once on public.checkin_incidents (kind, scan_id, coalesce(other_scan_id, scan_id));

-- Scans and incidents are never changed after the fact, except the first-pass flag (older scan wins) and the resolution.
create function private.checkin_scans_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'scans are never deleted' using errcode = 'insufficient_privilege';
  end if;
  if new.scan_id is distinct from old.scan_id or new.device_id is distinct from old.device_id
     or new.ticket_id is distinct from old.ticket_id or new.scanned_at is distinct from old.scanned_at
     or new.agent_id is distinct from old.agent_id or new.gate is distinct from old.gate then
    raise exception 'scan_identity_is_fixed' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger checkin_scans_guard before update or delete on public.checkin_scans
  for each row execute function private.checkin_scans_guard();

-- ---------------------------------------------------------------------
-- Door agents live until the event is over, not a week (SEC-21): the end of the last session + 4 hours.
-- ---------------------------------------------------------------------
create or replace function public.grant_door_agent(
  p_profile_id uuid,
  p_organization_id uuid,
  p_event_id uuid,
  p_expires_at timestamptz
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_end timestamptz;
begin
  if not (private.is_event_staff(p_event_id, p_organization_id, array['event_manager']::public.app_role[])
          or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_profile_id = auth.uid() then
    raise exception 'cannot_grant_self' using errcode = '42501';
  end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '7 days' then
    raise exception 'invalid_expiry' using errcode = '22023';
  end if;
  select max(s.ends_at) into v_end from public.event_sessions s where s.event_id = p_event_id;
  if v_end is not null and p_expires_at > v_end + interval '4 hours' then
    raise exception 'invalid_expiry' using errcode = '22023', detail = 'after the event end + 4 hours';
  end if;
  insert into public.members (organization_id, profile_id, role, event_id, expires_at, created_by)
  values (p_organization_id, p_profile_id, 'door_agent', p_event_id, p_expires_at, auth.uid())
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    update public.members set expires_at = p_expires_at
    where profile_id = p_profile_id and organization_id = p_organization_id
      and role = 'door_agent' and event_id = p_event_id
    returning id into v_id;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Device enrolment and remote revocation (SEC-20).
-- ---------------------------------------------------------------------
create function public.checkin_enroll_device(p_event_id uuid, p_label text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not private.is_event_staff(p_event_id, array['door_agent', 'event_manager']::public.app_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_label, ''))) not between 1 and 60 then
    raise exception 'invalid_label' using errcode = '22023';
  end if;
  insert into public.checkin_devices (event_id, agent_id, label) values (p_event_id, v_uid, trim(p_label)) returning id into v_id;
  select e.organization_id into v_org from public.events e where e.id = p_event_id;
  perform private.write_audit('checkin', 'device.enrolled', 'device', v_id::text, null, jsonb_build_object('event_id', p_event_id), v_org);
  return v_id;
end $$;
revoke all on function public.checkin_enroll_device(uuid, text) from public, anon;
grant execute on function public.checkin_enroll_device(uuid, text) to authenticated;

create function public.revoke_checkin_device(p_device_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.checkin_devices;
  v_org uuid;
begin
  select * into d from public.checkin_devices where id = p_device_id;
  if not found or not private.can_manage_event(d.event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.checkin_devices set revoked_at = coalesce(revoked_at, now()), revoked_by = auth.uid() where id = d.id;
  select e.organization_id into v_org from public.events e where e.id = d.event_id;
  perform private.write_audit('checkin', 'device.revoked', 'device', d.id::text, null, null, v_org);
end $$;
revoke all on function public.revoke_checkin_device(uuid) from public, anon;
grant execute on function public.revoke_checkin_device(uuid) to authenticated;

-- A device is usable by its own agent, while the agent still holds a role on the event and the device is not revoked.
create function private.checkin_device_ok(p_device_id uuid) returns public.checkin_devices
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.checkin_devices;
begin
  select * into d from public.checkin_devices where id = p_device_id;
  if not found or d.agent_id is distinct from auth.uid() then
    raise exception 'device_unknown' using errcode = 'P0002';
  end if;
  if d.revoked_at is not null then
    raise exception 'device_revoked' using errcode = '42501';
  end if;
  if not private.is_event_staff(d.event_id, array['door_agent', 'event_manager']::public.app_role[]) then
    raise exception 'role_expired' using errcode = '42501';
  end if;
  return d;
end $$;
revoke all on function private.checkin_device_ok(uuid) from public;
grant execute on function private.checkin_device_ok(uuid) to authenticated, service_role;

-- Supervisor PIN (hash computed by the server): the manager sets it, the manifest carries the hash for offline checks.
create function public.set_checkin_supervisor_pin(p_event_id uuid, p_hash text, p_salt text, p_iterations integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.checkin_settings (event_id, supervisor_pin_hash, supervisor_pin_salt, iterations, updated_by)
  values (p_event_id, p_hash, p_salt, p_iterations, auth.uid())
  on conflict (event_id) do update
    set supervisor_pin_hash = excluded.supervisor_pin_hash, supervisor_pin_salt = excluded.supervisor_pin_salt,
        iterations = excluded.iterations, updated_at = now(), updated_by = auth.uid();
  select e.organization_id into v_org from public.events e where e.id = p_event_id;
  perform private.write_audit('checkin', 'supervisor_pin.set', 'event', p_event_id::text, null, null, v_org);
end $$;
revoke all on function public.set_checkin_supervisor_pin(uuid, text, text, integer) from public, anon;
grant execute on function public.set_checkin_supervisor_pin(uuid, text, text, integer) to authenticated;

-- ---------------------------------------------------------------------
-- Manifest: what a phone needs to decide without network. Personal data leaves only for an enrolled device of an agent
-- of this event; the device encrypts it with the agent's PIN. Phones are masked to the last 4 digits.
-- ---------------------------------------------------------------------
create function public.checkin_manifest(p_device_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.checkin_devices := private.checkin_device_ok(p_device_id);
  v_tickets jsonb;
  v_revoked jsonb;
  v_settings jsonb;
  v_org uuid;
  v_sessions jsonb;
  v_name text;
  v_until timestamptz;
begin
  -- When the account of the agent ends (null: no end). The phone refuses to decide after that time, even offline (T26).
  select case when bool_or(m.expires_at is null) then null else max(m.expires_at) end into v_until
    from public.members m
   where m.profile_id = auth.uid() and m.role in ('door_agent', 'event_manager')
     and (m.event_id = d.event_id or m.event_id is null) and (m.expires_at is null or m.expires_at > now());
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'starts_at', s.starts_at, 'ends_at', s.ends_at) order by s.position), '[]'::jsonb)
    into v_sessions from public.event_sessions s where s.event_id = d.event_id;
  select e.name into v_name from public.events e where e.id = d.event_id;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id,
      'session_id', t.session_id,
      'status', t.status,
      'name', p.first_name || ' ' || p.last_name,
      'category', c.label,
      'age', r.age_at_reference,
      'minor', private.is_minor(p.birth_date),
      'consent_ok', r.consent_participation_at is not null,
      'docs_ok', r.status in ('validated', 'present'),
      'phone_last4', right(coalesce(pr.phone, ''), 4),
      'ref', 'INS-' || upper(left(replace(r.id::text, '-', ''), 8)),
      'first_at', f.scanned_at,
      'first_gate', f.gate
    ) order by p.last_name, p.first_name), '[]'::jsonb)
    into v_tickets
    from public.tickets t
    join public.registrations r on r.id = t.registration_id
    join public.participants p on p.id = t.participant_id
    join public.categories c on c.id = r.category_id
    left join public.profiles pr on pr.id = r.created_by
    left join public.checkin_scans f on f.ticket_id = t.id and f.is_first
   where t.event_id = d.event_id and t.status <> 'revoked';
  select coalesce(jsonb_agg(t.id), '[]'::jsonb) into v_revoked
    from public.tickets t where t.event_id = d.event_id and t.status = 'revoked';
  select jsonb_build_object('hash', s.supervisor_pin_hash, 'salt', s.supervisor_pin_salt, 'iterations', s.iterations)
    into v_settings from public.checkin_settings s where s.event_id = d.event_id;
  update public.checkin_devices set last_seen_at = now() where id = d.id;
  select e.organization_id into v_org from public.events e where e.id = d.event_id;
  perform private.write_audit('checkin', 'manifest.downloaded', 'device', d.id::text, null,
    jsonb_build_object('tickets', jsonb_array_length(v_tickets)), v_org);
  return jsonb_build_object(
    'server_time', now(),
    'event_id', d.event_id,
    'device_id', d.id,
    'event_name', v_name,
    'agent_until', v_until,
    'sessions', v_sessions,
    'tickets', v_tickets,
    'revoked', v_revoked,
    'supervisor', v_settings
  );
end $$;
revoke all on function public.checkin_manifest(uuid) from public, anon;
grant execute on function public.checkin_manifest(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Sync: scans in batches, in timestamp order, idempotent by scan id. The oldest scan of a ticket wins (RG-13).
-- ---------------------------------------------------------------------
create function private.checkin_incident(
  p_event uuid, p_kind public.checkin_incident_kind, p_ticket uuid, p_scan uuid, p_other uuid, p_device uuid, p_note text
) returns void
language sql security definer set search_path = '' as $$
  insert into public.checkin_incidents (event_id, kind, ticket_id, scan_id, other_scan_id, device_id, note)
  values (p_event, p_kind, p_ticket, p_scan, p_other, p_device, left(p_note, 300))
  on conflict do nothing
$$;
revoke all on function private.checkin_incident(uuid, public.checkin_incident_kind, uuid, uuid, uuid, uuid, text) from public;

create function public.checkin_sync(p_device_id uuid, p_scans jsonb, p_clock_offset_ms bigint default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.checkin_devices := private.checkin_device_ok(p_device_id);
  e record;
  s public.checkin_scans;
  t public.tickets;
  f public.checkin_scans;
  r public.registrations;
  v_minor boolean;
  v_scan_id uuid;
  v_ticket uuid;
  v_at timestamptz;
  v_gate text;
  v_kind text;
  v_note text;
  v_outcome public.checkin_outcome;
  v_reason text;
  v_first boolean;
  v_results jsonb := '[]'::jsonb;
  v_first_at timestamptz;
  v_first_gate text;
begin
  if jsonb_typeof(p_scans) is distinct from 'array' or jsonb_array_length(p_scans) > 200 then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;
  if p_clock_offset_ms is not null then
    update public.checkin_devices set clock_offset_ms = p_clock_offset_ms where id = d.id;
    if abs(p_clock_offset_ms) > 120000 then
      insert into public.checkin_incidents (event_id, kind, device_id, note)
      select d.event_id, 'clock_skew', d.id, 'offset ' || p_clock_offset_ms || ' ms'
       where not exists (select 1 from public.checkin_incidents i where i.device_id = d.id and i.kind = 'clock_skew' and i.resolved_at is null);
    end if;
  end if;

  for e in
    select x.value as j from jsonb_array_elements(p_scans) x
     order by (x.value ->> 'scanned_at')::timestamptz, x.value ->> 'scan_id'
  loop
    v_scan_id := (e.j ->> 'scan_id')::uuid;
    v_ticket := nullif(e.j ->> 'ticket_id', '')::uuid;
    v_at := (e.j ->> 'scanned_at')::timestamptz;
    v_gate := left(trim(coalesce(e.j ->> 'gate', '')), 40);
    v_kind := coalesce(e.j ->> 'kind', 'scan');
    v_note := nullif(left(trim(coalesce(e.j ->> 'note', '')), 300), '');
    if v_scan_id is null or v_at is null or v_gate = '' then
      raise exception 'invalid_scan' using errcode = '22023';
    end if;

    select * into s from public.checkin_scans where scan_id = v_scan_id;
    if found then
      v_results := v_results || jsonb_build_object('scan_id', s.scan_id, 'outcome', s.outcome, 'reason', s.reason);
      continue;
    end if;

    v_outcome := null; v_reason := null; v_first := false; v_first_at := null; v_first_gate := null;
    t := null;
    if v_ticket is not null then
      select * into t from public.tickets x where x.id = v_ticket and x.event_id = d.event_id;
    end if;

    if v_kind = 'override' then
      if char_length(coalesce(v_note, '')) < 5 then
        v_outcome := 'refused'; v_reason := 'reason_required';
      else
        v_outcome := 'override'; v_reason := 'waiver';
      end if;
    elsif t.id is null then
      v_outcome := 'refused'; v_reason := 'unknown_ticket';
    elsif t.session_id is distinct from nullif(e.j ->> 'session_id', '')::uuid then
      v_outcome := 'refused'; v_reason := 'wrong_session';
    elsif t.status = 'revoked' then
      v_outcome := 'refused'; v_reason := 'revoked';
    elsif t.status = 'pending' then
      v_outcome := 'pending'; v_reason := 'not_validated';
    else
      select * into r from public.registrations x where x.id = t.registration_id;
      select private.is_minor(p.birth_date) into v_minor from public.participants p where p.id = t.participant_id;
      if t.status = 'active' and v_minor and r.consent_participation_at is null then
        v_outcome := 'pending'; v_reason := 'consent_missing';
      elsif t.status = 'active' then
        v_outcome := 'accepted'; v_first := true;
      else -- used: the oldest scan is the real first pass
        select * into f from public.checkin_scans x where x.ticket_id = t.id and x.is_first;
        if found and v_at < f.scanned_at then
          update public.checkin_scans set is_first = false, outcome = 'duplicate', reason = 'older_scan_won' where scan_id = f.scan_id;
          update public.tickets set used_at = v_at where id = t.id;
          v_outcome := 'accepted'; v_first := true;
          insert into public.checkin_scans (scan_id, device_id, event_id, ticket_id, session_id, gate, agent_id, scanned_at, outcome, reason, is_first, note)
          values (v_scan_id, d.id, d.event_id, t.id, t.session_id, v_gate, d.agent_id, v_at, 'accepted', 'oldest_scan', true, v_note);
          perform private.checkin_incident(d.event_id, 'double_pass', t.id, v_scan_id, f.scan_id, d.id, 'older scan won');
          v_results := v_results || jsonb_build_object('scan_id', v_scan_id, 'outcome', 'accepted', 'reason', 'oldest_scan');
          continue;
        end if;
        v_outcome := 'duplicate'; v_reason := 'already_used';
        if found then
          v_first_at := f.scanned_at; v_first_gate := f.gate;
        end if;
      end if;
    end if;

    insert into public.checkin_scans (scan_id, device_id, event_id, ticket_id, session_id, gate, agent_id, scanned_at, outcome, reason, is_first, note)
    values (v_scan_id, d.id, d.event_id, t.id, nullif(e.j ->> 'session_id', '')::uuid, v_gate, d.agent_id, v_at, v_outcome, v_reason, v_first, v_note);

    if v_outcome = 'accepted' then
      perform private.transition_registration(t.registration_id, 'present', 'door_scan');
      update public.tickets set used_at = v_at where id = t.id;
    elsif v_outcome = 'duplicate' and f.scan_id is not null and f.device_id is distinct from d.id then
      perform private.checkin_incident(d.event_id, 'double_pass', t.id, v_scan_id, f.scan_id, d.id, 'second pass on another device');
    elsif v_outcome = 'override' then
      perform private.checkin_incident(d.event_id, 'override', t.id, v_scan_id, null, d.id, v_note);
    elsif v_reason = 'unknown_ticket' then
      perform private.checkin_incident(d.event_id, 'unknown_ticket', null, v_scan_id, null, d.id, 'ticket not in this event');
    end if;
    v_results := v_results || jsonb_build_object('scan_id', v_scan_id, 'outcome', v_outcome, 'reason', v_reason,
      'first_at', v_first_at, 'first_gate', v_first_gate);
  end loop;

  update public.checkin_devices set last_seen_at = now() where id = d.id;
  return jsonb_build_object('server_time', now(), 'results', v_results);
end $$;
revoke all on function public.checkin_sync(uuid, jsonb, bigint) from public, anon;
grant execute on function public.checkin_sync(uuid, jsonb, bigint) to authenticated;

create function public.resolve_checkin_incident(p_incident_id uuid, p_resolution text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.checkin_incidents;
begin
  select * into i from public.checkin_incidents where id = p_incident_id;
  if not found or not private.can_manage_event(i.event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if char_length(trim(coalesce(p_resolution, ''))) < 3 then
    raise exception 'resolution_required' using errcode = '22023';
  end if;
  update public.checkin_incidents set resolved_at = coalesce(resolved_at, now()), resolved_by = auth.uid(),
         resolution = left(trim(p_resolution), 300) where id = i.id;
end $$;
revoke all on function public.resolve_checkin_incident(uuid, text) from public, anon;
grant execute on function public.resolve_checkin_incident(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Access (RLS): the manager of the event reads devices, scans and incidents; an agent reads their own devices only.
-- ---------------------------------------------------------------------
alter table public.checkin_devices enable row level security;
alter table public.checkin_settings enable row level security;
alter table public.checkin_scans enable row level security;
alter table public.checkin_incidents enable row level security;
revoke all on public.checkin_devices, public.checkin_settings, public.checkin_scans, public.checkin_incidents from anon, authenticated;
grant select on public.checkin_devices, public.checkin_scans, public.checkin_incidents to authenticated;

create policy checkin_devices_select on public.checkin_devices for select to authenticated
  using (agent_id = (select auth.uid()) or (select private.can_manage_event(event_id)));
create policy checkin_scans_select on public.checkin_scans for select to authenticated
  using ((select private.can_manage_event(event_id)));
create policy checkin_incidents_select on public.checkin_incidents for select to authenticated
  using ((select private.can_manage_event(event_id)));

-- ---------------------------------------------------------------------
-- Back-office reads (managers only): the devices, the incidents, the printable attendance sheet.
-- Names come through these functions, never through a table the browser could query freely.
-- ---------------------------------------------------------------------
create function public.checkin_overview(p_event_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'label', d.label, 'agent', nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
        'phone_tail', right(coalesce(p.phone, ''), 2), 'enrolled_at', d.enrolled_at, 'last_seen_at', d.last_seen_at,
        'clock_offset_ms', d.clock_offset_ms, 'revoked_at', d.revoked_at,
        'scans', (select count(*) from public.checkin_scans s where s.device_id = d.id)
      ) order by d.enrolled_at desc)
      from public.checkin_devices d join public.profiles p on p.id = d.agent_id
      where d.event_id = p_event_id), '[]'::jsonb),
    'incidents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'kind', i.kind, 'created_at', i.created_at, 'note', i.note, 'resolved_at', i.resolved_at,
        'resolution', i.resolution, 'device', d.label,
        'person', (select pa.first_name || ' ' || pa.last_name from public.tickets t join public.participants pa on pa.id = t.participant_id where t.id = i.ticket_id),
        'ref', (select 'INS-' || upper(left(replace(t.registration_id::text, '-', ''), 8)) from public.tickets t where t.id = i.ticket_id)
      ) order by i.resolved_at is not null, i.created_at desc)
      from public.checkin_incidents i left join public.checkin_devices d on d.id = i.device_id
      where i.event_id = p_event_id), '[]'::jsonb),
    'supervisor_pin_set', exists (select 1 from public.checkin_settings s where s.event_id = p_event_id),
    'scans', (select count(*) from public.checkin_scans s where s.event_id = p_event_id),
    'present', (select count(*) from public.checkin_scans s where s.event_id = p_event_id and s.is_first)
  );
end $$;
revoke all on function public.checkin_overview(uuid) from public, anon;
grant execute on function public.checkin_overview(uuid) to authenticated;

create function public.checkin_attendance_sheet(p_event_id uuid)
returns table (category text, last_name text, first_name text, age integer, ref text, session_name text, status public.ticket_status, first_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_org uuid;
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select e.organization_id into v_org from public.events e where e.id = p_event_id;
  perform private.write_audit('checkin', 'attendance_sheet.read', 'event', p_event_id::text, null, null, v_org);
  return query
    select c.label, p.last_name, p.first_name, r.age_at_reference, 'INS-' || upper(left(replace(r.id::text, '-', ''), 8)),
           es.name, t.status, f.scanned_at
      from public.tickets t
      join public.registrations r on r.id = t.registration_id
      join public.participants p on p.id = t.participant_id
      join public.categories c on c.id = r.category_id
      join public.event_sessions es on es.id = t.session_id
      left join public.checkin_scans f on f.ticket_id = t.id and f.is_first
     where t.event_id = p_event_id and t.status <> 'revoked'
     order by c.label, p.last_name, p.first_name;
end $$;
revoke all on function public.checkin_attendance_sheet(uuid) from public, anon;
grant execute on function public.checkin_attendance_sheet(uuid) to authenticated;
