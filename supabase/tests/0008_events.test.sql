-- P03: events, sessions, categories, documents, rules, publication, team, duplication, compute_category.
-- SEC-04 (a manager only touches their events), SEC-05 (status and prices move on the server), SEC-07 (team), SEC-13 (audit).
begin;
create extension if not exists pgtap with schema extensions;
select plan(123);

insert into auth.users (id, phone) values
  ('11111111-0000-0000-0000-000000000001', '24162100001'), -- u1 manager of the whole organization A
  ('11111111-0000-0000-0000-000000000002', '24162100002'), -- u2 manager of event A1 only
  ('11111111-0000-0000-0000-000000000003', '24162100003'), -- u3 manager of organization B
  ('11111111-0000-0000-0000-000000000004', '24162100004'), -- u4 participant
  ('11111111-0000-0000-0000-000000000005', '24162100005'), -- u5 communication of organization A
  ('11111111-0000-0000-0000-000000000006', '24162100006'); -- u6 platform admin
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple Org A', 'exemple-org-a'),
  ('bbbbbbbb-0000-0000-0000-0000000000b1', 'Exemple Org B', 'exemple-org-b');
insert into public.members (organization_id, profile_id, role) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-000000000001', 'event_manager'),
  ('bbbbbbbb-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-000000000003', 'event_manager'),
  ('aaaaaaaa-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-000000000005', 'communication'),
  ('aaaaaaaa-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-000000000006', 'platform_admin');
-- E3 (D-133): a staff account acts only with a verified e-mail address; the test staff get one here.
update auth.users u set email = coalesce(u.email, u.id || '@staff.exemple.test'), email_confirmed_at = coalesce(u.email_confirmed_at, now())
 where exists (select 1 from public.members m where m.profile_id = u.id and m.role not in ('participant', 'door_agent'));

-- A1 public (with an old and an active rules version), A2 draft, B1 public.
insert into public.events (id, organization_id, name, slug, sport, venue) values
  ('eeeeeeee-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple A1', 'test-a1', 'Football', 'Exemple stade'),
  ('eeeeeeee-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple A2', 'test-a2', 'Football', ''),
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000b1', 'Exemple B1', 'test-b1', 'Basketball', 'Exemple salle');
insert into public.event_sessions (event_id, name, starts_at, ends_at) values
  ('eeeeeeee-0000-0000-0000-0000000000a1', 'Exemple', now() + interval '2 days', now() + interval '2 days 8 hours'),
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'Exemple', now() + interval '5 days', now() + interval '5 days 8 hours');
insert into public.categories (event_id, label, age_min, age_max, quota, price_fcfa) values
  ('eeeeeeee-0000-0000-0000-0000000000a1', 'Exemple catégorie', 12, 14, 10, 5000),
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'Exemple catégorie', 12, 14, 10, 5000);
insert into public.event_rules (event_id, version, body, is_active) values
  ('eeeeeeee-0000-0000-0000-0000000000a1', 1, 'Exemple règlement v1', false),
  ('eeeeeeee-0000-0000-0000-0000000000a1', 2, 'Exemple règlement v2', true),
  ('eeeeeeee-0000-0000-0000-0000000000b1', 1, 'Exemple règlement', true);
update public.events set status = 'public' where id in ('eeeeeeee-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1');
insert into public.members (organization_id, profile_id, role, event_id) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-000000000002', 'event_manager', 'eeeeeeee-0000-0000-0000-0000000000a1');
-- E3 (D-133): a staff account acts only with a verified e-mail address; the test staff get one here.
update auth.users u set email = coalesce(u.email, u.id || '@staff.exemple.test'), email_confirmed_at = coalesce(u.email_confirmed_at, now())
 where exists (select 1 from public.members m where m.profile_id = u.id and m.role not in ('participant', 'door_agent'));

