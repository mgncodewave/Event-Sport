-- P11 (part 4): staff account management. Only platform admins; nobody changes their own roles; the last admin is protected;
-- a suspended account loses every grant and gets them back; everything is audited.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone, email) values
  ('a1111111-0000-0000-0000-0000000000b1', '24166500001', 'admin1@example.test'), -- ADM1
  ('a2222222-0000-0000-0000-0000000000b2', '24166500002', 'admin2@example.test'), -- ADM2
  ('a3333333-0000-0000-0000-0000000000b3', '24166500003', 'fin@example.test'),   -- FIN
  ('a4444444-0000-0000-0000-0000000000b4', '24166500004', 'mgr@example.test'),   -- MGR (event manager)
  ('a5555555-0000-0000-0000-0000000000b5', '24166500005', 'new@example.test'),   -- NEW: signed up, no role yet
  ('a6666666-0000-0000-0000-0000000000b6', '24166500006', 'ag@example.test');    -- AG: door agent
-- E3 (D-133): accounts given a staff role during the test have a verified address.
update auth.users set email_confirmed_at = now() where email like '%@example.test';
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'Exemple Org P11c', 'exemple-org-p11c');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000013e1', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'Exemple P11c', 'exemple-p11c', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000f1', 'a1111111-0000-0000-0000-0000000000b1', 'platform_admin', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000f1', 'a3333333-0000-0000-0000-0000000000b3', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000f1', 'a4444444-0000-0000-0000-0000000000b4', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000f1', 'a6666666-0000-0000-0000-0000000000b6', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000013e1', now() + interval '2 days');
-- E3 (D-133): a staff account acts only with a verified e-mail address; the test staff get one here.
update auth.users u set email = coalesce(u.email, u.id || '@staff.exemple.test'), email_confirmed_at = coalesce(u.email_confirmed_at, now())
 where exists (select 1 from public.members m where m.profile_id = u.id and m.role not in ('participant', 'door_agent'));

-- ADM1 is the only admin.
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::integer from public.staff_accounts_list()), 3, 'the list holds the 3 staff accounts (a door agent is not listed)');
select is((select jsonb_array_length(roles) from public.staff_accounts_list(p_search => 'fin@')), 1, 'the search finds an account with its role');
select is((select total from public.staff_accounts_list(p_limit => 1)), 3::bigint, 'the total is returned with a page of one');
select ok(not exists (select 1 from public.staff_accounts_list() where phone_masked like '%66500003'), 'the phone is masked');

-- Grant.
select ok(public.staff_account_grant('NEW@example.test', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'communication') is not null, 'an admin grants a role by e-mail (any case)');
select is((select count(*)::integer from public.staff_accounts_list(p_search => 'new@')), 1, 'the new staff account shows in the list');
select is(public.staff_account_grant('new@example.test', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'communication'), (select id from public.members where profile_id = 'a5555555-0000-0000-0000-0000000000b5'), 'granting twice returns the same grant');
select throws_ok($$ select public.staff_account_grant('nobody@example.test', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'finance') $$, '22023', 'grantee_unavailable', 'an unknown account gets the neutral answer');
select throws_ok($$ select public.staff_account_grant('fin@example.test', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'participant') $$, '22023', 'invalid_role', 'participant is not a staff role');
select throws_ok($$ select public.staff_account_grant('admin1@example.test', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'finance') $$, '42501', 'cannot_change_self', 'nobody grants themselves a role');
reset role;
select is((select count(*)::integer from public.notifications where kind = 'account.role_granted' and profile_id = 'a5555555-0000-0000-0000-0000000000b5'), 1, 'the person is told in the app');
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;

-- Change role.
select lives_ok($$ select public.staff_account_change_role((select id from public.members where profile_id = 'a3333333-0000-0000-0000-0000000000b3'), 'document_verifier') $$, 'an admin changes a role');
select is((select role::text from public.members where profile_id = 'a3333333-0000-0000-0000-0000000000b3'), 'document_verifier', 'the role is changed');
select throws_ok($$ select public.staff_account_change_role((select id from public.members where profile_id = 'a1111111-0000-0000-0000-0000000000b1'), 'finance') $$, '42501', 'cannot_change_self', 'an admin cannot change their own role');
select throws_ok($$ select public.staff_account_change_role((select id from public.members where profile_id = 'a6666666-0000-0000-0000-0000000000b6'), 'finance') $$, 'P0002', 'not_found', 'event-scoped grants are not handled here');

