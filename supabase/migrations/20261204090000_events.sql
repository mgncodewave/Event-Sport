-- =====================================================================
-- Event Sport · P03 Events (back-office)
-- events, event_sessions, categories, required_documents, event_rules,
-- publication checklist, status transitions, registration window,
-- cancellation intent (outbox), event team, duplication, compute_category.
-- RLS pattern: docs/DECISIONS.md D-013. Controls: SEC-04, SEC-05, SEC-07, SEC-13.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.event_status as enum ('draft', 'public', 'private', 'closed', 'cancelled');
create type public.category_sex as enum ('any', 'female', 'male');
create type public.refund_rule as enum ('full', 'minus_operator_fees', 'none');
create type public.document_type as enum ('identity', 'parental_authorization', 'medical_certificate', 'photo');
create type public.document_applies_to as enum ('all', 'minors');

-- ---------------------------------------------------------------------
-- events (M03-02, M03-04, M03-07). Everything that varies from one event
-- to another is a column, never a constant in the code.
-- ---------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  name text not null check (char_length(name) between 3 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  sport text not null check (char_length(sport) between 2 and 60),
  description text not null default '' check (char_length(description) <= 5000),
  venue text not null default '' check (char_length(venue) <= 200),
  venue_map_url text check (venue_map_url is null or (venue_map_url ~ '^https://[^[:space:]]+$' and char_length(venue_map_url) <= 500)),
  -- Path of the public visual in storage; the upload screen comes with the public site (P04).
  cover_image_path text check (cover_image_path is null or char_length(cover_image_path) <= 300),
  status public.event_status not null default 'draft',
  age_reference_mode public.age_reference_mode not null default 'first_match',
  age_calculation public.age_calculation not null default 'completed_years',
  -- Refund policy (RG-10). Cancellation by the organiser is always a full refund (RG-20).
  refund_cutoff_days integer not null default 7 check (refund_cutoff_days between 0 and 90),
  refund_before_cutoff public.refund_rule not null default 'minus_operator_fees',
  refund_after_cutoff public.refund_rule not null default 'none',
  refund_medical_exception boolean not null default true,
  -- Opening and closing are compared with now() in queries (no scheduled job).
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  -- Closing waiver by a manager (RG-06): set only by extend_registration(), always audited with a reason.
  registration_override_until timestamptz,
  timezone text not null default 'Africa/Libreville' check (timezone ~ '^[A-Za-z]+/[A-Za-z_]+$'),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_registration_window check (
    registration_opens_at is null or registration_closes_at is null or registration_opens_at < registration_closes_at),
  constraint events_cancelled_consistent check ((status = 'cancelled') = (cancelled_at is not null))
);
create index events_organization_idx on public.events (organization_id);
create index events_status_idx on public.events (status);
create trigger events_touch before update on public.events
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- event_sessions: one row per day or weekend of an event (M03-10, the
-- Weekend Cup has several). The first one gives the age reference date.
-- ---------------------------------------------------------------------
create table public.event_sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint event_sessions_order check (ends_at > starts_at),
  unique (id, event_id)
);
create index event_sessions_event_idx on public.event_sessions (event_id, starts_at);

-- ---------------------------------------------------------------------
-- categories (M03-03). Prices are integers in FCFA (RG-07). The team price
-- is planned but inactive until V1 (RG-22).
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  age_min integer not null check (age_min between 0 and 99),
  age_max integer check (age_max is null or age_max between 0 and 120),
  sex public.category_sex not null default 'any',
  level text check (level is null or char_length(level) between 1 and 40),
  quota integer not null check (quota between 0 and 100000),
  price_fcfa integer not null check (price_fcfa between 0 and 10000000),
  registration_deadline timestamptz,
  team_price_fcfa integer check (team_price_fcfa is null or team_price_fcfa between 0 and 10000000),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_age_order check (age_max is null or age_max >= age_min),
  unique (event_id, label),
  unique (id, event_id)
);
create index categories_event_idx on public.categories (event_id, position);
create trigger categories_touch before update on public.categories
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- required_documents (M03-05): document types required per category.
-- ---------------------------------------------------------------------
create table public.required_documents (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  category_id uuid not null,
  type public.document_type not null,
  applies_to public.document_applies_to not null default 'all',
  foreign key (category_id, event_id) references public.categories (id, event_id) on delete cascade,
  unique (category_id, type)
);
create index required_documents_event_idx on public.required_documents (event_id);

-- ---------------------------------------------------------------------
-- event_rules (M03-06): versioned rules; exactly one active version.
-- A published event never edits a version: a change creates the next one,
-- so every acceptance (P05) points to the exact text that was accepted.
-- ---------------------------------------------------------------------
create table public.event_rules (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  version integer not null check (version >= 1),
  body text not null check (char_length(body) between 1 and 30000),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (event_id, version)
);
create unique index event_rules_one_active on public.event_rules (event_id) where is_active;

