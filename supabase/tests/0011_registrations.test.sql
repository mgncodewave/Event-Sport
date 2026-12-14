-- P05: registrations, state machine, atomic seat reservation, consents, access control.
-- T05 (nobody reads or edits another person's file), T07 (price, category and status are never taken from the client),
-- SEC-06 (no over-booking: the real parallel test is scripts/db/concurrency-test.sh), RG-02, RG-03, RG-04.
begin;
create extension if not exists pgtap with schema extensions;
select plan(125);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

-- The local seed also publishes two example events: out of the way for this test (rolled back at the end).
delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('a1111111-0000-0000-0000-000000000001', '24163000001'), -- A: adult
  ('a2222222-0000-0000-0000-000000000002', '24163000002'), -- B: adult
  ('a3333333-0000-0000-0000-000000000003', '24163000003'), -- C: adult
  ('a4444444-0000-0000-0000-000000000004', '24163000004'), -- P: parent
  ('a5555555-0000-0000-0000-000000000005', '24163000005'), -- Q: another parent
  ('a6666666-0000-0000-0000-000000000006', '24163000006'), -- M: event manager
  ('a7777777-0000-0000-0000-000000000007', '24163000007'), -- R: adult (desk payment, new rules)
  ('a8888888-0000-0000-0000-000000000008', '24163000008'), -- S: adult (rate limit)
  ('a9999999-0000-0000-0000-000000000009', '24163000009'); -- X: platform admin
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000a5', 'Exemple Org P05', 'exemple-org-p05');
insert into public.members (organization_id, profile_id, role) values
  ('aaaaaaaa-0000-0000-0000-0000000000a5', 'a6666666-0000-0000-0000-000000000006', 'event_manager'),
  ('aaaaaaaa-0000-0000-0000-0000000000a5', 'a9999999-0000-0000-0000-000000000009', 'platform_admin');

-- Event 1: open, first session in 8 days (reference date for ages). Event 2: registrations already closed. Event 3: draft.
insert into public.events (id, organization_id, name, slug, sport, registration_opens_at, registration_closes_at) values
  ('eeeeeeee-0000-0000-0000-0000000005e1', 'aaaaaaaa-0000-0000-0000-0000000000a5', 'Exemple P05 ouvert', 'exemple-p05-ouvert', 'Football',
   now() - interval '1 day', now() + interval '5 days'),
  ('eeeeeeee-0000-0000-0000-0000000005e2', 'aaaaaaaa-0000-0000-0000-0000000000a5', 'Exemple P05 clos', 'exemple-p05-clos', 'Football',
   now() - interval '10 days', now() - interval '1 day'),
  ('eeeeeeee-0000-0000-0000-0000000005e3', 'aaaaaaaa-0000-0000-0000-0000000000a5', 'Exemple P05 brouillon', 'exemple-p05-brouillon', 'Football',
   null, null);
insert into public.event_sessions (event_id, name, starts_at, ends_at) values
  ('eeeeeeee-0000-0000-0000-0000000005e1', 'Exemple', now() + interval '8 days', now() + interval '8 days 6 hours'),
  ('eeeeeeee-0000-0000-0000-0000000005e2', 'Exemple', now() + interval '5 days', now() + interval '5 days 6 hours'),
  ('eeeeeeee-0000-0000-0000-0000000005e3', 'Exemple', now() + interval '9 days', now() + interval '9 days 6 hours');
-- A: 12-14 (3 seats), B: 15-17, C: adults 18-40 (2 seats, 4 000), D: adults 18-40 "open" (5 seats, 2 000).
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000005a1', 'eeeeeeee-0000-0000-0000-0000000005e1', 'Exemple 12-14', 12, 14, 3, 3000),
  ('cccccccc-0000-0000-0000-0000000005b1', 'eeeeeeee-0000-0000-0000-0000000005e1', 'Exemple 15-17', 15, 17, 3, 3000),
  ('cccccccc-0000-0000-0000-0000000005c1', 'eeeeeeee-0000-0000-0000-0000000005e1', 'Exemple adultes', 18, 40, 2, 4000),
  ('cccccccc-0000-0000-0000-0000000005d1', 'eeeeeeee-0000-0000-0000-0000000005e1', 'Exemple open', 18, 40, 5, 2000),
  ('cccccccc-0000-0000-0000-0000000005c2', 'eeeeeeee-0000-0000-0000-0000000005e2', 'Exemple clos', 18, 40, 5, 2000),
  ('cccccccc-0000-0000-0000-0000000005c3', 'eeeeeeee-0000-0000-0000-0000000005e3', 'Exemple brouillon', 18, 40, 5, 2000);
insert into public.event_rules (id, event_id, version, body, is_active) values
  ('bbbbbbbb-0000-0000-0000-0000000005e1', 'eeeeeeee-0000-0000-0000-0000000005e1', 1, 'Exemple règlement', true),
  ('bbbbbbbb-0000-0000-0000-0000000005e2', 'eeeeeeee-0000-0000-0000-0000000005e2', 1, 'Exemple règlement', true);
update public.events set status = 'public' where id in
  ('eeeeeeee-0000-0000-0000-0000000005e1', 'eeeeeeee-0000-0000-0000-0000000005e2');
-- Event 2 is registered "closed" by its dates (RG-06): its closing date is in the past.

-- Adults (30 years old) and a 13-year-old child at the reference date.
update public.profiles set first_name = 'Exemple', last_name = 'Adulte ' || right(id::text, 1), birth_date = current_date - interval '30 years 3 months',
  sex = 'male' where id in ('a1111111-0000-0000-0000-000000000001', 'a2222222-0000-0000-0000-000000000002',
  'a3333333-0000-0000-0000-000000000003', 'a4444444-0000-0000-0000-000000000004', 'a5555555-0000-0000-0000-000000000005',
  'a7777777-0000-0000-0000-000000000007', 'a8888888-0000-0000-0000-000000000008');
insert into public.participants (id, account_id, profile_id, first_name, last_name, birth_date, sex)
select ('f' || right(id::text, 35))::uuid, id, id, first_name, last_name, birth_date, sex
from public.profiles where id in ('a1111111-0000-0000-0000-000000000001', 'a2222222-0000-0000-0000-000000000002',
  'a3333333-0000-0000-0000-000000000003', 'a4444444-0000-0000-0000-000000000004', 'a5555555-0000-0000-0000-000000000005',
  'a7777777-0000-0000-0000-000000000007', 'a8888888-0000-0000-0000-000000000008');
-- Participant ids: f1111111-… (A), f2222222-… (B), f3333333-… (C), f4444444-… (P), f5555555-… (Q), f7777777-… (R), f8888888-… (S).
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex) values
  ('c1111111-0000-0000-0000-0000000000c1', 'a4444444-0000-0000-0000-000000000004', 'Exemple', 'Enfant', current_date - interval '13 years 6 months', 'male'),
  ('c2222222-0000-0000-0000-0000000000c2', 'a4444444-0000-0000-0000-000000000004', 'Exemple', 'Sans lien', current_date - interval '13 years 6 months', 'female');
