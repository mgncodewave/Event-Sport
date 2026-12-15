-- Lot E1, phase E3: an organizer acts only with a verified e-mail address (then TOTP, doc 09).
-- The rule lives in the database: every staff role check goes through private.staff_session_ok(), so row security,
-- the functions and the application all refuse an unverified account, even when the API is called by hand.

-- 1. Grace period for accounts that existed before E3 and whose address was never confirmed (nobody is locked
--    out without being told first). Written by this migration and by the service role only.
create table public.staff_email_grace (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  until timestamptz not null,
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.staff_email_grace enable row level security;
create policy staff_email_grace_select_own on public.staff_email_grace
  for select to authenticated using (profile_id = (select auth.uid()));
-- No insert, update or delete policy: the grace is set by the migration (or the catch-up script, service role).
revoke all on public.staff_email_grace from anon;

create or replace function private.email_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid() and u.email is not null and u.email_confirmed_at is not null
  ) or exists (
    select 1 from public.staff_email_grace g where g.profile_id = auth.uid() and g.until > now()
  )
$$;

-- Order of the doc 09 rule: verified e-mail first, then the second factor.
create or replace function private.staff_session_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_aal2() and private.email_verified()
$$;

revoke all on function private.email_verified() from public, anon;
revoke all on function private.staff_session_ok() from public, anon;
grant execute on function private.email_verified() to authenticated, service_role;
grant execute on function private.staff_session_ok() to authenticated, service_role;

-- 2. The five role gates: same text, is_aal2() replaced by staff_session_ok() (door agents keep their own rule).
CREATE OR REPLACE FUNCTION private.current_roles()
 RETURNS SETOF app_role
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select distinct m.role
  from public.members m
  where m.profile_id = auth.uid()
    and (m.expires_at is null or m.expires_at > now())
    and (m.role = 'door_agent' or private.staff_session_ok())