-- ---------------------------------------------------------------------
-- Outbox (internal events). Cancelling an event records the intention to
-- refund and to message everybody (RG-20); P07 and P10 consume it.
-- ---------------------------------------------------------------------
create table private.outbox (
  id bigint generated always as identity primary key,
  topic text not null check (topic ~ '^[a-z][a-z0-9_.]{2,63}$'),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index outbox_pending_idx on private.outbox (id) where processed_at is null;
alter table private.outbox enable row level security;

-- ---------------------------------------------------------------------
-- members.event_id now has its foreign key (P01 left it open) and must
-- belong to the same organization as the event.
-- ---------------------------------------------------------------------
alter table public.members
  add constraint members_event_fk foreign key (event_id) references public.events (id) on delete cascade;

create function private.members_event_org_check() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.event_id is not null
     and not exists (select 1 from public.events e where e.id = new.event_id and e.organization_id = new.organization_id) then
    raise exception 'event_organization_mismatch' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger members_event_org before insert or update on public.members
  for each row execute function private.members_event_org_check();

-- ---------------------------------------------------------------------
-- Predicates (security definer, fixed search_path, D-013 §3)
-- ---------------------------------------------------------------------
create function private.event_is_public(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = p_event_id and e.status = 'public')
$$;

create function private.is_event_staff(p_event_id uuid, p_roles public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_event_staff(p_event_id, (select e.organization_id from public.events e where e.id = p_event_id), p_roles)
$$;

-- Manage = event_manager of the event (or of its whole organization) or platform admin.
create function private.can_manage_event(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin()
      or private.is_event_staff(p_event_id, array['event_manager']::public.app_role[])
$$;

-- Read in the back-office: any staff role of the event (matrix doc 01 §2: everybody reads the event).
create function private.can_read_event(p_event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin()
      or private.is_event_staff(p_event_id,
           array['event_manager', 'finance', 'document_verifier', 'communication', 'door_agent']::public.app_role[])
$$;

-- Creating an event is an organization-wide right (an event-scoped manager cannot create events).
create function private.can_create_event(p_organization_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin()
      or private.has_org_role(p_organization_id, array['event_manager']::public.app_role[])
$$;

create function private.event_status_of(p_event_id uuid) returns public.event_status
language sql stable security definer set search_path = '' as $$
  select e.status from public.events e where e.id = p_event_id
$$;

-- First day of the event in its own time zone, and the age reference date (RG-01).
-- SQL twin of referenceDate() in src/lib/age.ts.
create function private.event_first_day(p_event_id uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (min(s.starts_at) at time zone e.timezone)::date
  from public.events e
  join public.event_sessions s on s.event_id = e.id
  where e.id = p_event_id
  group by e.timezone
$$;

create function private.reference_date(p_mode public.age_reference_mode, p_first_day date) returns date
language sql immutable set search_path = '' as $$
  select case when p_mode = 'jan_1' then make_date(extract(year from p_first_day)::integer, 1, 1) else p_first_day end
$$;

revoke all on function private.event_is_public(uuid), private.is_event_staff(uuid, public.app_role[]),
  private.can_manage_event(uuid), private.can_read_event(uuid), private.can_create_event(uuid),
  private.event_status_of(uuid), private.event_first_day(uuid), private.reference_date(public.age_reference_mode, date)
  from public;
grant execute on function private.event_is_public(uuid), private.is_event_staff(uuid, public.app_role[]),
  private.can_manage_event(uuid), private.can_read_event(uuid), private.can_create_event(uuid),
  private.event_status_of(uuid), private.event_first_day(uuid), private.reference_date(public.age_reference_mode, date)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Guards and audit triggers
-- ---------------------------------------------------------------------
-- A cancelled event is frozen. Once published, the identity of the event
-- and its age rules cannot move under the feet of the people who registered.
create function private.events_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'cancelled' then
    raise exception 'event_cancelled' using errcode = 'P0001';
  end if;
  if old.status <> 'draft' and (
       new.slug is distinct from old.slug
       or new.organization_id is distinct from old.organization_id
       or new.age_reference_mode is distinct from old.age_reference_mode
       or new.age_calculation is distinct from old.age_calculation) then
    raise exception 'event_locked_field' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger events_guard before update on public.events
  for each row execute function private.events_guard();

-- Draft edits are not audited (autosave). Creation, deletion and every
-- change of a published event's rules of the game are.
create function private.audit_event_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op = 'INSERT' then
    perform private.write_audit('events', 'event.created', 'event', new.id::text, null,
      jsonb_build_object('name', new.name, 'slug', new.slug, 'status', new.status), new.organization_id);
    return new;
  elsif tg_op = 'DELETE' then
    perform private.write_audit('events', 'event.deleted', 'event', old.id::text,
      jsonb_build_object('name', old.name, 'slug', old.slug), null, old.organization_id);
    return old;
  end if;
  if old.status <> 'draft' then
    v_old := jsonb_build_object('registration_opens_at', old.registration_opens_at, 'registration_closes_at', old.registration_closes_at,
      'refund_cutoff_days', old.refund_cutoff_days, 'refund_before_cutoff', old.refund_before_cutoff,
      'refund_after_cutoff', old.refund_after_cutoff, 'refund_medical_exception', old.refund_medical_exception,
      'name', old.name, 'venue', old.venue);
    v_new := jsonb_build_object('registration_opens_at', new.registration_opens_at, 'registration_closes_at', new.registration_closes_at,
      'refund_cutoff_days', new.refund_cutoff_days, 'refund_before_cutoff', new.refund_before_cutoff,
      'refund_after_cutoff', new.refund_after_cutoff, 'refund_medical_exception', new.refund_medical_exception,
      'name', new.name, 'venue', new.venue);
    if v_old is distinct from v_new then
      perform private.write_audit('events', 'event.settings_changed', 'event', new.id::text, v_old, v_new, new.organization_id);
    end if;
  end if;
  return new;
end $$;
create trigger events_audit after insert or update or delete on public.events
  for each row execute function private.audit_event_change();

-- Children of an event: no write on a cancelled event; published changes are audited.
create function private.event_child_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_event uuid := case when tg_op = 'DELETE' then old.event_id else new.event_id end;
  v_status public.event_status := private.event_status_of(v_event);
  v_org uuid;
begin
  if v_status = 'cancelled' then
    raise exception 'event_cancelled' using errcode = 'P0001';
  end if;
  if v_status is not null and v_status <> 'draft' then
    select e.organization_id into v_org from public.events e where e.id = v_event;
    perform private.write_audit('events', 'event.' || tg_table_name || '_changed', tg_table_name,
      case when tg_op = 'DELETE' then old.id::text else new.id::text end,
      case when tg_op = 'INSERT' then null else to_jsonb(old) end,
      case when tg_op = 'DELETE' then null else to_jsonb(new) end, v_org);
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger event_sessions_guard before insert or update or delete on public.event_sessions
  for each row execute function private.event_child_guard();
create trigger categories_guard before insert or update or delete on public.categories
  for each row execute function private.event_child_guard();
create trigger required_documents_guard before insert or update or delete on public.required_documents
  for each row execute function private.event_child_guard();

-- A rules version never changes once the event is out of draft.
create function private.event_rules_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.body is distinct from old.body and private.event_status_of(old.event_id) <> 'draft' then
    raise exception 'rules_locked' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger event_rules_guard before update on public.event_rules
  for each row execute function private.event_rules_guard();

-- =====================================================================
-- Row Level Security (D-013)
-- =====================================================================
alter table public.events enable row level security;
alter table public.event_sessions enable row level security;
alter table public.categories enable row level security;
alter table public.required_documents enable row level security;
alter table public.event_rules enable row level security;

revoke all on public.events, public.event_sessions, public.categories, public.required_documents, public.event_rules
  from anon, authenticated;

-- events: the public reads published events only (drafts, private, closed and cancelled stay in the back-office);
-- staff read the events of their scope; managers write descriptive columns. Status moves by function only.
grant select on public.events to anon, authenticated;
grant insert (organization_id, name, slug, sport, description, venue, venue_map_url, cover_image_path,
              age_reference_mode, age_calculation, refund_cutoff_days, refund_before_cutoff, refund_after_cutoff,
              refund_medical_exception, registration_opens_at, registration_closes_at, timezone)
  on public.events to authenticated;
grant update (name, slug, sport, description, venue, venue_map_url, cover_image_path,
              age_reference_mode, age_calculation, refund_cutoff_days, refund_before_cutoff, refund_after_cutoff,
              refund_medical_exception, registration_opens_at, registration_closes_at, timezone)
  on public.events to authenticated;
grant delete on public.events to authenticated;

create policy events_select_public on public.events for select to anon, authenticated
  using (status = 'public');
create policy events_select_staff on public.events for select to authenticated
  using ((select private.can_read_event(id)));
create policy events_insert on public.events for insert to authenticated
  with check (status = 'draft' and (select private.can_create_event(organization_id)));
create policy events_update on public.events for update to authenticated
  using ((select private.can_manage_event(id)))
  with check ((select private.can_manage_event(id)));
create policy events_delete on public.events for delete to authenticated
  using (status = 'draft' and (select private.can_manage_event(id)));

-- event_sessions
grant select on public.event_sessions to anon, authenticated;
grant insert (event_id, name, starts_at, ends_at, position), update (name, starts_at, ends_at, position), delete
  on public.event_sessions to authenticated;
create policy event_sessions_select_public on public.event_sessions for select to anon, authenticated
  using ((select private.event_is_public(event_id)));
create policy event_sessions_select_staff on public.event_sessions for select to authenticated
  using ((select private.can_read_event(event_id)));
create policy event_sessions_insert on public.event_sessions for insert to authenticated
  with check ((select private.can_manage_event(event_id)));
create policy event_sessions_update on public.event_sessions for update to authenticated
  using ((select private.can_manage_event(event_id)))
  with check ((select private.can_manage_event(event_id)));
create policy event_sessions_delete on public.event_sessions for delete to authenticated
  using ((select private.can_manage_event(event_id)));

-- categories
grant select on public.categories to anon, authenticated;
grant insert (event_id, label, age_min, age_max, sex, level, quota, price_fcfa, registration_deadline, team_price_fcfa, position),
      update (label, age_min, age_max, sex, level, quota, price_fcfa, registration_deadline, team_price_fcfa, position),
      delete
  on public.categories to authenticated;
create policy categories_select_public on public.categories for select to anon, authenticated
  using ((select private.event_is_public(event_id)));
create policy categories_select_staff on public.categories for select to authenticated
  using ((select private.can_read_event(event_id)));
create policy categories_insert on public.categories for insert to authenticated
  with check ((select private.can_manage_event(event_id)));
create policy categories_update on public.categories for update to authenticated
  using ((select private.can_manage_event(event_id)))
  with check ((select private.can_manage_event(event_id)));
create policy categories_delete on public.categories for delete to authenticated
  using ((select private.can_manage_event(event_id)));

-- required_documents
grant select on public.required_documents to anon, authenticated;
grant insert (event_id, category_id, type, applies_to), update (type, applies_to), delete
  on public.required_documents to authenticated;
create policy required_documents_select_public on public.required_documents for select to anon, authenticated
  using ((select private.event_is_public(event_id)));
create policy required_documents_select_staff on public.required_documents for select to authenticated
  using ((select private.can_read_event(event_id)));
create policy required_documents_insert on public.required_documents for insert to authenticated
  with check ((select private.can_manage_event(event_id)));
create policy required_documents_update on public.required_documents for update to authenticated
  using ((select private.can_manage_event(event_id)))
  with check ((select private.can_manage_event(event_id)));
create policy required_documents_delete on public.required_documents for delete to authenticated
  using ((select private.can_manage_event(event_id)));

-- event_rules: the public reads the active version of a published event; staff read every version;
-- text is written through save_event_rules() only (no insert, no delete).
grant select on public.event_rules to anon, authenticated;
create policy event_rules_select_public on public.event_rules for select to anon, authenticated
  using (is_active and (select private.event_is_public(event_id)));
create policy event_rules_select_staff on public.event_rules for select to authenticated
  using ((select private.can_read_event(event_id)));

-- members: a manager sees the team of their event (names come from event_team()).
create policy members_select_event_manager on public.members for select to authenticated
  using (event_id is not null and (select private.can_manage_event(event_id)));

-- =====================================================================
-- Functions
-- =====================================================================

-- Publication checklist (M03-01, P6). Empty array = ready. SECURITY INVOKER: it reads what the caller may read.
create function public.event_publish_blockers(p_event_id uuid) returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_remove(array[
    case when not exists (select 1 from public.event_sessions s where s.event_id = e.id) then 'no_session' end,
    case when btrim(e.venue) = '' then 'no_venue' end,
    case when not exists (select 1 from public.categories c where c.event_id = e.id) then 'no_category' end,
    case when not exists (select 1 from public.event_rules r where r.event_id = e.id and r.is_active) then 'no_rules' end,
    case when e.registration_closes_at is not null
          and e.registration_closes_at > (select max(s.ends_at) from public.event_sessions s where s.event_id = e.id)
         then 'registration_closes_after_event' end
  ], null), '{}')
  from public.events e where e.id = p_event_id
$$;
revoke all on function public.event_publish_blockers(uuid) from public, anon;
grant execute on function public.event_publish_blockers(uuid) to authenticated;

-- Registration window by date comparison (RG-06, M03-07). The waiver (override) only postpones the closing.
-- 'open' | 'not_open' | 'closed' | 'cancelled' | 'unavailable' (draft or unknown). SECURITY INVOKER.
create function public.event_registration_state(p_event_id uuid) returns text
language plpgsql stable set search_path = '' as $$
declare
  e public.events;
  v_first timestamptz;
  v_close timestamptz;
begin
  select * into e from public.events where id = p_event_id;
  if not found or e.status = 'draft' then return 'unavailable'; end if;
  if e.status = 'cancelled' then return 'cancelled'; end if;
  if e.status = 'closed' then return 'closed'; end if;
  if e.registration_opens_at is not null and now() < e.registration_opens_at then return 'not_open'; end if;
  select min(s.starts_at) into v_first from public.event_sessions s where s.event_id = e.id;
  v_close := greatest(coalesce(e.registration_closes_at, v_first), e.registration_override_until);
  if v_close is not null and now() >= v_close then return 'closed'; end if;
  return 'open';
end $$;
revoke all on function public.event_registration_state(uuid) from public;
grant execute on function public.event_registration_state(uuid) to anon, authenticated;

-- Category of a participant (RG-01). SQL twin of categoriesFor() in src/features/events/categories.ts:
-- same cases tested on both sides. Several categories may match; none is a valid outcome. SECURITY INVOKER.
create function public.compute_category(p_event_id uuid, p_birth_date date, p_sex public.sex default null)
returns table (category_id uuid, age integer)
language plpgsql stable set search_path = '' as $$
declare
  e public.events;
  v_first date;
  v_ref date;
  v_age integer;
begin
  select * into e from public.events where id = p_event_id;
  if not found then
    raise exception 'event_not_found' using errcode = 'P0002';
  end if;
  v_first := private.event_first_day(p_event_id);
  if v_first is null then
    raise exception 'event_without_session' using errcode = 'P0001';
  end if;
  v_ref := private.reference_date(e.age_reference_mode, v_first);
  if p_birth_date > v_ref then
    return; -- born after the reference date: no category
  end if;
  v_age := private.age_at(p_birth_date, v_ref, e.age_calculation);
  return query
    select c.id, v_age
    from public.categories c
    where c.event_id = p_event_id
      and v_age >= c.age_min and (c.age_max is null or v_age <= c.age_max)
      and (c.sex = 'any' or c.sex::text = p_sex::text)
    order by c.age_min desc, c.position, c.label;
end $$;
revoke all on function public.compute_category(uuid, date, public.sex) from public;
grant execute on function public.compute_category(uuid, date, public.sex) to anon, authenticated;

-- Rules text. Draft: one editable version. Published: each change is a new version (the old one stays).
create function public.save_event_rules(p_event_id uuid, p_body text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  v_active public.event_rules;
  v_version integer;
begin
  select * into e from public.events where id = p_event_id;
  if not found or not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if e.status = 'cancelled' then
    raise exception 'event_cancelled' using errcode = 'P0001';
  end if;
  if p_body is null or btrim(p_body) = '' or char_length(p_body) > 30000 then
    raise exception 'invalid_rules' using errcode = '22023';
  end if;
  select * into v_active from public.event_rules r where r.event_id = p_event_id and r.is_active;
  if not found then
    insert into public.event_rules (event_id, version, body, is_active)
    values (p_event_id, coalesce((select max(version) from public.event_rules where event_id = p_event_id), 0) + 1, p_body, true)
    returning version into v_version;
    return v_version;
  end if;
  if v_active.body = p_body then
    return v_active.version;
  end if;
  if e.status = 'draft' then
    update public.event_rules set body = p_body where id = v_active.id;
    return v_active.version;
  end if;
  update public.event_rules set is_active = false where id = v_active.id;
  insert into public.event_rules (event_id, version, body, is_active)
  values (p_event_id, v_active.version + 1, p_body, true)
  returning version into v_version;
  perform private.write_audit('events', 'event.rules_versioned', 'event', p_event_id::text,
    jsonb_build_object('version', v_active.version), jsonb_build_object('version', v_version), e.organization_id);
  return v_version;
end $$;
revoke all on function public.save_event_rules(uuid, text) from public, anon;
grant execute on function public.save_event_rules(uuid, text) to authenticated;

-- Status transitions. Publication and re-opening re-run the checklist.
--   draft -> public | private ; private -> public ; public | private -> closed ; closed -> public | private
create function public.change_event_status(p_event_id uuid, p_to public.event_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  v_blockers text[];
  v_ok boolean;
begin
  select * into e from public.events where id = p_event_id for update;
  if not found or not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_ok := (e.status = 'draft' and p_to in ('public', 'private'))
       or (e.status = 'private' and p_to = 'public')
       or (e.status in ('public', 'private') and p_to = 'closed')
       or (e.status = 'closed' and p_to in ('public', 'private'));
  if not v_ok then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if p_to in ('public', 'private') then
    v_blockers := public.event_publish_blockers(p_event_id);
    if cardinality(v_blockers) > 0 then
      raise exception 'publish_blocked' using errcode = 'P0001', detail = array_to_string(v_blockers, ',');
    end if;
  end if;
  update public.events set status = p_to where id = p_event_id;
  perform private.write_audit('events',
    case when e.status = 'draft' then 'event.published' when p_to = 'closed' then 'event.closed' else 'event.reopened' end,
    'event', p_event_id::text, jsonb_build_object('status', e.status), jsonb_build_object('status', p_to), e.organization_id);
end $$;
revoke all on function public.change_event_status(uuid, public.event_status) from public, anon;
grant execute on function public.change_event_status(uuid, public.event_status) to authenticated;

-- Closing waiver (RG-06): postpones the closing, with a reason, traced.
create function public.extend_registration(p_event_id uuid, p_until timestamptz, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  v_last timestamptz;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into e from public.events where id = p_event_id for update;
  if not found or not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if e.status not in ('public', 'private') then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 500 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select max(s.ends_at) into v_last from public.event_sessions s where s.event_id = p_event_id;
  if p_until <= now() or p_until > coalesce(v_last, now() + interval '30 days') then
    raise exception 'invalid_until' using errcode = '22023';
  end if;
  update public.events set registration_override_until = p_until where id = p_event_id;
  perform private.write_audit('events', 'event.registration_extended', 'event', p_event_id::text,
    jsonb_build_object('override_until', e.registration_override_until),
    jsonb_build_object('override_until', p_until), e.organization_id, null, null,
    jsonb_build_object('reason', v_reason));
end $$;
revoke all on function public.extend_registration(uuid, timestamptz, text) from public, anon;
grant execute on function public.extend_registration(uuid, timestamptz, text) to authenticated;

-- Cancellation by the organiser (RG-20): state + internal event. Refunds (P07) and messages (P10) consume it.
create function public.cancel_event(p_event_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into e from public.events where id = p_event_id for update;
  if not found or not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if e.status not in ('public', 'private', 'closed') then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 500 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update public.events set status = 'cancelled', cancelled_at = now() where id = p_event_id;
  insert into private.outbox (topic, payload)
  values ('event.cancelled', jsonb_build_object('event_id', p_event_id, 'organization_id', e.organization_id,
          'reason', v_reason, 'refund', 'full'));
  perform private.write_audit('events', 'event.cancelled', 'event', p_event_id::text,
    jsonb_build_object('status', e.status), jsonb_build_object('status', 'cancelled'), e.organization_id, null, null,
    jsonb_build_object('reason', v_reason));
end $$;
revoke all on function public.cancel_event(uuid, text) from public, anon;
grant execute on function public.cancel_event(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Event team (M03-08, SEC-07). A manager assigns a role of the event to an
-- existing account, for a limited time. Staff accounts are created by the
-- platform administrator only: a role other than door agent can only go to
-- a profile that already holds a staff grant. Everything is audited and the
-- person concerned is notified (members triggers from P01 and P02).
-- ---------------------------------------------------------------------
create function private.max_grant_expiry(p_event_id uuid, p_role public.app_role) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case
    when p_role = 'door_agent'
      then least(now() + interval '7 days', coalesce(max(s.ends_at), now()) + interval '4 hours')
    else coalesce(max(s.ends_at), now()) + interval '30 days'
  end
  from public.events e
  left join public.event_sessions s on s.event_id = e.id
  where e.id = p_event_id
$$;
revoke all on function private.max_grant_expiry(uuid, public.app_role) from public;
grant execute on function private.max_grant_expiry(uuid, public.app_role) to authenticated, service_role;

create function public.grant_event_role(p_event_id uuid, p_identifier text, p_role public.app_role, p_expires_at timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  v_ident text := btrim(coalesce(p_identifier, ''));
  v_profile uuid;
  v_id uuid;
begin
  select * into e from public.events where id = p_event_id;
  if not found or not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role not in ('event_manager', 'finance', 'document_verifier', 'communication', 'door_agent') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if e.status = 'cancelled' then
    raise exception 'event_cancelled' using errcode = 'P0001';
  end if;
  select p.id into v_profile from public.profiles p
  where case when v_ident like '%@%' then lower(p.email) = lower(v_ident)
             else p.phone = private.normalize_phone(v_ident) end;
  -- One neutral error whether the account does not exist or is not a staff account (no probing).
  if v_profile is null
     or (p_role <> 'door_agent'
         and not exists (select 1 from public.members m where m.profile_id = v_profile and m.role <> 'door_agent')) then
    raise exception 'grantee_unavailable' using errcode = '22023';
  end if;
  if v_profile = auth.uid() then
    raise exception 'cannot_grant_self' using errcode = '42501';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > private.max_grant_expiry(p_event_id, p_role) then
    raise exception 'invalid_expiry' using errcode = '22023';
  end if;
  insert into public.members (organization_id, profile_id, role, event_id, expires_at, created_by)
  values (e.organization_id, v_profile, p_role, p_event_id, p_expires_at, auth.uid())
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    update public.members set expires_at = p_expires_at
    where profile_id = v_profile and organization_id = e.organization_id and role = p_role and event_id = p_event_id
    returning id into v_id;
  end if;
  return v_id;
end $$;
revoke all on function public.grant_event_role(uuid, text, public.app_role, timestamptz) from public, anon;
grant execute on function public.grant_event_role(uuid, text, public.app_role, timestamptz) to authenticated;

create function public.revoke_event_role(p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.members;
begin
  select * into v_member from public.members where id = p_member_id and event_id is not null;
  if not found or not private.can_manage_event(v_member.event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.members where id = p_member_id;
end $$;
revoke all on function public.revoke_event_role(uuid) from public, anon;
grant execute on function public.revoke_event_role(uuid) to authenticated;

-- Door agents (P02) now follow the same expiry cap: 7 days, and never beyond the end of the event + 4 h.
create or replace function public.grant_door_agent(
  p_profile_id uuid,
  p_organization_id uuid,
  p_event_id uuid,
  p_expires_at timestamptz
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not (private.is_event_staff(p_event_id, p_organization_id, array['event_manager']::public.app_role[])
          or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_profile_id = auth.uid() then
    raise exception 'cannot_grant_self' using errcode = '42501';
  end if;
  if p_expires_at <= now() or p_expires_at > private.max_grant_expiry(p_event_id, 'door_agent') then
    raise exception 'invalid_expiry' using errcode = '22023';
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

-- Team of an event with names (profiles are not readable by managers). The phone is masked.
create function public.event_team(p_event_id uuid)
returns table (member_id uuid, role public.app_role, first_name text, last_name text, phone_tail text,
               expires_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select m.id, m.role, p.first_name, p.last_name, right(coalesce(p.phone, ''), 2), m.expires_at, m.created_at
    from public.members m join public.profiles p on p.id = m.profile_id
    where m.event_id = p_event_id
    order by m.created_at;
end $$;
revoke all on function public.event_team(uuid) from public, anon;
grant execute on function public.event_team(uuid) to authenticated;

-- Duplication (M03-12): categories, required documents and the active rules; dates are to be entered.
create function public.duplicate_event(p_event_id uuid, p_name text, p_slug text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  src public.events;
  v_new uuid;
begin
  select * into src from public.events where id = p_event_id;
  if not found or not private.can_manage_event(p_event_id) or not private.can_create_event(src.organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.events (organization_id, name, slug, sport, description, venue, venue_map_url, cover_image_path,
    age_reference_mode, age_calculation, refund_cutoff_days, refund_before_cutoff, refund_after_cutoff,
    refund_medical_exception, timezone)
  values (src.organization_id, p_name, p_slug, src.sport, src.description, src.venue, src.venue_map_url, src.cover_image_path,
    src.age_reference_mode, src.age_calculation, src.refund_cutoff_days, src.refund_before_cutoff, src.refund_after_cutoff,
    src.refund_medical_exception, src.timezone)
  returning id into v_new;

  insert into public.categories (event_id, label, age_min, age_max, sex, level, quota, price_fcfa, team_price_fcfa, position)
  select v_new, c.label, c.age_min, c.age_max, c.sex, c.level, c.quota, c.price_fcfa, c.team_price_fcfa, c.position
  from public.categories c where c.event_id = p_event_id;

  insert into public.required_documents (event_id, category_id, type, applies_to)
  select v_new, nc.id, d.type, d.applies_to
  from public.required_documents d
  join public.categories oc on oc.id = d.category_id
  join public.categories nc on nc.event_id = v_new and nc.label = oc.label
  where d.event_id = p_event_id;

  insert into public.event_rules (event_id, version, body, is_active)
  select v_new, 1, r.body, true from public.event_rules r where r.event_id = p_event_id and r.is_active;

  perform private.write_audit('events', 'event.duplicated', 'event', v_new::text, null, null, src.organization_id, null, null,
    jsonb_build_object('source_event_id', p_event_id));
  return v_new;
end $$;
revoke all on function public.duplicate_event(uuid, text, text) from public, anon;
grant execute on function public.duplicate_event(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Draft saving (S20). The wizard sends the whole list of a step; these
-- functions replace it in ONE transaction. SECURITY INVOKER: every write goes
-- through the caller's privileges, RLS, column grants, guards and audit.
-- ---------------------------------------------------------------------
create function public.replace_event_sessions(p_event_id uuid, p_sessions jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_item jsonb;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_pos integer := 0;
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_sessions) is distinct from 'array' or jsonb_array_length(p_sessions) > 20 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  select coalesce(array_agg(nullif(i ->> 'id', '')::uuid) filter (where nullif(i ->> 'id', '') is not null), '{}')
    into v_ids from jsonb_array_elements(p_sessions) i;
  delete from public.event_sessions where event_id = p_event_id and id <> all (v_ids);
  for v_item in select * from jsonb_array_elements(p_sessions) loop
    v_id := nullif(v_item ->> 'id', '')::uuid;
    if v_id is not null then
      update public.event_sessions
         set name = v_item ->> 'name', starts_at = (v_item ->> 'starts_at')::timestamptz,
             ends_at = (v_item ->> 'ends_at')::timestamptz, position = v_pos
       where id = v_id and event_id = p_event_id;
      if not found then
        raise exception 'session_not_found' using errcode = 'P0002';
      end if;
    else
      insert into public.event_sessions (event_id, name, starts_at, ends_at, position)
      values (p_event_id, v_item ->> 'name', (v_item ->> 'starts_at')::timestamptz, (v_item ->> 'ends_at')::timestamptz, v_pos);
    end if;
    v_pos := v_pos + 1;
  end loop;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.position), '[]')
          from public.event_sessions s where s.event_id = p_event_id);
end $$;
revoke all on function public.replace_event_sessions(uuid, jsonb) from public, anon;
grant execute on function public.replace_event_sessions(uuid, jsonb) to authenticated;

-- Categories with their required documents: [{id?, label, age_min, age_max, sex, level, quota, price_fcfa,
-- registration_deadline, team_price_fcfa, documents: [{type, applies_to}]}]
create function public.replace_event_categories(p_event_id uuid, p_categories jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_item jsonb;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_pos integer := 0;
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_categories) is distinct from 'array' or jsonb_array_length(p_categories) > 30 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  select coalesce(array_agg(nullif(i ->> 'id', '')::uuid) filter (where nullif(i ->> 'id', '') is not null), '{}')
    into v_ids from jsonb_array_elements(p_categories) i;
  -- Removed categories go first so a label can be reused in the same save.
  delete from public.categories where event_id = p_event_id and id <> all (v_ids);
  for v_item in select * from jsonb_array_elements(p_categories) loop
    v_id := nullif(v_item ->> 'id', '')::uuid;
    if v_id is not null then
      update public.categories
         set label = v_item ->> 'label', age_min = (v_item ->> 'age_min')::integer,
             age_max = (v_item ->> 'age_max')::integer, sex = (v_item ->> 'sex')::public.category_sex,
             level = nullif(v_item ->> 'level', ''), quota = (v_item ->> 'quota')::integer,
             price_fcfa = (v_item ->> 'price_fcfa')::integer,
             registration_deadline = (v_item ->> 'registration_deadline')::timestamptz,
             team_price_fcfa = (v_item ->> 'team_price_fcfa')::integer, position = v_pos
       where id = v_id and event_id = p_event_id;
      if not found then
        raise exception 'category_not_found' using errcode = 'P0002';
      end if;
    else
      insert into public.categories (event_id, label, age_min, age_max, sex, level, quota, price_fcfa,
                                     registration_deadline, team_price_fcfa, position)
      values (p_event_id, v_item ->> 'label', (v_item ->> 'age_min')::integer, (v_item ->> 'age_max')::integer,
              (v_item ->> 'sex')::public.category_sex, nullif(v_item ->> 'level', ''), (v_item ->> 'quota')::integer,
              (v_item ->> 'price_fcfa')::integer, (v_item ->> 'registration_deadline')::timestamptz,
              (v_item ->> 'team_price_fcfa')::integer, v_pos)
      returning id into v_id;
    end if;
    delete from public.required_documents d
     where d.category_id = v_id
       and d.type::text <> all (coalesce(array(select x ->> 'type' from jsonb_array_elements(coalesce(v_item -> 'documents', '[]')) x), '{}'));
    insert into public.required_documents (event_id, category_id, type, applies_to)
    select p_event_id, v_id, (x ->> 'type')::public.document_type, (x ->> 'applies_to')::public.document_applies_to
    from jsonb_array_elements(coalesce(v_item -> 'documents', '[]')) x
    on conflict (category_id, type) do update set applies_to = excluded.applies_to;
    v_pos := v_pos + 1;
  end loop;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label) order by c.position), '[]')
          from public.categories c where c.event_id = p_event_id);
end $$;
revoke all on function public.replace_event_categories(uuid, jsonb) from public, anon;
grant execute on function public.replace_event_categories(uuid, jsonb) to authenticated;
