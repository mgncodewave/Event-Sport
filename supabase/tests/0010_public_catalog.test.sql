-- P04: public catalog. Places left per category and the counters of the home page, as the public (anon) reads them.
-- SEC-04: the public only ever reaches published events, through the existing RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- The local seed also publishes two example events: remove them for this test (rolled back at the end).
delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple Org A', 'exemple-org-a');

-- E1 published and open (two categories: 40 seats, 0 seat), E2 published but closed by date, E3 draft.
insert into public.events (id, organization_id, name, slug, sport, venue, registration_opens_at, registration_closes_at) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple E1', 'test-e1', 'Football', 'Exemple stade',
   now() - interval '1 day', now() + interval '5 days'),
  ('eeeeeeee-0000-0000-0000-0000000000e2', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple E2', 'test-e2', 'football', 'Exemple salle',
   now() - interval '10 days', now() - interval '2 days'),
  ('eeeeeeee-0000-0000-0000-0000000000e3', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Exemple E3', 'test-e3', 'Tennis', '', null, null);
insert into public.event_sessions (event_id, name, starts_at, ends_at) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'Exemple', now() + interval '8 days', now() + interval '8 days 6 hours'),
  ('eeeeeeee-0000-0000-0000-0000000000e2', 'Exemple', now() + interval '3 days', now() + interval '3 days 6 hours'),
  ('eeeeeeee-0000-0000-0000-0000000000e3', 'Exemple', now() + interval '9 days', now() + interval '9 days 6 hours');
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000000c1', 'eeeeeeee-0000-0000-0000-0000000000e1', 'Exemple ouverte', 12, 14, 40, 5000),
  ('cccccccc-0000-0000-0000-0000000000c2', 'eeeeeeee-0000-0000-0000-0000000000e1', 'Exemple complète', 15, 17, 0, 5000),
  ('cccccccc-0000-0000-0000-0000000000c3', 'eeeeeeee-0000-0000-0000-0000000000e2', 'Exemple close', 12, 14, 10, 5000),
  ('cccccccc-0000-0000-0000-0000000000c4', 'eeeeeeee-0000-0000-0000-0000000000e3', 'Exemple brouillon', 12, 14, 10, 5000);
insert into public.event_rules (event_id, version, body, is_active) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 1, 'Exemple règlement', true),
  ('eeeeeeee-0000-0000-0000-0000000000e2', 1, 'Exemple règlement', true);
update public.events set status = 'public' where id in
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-0000000000e2');

-- ---------------------------------------------------------------- anon (public site)
set local role anon;

select is((select count(*)::int from public.category_places where event_id in
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-0000000000e2', 'eeeeeeee-0000-0000-0000-0000000000e3')), 3,
  'the public reads the places of the categories of published events only');
select is_empty($$ select 1 from public.category_places where category_id = 'cccccccc-0000-0000-0000-0000000000c4' $$,
  'the places of a draft event stay hidden (the view follows the RLS of categories)');
select results_eq($$ select quota, taken, remaining from public.category_places
  where category_id = 'cccccccc-0000-0000-0000-0000000000c1' $$,
  $$ values (40, 0, 40) $$, 'with nobody registered, every seat is left');
select results_eq($$ select remaining from public.category_places where category_id = 'cccccccc-0000-0000-0000-0000000000c2' $$,
  $$ values (0) $$, 'a category with a quota of zero has no seat left');
select cmp_ok((select min(remaining) from public.category_places), '>=', 0, 'seats left are never negative');

select results_eq($$ select events_published, events_open, sports, participants from public.public_stats() $$,
  $$ values (2, 1, 1, 0) $$,
  'counters: two published events (the draft does not count), one open, one sport (case-insensitive), nobody registered yet');
select is(has_table_privilege('anon', 'public.category_places', 'insert,update,delete'), false,
  'the view is read-only for the public');
select results_eq($$ select public.event_registration_state('eeeeeeee-0000-0000-0000-0000000000e2') $$, $$ values ('closed'::text) $$,
  'a published event past its closing date reads as closed');
reset role;

-- ---------------------------------------------------------------- authenticated participant: same public rights
select set_config('request.jwt.claims', '{"sub":"11111111-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.category_places where event_id in
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-0000000000e2', 'eeeeeeee-0000-0000-0000-0000000000e3')), 3,
  'a participant reads the same places as the public (no staff scope)');
reset role;

-- ---------------------------------------------------------------- the definer function stays pinned and narrow
select is(has_function_privilege('anon', 'private.category_taken(uuid)', 'execute'), true,
  'the places view can call the seat counter on behalf of the public');
select is_empty($$ select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'category_taken' $$, 'the seat counter is not exposed in the API schema');
select is((select relkind::text from pg_class where oid = 'public.category_places'::regclass), 'v', 'category_places is a view');
select is((select coalesce(reloptions::text, '') from pg_class where oid = 'public.category_places'::regclass),
  '{security_invoker=true}', 'category_places is SECURITY INVOKER (RLS applies to the caller)');

select * from finish();
rollback;