select throws_ok($$ insert into public.members (organization_id, profile_id, role, event_id, expires_at)
  values ('bbbbbbbb-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-000000000004', 'door_agent',
          'eeeeeeee-0000-0000-0000-0000000000a1', now() + interval '1 day') $$,
  '22023', 'event_organization_mismatch', 'a member grant cannot point at an event of another organization');

-- ---------------------------------------------------------------- anon (public site)
set local role anon;
select results_eq($$ select slug from public.events where organization_id in
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-0000000000b1') order by slug $$,
  $$ values ('test-a1'), ('test-b1') $$, 'the public reads published events only, drafts stay hidden');
select is((select count(*)::int from public.categories where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 1,
  'the public reads the categories of a published event');
select is((select count(*)::int from public.event_rules where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 1,
  'the public reads the active rules version only');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple X', 'test-x', 'Football') $$, '42501', null, 'anon cannot create an event');
select throws_ok($$ select public.event_publish_blockers('eeeeeeee-0000-0000-0000-0000000000a1') $$, '42501', null,
  'the publication checklist is not public');
select is(public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000a1'), 'open', 'anon reads the registration state of a public event');
select is(public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000a2'), 'unavailable', 'a draft looks unavailable to the public');
reset role;

-- ---------------------------------------------------------------- participant
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select 1 from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a2' $$, 'a participant does not see a draft');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple X', 'test-x', 'Football') $$, '42501', null, 'a participant cannot create an event');
update public.events set name = 'Hacked' where id = 'eeeeeeee-0000-0000-0000-0000000000a1';
select throws_ok($$ select public.change_event_status('eeeeeeee-0000-0000-0000-0000000000a1', 'closed') $$, '42501', 'forbidden',
  'a participant cannot close an event');
select throws_ok($$ select * from public.event_team('eeeeeeee-0000-0000-0000-0000000000a1') $$, '42501', 'forbidden',
  'a participant cannot read the team');
reset role;
select is((select name from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 'Exemple A1', 'a participant cannot edit an event');

-- ---------------------------------------------------------------- communication (reads, cannot write)
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a2'), 1, 'communication reads a draft of its organization');
update public.events set name = 'Hacked' where id = 'eeeeeeee-0000-0000-0000-0000000000a2';
select throws_ok($$ select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000a1', 'Exemple de motif long') $$, '42501', 'forbidden',
  'communication cannot cancel an event');
reset role;
select is((select name from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a2'), 'Exemple A2', 'communication cannot edit an event');

-- ---------------------------------------------------------------- manager scoped to A1 (u2), aal2
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is_empty($$ select 1 from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a2' $$,
  'a manager of A1 does not see the draft A2 of the same organization');
select lives_ok($$ update public.events set description = 'Exemple description' where id = 'eeeeeeee-0000-0000-0000-0000000000a1' $$,
  'a manager edits their event');
update public.events set description = 'Hacked' where id = 'eeeeeeee-0000-0000-0000-0000000000a2';
select throws_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple X', 'test-x', 'Football') $$, '42501', null,
  'an event-scoped manager cannot create events');
select throws_ok($$ update public.events set status = 'draft' where id = 'eeeeeeee-0000-0000-0000-0000000000a1' $$, '42501', null,
  'status cannot be written directly (SEC-05)');
select throws_ok($$ insert into public.categories (event_id, label, age_min, quota, price_fcfa)
  values ('eeeeeeee-0000-0000-0000-0000000000a2', 'Exemple', 5, 10, 1000) $$, '42501', null,
  'a manager cannot add a category to another event');
select lives_ok($$ insert into public.categories (event_id, label, age_min, age_max, quota, price_fcfa)
  values ('eeeeeeee-0000-0000-0000-0000000000a1', 'Exemple U18', 15, 17, 20, 7500) $$, 'a manager adds a category to their event');
select throws_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a2', '+24162100005', 'finance', now() + interval '1 day') $$,
  '42501', 'forbidden', 'a manager of A1 cannot build the team of A2');
reset role;
select is((select description from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a2'), '', 'the other event of the organization is untouched');
select is((select count(*)::int from public.audit_log where action = 'event.categories_changed'), 1,
  'a category change on a published event is audited');

-- ---------------------------------------------------------------- manager of organization B (u3)
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
update public.events set name = 'Hacked' where id = 'eeeeeeee-0000-0000-0000-0000000000a1';
select is_empty($$ select 1 from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a2' $$, 'another organization does not see a draft');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple X', 'test-x', 'Football') $$, '42501', null,
  'a manager cannot create an event in another organization');
select throws_ok($$ select public.change_event_status('eeeeeeee-0000-0000-0000-0000000000a1', 'closed') $$, '42501', 'forbidden',
  'a manager of another organization cannot close an event');
reset role;
select is((select name from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 'Exemple A1', 'another organization cannot edit an event');

-- ---------------------------------------------------------------- manager without aal2 (T02)
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple X', 'test-x', 'Football') $$, '42501', null,
  'a manager without the second factor cannot create an event');
reset role;

-- ---------------------------------------------------------------- manager of the organization (u1), aal2
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple A3', 'test-a3', 'Football') $$,
  'an organization manager creates an event');
select throws_ok($$ insert into public.events (id, organization_id, name, slug, sport)
  values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple Z', 'test-z', 'Football') $$, '42501', null,
  'the client does not choose the identifier of an event');
reset role;
update public.events set id = 'eeeeeeee-0000-0000-0000-0000000000a3' where slug = 'test-a3'; -- fixed id for the rest of the test
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select status::text from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a3'), 'draft', 'a new event is a draft');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport, status)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple X', 'test-x', 'Football', 'public') $$, '42501', null,
  'an event cannot be created already published');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple Y', 'test-a3', 'Football') $$, '23505', null, 'the slug is unique');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple Y', 'Test A', 'Football') $$, '23514', null, 'the slug format is enforced');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport, registration_opens_at, registration_closes_at)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple Y', 'test-y', 'Football', now() + interval '2 days', now() + interval '1 day') $$,
  '23514', null, 'opening must come before closing');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport, venue_map_url)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple Y', 'test-y', 'Football', 'javascript:alert(1)') $$,
  '23514', null, 'the route link must be https');
