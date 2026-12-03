-- =====================================================================
-- Event Sport · X1 review of release R1: the identity a verifier read a paper against is frozen (SEC-05, T07, RG-14).
--
-- Found: the account holder could rewrite the name, the birth date and the sex of a participant at any time: names by
-- a plain update (column grant of P02), all three through `ensure_self_participant()` after editing the profile. A
-- file validated on the papers of one person could then carry the identity of another (a place handed over after the
-- check, with a door check that now matches), or an age that no paper proves.
-- From the moment papers are in review, and while an approval stands, these three fields do not move. A refusal for a
-- mismatch gives the right to correct them again (nothing is approved then). The city and the emergency contact,
-- which no paper proves, stay editable.
-- =====================================================================

create function private.participant_identity_locked(p_participant_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.registrations r
    where r.participant_id = p_participant_id
      and (r.status in ('documents_review', 'validated', 'present')
           or (r.status in ('paid', 'rejected')
               and exists (select 1 from public.documents d where d.registration_id = r.id and d.status = 'approved')))
  )
$$;
revoke all on function private.participant_identity_locked(uuid) from public;
grant execute on function private.participant_identity_locked(uuid) to authenticated, service_role;

create function private.participants_identity_lock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.first_name is distinct from old.first_name
      or new.last_name is distinct from old.last_name
      or new.birth_date is distinct from old.birth_date
      or new.sex is distinct from old.sex)
     and private.participant_identity_locked(old.id) then
    raise exception 'identity_locked' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.participants_identity_lock() from public;
create trigger participants_identity_lock before update on public.participants
  for each row execute function private.participants_identity_lock();

-- Same function as in 20261203090000_accounts.sql, except that a locked identity is kept as it is when the profile
-- is refreshed (the other fields still follow). Signature and grants do not change.
create or replace function public.ensure_self_participant() returns uuid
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
    first_name = case when private.participant_identity_locked(public.participants.id) then public.participants.first_name else excluded.first_name end,
    last_name = case when private.participant_identity_locked(public.participants.id) then public.participants.last_name else excluded.last_name end,
    birth_date = case when private.participant_identity_locked(public.participants.id) then public.participants.birth_date else excluded.birth_date end,
    sex = case when private.participant_identity_locked(public.participants.id) then public.participants.sex else excluded.sex end,
    city = excluded.city,
    emergency_contact_name = excluded.emergency_contact_name,
    emergency_contact_phone = excluded.emergency_contact_phone
  returning id into v_id;
  return v_id;
end $$;
