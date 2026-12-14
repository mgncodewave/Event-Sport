-- E3: a staff account works only when its e-mail address is verified (in addition to TOTP).
--
--   - private.email_verified(): the signed-in account's address was confirmed (auth.users.email_confirmed_at).
--   - private.is_aal2() now means "second factor passed AND verified e-mail". Every staff rule of the database (roles,
--     my_roles(), is_platform_admin(), is_event_staff(), has_org_role()) already goes through it, so an unverified staff
--     account gets no role, in RLS as well as in the server guards. Door agents (SMS sign-in) are not concerned.
--   - public.my_email_verified(): lets the guards tell "no role because the e-mail is not verified" from "no role".
--   - A change of e-mail is audited and the person is told (critical category, cannot be switched off). Supabase swaps the
--     address only after the link sent to the NEW address is opened, so the new address is verified at that moment.
--   Existing accounts are NOT confirmed by this migration: a staff account whose address was never confirmed stays locked
--   until the person opens the link (docs/EXPLOITATION.md lists them before the migration goes online).

create function private.email_verified() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null)
$$;
revoke all on function private.email_verified() from public;
grant execute on function private.email_verified() to authenticated, service_role;

create or replace function private.is_aal2() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' and private.email_verified()
$$;

create function public.my_email_verified() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.email_verified()
$$;
revoke all on function public.my_email_verified() from public, anon;
grant execute on function public.my_email_verified() to authenticated;

create function private.on_auth_email_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email and exists (select 1 from public.profiles p where p.id = new.id) then
    perform private.write_audit('security', 'email_changed', 'profile', new.id::text, null, null, null, new.id);
    perform private.notify_profile(
      new.id, 'inapp.account.email_changed', 'email_changed:' || extract(epoch from now())::bigint::text, 'account',
      'Adresse e-mail modifiée', 'L''adresse e-mail de ton compte vient de changer.', '/profil'
    );
  end if;
  return new;
end $$;
revoke all on function private.on_auth_email_changed() from public;

create trigger on_auth_email_changed_notify after update of email on auth.users
  for each row execute function private.on_auth_email_changed();
