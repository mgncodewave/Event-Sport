-- Organizer team: the manager of an organization manages its own staff. Scoped to the organization, limited roles,
-- no self-elevation, at least one manager left, audited.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, phone, email) values
  ('b1111111-0000-0000-0000-0000000000c1', '24166700001', 'mgr1@example.test'), -- MGR1 manager of org A
  ('b2222222-0000-0000-0000-0000000000c2', '24166700002', 'mgr2@example.test'), -- MGR2 manager of org B
  ('b3333333-0000-0000-0000-0000000000c3', '24166700003', 'fin@example.test'),  -- FIN finance of org A
  ('b4444444-0000-0000-0000-0000000000c4', '24166700004', 'new@example.test'),  -- NEW account, no role
  ('b5555555-0000-0000-0000-0000000000c5', '24166700005', 'adm@example.test'),  -- ADM platform admin
  ('b6666666-0000-0000-0000-0000000000c6', '24166700006', 'sus@example.test');  -- SUS suspended later
update auth.users set email_confirmed_at = now() where email like '%@example.test';
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Org A', 'org-a-team'),
  ('aaaaaaaa-0000-0000-0000-0000000000b2', 'Org B', 'org-b-team');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'b1111111-0000-0000-0000-0000000000c1', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000b2', 'b2222222-0000-0000-0000-0000000000c2', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'b3333333-0000-0000-0000-0000000000c3', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'b5555555-0000-0000-0000-0000000000c5', 'platform_admin', null, null);
insert into public.suspended_members (id, organization_id, profile_id, role, created_at)
values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-0000000000a1', 'b6666666-0000-0000-0000-0000000000c6', 'finance', now());

-- Reads of grants in the assertions go through a view (the manager's own RLS would hide other people's rows).
create temp view mid as select * from public.members;
grant select on mid to authenticated;

-- MGR1 manages organization A.
select set_config('request.jwt.claims', '{"sub":"b1111111-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::integer from public.org_team_list('aaaaaaaa-0000-0000-0000-0000000000a1')), 2, 'the list holds the 2 members of the organization, not the platform admin');
select ok(not exists (select 1 from public.org_team_list('aaaaaaaa-0000-0000-0000-0000000000a1') where email = 'adm@example.test'), 'a platform admin is not listed');
select throws_ok($$ select * from public.org_team_list('aaaaaaaa-0000-0000-0000-0000000000b2') $$, '42501', 'forbidden', 'a manager cannot list another organization');

select ok(public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000a1', 'NEW@example.test', 'communication') is not null, 'a manager gives a role to an account by e-mail (any case)');
select is(public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000a1', 'new@example.test', 'communication'), (select id from mid where profile_id = 'b4444444-0000-0000-0000-0000000000c4'), 'granting twice returns the same grant');
select throws_ok($$ select public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000a1', 'nobody@example.test', 'finance') $$, '22023', 'grantee_unavailable', 'an unknown account gets the neutral answer');
select throws_ok($$ select public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000a1', 'sus@example.test', 'finance') $$, '22023', 'grantee_unavailable', 'a suspended account cannot be recruited');
select throws_ok($$ select public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000a1', 'adm@example.test', 'finance') $$, '22023', 'grantee_unavailable', 'a platform admin cannot be recruited');
select throws_ok($$ select public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000a1', 'fin@example.test', 'platform_admin') $$, '22023', 'invalid_role', 'the administrator role is never handed out here');
select throws_ok($$ select public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000a1', 'mgr1@example.test', 'finance') $$, '42501', 'cannot_change_self', 'nobody grants themselves a role');
select throws_ok($$ select public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000b2', 'new@example.test', 'finance') $$, '42501', 'forbidden', 'a manager cannot grant in another organization');

select lives_ok($$ select public.org_team_change_role((select id from mid where profile_id = 'b3333333-0000-0000-0000-0000000000c3'), 'document_verifier') $$, 'a manager changes a role');
select is((select role::text from mid where profile_id = 'b3333333-0000-0000-0000-0000000000c3'), 'document_verifier', 'the role is changed');
select throws_ok($$ select public.org_team_change_role((select id from mid where profile_id = 'b1111111-0000-0000-0000-0000000000c1'), 'finance') $$, '42501', 'cannot_change_self', 'a manager cannot change their own role');
select throws_ok($$ select public.org_team_change_role((select id from mid where profile_id = 'b5555555-0000-0000-0000-0000000000c5'), 'finance') $$, 'P0002', 'not_found', 'the platform admin grant is out of reach');
select throws_ok($$ select public.org_team_change_role((select id from mid where profile_id = 'b2222222-0000-0000-0000-0000000000c2'), 'finance') $$, '42501', 'forbidden', 'a manager cannot change a role of another organization');

select lives_ok($$ select public.org_team_revoke((select id from mid where profile_id = 'b4444444-0000-0000-0000-0000000000c4')) $$, 'a manager removes a role');
select is((select count(*)::integer from mid where profile_id = 'b4444444-0000-0000-0000-0000000000c4'), 0, 'the role is gone');

-- A second manager appears; the last-manager protection is about the other one.
select public.org_team_grant('aaaaaaaa-0000-0000-0000-0000000000a1', 'fin@example.test', 'event_manager');
reset role;
select set_config('request.jwt.claims', '{"sub":"b3333333-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.org_team_revoke((select id from mid where profile_id = 'b1111111-0000-0000-0000-0000000000c1')) $$, 'with two managers one can remove the other');
select throws_ok($$ select public.org_team_change_role((select id from mid where profile_id = 'b3333333-0000-0000-0000-0000000000c3' and role = 'event_manager'), 'finance') $$, '42501', 'cannot_change_self', 'the remaining manager cannot demote themselves');
reset role;
select is((select count(*)::integer from public.notifications where kind in ('account.role_granted', 'account.role_changed') and profile_id in ('b3333333-0000-0000-0000-0000000000c3', 'b4444444-0000-0000-0000-0000000000c4')), 3, 'people are told in the app');
select ok((select count(*) from public.audit_log where category = 'roles' and action like 'team.%') >= 5, 'every change is audited');

select * from finish();
rollback;