$function$
;
CREATE OR REPLACE FUNCTION private.has_org_role(p_organization_id uuid, p_roles app_role[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.members m
    where m.profile_id = auth.uid()
      and m.organization_id = p_organization_id
      and m.event_id is null
      and m.role = any (p_roles)
      and (m.expires_at is null or m.expires_at > now())
      and (m.role = 'door_agent' or private.staff_session_ok())
  )
$function$
;
CREATE OR REPLACE FUNCTION private.is_event_staff(p_event_id uuid, p_organization_id uuid, p_roles app_role[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.members m
    where m.profile_id = auth.uid()
      and m.organization_id = p_organization_id
      and (m.event_id = p_event_id or m.event_id is null)
      and m.role = any (p_roles)
      and (m.expires_at is null or m.expires_at > now())
      and (m.role = 'door_agent' or private.staff_session_ok())
  )
$function$
;
CREATE OR REPLACE FUNCTION private.is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.members m
    where m.profile_id = auth.uid()
      and m.role = 'platform_admin'
      and (m.expires_at is null or m.expires_at > now())
  ) and private.staff_session_ok()
$function$
;
CREATE OR REPLACE FUNCTION public.my_roles()
 RETURNS TABLE(role app_role, organization_id uuid, event_id uuid, expires_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.role, m.organization_id, m.event_id, m.expires_at
  from public.members m
  where m.profile_id = auth.uid()
    and (m.expires_at is null or m.expires_at > now())
    and (m.role = 'door_agent' or private.staff_session_ok())
$function$
;

-- 3. What the verification screen needs about the caller, and nothing about anybody else.
create or replace function public.my_email_status()
returns table (email text, verified boolean, grace_until timestamptz, pending_email text, staff boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text,
         u.email_confirmed_at is not null,
         (select g.until from public.staff_email_grace g where g.profile_id = u.id and g.until > now()),
         nullif(u.email_change, '')::text,
         public.has_staff_grant()
  from auth.users u
  where u.id = auth.uid()
$$;
revoke all on function public.my_email_status() from public, anon;
grant execute on function public.my_email_status() to authenticated;

-- 4. Organizer applications: an account asks to organize; a platform admin approves (a new organization of its own,
--    the applicant as its event manager) or refuses with a reason. Admins hear of it once the address is verified.
create type public.organizer_application_status as enum ('pending', 'approved', 'rejected');

create table public.organizer_applications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  organization_name text not null check (char_length(btrim(organization_name)) between 2 and 120),
  status public.organizer_application_status not null default 'pending',
  admins_notified_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  organization_id uuid references public.organizations (id),
  created_at timestamptz not null default now()
);
create index organizer_applications_pending_idx on public.organizer_applications (created_at) where status = 'pending';
create index organizer_applications_decided_by_idx on public.organizer_applications (decided_by);
create index organizer_applications_organization_idx on public.organizer_applications (organization_id);
alter table public.organizer_applications enable row level security;
create policy organizer_applications_select on public.organizer_applications
  for select to authenticated using (profile_id = (select auth.uid()) or (select private.is_platform_admin()));
-- No write policy: recorded by the service role at sign-up, decided by decide_organizer_application().
revoke all on public.organizer_applications from anon;

create or replace function private.notify_organizer_application(p_profile uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.organizer_applications;
  v_admin uuid;
begin
  select * into a from public.organizer_applications x
   where x.profile_id = p_profile and x.status = 'pending' and x.admins_notified_at is null
   for update;
  if not found then
    return;
  end if;
  if not exists (select 1 from auth.users u where u.id = p_profile and u.email_confirmed_at is not null) then
    return;
  end if;
  for v_admin in
    select distinct m.profile_id from public.members m
     where m.role = 'platform_admin' and (m.expires_at is null or m.expires_at > now())
  loop
    perform private.notify(v_admin, 'admin.organizer_pending', 'application:' || a.id,
      jsonb_build_object('organization', a.organization_name));
  end loop;
  update public.organizer_applications set admins_notified_at = now() where id = a.id;
end
$$;
revoke all on function private.notify_organizer_application(uuid) from public, anon, authenticated;

-- Called by the sign-up route (service role): the name typed in the form, never a role.
create or replace function public.record_organizer_application(p_profile_id uuid, p_organization_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.organizer_applications (profile_id, organization_name)
  values (p_profile_id, btrim(p_organization_name))
  on conflict (profile_id) do update
    set organization_name = excluded.organization_name
    where public.organizer_applications.status = 'pending';
  perform private.notify_organizer_application(p_profile_id);
end
$$;
revoke all on function public.record_organizer_application(uuid, text) from public, anon, authenticated;
grant execute on function public.record_organizer_application(uuid, text) to service_role;

create or replace function public.decide_organizer_application(p_id uuid, p_approve boolean, p_note text default null)
returns table (ok boolean, code text, organization_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.organizer_applications;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_org uuid;
  v_slug text;
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into a from public.organizer_applications x where x.id = p_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if a.status <> 'pending' then
    return query select false, 'STATUT_INVALIDE'::text, null::uuid;
    return;
  end if;
  if a.profile_id = auth.uid() then
    return query select false, 'PROPRE_DEMANDE'::text, null::uuid;
    return;
  end if;
  if not exists (select 1 from auth.users u where u.id = a.profile_id and u.email_confirmed_at is not null) then
    return query select false, 'EMAIL_NON_VERIFIE'::text, null::uuid;
    return;
  end if;
  if not p_approve then
    if v_note is null or char_length(v_note) < 5 or char_length(v_note) > 500 then
      return query select false, 'MOTIF_REQUIS'::text, null::uuid;
      return;
    end if;
    update public.organizer_applications
       set status = 'rejected', decided_by = auth.uid(), decided_at = now(), decision_note = v_note
     where id = a.id;
    perform private.write_audit('roles', 'organizer.application_rejected', 'organizer_application', a.id::text,
      null, jsonb_build_object('note', v_note), null);
    perform private.notify(a.profile_id, 'organizer.application_rejected', 'application:' || a.id,
      jsonb_build_object('organization', a.organization_name, 'note', v_note));
    return query select true, 'OK'::text, null::uuid;
    return;
  end if;

  v_slug := trim(both '-' from regexp_replace(translate(lower(a.organization_name), 'àâäáãçéèêëíìîïñóòôöõúùûüýÿœæ', 'aaaaaceeeeiiiinooooouuuuyyoa'), '[^a-z0-9]+', '-', 'g'));
  if v_slug = '' then
    v_slug := 'organisation';
  end if;
  v_slug := left(v_slug, 50) || '-' || substr(md5(a.id::text), 1, 6);
  insert into public.organizations (name, slug) values (btrim(a.organization_name), v_slug) returning id into v_org;
  insert into public.members (organization_id, profile_id, role, event_id, expires_at, created_by)
  values (v_org, a.profile_id, 'event_manager', null, null, auth.uid());
  update public.organizer_applications
     set status = 'approved', decided_by = auth.uid(), decided_at = now(), decision_note = v_note, organization_id = v_org
   where id = a.id;
  perform private.write_audit('roles', 'organizer.application_approved', 'organizer_application', a.id::text,
    null, jsonb_build_object('organization_id', v_org), v_org);
  perform private.notify(a.profile_id, 'organizer.application_approved', 'application:' || a.id,
    jsonb_build_object('organization', a.organization_name));
  return query select true, 'OK'::text, v_org;
end
$$;
revoke all on function public.decide_organizer_application(uuid, boolean, text) from public, anon;
grant execute on function public.decide_organizer_application(uuid, boolean, text) to authenticated;

-- 5. Address confirmed (sign-up link) or changed (both addresses confirmed): tell the admins, alert the owner.
create or replace function private.handle_user_email_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    perform private.notify_organizer_application(new.id);
  end if;
  if old.email is distinct from new.email and old.email is not null and new.email is not null then
    perform private.write_audit('security', 'account.email_changed', 'profile', new.id::text, null, null, null, new.id);
    -- The old address already got the confirmation request (double confirmation); this one stays in the account.
    perform private.notify(new.id, 'security.email_changed', 'email:' || extract(epoch from now())::bigint, '{}'::jsonb, false);
  end if;
  return new;
end
$$;
revoke all on function private.handle_user_email_events() from public, anon, authenticated;

create trigger on_auth_user_email_events
  after update of email, email_confirmed_at on auth.users
  for each row execute function private.handle_user_email_events();

-- 6. Accounts holding a staff role (door agents aside) whose address was never confirmed: 14 days of grace and an
--    e-mail explaining what to do. Accounts already confirmed by Supabase are taken as verified (real Auth state).
insert into public.staff_email_grace (profile_id, until, notified_at)
select distinct m.profile_id, now() + interval '14 days', now()
from public.members m
join auth.users u on u.id = m.profile_id
where m.role not in ('participant', 'door_agent')
  and (m.expires_at is null or m.expires_at > now())
  and u.email_confirmed_at is null
on conflict (profile_id) do nothing;

select private.notify(g.profile_id, 'security.email_verification_required', 'grace:' || g.profile_id,
  jsonb_build_object('until', g.until))
from public.staff_email_grace g;
