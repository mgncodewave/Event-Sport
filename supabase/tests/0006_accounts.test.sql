-- P02: profiles, participants, guardian links, notifications, door agents, staff helpers.
-- T09 (no self-granted role), RG-02 (minor has no account, guardian link), matrix doc 01 §2.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

insert into auth.users (id, phone) values
  ('11111111-1111-1111-1111-111111111111', '24162000001'), -- parent A
  ('22222222-2222-2222-2222-222222222222', '24162000002'), -- parent B
  ('33333333-3333-3333-3333-333333333333', '24162000003'), -- platform admin
  ('44444444-4444-4444-4444-444444444444', '24162000004'), -- event manager
  ('55555555-5555-5555-5555-555555555555', '24162000005'); -- future door agent
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Exemple Org', 'exemple-org');
insert into public.members (organization_id, profile_id, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'platform_admin'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', 'event_manager');
-- An event whose last session ends in 3 days: door agent grants are capped at 7 days and at the end + 4 h (P03).
insert into public.events (id, organization_id, name, slug, sport)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Exemple événement', 'exemple-evenement', 'Football');
insert into public.event_sessions (event_id, name, starts_at, ends_at)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'Exemple', now() + interval '2 days', now() + interval '3 days');

select is((select phone from public.profiles where id = '11111111-1111-1111-1111-111111111111'), '+24162000001',
  'a profile is created for each auth user, phone in E.164');

-- ---------------------------------------------------------------- parent A
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ update public.profiles set phone = '+24100000000' $$, '42501', null, 'phone is changed through Auth only');
select throws_ok($$ select public.ensure_self_participant() $$, 'P0001', 'profile_incomplete', 'self participant needs a complete profile');
select throws_ok($$ update public.profiles set birth_date = date '2012-01-01' $$, 'P0001', 'minor_cannot_hold_account',
  'a minor cannot hold an account (RG-02)');
select lives_ok($$ update public.profiles set first_name = 'Exemple', last_name = 'Parent A', birth_date = date '1990-01-01', sex = 'female' $$,
  'account holder completes their profile');
select isnt((select public.ensure_self_participant()), null, 'adult gets a self participant');
select is((select public.ensure_self_participant()), (select id from public.participants where profile_id = '11111111-1111-1111-1111-111111111111'),
  'self participant is unique (upsert)');
select throws_ok($$ select public.add_child('Exemple', 'Enfant', date '2015-05-01', 'male', 'mother', false) $$,
  'P0001', 'consent_required', 'adding a child requires consent');
select throws_ok($$ select public.add_child('Exemple', 'Adulte', date '2000-05-01', 'male', 'mother', true) $$,
  'P0001', 'child_not_minor', 'an adult cannot be added as a child');
select lives_ok($$ select public.add_child('Exemple', 'Enfant', date '2015-05-01', 'male', 'mother', true) $$, 'parent adds a minor child');
select is((select status::text from public.guardian_links), 'pending_verification', 'new guardian link awaits verification');
select results_eq($$ select count(*)::int from public.participants $$, $$ values (2) $$, 'parent sees self and child');
select throws_ok($$ insert into public.participants (account_id, first_name, last_name, birth_date, sex)
  values ('11111111-1111-1111-1111-111111111111', 'X', 'Y', date '2014-01-01', 'male') $$, '42501', null,
  'participants are created through functions only');
select throws_ok($$ update public.guardian_links set status = 'verified' $$, '42501', null, 'a guardian cannot verify their own link');
select throws_ok($$ update public.participants set birth_date = date '2001-01-01' $$, '42501', null, 'birth date cannot be edited (age fraud)');
select lives_ok($$ select public.request_guardian_link_revocation((select id from public.guardian_links limit 1)) $$,
  'guardian asks to end a link');
select is((select status::text from public.guardian_links), 'pending_verification', 'link stays active until a verifier confirms');
select throws_ok($$ select public.grant_door_agent('55555555-5555-5555-5555-555555555555', 'aaaaaaaa-0000-0000-0000-000000000001',
  gen_random_uuid(), now() + interval '1 day') $$, '42501', 'forbidden', 'a participant cannot create a door agent');
select throws_ok($$ select public.mfa_recovery_code_consume('11111111-1111-1111-1111-111111111111', repeat('a', 64)) $$, '42501', null,
  'recovery codes are server-only');
select is((select public.has_staff_grant()), false, 'participant has no staff grant');
reset role;

-- ---------------------------------------------------------------- parent B
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select 1 from public.participants $$, 'another family sees no participant');
select is_empty($$ select 1 from public.guardian_links $$, 'another family sees no guardian link');
update public.participants set first_name = 'Hacked';
reset role;
select is((select count(*)::int from public.participants where first_name = 'Hacked'), 0, 'another family cannot edit a child');

-- ---------------------------------------------------------------- event manager
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select public.has_staff_grant()), true, 'staff grant detected before TOTP');
select is_empty($$ select * from public.my_roles() $$, 'staff roles are inactive without aal2 (T02)');
select throws_ok($$ select public.grant_door_agent('55555555-5555-5555-5555-555555555555', 'aaaaaaaa-0000-0000-0000-000000000001',
  'eeeeeeee-0000-0000-0000-000000000001', now() + interval '1 day') $$, '42501', 'forbidden', 'manager without aal2 cannot create a door agent');
reset role;
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq($$ select role::text from public.my_roles() $$, $$ values ('event_manager') $$, 'manager roles active with aal2');
select throws_ok($$ select public.grant_door_agent('55555555-5555-5555-5555-555555555555', 'aaaaaaaa-0000-0000-0000-000000000001',
  'eeeeeeee-0000-0000-0000-000000000001', now() + interval '30 days') $$, '22023', 'invalid_expiry', 'door agent accounts expire within 7 days');
select lives_ok($$ select public.grant_door_agent('55555555-5555-5555-5555-555555555555', 'aaaaaaaa-0000-0000-0000-000000000001',
  'eeeeeeee-0000-0000-0000-000000000001', now() + interval '1 day') $$, 'manager (aal2) creates a door agent for an event');
select is_empty($$ select 1 from public.participants $$, 'a manager sees no participant outside registrations');
reset role;

-- ---------------------------------------------------------------- door agent
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select role::text from public.my_roles() $$, $$ values ('door_agent') $$, 'door agent role works without TOTP (D-008)');
select results_eq($$ select kind from public.notifications $$, $$ values ('role.granted') $$, 'the grantee is notified of the role');
reset role;
select ok(not exists (select 1 from public.audit_log where after::text ilike '%Enfant%' or after::text ilike '%2015-05-01%'),
  'audit entries carry no child name or birth date');

select * from finish();
rollback;