select throws_ok($$ insert into public.categories (event_id, label, age_min, quota, price_fcfa)
  values ('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple', 5, 10, -1) $$, '23514', null, 'a price cannot be negative');
select throws_ok($$ insert into public.categories (event_id, label, age_min, age_max, quota, price_fcfa)
  values ('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple', 12, 10, 10, 1000) $$, '23514', null, 'age_min cannot exceed age_max');
select throws_ok($$ insert into public.categories (event_id, label, age_min, quota, price_fcfa)
  values ('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple', 5, -1, 1000) $$, '23514', null, 'a quota cannot be negative');
select throws_ok($$ insert into public.event_sessions (event_id, name, starts_at, ends_at)
  values ('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple', now() + interval '2 days', now() + interval '1 day') $$,
  '23514', null, 'a session ends after it starts');
select throws_ok($$ insert into public.event_rules (event_id, version, body, is_active)
  values ('eeeeeeee-0000-0000-0000-0000000000a3', 1, 'Exemple', true) $$, '42501', null, 'rules are written through save_event_rules only');

-- publication checklist (M03-01)
select is(public.event_publish_blockers('eeeeeeee-0000-0000-0000-0000000000a3'),
  array['no_session', 'no_venue', 'no_category', 'no_rules'], 'an empty draft lists every missing item');
select throws_ok($$ select public.change_event_status('eeeeeeee-0000-0000-0000-0000000000a3', 'public') $$, 'P0001', 'publish_blocked',
  'publication is blocked while the checklist is incomplete');
