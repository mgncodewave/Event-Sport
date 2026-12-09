-- P11 (part 4): staff account management (S24). Platform admins manage who holds which organization-wide role.
--
--   - list the staff accounts with their roles; grant, change and remove an organization-wide role;
--   - suspend a staff account (its roles are set aside, its sessions closed) and bring it back;
--   - rules enforced here, not in the page: aal2 (is_platform_admin), nobody changes their own roles (no self-elevation),
--     the last active platform admin can neither lose the role nor be suspended, 'participant' is never a staff role,
--     every change is written to the audit log (category roles) and the person is told in the app.
--   The roles of one event (equipe page: grant_event_role) stay with the manager of that event.

create table public.suspended_members (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  event_id uuid,
  expires_at timestamptz,
  created_by uuid,
  created_at timestamptz not null,
  suspended_at timestamptz not null default now(),
  suspended_by uuid references public.profiles (id),
  reason text check (reason is null or char_length(reason) <= 300)
);
create index suspended_members_profile_idx on public.suspended_members (profile_id);
alter table public.suspended_members enable row level security;
revoke all on public.suspended_members from anon, authenticated;

-- Number of active platform admins other than the given profile (an expired grant does not count).
create function private.other_active_admins(p_profile_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct m.profile_id)::integer from public.members m
   where m.role = 'platform_admin' and m.profile_id <> p_profile_id and (m.expires_at is null or m.expires_at > now())
$$;
revoke all on function private.other_active_admins(uuid) from public;
grant execute on function private.other_active_admins(uuid) to service_role;