insert into public.guardian_links (guardian_id, participant_id, relationship, consent_at) values
  ('a4444444-0000-0000-0000-000000000004', 'c1111111-0000-0000-0000-0000000000c1', 'mother', now());
-- (the second child has no guardian link on purpose)

-- ---------------------------------------------------------------- state machine: every pair of statuses, no exception
create temp table t_matrix (from_s text, to_s text, listed boolean, done boolean);
grant all on t_matrix to public;
do $$
declare
  s1 public.registration_status;
  s2 public.registration_status;
  v_id uuid;
  v_done boolean;
begin
  for s1 in select unnest(enum_range(null::public.registration_status)) loop
    for s2 in select unnest(enum_range(null::public.registration_status)) loop
      perform set_config('app.registration_transition', 'on', true); -- only to plant a file in the status under test
      insert into public.registrations (event_id, participant_id, category_id, created_by, status, reserved_until, amount_fcfa, age_at_reference)
      values ('eeeeeeee-0000-0000-0000-0000000005e1', 'f8888888-0000-0000-0000-000000000008'::uuid,
              'cccccccc-0000-0000-0000-0000000005d1', 'a8888888-0000-0000-0000-000000000008', s1,
              case when s1 in ('pending_payment', 'reserved_cash') then now() + interval '1 hour' end, 0, 30)
      returning id into v_id;
      perform set_config('app.registration_transition', 'off', true);
      begin
        perform private.transition_registration(v_id, s2, 'matrix test',
          case when s2 in ('pending_payment', 'reserved_cash') then now() + interval '1 hour' end);
        v_done := true;
      exception when sqlstate 'P0001' then
        v_done := false;
      end;
      insert into t_matrix values (s1::text, s2::text, private.registration_transition_allowed(s1, s2), v_done);
      -- P08: a paid file has a ticket, and a ticket is never deleted: this clean-up alone steps around that guard.
      alter table public.tickets disable trigger tickets_guard;
      delete from public.ticket_revocations where ticket_id in (select id from public.tickets where registration_id = v_id);
      delete from public.tickets where registration_id = v_id;
      alter table public.tickets enable trigger tickets_guard;
      delete from public.registrations where id = v_id;
    end loop;
  end loop;