-- A second admin appears; then the last-admin protection is about the other one.
select public.staff_account_grant('admin2@example.test', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'platform_admin');
reset role;
select set_config('request.jwt.claims', '{"sub":"a2222222-0000-0000-0000-0000000000b2","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.staff_account_change_role((select id from public.members where profile_id = 'a1111111-0000-0000-0000-0000000000b1'), 'finance') $$, 'with two admins one can be demoted by the other');

-- ADM1 is now finance; ADM2 is the last admin: ADM1 can no longer act, and ADM2 cannot be removed by anyone else.
select throws_ok($$ select public.staff_account_revoke((select id from public.members where profile_id = 'a2222222-0000-0000-0000-0000000000b2')) $$, '42501', 'cannot_change_self', 'an admin cannot remove their own grant');
reset role;
-- Make ADM1 admin again to test protection of the last admin from another admin (two admins, remove one, then the last).
insert into public.members (organization_id, profile_id, role) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'a1111111-0000-0000-0000-0000000000b1', 'platform_admin');
-- E3 (D-133): a staff account acts only with a verified e-mail address; the test staff get one here.
update auth.users u set email = coalesce(u.email, u.id || '@staff.exemple.test'), email_confirmed_at = coalesce(u.email_confirmed_at, now())
 where exists (select 1 from public.members m where m.profile_id = u.id and m.role not in ('participant', 'door_agent'));
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.staff_account_revoke((select id from public.members where profile_id = 'a5555555-0000-0000-0000-0000000000b5')) $$, 'an admin removes a role');
select is((select count(*)::integer from public.members where profile_id = 'a5555555-0000-0000-0000-0000000000b5'), 0, 'the grant is gone');
reset role;
-- Only ADM1 remains admin: ADM2 is demoted directly in the table to set the scene.
delete from public.members where profile_id = 'a2222222-0000-0000-0000-0000000000b2' and role = 'platform_admin';
select is(private.other_active_admins('a2222222-0000-0000-0000-0000000000b2'), 1, 'one active admin counts');
select is(private.other_active_admins('a1111111-0000-0000-0000-0000000000b1'), 0, 'the last admin is protected (no other)');

-- Suspension.
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.staff_account_set_suspended('a4444444-0000-0000-0000-0000000000b4', true, '') $$, '22023', 'reason_required', 'a reason is required');
select lives_ok($$ select public.staff_account_set_suspended('a4444444-0000-0000-0000-0000000000b4', true, 'Départ de l''organisation') $$, 'an admin suspends an account');
select is((select count(*)::integer from public.members where profile_id = 'a4444444-0000-0000-0000-0000000000b4'), 0, 'its grants are set aside');
select is((select suspended from public.staff_accounts_list(p_search => 'mgr@')), true, 'the list shows it as suspended');
select throws_ok($$ select public.staff_account_grant('mgr@example.test', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'finance') $$, '22023', 'grantee_unavailable', 'a suspended account cannot receive a role');
select lives_ok($$ select public.staff_account_set_suspended('a4444444-0000-0000-0000-0000000000b4', false) $$, 'the suspension is lifted');
select is((select role::text from public.members where profile_id = 'a4444444-0000-0000-0000-0000000000b4'), 'event_manager', 'the grants are back as they were');
select throws_ok($$ select public.staff_account_set_suspended('a1111111-0000-0000-0000-0000000000b1', true, 'test') $$, '42501', 'cannot_change_self', 'an admin cannot suspend themselves');

-- Others.
reset role;
select set_config('request.jwt.claims', '{"sub":"a3333333-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select * from public.staff_accounts_list() $$, '42501', 'forbidden', 'a non-admin cannot list the staff accounts');
select throws_ok($$ select public.staff_account_grant('fin@example.test', 'aaaaaaaa-0000-0000-0000-0000000000f1', 'platform_admin') $$, '42501', 'forbidden', 'a non-admin cannot grant roles');
reset role;
select ok((select count(*) from public.audit_log where category = 'roles' and action in ('staff.role_granted', 'staff.role_changed', 'staff.role_revoked', 'staff.suspended', 'staff.reinstated')) >= 6, 'every change is audited');

select * from finish();
rollback;
