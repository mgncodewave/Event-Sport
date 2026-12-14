-- E3: a staff account without a verified e-mail has no role (RLS and server guards alike); door agents are unaffected;
-- a change of e-mail is audited and the person is told.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, phone, email, email_confirmed_at) values
  ('e1000000-0000-0000-0000-000000000001', '24166600001', 'ok@exemple.test', now()),
  ('e2000000-0000-0000-0000-000000000002', '24166600002', 'pending@exemple.test', null),
  ('e3000000-0000-0000-0000-000000000003', '24166600003', null, null);
insert into public.organizations (id, name, slug) values ('ea000000-0000-0000-0000-0000000000f1', 'Exemple Org E3', 'exemple-org-e3');
insert into public.events (id, organization_id, name, slug, sport) values
  ('ee000000-0000-0000-0000-0000000000e3', 'ea000000-0000-0000-0000-0000000000f1', 'Exemple E3', 'exemple-e3', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('ea000000-0000-0000-0000-0000000000f1', 'e1000000-0000-0000-0000-000000000001', 'finance', null, null),
  ('ea000000-0000-0000-0000-0000000000f1', 'e2000000-0000-0000-0000-000000000002', 'finance', null, null),
  ('ea000000-0000-0000-0000-0000000000f1', 'e3000000-0000-0000-0000-000000000003', 'door_agent', 'ee000000-0000-0000-0000-0000000000e3', now() + interval '2 days');

-- Verified address + TOTP: the role is active.
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok(public.my_email_verified(), 'a verified address is reported as such');
select is((select count(*)::integer from public.my_roles()), 1, 'verified + TOTP: the role is active');
select ok(public.has_staff_grant(), 'the staff grant is seen');
reset role;

-- TOTP passed but address never confirmed: no role at all, yet still recognised as staff.
select set_config('request.jwt.claims', '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok(not public.my_email_verified(), 'an unconfirmed address is reported as such');
select is((select count(*)::integer from public.my_roles()), 0, 'TOTP without a verified address: no active role');
select ok(public.has_staff_grant(), 'the account is still known as staff, so the guard can say why');
select ok(not private.is_event_staff(null, 'ea000000-0000-0000-0000-0000000000f1', array['finance']::public.app_role[]), 'RLS helpers refuse it too');
reset role;

-- Door agents sign in by SMS and do not need an address.
select set_config('request.jwt.claims', '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::integer from public.my_roles()), 1, 'a door agent without an address keeps the role');
reset role;

-- Confirming the address activates the role.
update auth.users set email_confirmed_at = now() where id = 'e2000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claims', '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::integer from public.my_roles()), 1, 'after confirmation the role is active');
reset role;

-- Change of address: audited, person told.
update auth.users set email = 'new@exemple.test' where id = 'e1000000-0000-0000-0000-000000000001';
select is((select count(*)::integer from public.audit_log where action = 'email_changed' and actor_id = 'e1000000-0000-0000-0000-000000000001'), 1, 'the change of e-mail is audited');
select is((select count(*)::integer from public.notifications where profile_id = 'e1000000-0000-0000-0000-000000000001' and kind = 'inapp.account.email_changed'), 1, 'the person is told in the app');

select * from finish();
rollback;