end $$;

select is((select count(*)::int from t_matrix), 144, 'the matrix covers every pair of the 12 statuses');
select is_empty($$ select * from t_matrix where listed is distinct from done $$,
  'a move succeeds exactly when the list allows it: every other move fails');
select results_eq($$ select from_s || ' > ' || to_s from t_matrix where done order by 1 $$, $$ values
  ('cancelled > refunded'), ('documents_review > rejected'), ('documents_review > validated'), ('draft > abandoned'),
  ('draft > pending_payment'), ('draft > reserved_cash'), ('expired > pending_payment'), ('expired > reserved_cash'),
  ('paid > documents_review'), ('paid > refunded'), ('paid > validated'), ('pending_payment > expired'),
  ('pending_payment > paid'), ('rejected > documents_review'), ('reserved_cash > expired'), ('reserved_cash > paid'),
  ('validated > cancelled'), ('validated > present') $$,
  'the 18 moves of the life cycle of doc 01 §6 (and no other)');
select is((select count(*)::int from t_matrix where from_s = 'present' and done), 0, 'a present participant never moves again');
select is((select count(*)::int from t_matrix where to_s = 'draft' and done), 0, 'no file goes back to draft');

-- Direct writes: only the transition function changes a status.
insert into public.registrations (id, event_id, participant_id, category_id, created_by, amount_fcfa, age_at_reference)
values ('d0000000-0000-0000-0000-0000000000d1', 'eeeeeeee-0000-0000-0000-0000000005e1', 'f7777777-0000-0000-0000-000000000007'::uuid,
        'cccccccc-0000-0000-0000-0000000005d1', 'a7777777-0000-0000-0000-000000000007', 2000, 30);
select throws_ok($$ update public.registrations set status = 'paid' where id = 'd0000000-0000-0000-0000-0000000000d1' $$,
  'P0001', 'status_change_forbidden', 'a status cannot be written directly, even by an administrator of the database');
select throws_ok($$ insert into public.registrations (event_id, participant_id, category_id, created_by, status, amount_fcfa, age_at_reference)
  values ('eeeeeeee-0000-0000-0000-0000000005e1', 'f5555555-0000-0000-0000-000000000005'::uuid, 'cccccccc-0000-0000-0000-0000000005d1',
          'a5555555-0000-0000-0000-000000000005', 'validated', 0, 30) $$,
  'P0001', 'status_change_forbidden', 'a file cannot be created already validated');
select throws_ok($$ update public.registrations set participant_id = 'f1111111-0000-0000-0000-000000000001'::uuid
  where id = 'd0000000-0000-0000-0000-0000000000d1' $$, 'P0001', 'registration_locked_field', 'a file never changes owner');
select throws_ok($$ select private.transition_registration('d0000000-0000-0000-0000-0000000000d1', 'pending_payment') $$,
  'P0001', 'reserved_until_required', 'a hold needs an end date');
delete from public.registrations where id = 'd0000000-0000-0000-0000-0000000000d1';
select throws_ok($$ select set_config('app.registration_transition', 'on', true);
  insert into public.registrations (event_id, participant_id, category_id, created_by, status, amount_fcfa, age_at_reference)
  values ('eeeeeeee-0000-0000-0000-0000000005e1', 'f5555555-0000-0000-0000-000000000005'::uuid, 'cccccccc-0000-0000-0000-0000000005d1',
          'a5555555-0000-0000-0000-000000000005', 'pending_payment', 0, 30) $$,
  '23514', null, 'a hold without an end date is impossible (check constraint)');
select set_config('app.registration_transition', 'off', true);

-- ---------------------------------------------------------------- A: adult, own file
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select category_id from public.eligible_categories('eeeeeeee-0000-0000-0000-0000000005e1', 'f1111111-0000-0000-0000-000000000001') order by label $$,
  $$ values ('cccccccc-0000-0000-0000-0000000005c1'::uuid), ('cccccccc-0000-0000-0000-0000000005d1'::uuid) $$,
  'an adult is offered the two adult categories, computed by the server');
