-- =====================================================================
-- Event Sport · P01 Foundations
-- Enums, private helper schema, organizations, profiles, members (minimal,
-- extended in P02), audit_log (write-only), rate limiting, age function.
-- RLS pattern: docs/DECISIONS.md D-013.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Private schema: helpers and internal tables. Not exposed by the API
-- (only `public` and `graphql_public` are in supabase/config.jsonc).
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon, service_role;

-- ---------------------------------------------------------------------
-- Enums (English identifiers, D-001)
-- ---------------------------------------------------------------------
create type public.app_role as enum (
  'participant', 'door_agent', 'event_manager', 'document_verifier',
  'finance', 'communication', 'platform_admin'
);

create type public.registration_status as enum (
  'draft', 'pending_payment', 'reserved_cash', 'paid', 'documents_review',
  'rejected', 'validated', 'present', 'expired', 'abandoned', 'cancelled', 'refunded'
);

create type public.payment_status as enum ('pending', 'confirmed', 'failed', 'expired', 'mismatch');
create type public.payment_mode as enum ('mobile_money', 'cash', 'free');
create type public.age_calculation as enum ('completed_years', 'birth_year');
create type public.age_reference_mode as enum ('first_match', 'jan_1');
create type public.organization_status as enum ('active', 'suspended');
create type public.audit_category as enum ('security', 'roles', 'events', 'registrations', 'documents', 'finance', 'checkin', 'exports', 'system');