select is((select status::text from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a3'), 'draft', 'the event stays a draft');
select lives_ok($$ update public.events set venue = 'Exemple stade' where id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, 'venue saved');
select lives_ok($$ insert into public.event_sessions (event_id, name, starts_at, ends_at)
  values ('eeeeeeee-0000-0000-0000-0000000000a3', 'Samedi', now() + interval '10 days', now() + interval '10 days 8 hours') $$, 'session saved');
select lives_ok($$ insert into public.categories (event_id, label, age_min, age_max, quota, price_fcfa)
  values ('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple U18', 15, 17, 20, 7500) $$, 'category saved');
select lives_ok($$ insert into public.required_documents (event_id, category_id, type, applies_to)
  values ('eeeeeeee-0000-0000-0000-0000000000a3',
          (select id from public.categories where event_id = 'eeeeeeee-0000-0000-0000-0000000000a3' and label = 'Exemple U18'), 'identity', 'all') $$,
  'required document saved');
select is(public.save_event_rules('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple règlement'), 1, 'rules saved as version 1');
select is(public.save_event_rules('eeeeeeee-0000-0000-0000-0000000000a3', E'1. Participation : [À compléter]\n2. Documents : pièce d’identité'), 1,
  'the draft keeps its single version when the template passages are still there');
select is(public.event_publish_blockers('eeeeeeee-0000-0000-0000-0000000000a3'), array['rules_placeholders'],
  'a « [À compléter] » left in the rules is a publication blocker');
select throws_ok($$ select public.change_event_status('eeeeeeee-0000-0000-0000-0000000000a3', 'public') $$, 'P0001', 'publish_blocked',
  'publication is refused while the rules still hold « [À compléter] »');
select is(public.save_event_rules('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple règlement modifié'), 1, 'a draft edits its single version');
select lives_ok($$ update public.events set registration_closes_at = now() + interval '20 days' where id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, 'closing date saved');
select is(public.event_publish_blockers('eeeeeeee-0000-0000-0000-0000000000a3'), array['registration_closes_after_event'],
  'closing after the last session blocks publication');
select lives_ok($$ update public.events set registration_closes_at = now() + interval '9 days' where id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, 'closing date fixed');
select is(public.event_publish_blockers('eeeeeeee-0000-0000-0000-0000000000a3'), '{}'::text[], 'a complete event has no blocker');
select throws_ok($$ select public.change_event_status('eeeeeeee-0000-0000-0000-0000000000a3', 'closed') $$, 'P0001', 'invalid_transition',
  'a draft cannot be closed');
select lives_ok($$ select public.change_event_status('eeeeeeee-0000-0000-0000-0000000000a3', 'public') $$, 'the event is published');

-- a published event is locked where it matters
select throws_ok($$ update public.events set slug = 'test-a3-bis' where id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, 'P0001', 'event_locked_field',
  'the slug of a published event is frozen');
select throws_ok($$ update public.events set age_reference_mode = 'jan_1' where id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, 'P0001', 'event_locked_field',
  'age rules of a published event are frozen');
select throws_ok($$ select public.change_event_status('eeeeeeee-0000-0000-0000-0000000000a3', 'private') $$, 'P0001', 'invalid_transition',
  'a public event cannot go back to private');
select throws_ok($$ update public.event_rules set body = 'Hacked' where event_id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, '42501', null,
  'a rules text cannot be rewritten from the client');
select is(public.save_event_rules('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple règlement version 2'), 2, 'a published change creates version 2');
select results_eq($$ select version, is_active from public.event_rules where event_id = 'eeeeeeee-0000-0000-0000-0000000000a3' order by version $$,
  $$ values (1, false), (2, true) $$, 'the old version stays, only one is active');
select throws_ok($$ select public.save_event_rules('eeeeeeee-0000-0000-0000-0000000000a3', '   ') $$, '22023', 'invalid_rules', 'empty rules are refused');
select lives_ok($$ update public.events set refund_cutoff_days = 3 where id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, 'the refund policy can change');
select throws_ok($$ select public.extend_registration('eeeeeeee-0000-0000-0000-0000000000a3', now() + interval '9 days 6 hours', 'court') $$,
  '22023', 'reason_required', 'a closing waiver needs a reason (RG-06)');
select throws_ok($$ select public.extend_registration('eeeeeeee-0000-0000-0000-0000000000a3', now() - interval '1 hour', 'Exemple de motif long') $$,
  '22023', 'invalid_until', 'a waiver cannot be in the past');
select lives_ok($$ select public.extend_registration('eeeeeeee-0000-0000-0000-0000000000a3', now() + interval '9 days 6 hours', 'Exemple de motif long') $$,
  'a manager extends the closing');

-- team (M03-08, SEC-07)
select lives_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a3', '+24162100005', 'finance', now() + interval '12 days') $$,
  'a manager assigns Finance to an existing staff account for the event');
select throws_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a3', '+24162100004', 'finance', now() + interval '12 days') $$,
  '22023', 'grantee_unavailable', 'a participant account cannot receive a staff role (only the platform admin creates staff accounts)');