select results_eq($$ select remaining, price_fcfa from public.eligible_categories('eeeeeeee-0000-0000-0000-0000000005e1', 'f1111111-0000-0000-0000-000000000001')
  where label = 'Exemple adultes' $$, $$ values (2, 4000) $$, 'seats left and price come with the offer');
select throws_ok($$ select * from public.eligible_categories('eeeeeeee-0000-0000-0000-0000000005e3', 'f1111111-0000-0000-0000-000000000001') $$,
  'P0002', 'not_found', 'a draft event answers nothing');
select throws_ok($$ select * from public.eligible_categories('eeeeeeee-0000-0000-0000-0000000005e1', 'c1111111-0000-0000-0000-0000000000c1') $$,
  'P0002', 'not_found', 'someone else''s child is not found (T05)');
select throws_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e2', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000005c2') $$,
  'P0001', 'registration_closed', 'registrations of a closed event are refused');
select throws_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000005a1') $$,
  'P0001', 'category_not_eligible', 'a category that does not fit the age is refused (SEC-05)');
select throws_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f2222222-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-0000000005c1') $$,
  'P0002', 'not_found', 'an adult cannot register another adult (T05)');
select lives_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000005c1') $$,
  'an adult starts their own file');
select is((select count(*)::int from public.registrations), 1, 'the file exists, owned by its creator');
select is((select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000005c1')),
  (select id from public.registrations), 'starting again resumes the same file (RG-03), it does not pile up');
select results_eq($$ select status::text, amount_fcfa, age_at_reference from public.registrations $$, $$ values ('draft', 4000, 30) $$,
  'the amount is the category''s price and the age is computed here, not sent');

-- T07: nothing the client sends can set a price, a category, a status
select throws_ok($$ update public.registrations set amount_fcfa = 1 $$, '42501', null, 'the price cannot be edited');
select throws_ok($$ update public.registrations set status = 'paid' $$, '42501', null, 'the status cannot be edited');
select throws_ok($$ update public.registrations set category_id = 'cccccccc-0000-0000-0000-0000000005d1' $$, '42501', null, 'the category cannot be edited');
select throws_ok($$ insert into public.registrations (event_id, participant_id, category_id, created_by, amount_fcfa, age_at_reference)
  values ('eeeeeeee-0000-0000-0000-0000000005e1', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000005c1',
          'a1111111-0000-0000-0000-000000000001', 0, 30) $$, '42501', null, 'a file is created through the function only');
select throws_ok($$ delete from public.registrations $$, '42501', null, 'a file is not deleted through the API');
select throws_ok($$ select private.transition_registration((select id from public.registrations), 'paid') $$, '42501', null,
  'a participant cannot move a file by themself (no self-payment)');
select throws_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005a1', true, false, false, false) $$,
  'P0001', 'category_not_eligible', 'saving a draft with a category that does not fit is refused');

-- Acceptances and reservation
select is((select code from public.reserve_place((select id from public.registrations))), 'REGLEMENT_REQUIS',
  'no seat is held before the rules are accepted');
select lives_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005c1', true, false, false, false) $$,
  'the rules are accepted (a separate, unticked-by-default box)');
select results_eq($$ select rules_id, rules_accepted_at is not null from public.registrations $$,
  $$ values ('bbbbbbbb-0000-0000-0000-0000000005e1'::uuid, true) $$, 'the acceptance points at the exact version of the rules, stamped by the server');
select results_eq($$ select ok, code, action from public.reserve_place((select id from public.registrations)) $$,
  $$ values (true, 'OK', null::text) $$, 'the place is reserved');
select results_eq($$ select status::text, reserved_until > now() + interval '14 minutes' and reserved_until < now() + interval '16 minutes'
  from public.registrations $$, $$ values ('pending_payment', true) $$, 'the hold lasts 15 minutes (RG-04)');
select is((select reserved_until from public.reserve_place((select id from public.registrations))), (select reserved_until from public.registrations),
  'reserving again changes nothing (a retry after a lost answer is harmless)');
select results_eq($$ select to_status::text from public.registration_status_history order by id $$,
  $$ values ('draft'), ('pending_payment') $$, 'every step is written in the history');
select throws_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005c1', true, false, false, false) $$,
  'P0001', 'not_a_draft', 'a file that holds a seat is not edited as a draft');
select throws_ok($$ select public.abandon_registration((select id from public.registrations)) $$, 'P0001', 'invalid_transition',
  'only a draft is dropped');