create function public.staff_accounts_list(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns table (
  profile_id uuid, first_name text, last_name text, email text, phone_masked text, roles jsonb, suspended boolean,
  last_sign_in_at timestamptz, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    with staff as (
      select m.profile_id as pid from public.members m where m.role <> 'door_agent'
      union
      select s.profile_id from public.suspended_members s
    )
    select p.id, p.first_name, p.last_name, p.email, private.mask_phone(p.phone),
           coalesce((select jsonb_agg(jsonb_build_object('member_id', m.id, 'role', m.role, 'organization_id', m.organization_id,
                                                         'organization', o.name, 'event_id', m.event_id, 'expires_at', m.expires_at)
                                      order by m.role)
                       from public.members m join public.organizations o on o.id = m.organization_id where m.profile_id = p.id), '[]'::jsonb),
           exists (select 1 from public.suspended_members s where s.profile_id = p.id),
           (select nullif(to_jsonb(u) ->> 'last_sign_in_at', '')::timestamptz from auth.users u where u.id = p.id),
           count(*) over ()
      from public.profiles p
     where p.id in (select pid from staff)
       and (v_search is null or p.email ilike '%' || v_search || '%' or p.last_name ilike '%' || v_search || '%'
            or p.first_name ilike '%' || v_search || '%')
     order by p.last_name nulls last, p.email
     limit greatest(1, least(coalesce(p_limit, 50), 200)) offset greatest(coalesce(p_offset, 0), 0);
end $$;
revoke all on function public.staff_accounts_list(text, integer, integer) from public, anon;
grant execute on function public.staff_accounts_list(text, integer, integer) to authenticated;

-- Grants an organization-wide role to an existing account (found by e-mail or phone). The same neutral answer is given
-- whether the account does not exist or cannot receive the role (no probing).
create function public.staff_account_grant(p_identifier text, p_organization_id uuid, p_role public.app_role)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ident text := btrim(coalesce(p_identifier, ''));
  v_profile uuid;
  v_id uuid;
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role not in ('event_manager', 'finance', 'document_verifier', 'communication', 'platform_admin') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  select p.id into v_profile from public.profiles p
   where case when v_ident like '%@%' then lower(p.email) = lower(v_ident) else p.phone = private.normalize_phone(v_ident) end;
  if v_profile is null or exists (select 1 from public.suspended_members s where s.profile_id = v_profile)
     or not exists (select 1 from public.organizations o where o.id = p_organization_id) then
    raise exception 'grantee_unavailable' using errcode = '22023';
  end if;
  if v_profile = auth.uid() then
    raise exception 'cannot_change_self' using errcode = '42501';
  end if;
  insert into public.members (organization_id, profile_id, role, event_id, expires_at, created_by)
  values (p_organization_id, v_profile, p_role, null, null, auth.uid())
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    select m.id into v_id from public.members m
     where m.profile_id = v_profile and m.organization_id = p_organization_id and m.role = p_role and m.event_id is null;
  else
    perform private.write_audit('roles', 'staff.role_granted', 'profile', v_profile::text, null,
      jsonb_build_object('role', p_role, 'organization_id', p_organization_id), p_organization_id);
    insert into public.notifications (profile_id, kind, payload)
    values (v_profile, 'account.role_granted', jsonb_build_object('role', p_role));
  end if;
  return v_id;
end $$;
revoke all on function public.staff_account_grant(text, uuid, public.app_role) from public, anon;
grant execute on function public.staff_account_grant(text, uuid, public.app_role) to authenticated;

create function public.staff_account_change_role(p_member_id uuid, p_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.members;
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role not in ('event_manager', 'finance', 'document_verifier', 'communication', 'platform_admin') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  select * into m from public.members where id = p_member_id and event_id is null;
  if not found or m.role = 'door_agent' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if m.profile_id = auth.uid() then
    raise exception 'cannot_change_self' using errcode = '42501';
  end if;
  if m.role = p_role then
    return;
  end if;
  if m.role = 'platform_admin' and private.other_active_admins(m.profile_id) = 0 then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;
  begin
    update public.members set role = p_role where id = m.id;
  exception when unique_violation then
    raise exception 'role_already_held' using errcode = '22023';
  end;
  perform private.write_audit('roles', 'staff.role_changed', 'profile', m.profile_id::text,
    jsonb_build_object('role', m.role), jsonb_build_object('role', p_role), m.organization_id);
  insert into public.notifications (profile_id, kind, payload)
  values (m.profile_id, 'account.role_changed', jsonb_build_object('role', p_role));
end $$;
revoke all on function public.staff_account_change_role(uuid, public.app_role) from public, anon;
grant execute on function public.staff_account_change_role(uuid, public.app_role) to authenticated;

create function public.staff_account_revoke(p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.members;
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into m from public.members where id = p_member_id and event_id is null;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if m.profile_id = auth.uid() then
    raise exception 'cannot_change_self' using errcode = '42501';
  end if;
  if m.role = 'platform_admin' and private.other_active_admins(m.profile_id) = 0 then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;
  delete from public.members where id = m.id;
  perform private.write_audit('roles', 'staff.role_revoked', 'profile', m.profile_id::text,
    jsonb_build_object('role', m.role), null, m.organization_id);
end $$;
revoke all on function public.staff_account_revoke(uuid) from public, anon;
grant execute on function public.staff_account_revoke(uuid) to authenticated;

-- Suspension: every grant of the account (organization-wide and event roles, door agents included) is set aside and its
-- sessions are closed; the account stays a participant account. Lifting it puts the grants back as they were.
create function public.staff_account_set_suspended(p_profile_id uuid, p_suspended boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_profile_id = auth.uid() then
    raise exception 'cannot_change_self' using errcode = '42501';
  end if;
  if p_suspended then
    if not exists (select 1 from public.members m where m.profile_id = p_profile_id) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.members m where m.profile_id = p_profile_id and m.role = 'platform_admin')
       and private.other_active_admins(p_profile_id) = 0 then
      raise exception 'last_admin' using errcode = 'P0001';
    end if;
    if char_length(trim(coalesce(p_reason, ''))) < 3 then
      raise exception 'reason_required' using errcode = '22023';
    end if;
    insert into public.suspended_members (id, organization_id, profile_id, role, event_id, expires_at, created_by, created_at, suspended_by, reason)
    select m.id, m.organization_id, m.profile_id, m.role, m.event_id, m.expires_at, m.created_by, m.created_at, auth.uid(), left(trim(p_reason), 300)
      from public.members m where m.profile_id = p_profile_id;
    get diagnostics v_n = row_count;
    delete from public.members where profile_id = p_profile_id;
    if to_regclass('auth.sessions') is not null then
      execute 'delete from auth.sessions where user_id = $1' using p_profile_id;
    end if;
    perform private.write_audit('roles', 'staff.suspended', 'profile', p_profile_id::text, null,
      jsonb_build_object('grants', v_n, 'reason', left(trim(p_reason), 300)));
  else
    insert into public.members (id, organization_id, profile_id, role, event_id, expires_at, created_by, created_at)
    select s.id, s.organization_id, s.profile_id, s.role, s.event_id, s.expires_at, s.created_by, s.created_at
      from public.suspended_members s where s.profile_id = p_profile_id
    on conflict do nothing;
    get diagnostics v_n = row_count;
    delete from public.suspended_members where profile_id = p_profile_id;
    perform private.write_audit('roles', 'staff.reinstated', 'profile', p_profile_id::text, null, jsonb_build_object('grants', v_n));
    insert into public.notifications (profile_id, kind, payload) values (p_profile_id, 'account.reinstated', '{}'::jsonb);
  end if;
end $$;
revoke all on function public.staff_account_set_suspended(uuid, boolean, text) from public, anon;
grant execute on function public.staff_account_set_suspended(uuid, boolean, text) to authenticated;