select throws_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a3', '+24199999999', 'finance', now() + interval '12 days') $$,
  '22023', 'grantee_unavailable', 'an unknown account gives the same neutral error');
select throws_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a3', '+24162100001', 'finance', now() + interval '12 days') $$,
  '42501', 'cannot_grant_self', 'nobody grants themselves a role');
select throws_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a3', '+24162100005', 'platform_admin', now() + interval '12 days') $$,
  '22023', 'invalid_role', 'a manager cannot create an administrator');
select throws_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a3', '+24162100005', 'finance', now() + interval '200 days') $$,
  '22023', 'invalid_expiry', 'a role is limited in time');
select lives_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a3', '+24162100004', 'door_agent', now() + interval '6 days') $$,
  'a manager creates a door agent from a participant account');
select throws_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a3', '+24162100004', 'door_agent', now() + interval '8 days') $$,
  '22023', 'invalid_expiry', 'a door agent account lasts 7 days at most (SEC-21)');
select throws_ok($$ select public.grant_event_role('eeeeeeee-0000-0000-0000-0000000000a1', '+24162100004', 'door_agent', now() + interval '3 days') $$,
  '22023', 'invalid_expiry', 'a door agent expires 4 hours after the end of the event at the latest');
select is((select count(*)::int from public.event_team('eeeeeeee-0000-0000-0000-0000000000a3')), 2, 'the manager lists the team of the event');
select lives_ok($$ select public.revoke_event_role((select member_id from public.event_team('eeeeeeee-0000-0000-0000-0000000000a3') where role = 'door_agent')) $$,
  'a manager revokes a role');
select is((select count(*)::int from public.event_team('eeeeeeee-0000-0000-0000-0000000000a3')), 1, 'the revoked role is gone');

-- cancellation (RG-20)
select throws_ok($$ select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000a2', 'Exemple de motif long') $$, 'P0001', 'invalid_transition',
  'a draft is deleted, not cancelled');