reset role;
select is((select private.category_taken('cccccccc-0000-0000-0000-0000000005c1')), 1, 'the live hold counts as a seat taken (RG-04)');

-- ---------------------------------------------------------------- B and the others: capacity of a category (2 seats)
select set_config('request.jwt.claims', '{"sub":"a2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select 1 from public.registrations $$, 'B does not see A''s file (T05)');
select is_empty($$ select 1 from public.my_registrations() $$, 'B''s list is empty (T05)');
select is_empty($$ select 1 from public.registration_status_history $$, 'B does not see A''s history (T05)');
select throws_ok($$ select * from public.reserve_place((select id from public.registrations where created_by = 'a1111111-0000-0000-0000-000000000001')) $$,
  'P0002', 'not_found', 'B cannot reserve for A');
select lives_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f2222222-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-0000000005c1') $$,
  'B starts a file');
select lives_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005c1', true, false, true, false) $$,
  'B accepts the rules and ticks the optional image box');
select is((select ok from public.reserve_place((select id from public.registrations))), true, 'B gets the second seat');
reset role;
select is((select consent_image_at is not null from public.registrations where created_by = 'a2222222-0000-0000-0000-000000000002'), true,
  'the image consent is stamped by the server');

select set_config('request.jwt.claims', '{"sub":"a3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f3333333-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-0000000005c1') $$,
  'C starts a file in the same category');
select lives_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005c1', true, false, false, false) $$,
  'C accepts the rules');
select results_eq($$ select ok, code, action from public.reserve_place((select id from public.registrations)) $$,
  $$ values (false, 'PLACE_INDISPONIBLE', 'liste_attente') $$, 'the third request for two seats is refused, with the next action (SEC-06)');
select is((select status::text from public.registrations), 'draft', 'a refused file stays a draft');
reset role;
select is((select remaining from public.category_places where category_id = 'cccccccc-0000-0000-0000-0000000005c1'), 0,
  'the public sees no seat left in the category');

-- A's hold runs out: the seat is free again without any job, and A's file reads as expired
update public.registrations set reserved_until = now() - interval '1 minute' where created_by = 'a1111111-0000-0000-0000-000000000001';
select is((select private.category_taken('cccccccc-0000-0000-0000-0000000005c1')), 1, 'an elapsed hold frees the seat when counted (RG-04)');
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select status::text, effective_status::text from public.my_registrations() $$, $$ values ('pending_payment', 'expired') $$,
  'the participant reads it as expired');
reset role;
select set_config('request.jwt.claims', '{"sub":"a3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select ok from public.reserve_place((select id from public.registrations))), true, 'C takes the seat that was freed');
reset role;
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select ok, code from public.reserve_place((select id from public.registrations)) $$, $$ values (false, 'PLACE_INDISPONIBLE') $$,
  'A resumes too late: the category is full again');
select is((select status::text from public.registrations), 'expired', 'the lapsed hold is recorded as expired when resumed (history kept)');
reset role;

-- a payment confirmed (P07) keeps the seat for good
select private.transition_registration((select id from public.registrations where created_by = 'a2222222-0000-0000-0000-000000000002'), 'paid');
select private.transition_registration((select id from public.registrations where created_by = 'a2222222-0000-0000-0000-000000000002'), 'documents_review');
select is((select private.category_taken('cccccccc-0000-0000-0000-0000000005c1')), 2, 'paid and in review files hold their seat');
select private.transition_registration((select id from public.registrations where created_by = 'a2222222-0000-0000-0000-000000000002'), 'rejected');
select is((select private.category_taken('cccccccc-0000-0000-0000-0000000005c1')), 2, 'a file whose documents were refused keeps its seat');

-- an organiser cannot reshape a category under registered people
select throws_ok($$ update public.categories set age_min = 20 where id = 'cccccccc-0000-0000-0000-0000000005c1' $$,
  'P0001', 'category_locked_by_registrations', 'ages cannot change once seats are held');
select throws_ok($$ update public.categories set quota = 1 where id = 'cccccccc-0000-0000-0000-0000000005c1' $$,
  'P0001', 'quota_below_registrations', 'the quota cannot go below the seats taken');
select lives_ok($$ update public.categories set price_fcfa = 4500, quota = 4 where id = 'cccccccc-0000-0000-0000-0000000005c1' $$,
  'a price and a larger quota can change (the price of existing files is a snapshot)');
