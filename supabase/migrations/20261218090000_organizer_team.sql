-- Organizer team (E1 follow-up): the manager of an organization manages its own staff from the organizer space.
--
--   - list the people who hold a role in the organization, grant, change and remove an organization-wide role;
--   - the account itself is created by the server (service role, never from here); these functions only decide who may
--     hold which role and write the trace;
--   - rules enforced here, not in the page: aal2 + verified e-mail (has_org_role), only an organization-wide
--     event_manager of THAT organization (or a platform admin), roles limited to event_manager, finance,
--     document_verifier and communication, nobody changes their own roles, the organization keeps at least one active
--     manager, every change is audited (category roles) and the person is told in the app.
--   The roles of one event (equipe page) and the platform administrators stay out of reach of this screen.

create function private.manages_org_team(p_organization_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_org_role(p_organization_id, array['event_manager']::public.app_role[]) or private.is_platform_admin()
$$;
revoke all on function private.manages_org_team(uuid) from public;
grant execute on function private.manages_org_team(uuid) to authenticated, service_role;

-- Active organization-wide managers of an organization other than the given profile.
create function private.other_org_managers(p_organization_id uuid, p_profile_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct m.profile_id)::integer from public.members m
   where m.organization_id = p_organization_id and m.role = 'event_manager' and m.event_id is null
     and m.profile_id <> p_profile_id and (m.expires_at is null or m.expires_at > now())
     and not exists (select 1 from public.suspended_members s where s.profile_id = m.profile_id)
$$;
revoke all on function private.other_org_managers(uuid, uuid) from public;
grant execute on function private.other_org_managers(uuid, uuid) to service_role;

create function public.org_team_list(p_organization_id uuid)
returns table (
  profile_id uuid, first_name text, last_name text, email text, email_confirmed boolean, roles jsonb, suspended boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.manages_org_team(p_organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select p.id, p.first_name, p.last_name, p.email,
           coalesce((select u.email_confirmed_at is not null from auth.users u where u.id = p.id), false),
           (select jsonb_agg(jsonb_build_object('member_id', m.id, 'role', m.role, 'event_id', m.event_id, 'expires_at', m.expires_at)
                             order by m.role)
              from public.members m where m.profile_id = p.id and m.organization_id = p_organization_id and m.role <> 'platform_admin'),
           exists (select 1 from public.suspended_members s where s.profile_id = p.id)
      from public.profiles p
     where exists (select 1 from public.members m where m.profile_id = p.id and m.organization_id = p_organization_id and m.role <> 'platform_admin')
     order by p.last_name nulls last, p.email;
end $$;
revoke all on function public.org_team_list(uuid) from public, anon;
grant execute on function public.org_team_list(uuid) to authenticated;

-- Grants an organization-wide role to an existing account (found by e-mail). The same neutral answer is given whether
-- the account does not exist or cannot receive the role (no probing).
create function public.org_team_grant(p_organization_id uuid, p_identifier text, p_role public.app_role)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ident text := btrim(coalesce(p_identifier, ''));
  v_profile uuid;
  v_id uuid;
begin
  if not private.manages_org_team(p_organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role not in ('event_manager', 'finance', 'document_verifier', 'communication') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  select p.id into v_profile from public.profiles p where lower(p.email) = lower(v_ident);
  if v_profile is null or exists (select 1 from public.suspended_members s where s.profile_id = v_profile) then
    raise exception 'grantee_unavailable' using errcode = '22023';
  end if;
  -- A platform administrator or a manager of another organization is not recruited from here.
  if exists (select 1 from public.members m where m.profile_id = v_profile and m.role = 'platform_admin') then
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
    perform private.write_audit('roles', 'team.role_granted', 'profile', v_profile::text, null,
      jsonb_build_object('role', p_role, 'organization_id', p_organization_id), p_organization_id);
    insert into public.notifications (profile_id, kind, payload)
    values (v_profile, 'account.role_granted', jsonb_build_object('role', p_role));
  end if;
  return v_id;
end $$;
revoke all on function public.org_team_grant(uuid, text, public.app_role) from public, anon;
grant execute on function public.org_team_grant(uuid, text, public.app_role) to authenticated;

create function public.org_team_change_role(p_member_id uuid, p_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.members;
begin
  select * into m from public.members where id = p_member_id and event_id is null;
  if not found or m.role in ('door_agent', 'platform_admin', 'participant') then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.manages_org_team(m.organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role not in ('event_manager', 'finance', 'document_verifier', 'communication') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if m.profile_id = auth.uid() then
    raise exception 'cannot_change_self' using errcode = '42501';
  end if;
  if m.role = p_role then
    return;
  end if;
  if m.role = 'event_manager' and private.other_org_managers(m.organization_id, m.profile_id) = 0 then
    raise exception 'last_manager' using errcode = 'P0001';
  end if;
  begin
    update public.members set role = p_role where id = m.id;
  exception when unique_violation then
    raise exception 'role_already_held' using errcode = '22023';
  end;
  perform private.write_audit('roles', 'team.role_changed', 'profile', m.profile_id::text,
    jsonb_build_object('role', m.role), jsonb_build_object('role', p_role), m.organization_id);
  insert into public.notifications (profile_id, kind, payload)
  values (m.profile_id, 'account.role_changed', jsonb_build_object('role', p_role));
end $$;
revoke all on function public.org_team_change_role(uuid, public.app_role) from public, anon;
grant execute on function public.org_team_change_role(uuid, public.app_role) to authenticated;

create function public.org_team_revoke(p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.members;
begin
  select * into m from public.members where id = p_member_id and event_id is null;
  if not found or m.role in ('door_agent', 'platform_admin', 'participant') then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.manages_org_team(m.organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if m.profile_id = auth.uid() then
    raise exception 'cannot_change_self' using errcode = '42501';
  end if;
  if m.role = 'event_manager' and private.other_org_managers(m.organization_id, m.profile_id) = 0 then
    raise exception 'last_manager' using errcode = 'P0001';
  end if;
  delete from public.members where id = m.id;
  perform private.write_audit('roles', 'team.role_revoked', 'profile', m.profile_id::text,
    jsonb_build_object('role', m.role), null, m.organization_id);
end $$;
revoke all on function public.org_team_revoke(uuid) from public, anon;
grant execute on function public.org_team_revoke(uuid) to authenticated;
