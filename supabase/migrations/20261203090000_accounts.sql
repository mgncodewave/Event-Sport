-- =====================================================================
-- Event Sport · P02 Accounts, authentication and roles
-- Full profile, automatic profile creation from auth.users, participants
-- (adult self or minor child), guardian links (RG-02), in-app notifications
-- for role changes, door agent grants by event managers (SEC-21),
-- staff MFA recovery codes, staff phone change requests (24 h delay).
-- RLS pattern: docs/DECISIONS.md D-013.
-- =====================================================================

create type public.sex as enum ('female', 'male');
create type public.guardian_relationship as enum ('mother', 'father', 'legal_guardian', 'other');
create type public.guardian_link_status as enum ('pending_verification', 'verified', 'rejected', 'revoked');

-- ---------------------------------------------------------------------
-- profiles: complete the P01 table (M01-03)
-- ---------------------------------------------------------------------
alter table public.profiles
  add column birth_date date check (birth_date is null or birth_date between date '1900-01-01' and current_date),
  add column sex public.sex,
  add column city text check (char_length(city) <= 80),
  add column emergency_contact_name text check (char_length(emergency_contact_name) <= 120),
  add column emergency_contact_phone text check (emergency_contact_phone ~ '^\+[1-9][0-9]{6,14}$');

-- Today's date in Libreville (D-004): every "at registration date" rule uses it.
create function private.today_libreville() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Libreville')::date
$$;
grant execute on function private.today_libreville() to authenticated, service_role;

-- RG-02 / D-006: minor = under 18 completed years at the given date.
create function private.is_minor(p_birth date, p_at date default null) returns boolean
language sql stable set search_path = '' as $$
  select private.age_at(p_birth, coalesce(p_at, private.today_libreville()), 'completed_years') < 18
$$;
grant execute on function private.is_minor(date, date) to authenticated, service_role;