select is((select amount_fcfa from public.registrations where created_by = 'a2222222-0000-0000-0000-000000000002'), 4000,
  'a file keeps the price it was reserved at');
select throws_ok($$ delete from public.categories where id = 'cccccccc-0000-0000-0000-0000000005c1' $$,
  'P0001', 'category_has_registrations', 'a category with a paid file cannot be removed');

-- ---------------------------------------------------------------- P: parent and child (P2, RG-02)
select set_config('request.jwt.claims', '{"sub":"a4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select category_id from public.eligible_categories('eeeeeeee-0000-0000-0000-0000000005e1', 'c1111111-0000-0000-0000-0000000000c1') $$,
  $$ values ('cccccccc-0000-0000-0000-0000000005a1'::uuid) $$, 'the child (13) is offered the 12-14 category only');
select throws_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'c1111111-0000-0000-0000-0000000000c1', 'cccccccc-0000-0000-0000-0000000005b1') $$,
  'P0001', 'category_not_eligible', 'the parent cannot choose a category above the child''s age');
select throws_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'c2222222-0000-0000-0000-0000000000c2', 'cccccccc-0000-0000-0000-0000000005a1') $$,
  'P0001', 'guardian_required', 'a minor cannot be registered without a linked guardian (RG-02)');
select lives_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'c1111111-0000-0000-0000-0000000000c1', 'cccccccc-0000-0000-0000-0000000005a1') $$,
  'the parent starts a file for their child');
select lives_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005a1', true, false, false, false) $$,
  'the rules are accepted');
select is((select code from public.reserve_place((select id from public.registrations))), 'CONSENTEMENT_REQUIS',
  'a minor''s seat needs the parent''s consent to take part');
select lives_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005a1', true, true, false, true, '  Asthme léger  ') $$,
  'consent given, with an optional health note');
select results_eq($$ select consent_participation_at is not null, consent_health_at is not null, consent_image_at is null from public.registrations $$,
  $$ values (true, true, true) $$, 'consents are separate: participation and health given, image not');
select is((select public.my_registration_health((select id from public.registrations))), 'Asthme léger', 'the parent reads the health note back (trimmed)');
select is((select ok from public.reserve_place((select id from public.registrations))), true, 'the child''s place is reserved');
select results_eq($$ select participant_first_name, participant_is_minor, has_health_info from public.my_registrations() $$,
  $$ values ('Exemple', true, true) $$, 'the parent''s list shows the child''s file');
select lives_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f4444444-0000-0000-0000-000000000004', 'cccccccc-0000-0000-0000-0000000005d1') $$,
  'the parent also registers themself');
select is((select count(*)::int from public.my_registrations()), 2, 'the parent sees their own file and their child''s, nothing else');
reset role;

-- ---------------------------------------------------------------- Q: another family sees nothing (T05)
select set_config('request.jwt.claims', '{"sub":"a5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select 1 from public.registrations where participant_id = 'c1111111-0000-0000-0000-0000000000c1' $$, 'Q does not see the child''s file');
select is_empty($$ select 1 from public.my_registrations() $$, 'Q''s list is empty');
select is_empty($$ select 1 from public.registration_health $$, 'Q reads no health information');
select is((select public.my_registration_health((select id from public.registrations))), null, 'nor through the function');
select throws_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'c1111111-0000-0000-0000-0000000000c1', 'cccccccc-0000-0000-0000-0000000005a1') $$,
  'P0002', 'not_found', 'Q cannot register the child');
select throws_ok($$ select public.save_registration_draft('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-0000000005a1', true, true, true, true) $$,
  'P0002', 'not_found', 'an unknown file is not found');
reset role;

-- ---------------------------------------------------------------- manager, administrator, public
select set_config('request.jwt.claims', '{"sub":"a6666666-0000-0000-0000-000000000006","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is_empty($$ select 1 from public.registrations $$, 'an event manager reads no registration yet (the console comes with P11)');
select is_empty($$ select 1 from public.registration_health $$, 'nor any health information');
reset role;
select set_config('request.jwt.claims', '{"sub":"a9999999-0000-0000-0000-000000000009","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select cmp_ok((select count(*)::int from public.registrations), '>', 0, 'a platform administrator (aal2) reads the files');
select is_empty($$ select 1 from public.registration_health $$, 'but not the health information');
reset role;
set local role anon;
select throws_ok($$ select 1 from public.registrations $$, '42501', null, 'the public reads no registration');
select throws_ok($$ select * from public.eligible_categories('eeeeeeee-0000-0000-0000-0000000005e1', 'f1111111-0000-0000-0000-000000000001') $$,
  '42501', null, 'nor asks for categories without an account');
select throws_ok($$ select * from public.reserve_place(gen_random_uuid()) $$, '42501', null, 'nor reserves');
reset role;

-- ---------------------------------------------------------------- R: payment at the desk, drafts, new rules
select set_config('request.jwt.claims', '{"sub":"a7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f7777777-0000-0000-0000-000000000007', 'cccccccc-0000-0000-0000-0000000005d1') $$,
  'R starts a file');
select lives_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005d1', true, false, false, false) $$,
  'R accepts the rules (version 1)');