select throws_ok($$ select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000a3', 'court') $$, '22023', 'reason_required', 'a cancellation needs a reason');
select lives_ok($$ select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple de motif long') $$, 'a manager cancels an event');
select is((select status::text from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a3'), 'cancelled', 'the event is cancelled');
reset role;
select is((select count(*)::int from private.outbox where topic = 'event.cancelled' and payload ->> 'event_id' = 'eeeeeeee-0000-0000-0000-0000000000a3'), 1,
  'cancellation records the refund and message intention for P07 and P10');
select is(public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000a3'), 'cancelled', 'registration state of a cancelled event');
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ update public.events set name = 'Exemple renommé' where id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, 'P0001', 'event_cancelled',
  'a cancelled event is frozen');
select throws_ok($$ insert into public.categories (event_id, label, age_min, quota, price_fcfa)
  values ('eeeeeeee-0000-0000-0000-0000000000a3', 'Exemple tardif', 5, 10, 1000) $$, 'P0001', 'event_cancelled', 'no category on a cancelled event');

-- duplication (M03-12)
select lives_ok($$ select public.duplicate_event('eeeeeeee-0000-0000-0000-0000000000a1', 'Exemple A1 copie', 'test-a1-copie') $$, 'a manager duplicates an event');
select results_eq($$ select status::text, (select count(*) from public.categories c where c.event_id = e.id)::int,
    (select count(*) from public.event_sessions s where s.event_id = e.id)::int,
    (select count(*) from public.event_rules r where r.event_id = e.id and r.is_active)::int,
    registration_closes_at is null
  from public.events e where slug = 'test-a1-copie' $$,
  $$ values ('draft', 2, 0, 1, true) $$, 'the copy is a draft with categories and rules, without dates');
select throws_ok($$ select public.duplicate_event('eeeeeeee-0000-0000-0000-0000000000a1', 'Exemple', 'test-a1-copie') $$, '23505', null, 'the copy needs its own slug');
select lives_ok($$ delete from public.events where slug = 'test-a1-copie' $$, 'a manager deletes a draft');
select is((select count(*)::int from public.events where slug = 'test-a1-copie'), 0, 'the draft is gone');
delete from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a1';
reset role;
select is((select count(*)::int from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 1, 'a published event cannot be deleted');

-- scoped manager cannot duplicate (cannot create events)
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.duplicate_event('eeeeeeee-0000-0000-0000-0000000000a1', 'Exemple', 'test-a1-bis') $$, '42501', 'forbidden',
  'an event-scoped manager cannot duplicate');
reset role;

-- ---------------------------------------------------------------- registration window by date comparison (RG-06)
update public.events set registration_opens_at = null, registration_closes_at = now() + interval '1 day' where id = 'eeeeeeee-0000-0000-0000-0000000000a1';
select is(public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000a1'), 'open', 'before the closing date: open');
update public.events set registration_closes_at = now() - interval '1 hour' where id = 'eeeeeeee-0000-0000-0000-0000000000a1';
select is(public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000a1'), 'closed', 'after the closing date: closed');
update public.events set registration_override_until = now() + interval '1 hour' where id = 'eeeeeeee-0000-0000-0000-0000000000a1';
select is(public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000a1'), 'open', 'a waiver reopens until its date');
update public.events set registration_opens_at = now() + interval '1 hour', registration_closes_at = now() + interval '2 hours',
  registration_override_until = null where id = 'eeeeeeee-0000-0000-0000-0000000000a1';
select is(public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000a1'), 'not_open', 'before the opening date: not open');
update public.events set registration_opens_at = null, registration_closes_at = null where id = 'eeeeeeee-0000-0000-0000-0000000000a1';
select is(public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000a1'), 'open', 'no closing date: open until the first session');

-- ---------------------------------------------------------------- compute_category: same cases as category.cases.ts
insert into public.events (id, organization_id, name, slug, sport, venue) values
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple C1', 'test-c1', 'Football', 'Exemple');
insert into public.event_sessions (event_id, name, starts_at, ends_at) values
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'Samedi', '2026-12-05 07:00:00+00', '2026-12-05 15:00:00+00'),
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'Dimanche', '2026-12-06 07:00:00+00', '2026-12-06 15:00:00+00');
insert into public.categories (event_id, label, age_min, age_max, sex, quota, price_fcfa, position) values
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'U13 à U15', 12, 14, 'any', 10, 1000, 0),
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'U16 à U18', 15, 17, 'any', 10, 1000, 1),
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'Seniors', 23, null, 'any', 10, 1000, 2),
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'Dames Open', 15, null, 'female', 10, 1000, 3);

create function pg_temp.labels(p_birth date, p_sex public.sex) returns text[]
language sql stable as $$
  select coalesce(array_agg(c.label order by c.age_min desc, c.position), '{}')
  from public.compute_category('eeeeeeee-0000-0000-0000-0000000000c1', p_birth, p_sex) r
  join public.categories c on c.id = r.category_id
$$;

select is(pg_temp.labels('2012-06-15', 'male'), array['U13 à U15'], 'category: 14 years, first match 2026-12-05');
select is(pg_temp.labels('2008-12-06', 'male'), array['U16 à U18'], 'category: the day before the 18th birthday is still U16 à U18');
select is(pg_temp.labels('2008-12-06', 'female'), array['U16 à U18', 'Dames Open'], 'category: several categories can match');
select is(pg_temp.labels('2008-12-05', 'male'), '{}'::text[], 'category: 18 years, no category for them is a valid outcome');
select is(pg_temp.labels('2008-12-05', 'female'), array['Dames Open'], 'category: sex restricted category');
select is(pg_temp.labels('2002-01-01', 'male'), array['Seniors'], 'category: open-ended age range');
select is(pg_temp.labels('2008-12-06', null), array['U16 à U18'], 'category: unknown sex only gets mixed categories');
select is(pg_temp.labels('2027-01-01', 'male'), '{}'::text[], 'category: born after the reference date');
update public.events set age_reference_mode = 'jan_1' where id = 'eeeeeeee-0000-0000-0000-0000000000c1';
select is(pg_temp.labels('2008-12-31', 'male'), array['U16 à U18'], 'category: 1 January reference, completed years (17)');
update public.events set age_calculation = 'birth_year' where id = 'eeeeeeee-0000-0000-0000-0000000000c1';
select is(pg_temp.labels('2008-12-31', 'male'), '{}'::text[], 'category: 1 January reference, birth year (18)');
update public.events set age_reference_mode = 'first_match', age_calculation = 'completed_years' where id = 'eeeeeeee-0000-0000-0000-0000000000c1';
update public.event_sessions set starts_at = '2026-12-05 23:30:00+00', ends_at = '2026-12-06 06:00:00+00' where event_id = 'eeeeeeee-0000-0000-0000-0000000000c1' and name = 'Samedi';
select is(pg_temp.labels('2008-12-06', 'male'), '{}'::text[], 'category: a session at 23:30 UTC is already the next day in Libreville (18 years)');

-- ---------------------------------------------------------------- audit and notifications (read as the owner)
select is((select count(*)::int from public.audit_log where action = 'event.created' and after ->> 'slug' = 'test-a3'), 1,
  'creation is audited');
select is((select count(*)::int from public.audit_log where action = 'event.published' and target_id = 'eeeeeeee-0000-0000-0000-0000000000a3'), 1,
  'publication is audited');
select is((select count(*)::int from public.audit_log where action = 'event.settings_changed' and target_id = 'eeeeeeee-0000-0000-0000-0000000000a3'), 1,
  'a settings change on a published event is audited');
select is((select meta ->> 'reason' from public.audit_log where action = 'event.registration_extended' order by id desc limit 1),
  'Exemple de motif long', 'the waiver and its reason are traced in the audit log');
select is((select meta ->> 'reason' from public.audit_log where action = 'event.cancelled' order by id desc limit 1),
  'Exemple de motif long', 'the cancellation and its reason are traced in the audit log');
select is((select count(*)::int from public.audit_log where action = 'role.granted' and after ->> 'event_id' = 'eeeeeeee-0000-0000-0000-0000000000a3'), 2,
  'every role granted for the event is audited');
select is((select count(*)::int from public.notifications where profile_id = '11111111-0000-0000-0000-000000000005' and kind = 'role.granted'), 2,
  'the person concerned is notified');
select throws_ok($$ update public.event_rules set body = 'Hacked' where event_id = 'eeeeeeee-0000-0000-0000-0000000000a3' $$, 'P0001', 'rules_locked',
  'even the owner cannot rewrite a published rules text in place');

select * from finish();
rollback;