-- A profile is created for every auth user. Supabase stores phones without '+'.
create function private.normalize_phone(p_phone text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_phone is null or p_phone = '' then null
    when left(p_phone, 1) = '+' then p_phone
    else '+' || p_phone
  end
$$;

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, phone, email)
  values (new.id, private.normalize_phone(new.phone), nullif(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- The verified phone and e-mail live in auth.users; profiles mirror them (never edited by the client).
create function private.handle_user_contact_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set phone = private.normalize_phone(new.phone), email = nullif(new.email, '')
  where id = new.id;
  if private.normalize_phone(old.phone) is distinct from private.normalize_phone(new.phone) then
    perform private.write_audit('security', 'account.phone_changed', 'profile', new.id::text, null, null, null, new.id);
  end if;
  return new;
end $$;
create trigger on_auth_user_contact_changed after update of phone, email on auth.users
  for each row execute function private.handle_user_contact_change();

-- The client may only edit descriptive fields; phone and e-mail change through Auth.
revoke update on public.profiles from authenticated;
grant update (first_name, last_name, birth_date, sex, city, emergency_contact_name, emergency_contact_phone)
  on public.profiles to authenticated;

-- An account holder cannot declare a birth date that makes them a minor (RG-02: minors have no login).
create function private.profiles_no_minor_account() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.birth_date is not null and private.is_minor(new.birth_date) then
    raise exception 'minor_cannot_hold_account' using errcode = 'P0001',
      hint = 'Un mineur est inscrit par son parent ou tuteur.';
  end if;
  return new;
end $$;
create trigger profiles_no_minor before insert or update of birth_date on public.profiles
  for each row execute function private.profiles_no_minor_account();

-- ---------------------------------------------------------------------
-- participants: the person who takes part. Either the account holder
-- themself (profile_id = account_id) or a minor child managed by a guardian.
-- ---------------------------------------------------------------------
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.profiles (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null check (char_length(last_name) between 1 and 80),
  birth_date date not null check (birth_date between date '1900-01-01' and current_date),
  sex public.sex not null,
  city text check (char_length(city) <= 80),
  emergency_contact_name text check (char_length(emergency_contact_name) <= 120),
  emergency_contact_phone text check (emergency_contact_phone ~ '^\+[1-9][0-9]{6,14}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint participants_self_is_account check (profile_id is null or profile_id = account_id)
);
create unique index participants_one_self on public.participants (account_id) where profile_id is not null;
create index participants_account_idx on public.participants (account_id);
create trigger participants_touch before update on public.participants
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- guardian_links: who may act for a minor. Confirmed by a document
-- verifier from a filiation document (P06, doc 09 §6.4).
-- ---------------------------------------------------------------------
create table public.guardian_links (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.profiles (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  relationship public.guardian_relationship not null,
  consent_at timestamptz not null,
  status public.guardian_link_status not null default 'pending_verification',
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  revocation_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index guardian_links_active
  on public.guardian_links (guardian_id, participant_id) where status in ('pending_verification', 'verified');
create index guardian_links_participant_idx on public.guardian_links (participant_id);
create trigger guardian_links_touch before update on public.guardian_links
  for each row execute function private.touch_updated_at();

-- Is the caller allowed to act for this participant? (self, or an active guardian link)
create function private.can_act_for(p_participant_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.participants p
    where p.id = p_participant_id and p.profile_id = auth.uid()
  ) or exists (
    select 1 from public.guardian_links g
    where g.participant_id = p_participant_id and g.guardian_id = auth.uid()
      and g.status in ('pending_verification', 'verified')
  )
$$;
grant execute on function private.can_act_for(uuid) to authenticated, service_role;

-- Create or refresh the caller's own participant record from their profile (adults only).
create function public.ensure_self_participant() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.first_name is null or v_profile.last_name is null or v_profile.birth_date is null or v_profile.sex is null then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  end if;
  insert into public.participants (account_id, profile_id, first_name, last_name, birth_date, sex, city,
                                   emergency_contact_name, emergency_contact_phone)
  values (v_uid, v_uid, v_profile.first_name, v_profile.last_name, v_profile.birth_date, v_profile.sex, v_profile.city,
          v_profile.emergency_contact_name, v_profile.emergency_contact_phone)
  on conflict (account_id) where profile_id is not null do update set
    first_name = excluded.first_name, last_name = excluded.last_name, birth_date = excluded.birth_date,
    sex = excluded.sex, city = excluded.city, emergency_contact_name = excluded.emergency_contact_name,
    emergency_contact_phone = excluded.emergency_contact_phone
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.ensure_self_participant() from public, anon;
grant execute on function public.ensure_self_participant() to authenticated;

-- A parent adds a minor child (M01-04). The link starts "pending_verification" (doc 09 §6.4).
create function public.add_child(
  p_first_name text,
  p_last_name text,
  p_birth_date date,
  p_sex public.sex,
  p_relationship public.guardian_relationship,
  p_consent boolean,
  p_city text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_guardian public.profiles;
  v_participant uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_consent is not true then
    raise exception 'consent_required' using errcode = 'P0001';
  end if;
  if not private.is_minor(p_birth_date) then
    raise exception 'child_not_minor' using errcode = 'P0001',
      hint = 'Une personne majeure crée son propre compte.';
  end if;
  select * into v_guardian from public.profiles where id = v_uid;
  if v_guardian.birth_date is null then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  end if;

  insert into public.participants (account_id, first_name, last_name, birth_date, sex, city,
                                   emergency_contact_name, emergency_contact_phone)
  values (v_uid, trim(p_first_name), trim(p_last_name), p_birth_date, p_sex, p_city,
          trim(coalesce(v_guardian.first_name, '') || ' ' || coalesce(v_guardian.last_name, '')), v_guardian.phone)
  returning id into v_participant;

  insert into public.guardian_links (guardian_id, participant_id, relationship, consent_at)
  values (v_uid, v_participant, p_relationship, now());

  -- No name or birth date in the audit trail: identifiers only.
  perform private.write_audit('registrations', 'guardian.link_created', 'participant', v_participant::text,
                              null, jsonb_build_object('relationship', p_relationship));
  return v_participant;
end $$;
revoke all on function public.add_child(text, text, date, public.sex, public.guardian_relationship, boolean, text) from public, anon;
grant execute on function public.add_child(text, text, date, public.sex, public.guardian_relationship, boolean, text) to authenticated;

-- A guardian asks to end a link: it stays active until a verifier confirms (doc 09 §6.4).
create function public.request_guardian_link_revocation(p_link_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.guardian_links
  set revocation_requested_at = now()
  where id = p_link_id and guardian_id = auth.uid()
    and status in ('pending_verification', 'verified') and revocation_requested_at is null;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.write_audit('registrations', 'guardian.revocation_requested', 'guardian_link', p_link_id::text);
end $$;
revoke all on function public.request_guardian_link_revocation(uuid) from public, anon;
grant execute on function public.request_guardian_link_revocation(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- notifications (in-app). Delivery by SMS / e-mail comes in P10.
-- ---------------------------------------------------------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z0-9_.]{2,63}$'),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_profile_idx on public.notifications (profile_id, created_at desc);

-- Role changes notify the person concerned (SEC-07), in addition to the audit entry.
create function private.notify_members_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (profile_id, kind, payload)
    values (new.profile_id, 'role.granted', jsonb_build_object('role', new.role, 'organization_id', new.organization_id,
            'event_id', new.event_id, 'expires_at', new.expires_at));
    return new;
  else
    insert into public.notifications (profile_id, kind, payload)
    values (old.profile_id, 'role.revoked', jsonb_build_object('role', old.role, 'organization_id', old.organization_id));
    return old;
  end if;
end $$;
create trigger members_notify after insert or delete on public.members
  for each row execute function private.notify_members_change();

-- ---------------------------------------------------------------------
-- Door agents (SEC-21): named, temporary accounts created by an event
-- manager for one event. Max lifetime 7 days until events exist (P03
-- caps it at event end + 4 h).
-- ---------------------------------------------------------------------
create function public.grant_door_agent(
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
  if p_expires_at <= now() or p_expires_at > now() + interval '7 days' then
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
revoke all on function public.grant_door_agent(uuid, uuid, uuid, timestamptz) from public, anon;
grant execute on function public.grant_door_agent(uuid, uuid, uuid, timestamptz) to authenticated;

create function public.revoke_door_agent(p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.members;
begin
  select * into v_member from public.members where id = p_member_id and role = 'door_agent';
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not (private.is_event_staff(v_member.event_id, v_member.organization_id, array['event_manager']::public.app_role[])
          or private.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.members where id = p_member_id;
end $$;
revoke all on function public.revoke_door_agent(uuid) from public, anon;
grant execute on function public.revoke_door_agent(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Staff MFA recovery codes (doc 09 §6.2). Hashed (SHA-256 of a 10-char
-- random code + server pepper), shown once, single use. Server only.
-- ---------------------------------------------------------------------
create table private.mfa_recovery_codes (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  unique (profile_id, code_hash)
);
alter table private.mfa_recovery_codes enable row level security;

create function public.mfa_recovery_codes_replace(p_profile_id uuid, p_hashes text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.mfa_recovery_codes where profile_id = p_profile_id;
  insert into private.mfa_recovery_codes (profile_id, code_hash)
  select p_profile_id, h from unnest(p_hashes) h;
  perform private.write_audit('security', 'mfa.recovery_codes_generated', 'profile', p_profile_id::text,
                              null, jsonb_build_object('count', cardinality(p_hashes)), null, p_profile_id);
end $$;

-- Returns true and burns the code if it matches an unused one.
create function public.mfa_recovery_code_consume(p_profile_id uuid, p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  update private.mfa_recovery_codes set used_at = now()
  where profile_id = p_profile_id and code_hash = p_hash and used_at is null
  returning id into v_id;
  perform private.write_audit('security', case when v_id is null then 'mfa.recovery_code_rejected' else 'mfa.recovery_code_used' end,
                              'profile', p_profile_id::text, null, null, null, p_profile_id);
  return v_id is not null;
end $$;
revoke all on function public.mfa_recovery_codes_replace(uuid, text[]), public.mfa_recovery_code_consume(uuid, text) from public, anon, authenticated;
grant execute on function public.mfa_recovery_codes_replace(uuid, text[]), public.mfa_recovery_code_consume(uuid, text) to service_role;

-- ---------------------------------------------------------------------
-- Phone change for staff roles: delayed 24 h (doc 09 §6.1). Applied by a job.
-- ---------------------------------------------------------------------
create table private.phone_change_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  new_phone text not null check (new_phone ~ '^\+[1-9][0-9]{6,14}$'),
  old_phone_verified_at timestamptz not null,
  new_phone_verified_at timestamptz not null,
  effective_at timestamptz not null,
  applied_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
alter table private.phone_change_requests enable row level security;
create unique index phone_change_one_open on private.phone_change_requests (profile_id)
  where applied_at is null and cancelled_at is null;

create function public.phone_change_request_create(p_profile_id uuid, p_new_phone text, p_old_verified_at timestamptz,
                                                    p_new_verified_at timestamptz, p_delay interval) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  update private.phone_change_requests set cancelled_at = now()
  where profile_id = p_profile_id and applied_at is null and cancelled_at is null;
  insert into private.phone_change_requests (profile_id, new_phone, old_phone_verified_at, new_phone_verified_at, effective_at)
  values (p_profile_id, p_new_phone, p_old_verified_at, p_new_verified_at, now() + p_delay)
  returning id into v_id;
  perform private.write_audit('security', 'account.phone_change_requested', 'profile', p_profile_id::text,
                              null, jsonb_build_object('effective_at', now() + p_delay), null, p_profile_id);
  return v_id;
end $$;

create function public.phone_change_requests_due() returns table (id uuid, profile_id uuid, new_phone text)
language sql security definer set search_path = '' as $$
  select r.id, r.profile_id, r.new_phone from private.phone_change_requests r
  where r.applied_at is null and r.cancelled_at is null and r.effective_at <= now()
$$;

create function public.phone_change_request_mark_applied(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update private.phone_change_requests set applied_at = now() where id = p_id
$$;
revoke all on function public.phone_change_request_create(uuid, text, timestamptz, timestamptz, interval),
  public.phone_change_requests_due(), public.phone_change_request_mark_applied(uuid) from public, anon, authenticated;
grant execute on function public.phone_change_request_create(uuid, text, timestamptz, timestamptz, interval),
  public.phone_change_requests_due(), public.phone_change_request_mark_applied(uuid) to service_role;

-- ---------------------------------------------------------------------
-- Login code sends (doc 09 §6.1): last send per number (hashed), so the
-- application enforces the 10-minute validity whatever the Auth setting.
-- ---------------------------------------------------------------------
create table private.otp_sends (
  phone_hash text primary key check (phone_hash ~ '^[0-9a-f]{64}$'),
  sent_at timestamptz not null default now()
);
alter table private.otp_sends enable row level security;

create function public.otp_send_record(p_phone_hash text) returns void
language sql security definer set search_path = '' as $$
  insert into private.otp_sends (phone_hash, sent_at) values (p_phone_hash, now())
  on conflict (phone_hash) do update set sent_at = excluded.sent_at
$$;

create function public.otp_last_sent(p_phone_hash text) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select sent_at from private.otp_sends where phone_hash = p_phone_hash
$$;
revoke all on function public.otp_send_record(text), public.otp_last_sent(text) from public, anon, authenticated;
grant execute on function public.otp_send_record(text), public.otp_last_sent(text) to service_role;

-- ---------------------------------------------------------------------
-- Application one-time codes (phone change: old then new number).
-- Hashed codes, 10-minute validity, 5 attempts (doc 09 §6.1). Server only.
-- ---------------------------------------------------------------------
create table private.app_otps (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  purpose text not null check (purpose in ('phone_change_old', 'phone_change_new')),
  sent_to text not null check (sent_to ~ '^\+[1-9][0-9]{6,14}$'),
  target_phone text not null check (target_phone ~ '^\+[1-9][0-9]{6,14}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table private.app_otps enable row level security;
create index app_otps_profile_idx on private.app_otps (profile_id, purpose, created_at desc);

create function public.app_otp_create(p_profile_id uuid, p_purpose text, p_sent_to text, p_target_phone text, p_code_hash text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  -- A new code replaces any pending one for the same purpose.
  update private.app_otps set consumed_at = now()
  where profile_id = p_profile_id and purpose = p_purpose and consumed_at is null;
  insert into private.app_otps (profile_id, purpose, sent_to, target_phone, code_hash, expires_at)
  values (p_profile_id, p_purpose, p_sent_to, p_target_phone, p_code_hash, now() + interval '10 minutes')
  returning id into v_id;
  return v_id;
end $$;

-- Returns the target phone when the code matches; counts attempts; burns the code after 5 failures.
create function public.app_otp_verify(p_profile_id uuid, p_purpose text, p_code_hash text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_otp private.app_otps;
begin
  select * into v_otp from private.app_otps
  where profile_id = p_profile_id and purpose = p_purpose and consumed_at is null and expires_at > now()
  order by created_at desc limit 1
  for update;
  if not found then
    return null;
  end if;
  if v_otp.code_hash = p_code_hash then
    update private.app_otps set consumed_at = now() where id = v_otp.id;
    return v_otp.target_phone;
  end if;
  update private.app_otps
  set attempts = attempts + 1, consumed_at = case when attempts + 1 >= 5 then now() end
  where id = v_otp.id;
  return null;
end $$;
revoke all on function public.app_otp_create(uuid, text, text, text, text), public.app_otp_verify(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.app_otp_create(uuid, text, text, text, text), public.app_otp_verify(uuid, text, text)
  to service_role;

-- Roles of the caller, for the server guards (requireRole). Same rules as the RLS helpers.
create function public.my_roles() returns table (role public.app_role, organization_id uuid, event_id uuid, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.role, m.organization_id, m.event_id, m.expires_at
  from public.members m
  where m.profile_id = auth.uid()
    and (m.expires_at is null or m.expires_at > now())
    and (m.role = 'door_agent' or private.is_aal2())
$$;
revoke all on function public.my_roles() from public, anon;
grant execute on function public.my_roles() to authenticated;

-- Staff status regardless of aal: used to require TOTP enrolment before anything else (T02).
create function public.has_staff_grant() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.profile_id = auth.uid() and m.role not in ('participant', 'door_agent')
      and (m.expires_at is null or m.expires_at > now())
  )
$$;
revoke all on function public.has_staff_grant() from public, anon;
grant execute on function public.has_staff_grant() to authenticated;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.participants enable row level security;
alter table public.guardian_links enable row level security;
alter table public.notifications enable row level security;
revoke all on public.participants, public.guardian_links, public.notifications from anon, authenticated;

-- participants: the account holder sees and edits the people they manage; admins read.
-- Staff access to participants comes with registrations (P05), scoped to their events.
grant select on public.participants to authenticated;
grant update (first_name, last_name, city, emergency_contact_name, emergency_contact_phone) on public.participants to authenticated;
create policy participants_select_own on public.participants for select to authenticated
  using (account_id = (select auth.uid()) or (select private.can_act_for(id)));
create policy participants_select_admin on public.participants for select to authenticated
  using ((select private.is_platform_admin()));
create policy participants_update_own on public.participants for update to authenticated
  using (account_id = (select auth.uid()))
  with check (account_id = (select auth.uid()));

-- guardian_links: a guardian reads their own links; admins read. Writes only through functions.
grant select on public.guardian_links to authenticated;
create policy guardian_links_select_own on public.guardian_links for select to authenticated
  using (guardian_id = (select auth.uid()));
create policy guardian_links_select_admin on public.guardian_links for select to authenticated
  using ((select private.is_platform_admin()));

-- notifications: own only; the client may only mark them as read.
grant select, update (read_at) on public.notifications to authenticated;
create policy notifications_select_own on public.notifications for select to authenticated
  using (profile_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