select results_eq($$ select ok, code from public.reserve_place((select id from public.registrations), true) $$, $$ values (true, 'OK') $$,
  'R reserves with payment at the desk');
select results_eq($$ select status::text, reserved_until > now() + interval '47 hours' and reserved_until < now() + interval '49 hours' from public.registrations $$,
  $$ values ('reserved_cash', true) $$, 'the desk hold lasts 48 h by default (the event can change it)');
reset role;
-- The organiser sets 6 hours for this event: the next desk holds follow.
update public.events set cash_hold_hours = 6 where id = 'eeeeeeee-0000-0000-0000-0000000005e1';
select is((select cash_hold_hours from public.events where id = 'eeeeeeee-0000-0000-0000-0000000005e1'), 6, 'the hold of desk payments is a setting of the event');
select throws_ok($$ update public.events set cash_hold_hours = 0 where id = 'eeeeeeee-0000-0000-0000-0000000005e1' $$, '23514', null,
  'a desk hold of zero hours is refused');

-- ---------------------------------------------------------------- S: 10 holds an hour per account
select set_config('request.jwt.claims', '{"sub":"a8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ select public.create_registration('eeeeeeee-0000-0000-0000-0000000005e1', 'f8888888-0000-0000-0000-000000000008', 'cccccccc-0000-0000-0000-0000000005d1') $$,
  'S starts a file');
select lives_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005d1', true, false, false, false) $$,
  'S accepts the rules');
reset role;
select public.rate_limit_consume('registration_1h', 'a8888888-0000-0000-0000-000000000008', 10, 3600) from generate_series(1, 10);
select set_config('request.jwt.claims', '{"sub":"a8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select code from public.reserve_place((select id from public.registrations))), 'LIMITE_ATTEINTE',
  'the 11th hold of the hour is refused (doc 09 §7.4)');
select is((select status::text from public.registrations), 'draft', 'and no seat is taken');
select lives_ok($$ select public.abandon_registration((select id from public.registrations)) $$, 'a draft can be dropped');
select is((select status::text from public.registrations), 'abandoned', 'it is abandoned');
reset role;

-- ---------------------------------------------------------------- housekeeping
update public.registrations set reserved_until = now() - interval '1 minute' where created_by = 'a7777777-0000-0000-0000-000000000007';
select is((select status::text from public.registrations where created_by = 'a7777777-0000-0000-0000-000000000007'), 'reserved_cash', 'before the job, the stored status is unchanged');
insert into public.registrations (id, event_id, participant_id, category_id, created_by, amount_fcfa, age_at_reference)
values ('d0000000-0000-0000-0000-0000000000d2', 'eeeeeeee-0000-0000-0000-0000000005e1', 'f5555555-0000-0000-0000-000000000005'::uuid,
        'cccccccc-0000-0000-0000-0000000005d1', 'a5555555-0000-0000-0000-000000000005', 2000, 30);
alter table public.registrations disable trigger registrations_touch;
update public.registrations set updated_at = now() - interval '25 hours' where id = 'd0000000-0000-0000-0000-0000000000d2';
alter table public.registrations enable trigger registrations_touch;
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.registrations_cleanup() $$, '42501', null, 'the job is not callable by a participant');
reset role;
set local role anon;
select throws_ok($$ select * from public.registrations_cleanup() $$, '42501', null, 'nor by the public');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select results_eq($$ select expired, abandoned from public.registrations_cleanup() $$,
  $$ values (1, 1) $$, 'the job expires the lapsed hold left (R''s; A''s was recorded when resumed) and abandons the draft left for more than 24 hours');
reset role;
select results_eq($$ select status::text from public.registrations where id = 'd0000000-0000-0000-0000-0000000000d2' $$, $$ values ('abandoned') $$,
  'the stale draft is abandoned');
