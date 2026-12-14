-- P03: saving the wizard steps (replace_event_sessions, replace_event_categories) in one transaction, under RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

insert into auth.users (id, phone) values
  ('11111111-0000-0000-0000-000000000001', '24162100001'), -- manager of the organization
  ('11111111-0000-0000-0000-000000000003', '24162100003'); -- manager of another organization
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple Org A', 'exemple-org-a'),
  ('bbbbbbbb-0000-0000-0000-0000000000b1', 'Exemple Org B', 'exemple-org-b');
insert into public.members (organization_id, profile_id, role) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-000000000001', 'event_manager'),
  ('bbbbbbbb-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-000000000003', 'event_manager');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple A1', 'test-a1', 'Football');

select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;

-- The application creates an event with `insert ... returning id`: RETURNING also checks the SELECT policy on the
-- new row, which must not depend on a second read of public.events (the row is invisible to that read).
select lives_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple A2', 'test-a2', 'Basketball') returning id, status $$,
  'a manager creates an event with insert ... returning');
select is((select status::text from public.events where slug = 'test-a2'), 'draft', 'the manager reads the new draft back');

select is(jsonb_array_length(public.replace_event_sessions('eeeeeeee-0000-0000-0000-0000000000a1', $j$[
  {"name":"Samedi","starts_at":"2026-12-05T08:00:00+01:00","ends_at":"2026-12-05T17:00:00+01:00"},
  {"name":"Dimanche","starts_at":"2026-12-06T08:00:00+01:00","ends_at":"2026-12-06T17:00:00+01:00"}]$j$::jsonb)), 2,
  'two sessions are created in one call');
select results_eq($$ select name from public.event_sessions where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1' order by position $$,
  $$ values ('Samedi'), ('Dimanche') $$, 'sessions keep their order');
select is(jsonb_array_length(public.replace_event_sessions('eeeeeeee-0000-0000-0000-0000000000a1', jsonb_build_array(
  jsonb_build_object('id', (select id from public.event_sessions where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1' and name = 'Dimanche'), 'name', 'Dimanche final',
    'starts_at', '2026-12-06T09:00:00+01:00', 'ends_at', '2026-12-06T17:00:00+01:00')))), 1,
  'a session missing from the list is removed, the others are updated');
select is((select name from public.event_sessions where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 'Dimanche final', 'the kept session is updated in place');
select throws_ok($$ select public.replace_event_sessions('eeeeeeee-0000-0000-0000-0000000000a1', '{"a":1}'::jsonb) $$, '22023', 'invalid_payload',
  'the payload must be a list');
select throws_ok($$ select public.replace_event_sessions('eeeeeeee-0000-0000-0000-0000000000a1', $j$[
  {"name":"Erreur","starts_at":"2026-12-06T09:00:00+01:00","ends_at":"2026-12-06T08:00:00+01:00"}]$j$::jsonb) $$, '23514', null,
  'a session that ends before it starts is refused');
select is((select count(*)::int from public.event_sessions where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 1,
  'a failed save changes nothing (one transaction)');

select is(jsonb_array_length(public.replace_event_categories('eeeeeeee-0000-0000-0000-0000000000a1', $j$[
  {"label":"U13 à U15","age_min":12,"age_max":14,"sex":"any","level":"","quota":30,"price_fcfa":5000,
   "registration_deadline":null,"team_price_fcfa":null,
   "documents":[{"type":"identity","applies_to":"all"},{"type":"parental_authorization","applies_to":"minors"}]},
  {"label":"Seniors","age_min":23,"age_max":null,"sex":"any","level":"Loisir","quota":20,"price_fcfa":10000,
   "registration_deadline":null,"team_price_fcfa":null,"documents":[]}]$j$::jsonb)), 2,
  'categories and their documents are created in one call');
select is((select count(*)::int from public.required_documents where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 2,
  'required documents follow the categories');
select is((select level from public.categories where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1' and label = 'Seniors'), 'Loisir', 'an empty level becomes null, a filled one is kept');
select is((select level from public.categories where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1' and label = 'U13 à U15') is null, true, 'an empty level is stored as null');
select lives_ok($$ select public.replace_event_categories('eeeeeeee-0000-0000-0000-0000000000a1', jsonb_build_array(
  jsonb_build_object('id', (select id from public.categories where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1' and label = 'U13 à U15'), 'label', 'U13 à U15', 'age_min', 12, 'age_max', 14,
    'sex', 'any', 'level', '', 'quota', 30, 'price_fcfa', 6000, 'registration_deadline', null, 'team_price_fcfa', null,
    'documents', jsonb_build_array(jsonb_build_object('type', 'identity', 'applies_to', 'all'))))) $$,
  'a category is updated, the other one removed, a document dropped');
select results_eq($$ select c.label, c.price_fcfa, (select count(*)::int from public.required_documents d where d.category_id = c.id)
  from public.categories c where c.event_id = 'eeeeeeee-0000-0000-0000-0000000000a1' $$,
  $$ values ('U13 à U15', 6000, 1) $$, 'the list now holds exactly what was sent');

select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
select throws_ok($$ select public.replace_event_categories('eeeeeeee-0000-0000-0000-0000000000a1', '[]'::jsonb) $$, '42501', 'forbidden',
  'another organization cannot clear the categories of an event');
select throws_ok($$ select public.replace_event_sessions('eeeeeeee-0000-0000-0000-0000000000a1', '[]'::jsonb) $$, '42501', 'forbidden',
  'another organization cannot clear the sessions of an event');
select throws_ok($$ insert into public.events (organization_id, name, slug, sport)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple intrus', 'test-intrus', 'Football') returning id $$, '42501', null,
  'a manager of another organization cannot create an event here, even with returning');
reset role;
select is((select count(*)::int from public.categories where event_id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 1, 'nothing was removed');

select * from finish();
rollback;