-- ---------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------
create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- organizations (D-009: multi-organisation from day one)
-- ---------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status public.organization_status not null default 'active',
  -- Commission in basis points (V2). Integer, never a float.
  commission_bp integer not null default 0 check (commission_bp between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger organizations_touch before update on public.organizations
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- profiles (one per auth user; completed in P02)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text unique check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  first_name text check (char_length(first_name) <= 80),
  last_name text check (char_length(last_name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- members: role of a profile in an organization, optionally limited to an
-- event and a duration (SEC-07). Created here because the role helpers need
-- it; P02 adds the management flows. event_id gets its FK in P03.
-- ---------------------------------------------------------------------
create table public.members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  event_id uuid,
  expires_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint members_role_not_participant check (role <> 'participant'),
  constraint members_door_agent_scoped check (role <> 'door_agent' or (event_id is not null and expires_at is not null))
);
create unique index members_unique_grant
  on public.members (profile_id, organization_id, role, coalesce(event_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index members_profile_idx on public.members (profile_id);

-- ---------------------------------------------------------------------
-- Role helpers (security definer, fixed search_path, D-013 §3)
-- Staff roles require aal2 (TOTP), except door_agent (SMS login + device PIN, D-008).
-- ---------------------------------------------------------------------
create function private.is_aal2() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;

create function private.current_roles() returns setof public.app_role
language sql stable security definer set search_path = '' as $$
  select distinct m.role
  from public.members m
  where m.profile_id = auth.uid()
    and (m.expires_at is null or m.expires_at > now())
    and (m.role = 'door_agent' or private.is_aal2())
$$;

create function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.profile_id = auth.uid()
      and m.role = 'platform_admin'
      and (m.expires_at is null or m.expires_at > now())
  ) and private.is_aal2()
$$;

create function private.has_org_role(p_organization_id uuid, p_roles public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.profile_id = auth.uid()
      and m.organization_id = p_organization_id
      and m.event_id is null
      and m.role = any (p_roles)
      and (m.expires_at is null or m.expires_at > now())
      and (m.role = 'door_agent' or private.is_aal2())
  )
$$;

-- Organization-wide grants (event_id null) also cover every event of that organization.
-- The organization of the event is passed explicitly until `events` exists (P03 adds an overload).
create function private.is_event_staff(p_event_id uuid, p_organization_id uuid, p_roles public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.profile_id = auth.uid()
      and m.organization_id = p_organization_id
      and (m.event_id = p_event_id or m.event_id is null)
      and m.role = any (p_roles)
      and (m.expires_at is null or m.expires_at > now())
      and (m.role = 'door_agent' or private.is_aal2())
  )
$$;

revoke all on all functions in schema private from public;
grant execute on function private.is_aal2(), private.current_roles(), private.is_platform_admin(),
  private.has_org_role(uuid, public.app_role[]), private.is_event_staff(uuid, uuid, public.app_role[])
  to authenticated, service_role;

-- ---------------------------------------------------------------------
-- audit_log: write-only (SEC-13, RG-18). No UPDATE/DELETE for anyone,
-- enforced by privileges AND a trigger (defence in depth).
-- ---------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  organization_id uuid references public.organizations (id),
  actor_id uuid,
  actor_role text,
  category public.audit_category not null,
  action text not null check (action ~ '^[a-z][a-z0-9_.]{2,63}$'),
  target_type text,
  target_id text,
  before jsonb,
  after jsonb,
  ip inet,
  meta jsonb
);
create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, at desc);
create index audit_log_target_idx on public.audit_log (target_type, target_id);

create function private.audit_log_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log is append-only' using errcode = 'insufficient_privilege';
end $$;
create trigger audit_log_no_update before update or delete on public.audit_log
  for each statement execute function private.audit_log_immutable();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function private.audit_log_immutable();

-- The only way in. Called by other security definer functions and by the server (service_role).
-- Not executable by anon/authenticated: users cannot forge entries.
create function private.write_audit(
  p_category public.audit_category,
  p_action text,
  p_target_type text default null,
  p_target_id text default null,
  p_before jsonb default null,
  p_after jsonb default null,
  p_organization_id uuid default null,
  p_actor_id uuid default null,
  p_ip inet default null,
  p_meta jsonb default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_actor uuid := coalesce(p_actor_id, auth.uid());
begin
  insert into public.audit_log (organization_id, actor_id, actor_role, category, action, target_type, target_id, before, after, ip, meta)
  values (p_organization_id, v_actor, coalesce(auth.jwt() ->> 'role', current_user), p_category, p_action,
          p_target_type, p_target_id, p_before, p_after, p_ip, p_meta)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function private.write_audit(public.audit_category, text, text, text, jsonb, jsonb, uuid, uuid, inet, jsonb) from public;
grant execute on function private.write_audit(public.audit_category, text, text, text, jsonb, jsonb, uuid, uuid, inet, jsonb) to service_role;

-- Server entry point (supabase-js .rpc only reaches the public schema): service_role only.
create function public.write_audit(
  p_category public.audit_category,
  p_action text,
  p_target_type text default null,
  p_target_id text default null,
  p_before jsonb default null,
  p_after jsonb default null,
  p_organization_id uuid default null,
  p_actor_id uuid default null,
  p_ip inet default null,
  p_meta jsonb default null
) returns bigint
language sql security definer set search_path = '' as $$
  select private.write_audit(p_category, p_action, p_target_type, p_target_id, p_before, p_after,
                             p_organization_id, p_actor_id, p_ip, p_meta)
$$;
revoke all on function public.write_audit(public.audit_category, text, text, text, jsonb, jsonb, uuid, uuid, inet, jsonb) from public, anon, authenticated;
grant execute on function public.write_audit(public.audit_category, text, text, text, jsonb, jsonb, uuid, uuid, inet, jsonb) to service_role;

-- ---------------------------------------------------------------------
-- Rate limiting (fixed window, atomic). Keys are hashed by the server (no personal data).
-- ---------------------------------------------------------------------
create table private.rate_limits (
  rule text not null,
  key text not null check (char_length(key) <= 128),
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (rule, key, window_start)
);
alter table private.rate_limits enable row level security;
create index rate_limits_window_idx on private.rate_limits (window_start);

create function public.rate_limit_consume(p_rule text, p_key text, p_limit integer, p_window_seconds integer)
returns table (allowed boolean, remaining integer, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  if p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate rule' using errcode = '22023';
  end if;
  insert into private.rate_limits as r (rule, key, window_start, count)
  values (p_rule, p_key, v_window, 1)
  on conflict (rule, key, window_start) do update set count = r.count + 1
  returning r.count into v_count;

  allowed := v_count <= p_limit;
  remaining := greatest(0, p_limit - v_count);
  retry_after_seconds := case when allowed then 0
    else ceil(extract(epoch from (v_window + make_interval(secs => p_window_seconds) - now())))::integer end;
  return next;
end $$;
revoke all on function public.rate_limit_consume(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_consume(text, text, integer, integer) to service_role;

create function private.rate_limit_cleanup() returns integer
language sql security definer set search_path = '' as $$
  with deleted as (
    delete from private.rate_limits where window_start < now() - interval '2 days' returning 1
  ) select count(*)::integer from deleted
$$;

-- ---------------------------------------------------------------------
-- Age (RG-01, D-005): SQL twin of src/lib/age.ts. Same cases tested on both sides.
-- ---------------------------------------------------------------------
create function private.age_at(p_birth date, p_reference date, p_calculation public.age_calculation)
returns integer
language plpgsql immutable set search_path = '' as $$
begin
  if p_reference < p_birth then
    raise exception 'reference date before birth date' using errcode = '22023';
  end if;
  if p_calculation = 'birth_year' then
    return extract(year from p_reference)::integer - extract(year from p_birth)::integer;
  end if;
  -- Completed years; a 29 February birthday is reached on 1 March in non-leap years.
  return extract(year from p_reference)::integer - extract(year from p_birth)::integer
    - case when (extract(month from p_reference), extract(day from p_reference))
                < (extract(month from p_birth), extract(day from p_birth)) then 1 else 0 end;
end $$;
grant execute on function private.age_at(date, date, public.age_calculation) to authenticated, anon, service_role;

-- =====================================================================
-- Row Level Security (D-013): enable, revoke defaults, grant minimal.
-- =====================================================================
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.members enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.organizations, public.profiles, public.members, public.audit_log from anon, authenticated;
revoke update, delete, truncate on public.audit_log from service_role;
revoke insert on public.audit_log from service_role; -- inserts go through write_audit only

-- organizations: members of the organization and platform admins read; only admins write.
grant select on public.organizations to authenticated;
grant insert, update on public.organizations to authenticated;
create policy organizations_select on public.organizations for select to authenticated
  using (
    (select private.is_platform_admin())
    or id in (
      select m.organization_id from public.members m
      where m.profile_id = (select auth.uid()) and (m.expires_at is null or m.expires_at > now())
    )
  );
create policy organizations_insert on public.organizations for insert to authenticated
  with check ((select private.is_platform_admin()));
create policy organizations_update on public.organizations for update to authenticated
  using ((select private.is_platform_admin()))
  with check ((select private.is_platform_admin()));

-- profiles: a user reads and updates their own profile; platform admins read all (aal2).
-- Inserts come from the auth trigger (P02), never from the client.
grant select, update (phone, email, first_name, last_name) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_select_admin on public.profiles for select to authenticated
  using ((select private.is_platform_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- members: a user sees their own grants; platform admins see and manage all (SEC-07: only admin assigns roles).
grant select, insert, delete on public.members to authenticated;
create policy members_select_own on public.members for select to authenticated
  using (profile_id = (select auth.uid()));
create policy members_select_admin on public.members for select to authenticated
  using ((select private.is_platform_admin()));
create policy members_insert_admin on public.members for insert to authenticated
  with check ((select private.is_platform_admin()) and profile_id <> (select auth.uid()));
create policy members_delete_admin on public.members for delete to authenticated
  using ((select private.is_platform_admin()) and profile_id <> (select auth.uid()));

-- Every role change is audited (SEC-07), whoever performs it.
create function private.audit_members_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit('roles', 'role.granted', 'member', new.id::text, null, to_jsonb(new), new.organization_id);
    return new;
  else
    perform private.write_audit('roles', 'role.revoked', 'member', old.id::text, to_jsonb(old), null, old.organization_id);
    return old;
  end if;
end $$;
create trigger members_audit after insert or delete on public.members
  for each row execute function private.audit_members_change();

-- audit_log: read-only viewer for platform admins; finance reads financial entries only (D-014 point 17).
grant select on public.audit_log to authenticated;
create policy audit_select_admin on public.audit_log for select to authenticated
  using ((select private.is_platform_admin()));
create policy audit_select_finance on public.audit_log for select to authenticated
  using (category = 'finance' and organization_id is not null
         and (select private.has_org_role(organization_id, array['finance']::public.app_role[])));
