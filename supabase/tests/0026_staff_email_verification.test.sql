-- E3: an organizer acts only with a verified e-mail address (then TOTP). Checked in the database itself: roles, row
-- security, the money functions; grace for the accounts that existed before E3; organizer applications and their RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email, phone, email_confirmed_at) values
  ('e6100000-0000-0000-0000-0000000000e3', 'mgr-ok@example.test', '24166100001', now()),   -- MOK: manager, verified
  ('e6200000-0000-0000-0000-0000000000e3', 'mgr-no@example.test', '24166100002', null),    -- MNO: manager, not verified
  ('e6300000-0000-0000-0000-0000000000e3', 'mgr-gr@example.test', '24166100003', null),    -- MGR: not verified, in grace
  ('e6400000-0000-0000-0000-0000000000e3', null, '24166100004', null),                     -- DOOR: door agent, phone only
  ('e6500000-0000-0000-0000-0000000000e3', 'adm@example.test', '24166100005', now()),      -- ADM: platform admin
  ('e6600000-0000-0000-0000-0000000000e3', 'cand@example.test', '24166100006', null),      -- CAND: applicant
  ('e6700000-0000-0000-0000-0000000000e3', 'other@example.test', '24166100007', now());    -- OTHER: nobody
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000e3', 'Exemple Org E3', 'exemple-org-e3');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000000e3', 'aaaaaaaa-0000-0000-0000-0000000000e3', 'Exemple E3', 'exemple-e3', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000e3', 'e6100000-0000-0000-0000-0000000000e3', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e3', 'e6200000-0000-0000-0000-0000000000e3', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e3', 'e6300000-0000-0000-0000-0000000000e3', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e3', 'e6400000-0000-0000-0000-0000000000e3', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000000e3', now() + interval '2 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000e3', 'e6500000-0000-0000-0000-0000000000e3', 'platform_admin', null, null);
insert into public.staff_email_grace (profile_id, until) values ('e6300000-0000-0000-0000-0000000000e3', now() + interval '3 days');

create function pg_temp.as_user(p uuid, p_aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

-- Verified manager: the role is active.
select pg_temp.as_user('e6100000-0000-0000-0000-0000000000e3');
set local role authenticated;
select ok(exists (select 1 from public.my_roles() where role = 'event_manager'), 'a verified manager has the role');
select ok((select verified from public.my_email_status()), 'their status says verified');
select lives_ok($$ insert into public.events (organization_id, name, slug, sport) values
  ('aaaaaaaa-0000-0000-0000-0000000000e3', 'Exemple E3 brouillon', 'exemple-e3-brouillon', 'Football') $$, 'a verified manager creates an event');
reset role;

-- Unverified manager: nothing, even with the second factor and even by calling the API by hand.
select pg_temp.as_user('e6200000-0000-0000-0000-0000000000e3');
set local role authenticated;
select is((select count(*)::integer from public.my_roles()), 0, 'an unverified manager has no active role');
select ok(not private.is_event_staff('eeeeeeee-0000-0000-0000-0000000000e3', array['event_manager']::public.app_role[]), 'nor event staff rights');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport) values
  ('aaaaaaaa-0000-0000-0000-0000000000e3', 'Exemple E3 interdit', 'exemple-e3-interdit', 'Football') $$, '42501', null,
  'an unverified manager cannot create an event (row security)');
