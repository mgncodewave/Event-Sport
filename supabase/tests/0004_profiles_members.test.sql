-- profiles, organizations, members: RLS per role (SEC-04, SEC-07, T09 for the base part).
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'), -- participant A
  ('22222222-2222-2222-2222-222222222222'), -- participant B
  ('33333333-3333-3333-3333-333333333333'); -- platform admin
-- profiles are created by the auth trigger (P02)
update public.profiles set first_name = case id
  when '11111111-1111-1111-1111-111111111111' then 'Exemple A'
  when '22222222-2222-2222-2222-222222222222' then 'Exemple B'
  else 'Exemple Admin' end;
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Exemple Org', 'exemple-org');
insert into public.members (organization_id, profile_id, role)
  values ('aaaaaaaa-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'platform_admin');

-- anon sees nothing
set local role anon;
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon has no access to profiles');
select throws_ok($$ select * from public.members $$, '42501', null, 'anon has no access to members');
reset role;

-- participant A
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select first_name from public.profiles $$, $$ values ('Exemple A') $$, 'participant reads only their own profile');
update public.profiles set first_name = 'Hacked' where id = '22222222-2222-2222-2222-222222222222';
select is_empty($$ select 1 from public.organizations $$, 'participant sees no organization');
select throws_ok(
  $$ insert into public.members (organization_id, profile_id, role) values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'platform_admin') $$,
  '42501', null, 'participant cannot grant themselves a role (T09)');
select throws_ok($$ update public.profiles set id = '22222222-2222-2222-2222-222222222222' $$, '42501', null, 'participant cannot change profile id');
select throws_ok($$ insert into public.profiles (id) values (gen_random_uuid()) $$, '42501', null, 'participant cannot insert profiles');
reset role;
select is((select first_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'Exemple B', 'participant cannot update another profile');

-- platform admin without TOTP (aal1): no admin power
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select count(*)::int from public.profiles $$, $$ values (1) $$, 'admin without aal2 only sees own profile (T02)');
select throws_ok(
  $$ insert into public.members (organization_id, profile_id, role) values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'finance') $$,
  '42501', null, 'admin without aal2 cannot grant roles (T02)');
reset role;

-- platform admin with aal2
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
-- Only the profiles created by this test are counted: a local database may already hold real accounts.
select results_eq($$ select count(*)::int from public.profiles
  where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333') $$,
  $$ values (3) $$, 'admin (aal2) reads all profiles');
select lives_ok(
  $$ insert into public.members (organization_id, profile_id, role) values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'finance') $$,
  'admin (aal2) grants a role');
select lives_ok($$ delete from public.members where profile_id = '33333333-3333-3333-3333-333333333333' $$, 'admin self-revoke runs (filtered by RLS)');
reset role;
select ok(exists (select 1 from public.audit_log where action = 'role.granted' and target_type = 'member'), 'role grant is audited (SEC-07)');
select ok(exists (select 1 from public.members where profile_id = '33333333-3333-3333-3333-333333333333' and role = 'platform_admin'), 'admin cannot revoke their own platform_admin role');

-- the newly granted finance member (aal2) reads its organization
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq($$ select slug from public.organizations $$, $$ values ('exemple-org') $$, 'finance member reads its organization');
select is_empty($$ select 1 from public.audit_log where category <> 'finance' $$, 'finance does not read non-financial audit entries');
reset role;

select * from finish();
rollback;