select is((select count(*)::int from public.registration_status_history where registration_id = 'd0000000-0000-0000-0000-0000000000d2'), 1,
  'and the move is in its history');

-- ---------------------------------------------------------------- new rules: the acceptance is for the version read
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select status::text from public.registrations where created_by = 'a1111111-0000-0000-0000-000000000001'), 'expired', 'A''s file is expired, resumable');
reset role;
update public.event_rules set is_active = false where event_id = 'eeeeeeee-0000-0000-0000-0000000005e1';
insert into public.event_rules (id, event_id, version, body, is_active)
values ('bbbbbbbb-0000-0000-0000-0000000005e3', 'eeeeeeee-0000-0000-0000-0000000005e1', 2, 'Exemple règlement modifié', true);
-- the parent's child holds a live seat: the new rules do not disturb it, and asking again changes nothing (idempotent)
select set_config('request.jwt.claims', '{"sub":"a4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select ok, code from public.reserve_place((select id from public.registrations where participant_id = 'c1111111-0000-0000-0000-0000000000c1')) $$,
  $$ values (true, 'OK') $$, 'a live hold is not disturbed by a new version of the rules, and asking again is harmless');
reset role;
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select code from public.reserve_place((select id from public.registrations))), 'REGLEMENT_REQUIS',
  'accepting version 1 does not cover version 2: the rules must be accepted again');
select lives_ok($$ select public.save_registration_draft((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005c1', true, false, false, false) $$,
  'an expired file can take the new rules (it holds no seat)');
select is((select status::text from public.registrations), 'expired', 'and stays expired until a seat is taken');
select results_eq($$ select ok, code from public.reserve_place((select id from public.registrations)) $$, $$ values (true, 'OK') $$,
  'the new hold follows (expired to pending payment)');
select is((select status::text from public.registrations), 'pending_payment', 'the file is back to waiting for payment');
reset role;
select is((select count(*)::int from public.registration_status_history h join public.registrations r on r.id = h.registration_id
           where r.created_by = 'a1111111-0000-0000-0000-000000000001' and h.to_status = 'expired'), 1, 'one expiry is in A''s history (not two)');

-- ---------------------------------------------------------------- changing category (the first one is full, or was a mistake)
-- R's file expired at the desk (category "open"): R moves to "adultes". Only the category follows, the price is the database's.
select set_config('request.jwt.claims', '{"sub":"a7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select status::text from public.registrations), 'expired', 'R''s file is expired');
select lives_ok($$ select public.change_registration_category((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005c1') $$,
  'an expired file moves to another category the person is eligible for');
select results_eq($$ select category_id, amount_fcfa = (select c.price_fcfa from public.categories c where c.id = 'cccccccc-0000-0000-0000-0000000005c1'), status::text
                     from public.registrations $$,
  $$ values ('cccccccc-0000-0000-0000-0000000005c1'::uuid, true, 'expired') $$, 'the price follows the new category, the status does not move');
select throws_ok($$ select public.change_registration_category((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005a1') $$,
  'P0001', 'category_not_eligible', 'a category for another age is refused');
select throws_ok($$ select public.change_registration_category((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005c2') $$,
  'P0001', 'category_not_eligible', 'and so is a category of another event');
reset role;
select set_config('request.jwt.claims', '{"sub":"a5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.change_registration_category((select id from public.registrations where created_by = 'a7777777-0000-0000-0000-000000000007'), 'cccccccc-0000-0000-0000-0000000005d1') $$,
  'P0002', 'not_found', 'nobody changes the category of another person''s file');
reset role;
-- A holds a live seat: the file does not move; once the hold has run out it does, and the lapse is recorded.
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.change_registration_category((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005d1') $$,
  'P0001', 'not_a_draft', 'a file that holds a seat does not change category');
reset role;
update public.registrations set reserved_until = now() - interval '1 minute' where created_by = 'a1111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"a1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ select public.change_registration_category((select id from public.registrations), 'cccccccc-0000-0000-0000-0000000005d1') $$,
  'once the hold has run out, the file can move');
select results_eq($$ select category_id, amount_fcfa, status::text from public.registrations $$,
  $$ values ('cccccccc-0000-0000-0000-0000000005d1'::uuid, 2000, 'expired') $$, 'and it is expired in its new category');
reset role;
set local role anon;
select throws_ok($$ select public.change_registration_category(gen_random_uuid(), gen_random_uuid()) $$, '42501', null, 'the public cannot change a category');
reset role;

select * from finish();
rollback;