select is((select count(*)::integer from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e3' and status = 'draft'), 0, 'nor read a draft event');
select throws_ok($$ select public.set_payment_method('eeeeeeee-0000-0000-0000-0000000000e3', 'airtel', '+24177000001', 'Exemple Club', null, true) $$,
  '42501', null, 'nor publish a payment number');
select ok(public.has_staff_grant(), 'the account is still known as staff (to show the verification screen)');
select is((select verified from public.my_email_status()), false, 'its status says not verified');
select is((select email from public.my_email_status()), 'mgr-no@example.test', 'the screen gets its own address');
reset role;

-- Grace: the account that existed before E3 keeps working until the date it was told.
select pg_temp.as_user('e6300000-0000-0000-0000-0000000000e3');
set local role authenticated;
select ok(exists (select 1 from public.my_roles() where role = 'event_manager'), 'an account in grace keeps its role');
select ok((select grace_until from public.my_email_status()) is not null, 'its status shows the end of the grace');
select is((select count(*)::integer from public.staff_email_grace), 1, 'it reads its own grace only');
reset role;
update public.staff_email_grace set until = now() - interval '1 minute' where profile_id = 'e6300000-0000-0000-0000-0000000000e3';
select pg_temp.as_user('e6300000-0000-0000-0000-0000000000e3');
set local role authenticated;
select is((select count(*)::integer from public.my_roles()), 0, 'once the grace is over, no role');
reset role;

-- Door agent (phone only): rule unchanged.
select pg_temp.as_user('e6400000-0000-0000-0000-0000000000e3', 'aal1');
set local role authenticated;
select ok(exists (select 1 from public.my_roles() where role = 'door_agent'), 'a door agent keeps their role without an address');
reset role;

-- Organizer applications.
select pg_temp.as_user('e6600000-0000-0000-0000-0000000000e3');
set local role authenticated;
select throws_ok($$ select public.record_organizer_application('e6600000-0000-0000-0000-0000000000e3', 'Exemple Club Candidat') $$,
  '42501', null, 'a signed-in account cannot record an application itself (service role only)');
reset role;
set local role service_role;
select lives_ok($$ select public.record_organizer_application('e6600000-0000-0000-0000-0000000000e3', 'Exemple Club Candidat') $$, 'the sign-up route records the application');
reset role;
select is((select count(*)::integer from public.notifications where kind = 'admin.organizer_pending'), 0, 'admins are not told while the address is not verified');
update auth.users set email_confirmed_at = now() where id = 'e6600000-0000-0000-0000-0000000000e3';
select is((select count(*)::integer from public.notifications where kind = 'admin.organizer_pending'
  and profile_id = 'e6500000-0000-0000-0000-0000000000e3'), 1, 'confirming the address tells the admins, once');

select pg_temp.as_user('e6700000-0000-0000-0000-0000000000e3');
set local role authenticated;
select is((select count(*)::integer from public.organizer_applications), 0, 'another account sees no application');
select throws_ok($$ select * from public.decide_organizer_application((select id from public.organizer_applications limit 1), true) $$,
  '42501', null, 'only a platform admin decides');
reset role;

select pg_temp.as_user('e6600000-0000-0000-0000-0000000000e3');
set local role authenticated;
select is((select status::text from public.organizer_applications), 'pending', 'the applicant sees their application');
reset role;

select pg_temp.as_user('e6500000-0000-0000-0000-0000000000e3');
set local role authenticated;
select is((select code from public.decide_organizer_application(
  (select id from public.organizer_applications where profile_id = 'e6600000-0000-0000-0000-0000000000e3'), false, 'non')), 'MOTIF_REQUIS',
  'a refusal needs a reason');
select is((select code from public.decide_organizer_application(
  (select id from public.organizer_applications where profile_id = 'e6600000-0000-0000-0000-0000000000e3'), true)), 'OK',
  'the admin approves');
reset role;
select is((select o.name from public.organizations o join public.organizer_applications a on a.organization_id = o.id
  where a.profile_id = 'e6600000-0000-0000-0000-0000000000e3'), 'Exemple Club Candidat', 'a new organization is created');
select ok(exists (select 1 from public.members m join public.organizer_applications a on a.organization_id = m.organization_id
  where m.profile_id = 'e6600000-0000-0000-0000-0000000000e3' and m.role = 'event_manager'), 'the applicant manages it');
select ok(exists (select 1 from public.audit_log where action = 'organizer.application_approved'), 'the decision is audited');

-- Address change: audited and announced in the account.
update auth.users set email = 'mgr-ok2@example.test' where id = 'e6100000-0000-0000-0000-0000000000e3';
select ok(exists (select 1 from public.notifications where profile_id = 'e6100000-0000-0000-0000-0000000000e3'
  and kind = 'security.email_changed'), 'a changed address is announced in the account (and audited)');

select * from finish();
rollback;
