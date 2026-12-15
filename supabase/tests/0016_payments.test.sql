-- P07: payments, webhook idempotence, numbered receipts, cash desk, refunds, Finance decisions.
-- T17 (a refused notification is logged, an alert comes after the threshold; the signature itself is tested on the server code),
-- T18 (the same notification five times, one effect), T19 (nothing the browser says changes a payment: no write path at all),
-- T20 (a refund above the threshold approved by one account alone stays pending), T21 (the cash is not closed by its agent),
-- RG-04, RG-07, RG-08 (mismatch), RG-09 (late payment: credited or refunded).
begin;
create extension if not exists pgtap with schema extensions;
select plan(234);

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('e1111111-0000-0000-0000-000000000001', '24165000001'), -- U1: owner of most files
  ('e2222222-0000-0000-0000-000000000002', '24165000002'), -- U2: owner of other files
  ('e3333333-0000-0000-0000-000000000003', '24165000003'), -- U3: a stranger
  ('e4444444-0000-0000-0000-000000000004', '24165000004'), -- FIN1: Finance
  ('e5555555-0000-0000-0000-000000000005', '24165000005'), -- FIN2: Finance
  ('e6666666-0000-0000-0000-000000000006', '24165000006'), -- FIN3: Finance
  ('e7777777-0000-0000-0000-000000000007', '24165000007'), -- MGR: event manager
  ('e8888888-0000-0000-0000-000000000008', '24165000008'), -- DESK1: door agent
  ('e9999999-0000-0000-0000-000000000009', '24165000009'), -- DESK2: door agent without a session
  ('eaaaaaaa-0000-0000-0000-00000000000a', '24165000010'), -- VER: document verifier
  ('ebbbbbbb-0000-0000-0000-00000000000b', '24165000011'); -- OFIN: Finance of ANOTHER organization
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'Exemple Org P07', 'exemple-org-p07'),
  ('aaaaaaaa-0000-0000-0000-0000000000b7', 'Exemple Org P07 autre', 'exemple-org-p07-autre');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000007e1', 'aaaaaaaa-0000-0000-0000-0000000000a7', 'Exemple P07', 'exemple-p07', 'Football'),
  ('eeeeeeee-0000-0000-0000-0000000007e2', 'aaaaaaaa-0000-0000-0000-0000000000a7', 'Exemple P07 deux', 'exemple-p07-deux', 'Football'),
  ('eeeeeeee-0000-0000-0000-0000000007e3', 'aaaaaaaa-0000-0000-0000-0000000000b7', 'Exemple P07 autre', 'exemple-p07-autre', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'e4444444-0000-0000-0000-000000000004', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'e5555555-0000-0000-0000-000000000005', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'e6666666-0000-0000-0000-000000000006', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'e7777777-0000-0000-0000-000000000007', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'e8888888-0000-0000-0000-000000000008', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000007e1', now() + interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'e8888888-0000-0000-0000-000000000008', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000007e2', now() + interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'e9999999-0000-0000-0000-000000000009', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000007e1', now() + interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000a7', 'eaaaaaaa-0000-0000-0000-00000000000a', 'document_verifier', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000b7', 'ebbbbbbb-0000-0000-0000-00000000000b', 'finance', null, null);
-- E3 (D-133): a staff account acts only with a verified e-mail address; the test staff get one here.
update auth.users u set email = coalesce(u.email, u.id || '@staff.exemple.test'), email_confirmed_at = coalesce(u.email_confirmed_at, now())
 where exists (select 1 from public.members m where m.profile_id = u.id and m.role not in ('participant', 'door_agent'));
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000007a1', 'eeeeeeee-0000-0000-0000-0000000007e1', 'Exemple P07 adultes', 18, 40, 50, 5000),
  ('cccccccc-0000-0000-0000-0000000007b1', 'eeeeeeee-0000-0000-0000-0000000007e1', 'Exemple P07 une place', 18, 40, 1, 4000),
  ('cccccccc-0000-0000-0000-0000000007c1', 'eeeeeeee-0000-0000-0000-0000000007e1', 'Exemple P07 gratuit', 18, 40, 50, 0),
  ('cccccccc-0000-0000-0000-0000000007a2', 'eeeeeeee-0000-0000-0000-0000000007e2', 'Exemple P07 deux', 18, 40, 50, 2000);
-- Two of the paid categories ask for an identity paper (D-082: a paid file with papers still to come stays `paid`; the
-- others, with nothing asked, are validated at once: the last tests of this file check both).
insert into public.required_documents (event_id, category_id, type, applies_to) values
  ('eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'identity', 'all'),
  ('eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007b1', 'identity', 'all');

-- One participant per file (the owner is the account that created it).
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex)
select ('f0000000-0000-0000-0000-0000000007' || lpad(n::text, 2, '0'))::uuid,
       case when n in (1, 3, 4, 5, 6, 9, 10, 12, 15, 16) then 'e1111111-0000-0000-0000-000000000001'::uuid else 'e2222222-0000-0000-0000-000000000002'::uuid end,
       'Exemple', case when n = 8 then 'Ondimba' else 'Joueur' || n end, current_date - interval '30 years', 'male'
from generate_series(1, 17) n;

-- Files, in the states the tests need (inserted with the transition switch on, as the registration tests do).
create function pg_temp.reg(n integer, p_owner uuid, p_event uuid, p_category uuid, p_status text, p_until interval, p_amount integer) returns void
language sql as $$
  insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, reserved_until, amount_fcfa, age_at_reference)
  values (('d0000000-0000-0000-0000-0000000007' || lpad(n::text, 2, '0'))::uuid, p_event,
          ('f0000000-0000-0000-0000-0000000007' || lpad(n::text, 2, '0'))::uuid, p_category, p_owner, p_status::public.registration_status,
          case when p_until is null then null else now() + p_until end, p_amount, 30)
$$;
select set_config('app.registration_transition', 'on', true);
select pg_temp.reg(1, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select pg_temp.reg(2, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select pg_temp.reg(3, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select pg_temp.reg(4, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select pg_temp.reg(5, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'expired', null, 5000);
select pg_temp.reg(6, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007b1', 'expired', null, 4000);
select pg_temp.reg(7, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'paid', null, 5000);
select pg_temp.reg(8, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'reserved_cash', interval '40 hours', 5000);
select pg_temp.reg(9, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007c1', 'pending_payment', interval '10 minutes', 0);
select pg_temp.reg(10, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e2', 'cccccccc-0000-0000-0000-0000000007a2', 'pending_payment', interval '10 minutes', 2000);
select pg_temp.reg(11, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007b1', 'paid', null, 4000);
select pg_temp.reg(12, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select pg_temp.reg(13, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select pg_temp.reg(14, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select pg_temp.reg(15, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select pg_temp.reg(16, 'e1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '-1 minute', 5000);
select pg_temp.reg(17, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'reserved_cash', interval '40 hours', 5000);
select set_config('app.registration_transition', 'off', true);

-- Payments waiting for the phone (what create_payment would have written), then the references the tests refer to.
create function pg_temp.pending(n integer, p_expires interval default interval '15 minutes') returns void
language sql as $$
  insert into public.payments (registration_id, event_id, mode, operator, amount_fcfa, provider, payer_masked, expires_at, created_by)
  select r.id, r.event_id, 'mobile_money', 'airtel', r.amount_fcfa, 'mock', '+241 07 •• •• 01', now() + p_expires, r.created_by
  from public.registrations r where r.id = ('d0000000-0000-0000-0000-0000000007' || lpad(n::text, 2, '0'))::uuid
$$;
select pg_temp.pending(2);
select pg_temp.pending(3);
select pg_temp.pending(4);
select pg_temp.pending(5, interval '-1 minute');
select pg_temp.pending(6, interval '-1 minute');
select pg_temp.pending(12);
select pg_temp.pending(13);
select pg_temp.pending(14);
select pg_temp.pending(15);
select pg_temp.pending(17);
create temp table t_ref (n integer primary key, pay uuid, ref text);
insert into t_ref select right(registration_id::text, 2)::integer, id, unique_reference from public.payments;
grant all on t_ref to public;

create temp table t_x (label text primary key, id uuid, num integer);
grant all on t_x to public;

-- ---------------------------------------------------------------- the surface: nothing is written from a browser
set local role anon;
select throws_ok($$ select * from public.payments $$, '42501', null, 'the public reads no payment');
select throws_ok($$ select public.create_payment('d0000000-0000-0000-0000-000000000701', 'airtel', '+241 07 •• •• 01', 'mock') $$, '42501', null,
  'the public cannot start a payment');
reset role;

select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ insert into public.payments (registration_id, event_id, mode, amount_fcfa, created_by) values ('d0000000-0000-0000-0000-000000000701', 'eeeeeeee-0000-0000-0000-0000000007e1', 'free', 0, 'e1111111-0000-0000-0000-000000000001') $$,
  '42501', null, 'a browser inserts no payment (T19)');
select throws_ok($$ update public.payments set status = 'confirmed' where registration_id = 'd0000000-0000-0000-0000-000000000702' $$, '42501', null,
  'a browser confirms nothing (T19)');
select throws_ok($$ delete from public.payments $$, '42501', null, 'a browser deletes no payment');
select throws_ok($$ select public.apply_webhook_event('mock', 'forged-1', 'ES000000000000', 'success', 5000, 'XAF', null, '{}') $$, '42501', null,
  'a browser cannot post a notification to the database (T19)');
select throws_ok($$ select public.apply_status_check('ES000000000000', 'success', 5000, 'XAF', null, '{}') $$, '42501', null,
  'nor a status check');
select throws_ok($$ select public.expire_pending_payments() $$, '42501', null, 'nor run the expiry');
select throws_ok($$ select public.record_webhook_rejection('mock', 'signature_invalid') $$, '42501', null, 'nor write the refusal journal');
reset role;

-- ---------------------------------------------------------------- the state machine of a payment
select is((select count(*)::int from unnest(enum_range(null::public.payment_status)) a, unnest(enum_range(null::public.payment_status)) b
            where private.payment_transition_allowed(a, b)
              -- E2 (D-131): the manual statuses have their own six moves, counted in 0025.
              and a::text in ('pending', 'confirmed', 'failed', 'expired', 'mismatch')
              and b::text in ('pending', 'confirmed', 'failed', 'expired', 'mismatch')), 10, 'exactly ten moves are allowed');
select ok(not private.payment_transition_allowed('confirmed', 'pending'), 'a confirmed payment never goes back to pending');
select ok(not private.payment_transition_allowed('confirmed', 'failed'), 'nor to failed');
select ok(not private.payment_transition_allowed('confirmed', 'expired'), 'nor to expired');
select ok(not private.payment_transition_allowed('expired', 'failed'), 'an expired payment is not "failed"');
select ok(private.payment_transition_allowed('expired', 'confirmed'), 'a late confirmation is possible (RG-09)');
select ok(private.payment_transition_allowed('mismatch', 'confirmed') and private.payment_transition_allowed('mismatch', 'failed'),
  'a mismatch is decided by Finance, one way or the other');
select throws_ok($$ update public.payments set status = 'confirmed' where registration_id = 'd0000000-0000-0000-0000-000000000702' $$,
  'P0001', 'status_only_by_transition', 'even the owner of the database cannot move a status outside the transition function');
select throws_ok($$ update public.payments set amount_fcfa = 1 where registration_id = 'd0000000-0000-0000-0000-000000000702' $$,
  'P0001', 'payment_facts_are_fixed', 'the amount of a payment never changes');
select throws_ok($$ update public.payments set unique_reference = 'ES000000AAAAAAAAAA' where registration_id = 'd0000000-0000-0000-0000-000000000702' $$,
  'P0001', 'payment_facts_are_fixed', 'nor its reference');
select throws_ok($$ delete from public.payments where registration_id = 'd0000000-0000-0000-0000-000000000702' $$,
  '42501', null, 'a payment is never deleted');
select throws_ok($$ select private.transition_payment((select pay from t_ref where n = 2), 'pending') $$, 'P0001', 'invalid_transition',
  'the transition function refuses a move that is not in the list');
select throws_ok($$ insert into public.payments (registration_id, event_id, mode, amount_fcfa, created_by, status)
  values ('d0000000-0000-0000-0000-000000000701', 'eeeeeeee-0000-0000-0000-0000000007e1', 'free', 0, 'e1111111-0000-0000-0000-000000000001', 'confirmed') $$,
  'P0001', 'a payment starts pending', 'a payment cannot be born confirmed');
select throws_ok($$ insert into public.payments (registration_id, event_id, mode, operator, amount_fcfa, provider, expires_at, created_by)
  values ('d0000000-0000-0000-0000-000000000701', 'eeeeeeee-0000-0000-0000-0000000007e1', 'mobile_money', 'airtel', 5000, 'mock', now() + interval '15 minutes', 'e1111111-0000-0000-0000-000000000001'),
         ('d0000000-0000-0000-0000-000000000701', 'eeeeeeee-0000-0000-0000-0000000007e1', 'mobile_money', 'moov', 5000, 'mock', now() + interval '15 minutes', 'e1111111-0000-0000-0000-000000000001') $$,
  '23505', null, 'one payment in flight per file');
select matches((select ref from t_ref where n = 2), '^ES[0-9]{6}[0-9A-F]{10}$', 'the reference has the form the aggregator will return');
select is((select count(distinct ref)::int from t_ref), (select count(*)::int from t_ref), 'every reference is unique');

-- ---------------------------------------------------------------- initiation (S07)
select set_config('request.jwt.claims', '{"sub":"e3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.create_payment('d0000000-0000-0000-0000-000000000701', 'airtel', '+241 07 •• •• 01', 'mock') $$,
  'P0002', 'not_found', 'someone else''s file is not found (T05)');
select is((select count(*)::int from public.payments), 0, 'a stranger reads no payment');
reset role;

select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.create_payment('d0000000-0000-0000-0000-000000000701', 'orange', '+241 07 •• •• 01', 'mock') $$,
  '22023', 'invalid_operator', 'an operator that does not exist is refused');
insert into t_x select 'p1', payment_id, null from public.create_payment('d0000000-0000-0000-0000-000000000701', 'airtel', '+241 07 •• •• 01', 'mock');
select is((select amount_fcfa from public.payments where id = (select id from t_x where label = 'p1')), 5000,
  'the amount is the file''s, read by the database');
select is((select status::text from public.payments where id = (select id from t_x where label = 'p1')), 'pending', 'a new payment is pending');
select ok((select expires_at between now() + interval '14 minutes' and now() + interval '16 minutes' from public.payments where id = (select id from t_x where label = 'p1')),
  'and expires 15 minutes later (RG-09)');
select is((select code from public.create_payment('d0000000-0000-0000-0000-000000000701', 'moov', '+241 06 •• •• 02', 'mock')), 'DEJA_EN_COURS',
  'a second try finds the first payment instead of doubling it');
select is((select payment_id from public.create_payment('d0000000-0000-0000-0000-000000000701', 'moov', '+241 06 •• •• 02', 'mock')),
  (select id from t_x where label = 'p1'), 'and it is the same payment');
select is((select code from public.create_payment('d0000000-0000-0000-0000-000000000716', 'airtel', '+241 07 •• •• 01', 'mock')), 'RESERVATION_EXPIREE',
  'a hold that ran out cannot be paid');
select is((select code from public.create_payment('d0000000-0000-0000-0000-000000000709', 'airtel', '+241 07 •• •• 01', 'mock')), 'GRATUIT',
  'a free file takes no payment');
select is((select ok from public.confirm_free_registration('d0000000-0000-0000-0000-000000000709')), true, 'a free file is confirmed without a payment request');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000709'), 'validated',
  'and, as no paper is asked, it is validated at once (D-082)');
select is((select mode::text from public.payments where registration_id = 'd0000000-0000-0000-0000-000000000709'), 'free', 'the free confirmation is recorded as a payment of mode free');
select is((select code from public.confirm_free_registration('d0000000-0000-0000-0000-000000000701')), 'PAYANT', 'a priced file cannot be confirmed as free');
reset role;

select set_config('request.jwt.claims', '{"sub":"e2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select code from public.create_payment('d0000000-0000-0000-0000-000000000707', 'airtel', '+241 07 •• •• 01', 'mock')), 'DEJA_PAYE',
  'a paid file is not paid again');
select is((select count(*)::int from public.payments where registration_id = 'd0000000-0000-0000-0000-000000000701'), 0,
  'the payment of someone else''s file is not readable (RLS)');
select is((select count(*)::int from public.payment_journal), 0, 'the owner of a payment reads no journal');
select is((select count(*)::int from public.webhook_events), 0, 'nor the raw notifications');
reset role;

select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok((select count(*)::int from public.payments) >= 10, 'Finance reads the payments of its events');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.payments), 0, 'Finance without the second factor reads nothing');
reset role;
select set_config('request.jwt.claims', '{"sub":"ebbbbbbb-0000-0000-0000-00000000000b","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.payments), 0, 'Finance of another organization reads nothing');
reset role;
select set_config('request.jwt.claims', '{"sub":"eaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.payments), 0, 'a document verifier reads no payment');
reset role;
select set_config('request.jwt.claims', '{"sub":"e8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.payments), 0, 'a desk agent reads no payment either (the book of a session is a function)');
reset role;

-- ---------------------------------------------------------------- the notification of the aggregator (service key)
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;

select is((select decision from public.apply_webhook_event('mock', 'evt-unknown', 'ES000000AAAAAAAAAA', 'success', 5000, 'XAF', null, '{"x":1}')),
  'unknown_reference', 'a reference nobody knows is recorded and has no effect');
select is((select count(*)::int from public.webhook_events where provider = 'mock' and event_id = 'evt-unknown'), 1, 'the raw notification is kept');

-- Success on file 1 (the payment created by create_payment).
select is((select decision from public.apply_webhook_event('mock', 'evt-1', (select unique_reference from public.payments where id = (select id from t_x where label = 'p1')),
  'success', 5000, 'XAF', 'mock-1', '{"status":"SUCCESS"}')), 'confirmed', 'a good notification confirms the payment');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000701'), 'paid', 'and pays the file');
select is((select status::text from public.payments where id = (select id from t_x where label = 'p1')), 'confirmed', 'the payment is confirmed');
select is((select applied from public.payments where id = (select id from t_x where label = 'p1')), true, 'and applied to the file');
select is((select late from public.payments where id = (select id from t_x where label = 'p1')), false, 'not late');
select is((select provider_ref from public.payments where id = (select id from t_x where label = 'p1')), 'mock-1', 'the aggregator''s reference is kept');
select is((select number from public.receipts where payment_id = (select id from t_x where label = 'p1')), 1, 'the first receipt of the event is number 1');
select is((select count(*)::int from public.notifications where profile_id = 'e1111111-0000-0000-0000-000000000001' and kind = 'payment.confirmed'
  and payload ->> 'registration_id' = 'd0000000-0000-0000-0000-000000000701'), 1,
  'the owner is notified (an internal event, sent by SMS in P10)');
select is((select count(*)::int from public.registration_status_history where registration_id = 'd0000000-0000-0000-0000-000000000701' and to_status = 'paid'), 1,
  'the move is in the history');

-- T18: the same notification five times, one effect.
select is((select decision from public.apply_webhook_event('mock', 'evt-1', (select unique_reference from public.payments where id = (select id from t_x where label = 'p1')),
  'success', 5000, 'XAF', 'mock-1', '{}')), 'duplicate', 'the same notification again is ignored (T18)');
select is((select count(*)::int from public.apply_webhook_event('mock', 'evt-1', (select unique_reference from public.payments where id = (select id from t_x where label = 'p1')),
  'success', 5000, 'XAF', 'mock-1', '{}') where decision = 'duplicate'), 1, 'a third time');
select is((select count(*)::int from public.apply_webhook_event('mock', 'evt-1', (select unique_reference from public.payments where id = (select id from t_x where label = 'p1')),
  'success', 5000, 'XAF', 'mock-1', '{}') where decision = 'duplicate'), 1, 'a fourth time');
select is((select count(*)::int from public.apply_webhook_event('mock', 'evt-1', (select unique_reference from public.payments where id = (select id from t_x where label = 'p1')),
  'success', 5000, 'XAF', 'mock-1', '{}') where decision = 'duplicate'), 1, 'a fifth time');
select is((select count(*)::int from public.receipts where payment_id = (select id from t_x where label = 'p1')), 1, 'one receipt only');
select is((select count(*)::int from public.registration_status_history where registration_id = 'd0000000-0000-0000-0000-000000000701' and to_status = 'paid'), 1,
  'one move only');
select is((select count(*)::int from public.notifications where profile_id = 'e1111111-0000-0000-0000-000000000001' and kind = 'payment.confirmed'
  and payload ->> 'registration_id' = 'd0000000-0000-0000-0000-000000000701'), 1,
  'one notification only');
select is((select decision from public.apply_webhook_event('mock', 'evt-1b', (select unique_reference from public.payments where id = (select id from t_x where label = 'p1')),
  'success', 5000, 'XAF', 'mock-1', '{}')), 'already_confirmed', 'a new notification for a confirmed payment changes nothing');

-- RG-08: an amount that differs.
select is((select decision from public.apply_webhook_event('mock', 'evt-2', (select ref from t_ref where n = 2), 'success', 4000, 'XAF', 'mock-2', '{}')),
  'mismatch', 'an amount that differs puts the payment in mismatch (RG-08)');
select is((select status::text from public.payments where id = (select pay from t_ref where n = 2)), 'mismatch', 'the payment is blocked');
select is((select received_amount_fcfa from public.payments where id = (select pay from t_ref where n = 2)), 4000, 'with the amount received kept for Finance');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000702'), 'pending_payment', 'the file stays unpaid, its ticket blocked');
select is((select count(*)::int from public.receipts where registration_id = 'd0000000-0000-0000-0000-000000000702'), 0, 'with no receipt');
select ok((select count(*)::int from public.notifications where kind = 'payment.mismatch' and profile_id = 'e4444444-0000-0000-0000-000000000004') = 1,
  'Finance is alerted');
select is((select count(*)::int from public.notifications where kind = 'payment.mismatch' and profile_id = 'e7777777-0000-0000-0000-000000000007'), 1,
  'and the manager');
select is((select decision from public.apply_webhook_event('mock', 'evt-2b', (select ref from t_ref where n = 2), 'success', 4000, 'XAF', 'mock-2', '{}')),
  'ignored_mismatch', 'the same wrong amount again does not alert twice');
select is((select decision from public.apply_webhook_event('mock', 'evt-12', (select ref from t_ref where n = 12), 'success', 5000, 'EUR', 'mock-12', '{}')),
  'mismatch', 'a different currency is a mismatch too');

-- A refusal: the file can be paid again within its hold.
select is((select decision from public.apply_webhook_event('mock', 'evt-3', (select ref from t_ref where n = 3), 'failed', null, null, 'mock-3', '{}')),
  'failed', 'a refusal by the operator fails the payment');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000703'), 'pending_payment', 'the file keeps its hold, to try again');
select is((select decision from public.apply_webhook_event('mock', 'evt-3b', (select ref from t_ref where n = 3), 'failed', null, null, 'mock-3', '{}')),
  'ignored_failed', 'a second refusal changes nothing');
select is((select count(*)::int from public.notifications where kind = 'payment.failed' and profile_id = 'e1111111-0000-0000-0000-000000000001'), 1,
  'the owner is told');

-- Expiry (RG-09): after 15 minutes, in the reconciliation round.
select is(public.expire_pending_payments(), 2, 'two payments are past their 15 minutes (files 5 and 6)');
select is((select status::text from public.payments where id = (select pay from t_ref where n = 5)), 'expired', 'they are expired');
select is(public.expire_pending_payments(), 0, 'and the next round has nothing left');
select is((select count(*)::int from public.payments where status = 'pending' and expires_at <= now()), 0, 'nothing waits past its time');

-- RG-09, late payment with a free seat.
select is((select decision from public.apply_webhook_event('mock', 'evt-5', (select ref from t_ref where n = 5), 'success', 5000, 'XAF', 'mock-5', '{}')),
  'late_credited', 'a payment confirmed after expiry is credited when the seat is free (RG-09)');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000705'), 'paid', 'the file is paid');
select is((select late from public.payments where id = (select pay from t_ref where n = 5)), true, 'the payment is flagged late');
select is((select count(*)::int from public.receipts where registration_id = 'd0000000-0000-0000-0000-000000000705'), 1, 'with its receipt');
-- ... and with no seat left.
select is((select decision from public.apply_webhook_event('mock', 'evt-6', (select ref from t_ref where n = 6), 'success', 4000, 'XAF', 'mock-6', '{}')),
  'refund_no_seat', 'when the seat is gone, the money is kept apart (RG-09)');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000706'), 'expired', 'the file stays expired');
select is((select applied from public.payments where id = (select pay from t_ref where n = 6)), false, 'the payment is not applied');
select is((select reason::text || ':' || priority::text from public.refund_requests where payment_id = (select pay from t_ref where n = 6)), 'late_no_seat:true',
  'a priority refund request is opened');
select is((select count(*)::int from public.receipts where registration_id = 'd0000000-0000-0000-0000-000000000706'), 0, 'with no receipt');
select ok((select count(*)::int from public.notifications where kind = 'refund.priority' and profile_id = 'e4444444-0000-0000-0000-000000000004') >= 1,
  'Finance is told');

-- Double payment: the file is already paid.
insert into public.payments (registration_id, event_id, mode, operator, amount_fcfa, provider, expires_at, created_by)
  values ('d0000000-0000-0000-0000-000000000707', 'eeeeeeee-0000-0000-0000-0000000007e1', 'mobile_money', 'moov', 5000, 'mock', now() + interval '15 minutes', 'e2222222-0000-0000-0000-000000000002');
select is((select decision from public.apply_webhook_event('mock', 'evt-7', (select unique_reference from public.payments where registration_id = 'd0000000-0000-0000-0000-000000000707'),
  'success', 5000, 'XAF', 'mock-7', '{}')), 'refund_already_paid', 'a second payment of a paid file is set aside');
select is((select reason::text from public.refund_requests where registration_id = 'd0000000-0000-0000-0000-000000000707'), 'double_payment', 'as a double payment to refund');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000707'), 'paid', 'the file stays paid');

-- The status check of the reconciliation applies the same moves, once.
select is((select decision from public.apply_status_check((select ref from t_ref where n = 4), 'pending', null, null, null, '{"status":"PENDING"}')), 'still_pending',
  'a pending answer changes nothing');
select ok((select last_checked_at is not null from public.payments where id = (select pay from t_ref where n = 4)), 'but the check is dated');
select is((select decision from public.apply_status_check((select ref from t_ref where n = 4), 'success', 5000, 'XAF', 'mock-4', '{"status":"SUCCESS"}')), 'confirmed',
  'a success answer confirms it, as the notification would have');
select is((select decision from public.apply_status_check((select ref from t_ref where n = 4), 'success', 5000, 'XAF', 'mock-4', '{"status":"SUCCESS"}')), 'already_confirmed',
  'asked again, it changes nothing');
select is((select decision from public.apply_webhook_event('mock', 'evt-4', (select ref from t_ref where n = 4), 'success', 5000, 'XAF', 'mock-4', '{}')), 'already_confirmed',
  'and the notification that comes afterwards neither');
select is((select count(*)::int from public.payment_journal where payment_id = (select pay from t_ref where n = 4) and kind = 'status'), 3, 'every answer is kept in the journal');
select is((select count(*)::int from public.payments_to_reconcile(100) where payment_id = (select pay from t_ref where n = 4)), 0, 'a confirmed payment is no longer reconciled');
reset role;

-- The numbering of receipts has no gap, event by event.
select is((select array_agg(number order by number) from public.receipts where event_id = 'eeeeeeee-0000-0000-0000-0000000007e1'), array[1, 2, 3],
  'the receipts of the event are 1, 2, 3 with no gap');

-- Journal: nothing is ever changed or removed.
select throws_ok($$ update public.payment_journal set decision = 'x' $$, '42501', null, 'the journal is append-only');
select throws_ok($$ delete from public.payment_journal $$, '42501', null, 'nothing is removed from it');
select throws_ok($$ truncate public.payment_journal $$, '42501', null, 'nor emptied');

-- Reconciliation list: pending after 5 minutes, expired during the last day.
alter table public.payments disable trigger payments_guard; -- the test ages two payments, which nothing else may do
update public.payments set created_at = now() - interval '6 minutes' where id = (select pay from t_ref where n = 13);
update public.payments set created_at = now() - interval '2 minutes' where id = (select pay from t_ref where n = 14);
alter table public.payments enable trigger payments_guard;
-- A payment that expired and was never answered (file 16): created with its 15 minutes already gone, then expired by the job.
select pg_temp.pending(16, interval '-1 minute');
insert into t_ref select right(registration_id::text, 2)::integer, id, unique_reference from public.payments where registration_id = 'd0000000-0000-0000-0000-000000000716';
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is(public.expire_pending_payments(), 1, 'one more payment is past its 15 minutes (file 16)');
select ok(exists (select 1 from public.payments_to_reconcile(100) where payment_id = (select pay from t_ref where n = 13)), 'a payment pending for 6 minutes is asked about');
select ok(not exists (select 1 from public.payments_to_reconcile(100) where payment_id = (select pay from t_ref where n = 14)), 'one pending for 2 minutes is not (yet)');
select ok(exists (select 1 from public.payments_to_reconcile(100) where payment_id = (select pay from t_ref where n = 16)), 'an expired payment is asked about once more (a late confirmation is credited)');
reset role;

-- ---------------------------------------------------------------- refused notifications (T17)
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select throws_ok($$ select public.record_webhook_rejection('mock', 'because') $$, '22023', 'invalid_reason', 'a reason outside the list is refused');
create temp table t_alert (n integer, alert boolean);
grant all on t_alert to public;
do $$ begin
  for i in 1..4 loop
    insert into t_alert select i, a.alert from public.record_webhook_rejection('mock', 'signature_invalid') a;
  end loop;
end $$;
select is((select count(*)::int from t_alert where alert), 1, 'the alert is raised once, at the third refusal in 10 minutes (T17)');
select is((select alert from t_alert where n = 3), true, 'and it is the third');
reset role;
select ok((select count(*)::int from public.audit_log where action = 'payment.webhook_rejected' and target_id = 'mock') >= 3, 'each refusal is in the audit log');
select ok((select count(*)::int from public.audit_log where action = 'payment.webhook_alert') >= 1, 'and the alert');
select ok((select count(*)::int from public.notifications where kind = 'payment.webhook_alert' and profile_id = 'e4444444-0000-0000-0000-000000000004') >= 1,
  'Finance is told of the alert');
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
do $$ begin
  for i in 1..40 loop
    insert into t_alert select 100 + i, a.alert from public.record_webhook_rejection('mock', 'signature_missing') a;
  end loop;
end $$;
reset role;
select ok((select count(*)::int from public.audit_log where action = 'payment.webhook_rejected' and target_id = 'mock') < 44,
  'a flood of refusals does not fill the audit log (X1-04)');
select ok((select count(*)::int from public.audit_log where action = 'payment.webhook_rejected_flood' and target_id = 'mock') >= 1,
  'it is summed up in one row');

-- ---------------------------------------------------------------- cash desk (S15)
select set_config('request.jwt.claims', '{"sub":"e3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.open_cash_session('eeeeeeee-0000-0000-0000-0000000007e1') $$, '42501', 'forbidden', 'a stranger opens no cash session');
select throws_ok($$ select public.desk_lookup('eeeeeeee-0000-0000-0000-0000000007e1', 'ondimba') $$, '42501', 'forbidden', 'nor searches the files of the desk');
reset role;

select set_config('request.jwt.claims', '{"sub":"e9999999-0000-0000-0000-000000000009","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select code from public.record_cash_payment('d0000000-0000-0000-0000-000000000708')), 'AUCUNE_CAISSE', 'nothing is collected without an open session');
select throws_ok($$ select public.open_cash_session('eeeeeeee-0000-0000-0000-0000000007e2') $$, '42501', 'forbidden', 'a door agent is scoped to the event of the grant');
reset role;

select set_config('request.jwt.claims', '{"sub":"e8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
insert into t_x select 'c1', session_id, null from public.open_cash_session('eeeeeeee-0000-0000-0000-0000000007e1');
select is((select count(*)::int from t_x where label = 'c1'), 1, 'a door agent opens a session');
select is((select session_id from public.open_cash_session('eeeeeeee-0000-0000-0000-0000000007e1')), (select id from t_x where label = 'c1'), 'opening again returns the same session');
select is((select code from public.open_cash_session('eeeeeeee-0000-0000-0000-0000000007e2')), 'AUTRE_CAISSE_OUVERTE', 'one open session per agent');
select is((select count(*)::int from public.desk_lookup('eeeeeeee-0000-0000-0000-0000000007e1', 'on')), 0, 'a search needs three characters at least');
select is((select participant_label from public.desk_lookup('eeeeeeee-0000-0000-0000-0000000007e1', 'ondi')), 'Exemple O.', 'a name search finds the file with a first name and an initial only');
select is((select count(*)::int from public.desk_lookup('eeeeeeee-0000-0000-0000-0000000007e1', private.desk_code('d0000000-0000-0000-0000-000000000708'))), 1, 'so does the short code of the reservation');
select is((select count(*)::int from public.desk_lookup('eeeeeeee-0000-0000-0000-0000000007e1', 'joueur')) <= 10, true, 'ten answers at most');
select is((select count(*)::int from public.desk_lookup('eeeeeeee-0000-0000-0000-0000000007e1', private.desk_code('d0000000-0000-0000-0000-000000000707'))), 0, 'a paid file is not offered for collection');
select is((select code from public.record_cash_payment('d0000000-0000-0000-0000-000000000710')), 'DOSSIER_INCONNU', 'a file of another event is not found');
select is((select code from public.record_cash_payment('d0000000-0000-0000-0000-000000000707')), 'DEJA_PAYE', 'a paid file is not collected again');
select is((select code from public.record_cash_payment('d0000000-0000-0000-0000-000000000717')), 'PAIEMENT_EN_COURS', 'nor while a request waits on the participant''s phone');
select is((select code from public.record_cash_payment('d0000000-0000-0000-0000-000000000702')), 'ECART_EN_COURS', 'nor a file whose payment is in mismatch');
select is((select code from public.record_cash_payment('d0000000-0000-0000-0000-000000000706')), 'PLACE_INDISPONIBLE', 'nor when the seat is gone');
insert into t_x select 'cash8', payment_id, receipt_number from public.record_cash_payment('d0000000-0000-0000-0000-000000000708');
reset role;
select is((select amount_fcfa from public.payments where id = (select id from t_x where label = 'cash8')), 5000, 'the amount collected is the file''s, not typed by the agent');
set local role authenticated;
select is((select num from t_x where label = 'cash8'), 4, 'the receipt takes the next number of the event');
reset role;
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000708'), 'paid', 'the file is paid');
set local role authenticated;
select is((select code from public.record_cash_payment('d0000000-0000-0000-0000-000000000708')), 'DEJA_PAYE', 'a second tap collects nothing more');
select is((select count(*)::int from public.cash_session_book((select id from t_x where label = 'c1'))), 1, 'the book of the session lists the receipt');
select is((select receipt_number from public.cash_session_book((select id from t_x where label = 'c1'))), 4, 'with its number');
select is((select number from public.receipt_for_print((select id from t_x where label = 'cash8'))), 4, 'the agent reads the receipt to print');
select throws_ok($$ select public.close_cash_session((select id from t_x where label = 'c1'), 5000) $$, '42501', 'forbidden', 'a desk agent does not close the cash');
reset role;

select set_config('request.jwt.claims', '{"sub":"e3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.cash_session_book((select id from t_x where label = 'c1')) $$, 'P0002', 'not_found', 'a stranger reads no book');
select throws_ok($$ select * from public.receipt_for_print((select id from t_x where label = 'cash8')) $$, 'P0002', 'not_found', 'nor a receipt');
reset role;

-- T21: Finance who collected cash cannot close their own cash.
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
insert into t_x select 'c2', session_id, null from public.open_cash_session('eeeeeeee-0000-0000-0000-0000000007e1');
select is((select code from public.close_cash_session((select id from t_x where label = 'c2'), 0)), 'CLOTURE_PAR_AUTRE', 'the one who collected does not close (T21)');
reset role;
select is((select count(*)::int from public.audit_log where action = 'cash.close_refused_same_agent'), 1, 'and the attempt is logged');
select throws_ok($$ update public.cash_sessions set closed_at = now(), closed_by = agent_id, counted_fcfa = 0, expected_fcfa = 0 where id = (select id from t_x where label = 'c2') $$,
  '23514', null, 'the database itself refuses a closing by the agent (T21)');

-- Closing by someone else: the count is compared with the book.
select set_config('request.jwt.claims', '{"sub":"e5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.close_cash_session((select id from t_x where label = 'c1'), -5) $$, '22023', 'invalid_count', 'a negative count is refused');
select is((select gap_fcfa from public.close_cash_session((select id from t_x where label = 'c1'), 4000, 'Billet de 1 000 manquant')), -1000, 'the gap is counted minus the book (here -1 000)');
select is((select code from public.close_cash_session((select id from t_x where label = 'c1'), 5000)), 'DEJA_CLOTUREE', 'a closed cash is not closed twice');
select is((select expected_fcfa from public.cash_sessions where id = (select id from t_x where label = 'c1')), 5000, 'the book total is kept');
select is((select counted_fcfa from public.cash_sessions where id = (select id from t_x where label = 'c1')), 4000, 'with the count');
select is((select closed_by from public.cash_sessions where id = (select id from t_x where label = 'c1')), 'e5555555-0000-0000-0000-000000000005'::uuid, 'and who counted');
reset role;
select is((select count(*)::int from public.notifications where kind = 'cash.gap' and profile_id = 'e7777777-0000-0000-0000-000000000007'), 1, 'the manager is told of a gap from 1 000');
select is((select count(*)::int from public.audit_log where action = 'cash.session_closed'), 1, 'the closing is audited');
select set_config('request.jwt.claims', '{"sub":"e8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.payments), 0, 'the agent still reads no payment table');
select is((select code from public.open_cash_session('eeeeeeee-0000-0000-0000-0000000007e1')) is not null, true, 'a new session can be opened after the closing');
reset role;

-- ---------------------------------------------------------------- Finance decisions on a payment
select set_config('request.jwt.claims', '{"sub":"e8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.finance_settle_payment((select pay from t_ref where n = 13), 'confirm', 'Vu dans le portail de Airtel Money', 'AIR-1') $$, '42501', 'forbidden',
  'a desk agent decides nothing on a payment');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select code from public.finance_settle_payment((select pay from t_ref where n = 13), 'confirm', 'court', 'AIR-1')), 'MOTIF_REQUIS', 'a decision always has a reason');
select is((select code from public.finance_settle_payment((select pay from t_ref where n = 13), 'confirm', 'Vu dans le portail de Airtel Money')), 'REFERENCE_REQUISE',
  'money not reported by the aggregator needs the operator''s own reference');
select is((select decision from public.finance_settle_payment((select pay from t_ref where n = 13), 'confirm', 'Vu dans le portail de Airtel Money', 'AIR-13')), 'confirmed',
  'a lost notification is made up for by hand');
reset role;
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000713'), 'paid', 'the file is paid');
set local role authenticated;
select is((select code from public.finance_settle_payment((select pay from t_ref where n = 13), 'confirm', 'Vu dans le portail de Airtel Money', 'AIR-13')), 'DEJA_CONFIRME', 'once');
-- Mismatch accepted: the amount received was fine for Finance.
select is((select decision from public.finance_settle_payment((select pay from t_ref where n = 2), 'confirm', 'Frais opérateur déduits, accepté', null)), 'confirmed',
  'Finance accepts a mismatch');
reset role;
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000702'), 'paid', 'the file is then paid');
set local role authenticated;
select is((select received_amount_fcfa from public.payments where id = (select pay from t_ref where n = 2)), 4000, 'the amount really received stays on record');
-- Mismatch refused: what was received is owed back, the file stays unpaid.
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select decision from public.apply_status_check((select ref from t_ref where n = 15), 'success', 3000, 'XAF', 'mock-15', '{}')), 'mismatch', 'a second mismatch, to be refused');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select decision from public.finance_settle_payment((select pay from t_ref where n = 15), 'fail', 'Montant reçu insuffisant, remboursement')), 'failed',
  'Finance refuses it');
reset role;
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000715'), 'pending_payment', 'the file stays unpaid');
set local role authenticated;
select is((select amount_fcfa || ':' || reason::text || ':' || priority::text from public.refund_requests where payment_id = (select pay from t_ref where n = 15)),
  '3000:amount_mismatch:true', 'and what was received is to be refunded');
reset role;
select is((select count(*)::int from public.payment_journal where kind = 'manual'), 3, 'every manual decision is in the journal');
select ok((select count(*)::int from public.audit_log where action in ('payment.manual_confirm', 'payment.manual_fail')) = 3, 'and in the audit log');


-- ---------------------------------------------------------------- refunds (T20)
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.request_refund((select id from t_x where label = 'p1'), 'error') $$, '42501', 'forbidden', 'a participant asks for no refund');
select throws_ok($$ select public.approve_refund(gen_random_uuid()) $$, 'P0002', 'not_found', 'nor approves one');
reset role;

select set_config('request.jwt.claims', '{"sub":"e7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.request_refund((select id from t_x where label = 'p1'), 'error') $$, '42501', 'forbidden', 'the manager does not request refunds: Finance does');
select lives_ok($$ select public.set_payment_settings('aaaaaaaa-0000-0000-0000-0000000000a7', 4000, 200000, 1000) $$, 'the manager sets the threshold and the cap');
select is((select refund_double_validation_fcfa from public.payment_settings), 4000, 'and reads them');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.set_payment_settings('aaaaaaaa-0000-0000-0000-0000000000a7', 999999, 9999999, 0) $$, '42501', 'forbidden', 'Finance cannot loosen its own limits');
select is((select count(*)::int from public.payment_settings), 1, 'but reads them');

-- A request, and nobody approves their own.
insert into t_x select 'rf1', refund_id, null from public.request_refund((select id from t_x where label = 'p1'), 'error', 'Erreur de saisie à l''inscription');
select is((select count(*)::int from t_x where label = 'rf1'), 1, 'Finance requests a refund');
select is((select code from public.request_refund((select id from t_x where label = 'p1'), 'error')), 'DEJA_DEMANDE', 'one live request per payment');
select is((select code from public.request_refund((select pay from t_ref where n = 5), 'other', null, 9999)), 'MONTANT_INVALIDE', 'a refund is never more than was received');
select is((select code from public.approve_refund((select id from t_x where label = 'rf1'))), 'DEMANDEUR_INTERDIT', 'nobody approves what they asked for');
reset role;
select throws_ok($$ insert into public.refund_requests (payment_id, registration_id, event_id, amount_fcfa, reason)
  select id, registration_id, event_id, 6000, 'error' from public.payments where id = (select pay from t_ref where n = 13) $$,
  'P0001', 'refund_over_payment', 'the database too refuses a refund over the payment');

select set_config('request.jwt.claims', '{"sub":"ebbbbbbb-0000-0000-0000-00000000000b","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.approve_refund((select id from t_x where label = 'rf1')) $$, '42501', 'forbidden', 'Finance of another organization approves nothing here');
reset role;
select set_config('request.jwt.claims', '{"sub":"e8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.approve_refund((select id from t_x where label = 'rf1')) $$, '42501', 'forbidden', 'nor a desk agent');
reset role;

-- Under the threshold... which the manager lowered to 4 000: raise it back for the first case.
select set_config('request.jwt.claims', '{"sub":"e7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.set_payment_settings('aaaaaaaa-0000-0000-0000-0000000000a7', 25000, 200000, 1000) $$, 'the threshold is set back to 25 000');
reset role;
select set_config('request.jwt.claims', '{"sub":"e5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select code from public.mark_refunded((select id from t_x where label = 'rf1'), 'AIRTEL-REF-001')), 'NON_APPROUVEE', 'nothing is paid back before it is approved');
select is((select status::text from public.approve_refund((select id from t_x where label = 'rf1'))), 'approved', 'under the threshold, one other Finance account approves');
select is((select code from public.approve_refund((select id from t_x where label = 'rf1'))), 'DEJA_TRAITEE', 'once');
select is((select code from public.mark_refunded((select id from t_x where label = 'rf1'), 'x')), 'REFERENCE_REQUISE', 'the operator''s reference closes the request');
select is((select ok from public.mark_refunded((select id from t_x where label = 'rf1'), 'AIRTEL-REF-001')), true, 'once the transfer is made by hand');
select is((select status::text from public.refund_requests where id = (select id from t_x where label = 'rf1')), 'refunded', 'the request is refunded');
reset role;
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000701'), 'refunded', 'and the file is void: the place and the money do not both stay');
set local role authenticated;
reset role;
select is((select count(*)::int from public.notifications where kind = 'refund.approved' and profile_id = 'e7777777-0000-0000-0000-000000000007'), 1, 'the manager is told of the approval');

-- T20: above the threshold, one account is not enough.
select set_config('request.jwt.claims', '{"sub":"e7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.set_payment_settings('aaaaaaaa-0000-0000-0000-0000000000a7', 4000, 200000, 1000) $$, 'the threshold is lowered to 4 000');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
insert into t_x select 'rf2', refund_id, null from public.request_refund((select pay from t_ref where n = 5), 'medical', 'Certificat médical');
reset role;
select set_config('request.jwt.claims', '{"sub":"e5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select code from public.approve_refund((select id from t_x where label = 'rf2'))), 'SECONDE_VALIDATION_REQUISE', 'a first approval above the threshold is not enough (T20)');
select is((select status::text from public.refund_requests where id = (select id from t_x where label = 'rf2')), 'awaiting_second', 'the refund waits');
select is((select code from public.approve_refund((select id from t_x where label = 'rf2'))), 'DOUBLE_VALIDATION_REQUISE', 'the same account cannot approve twice (T20)');
select is((select code from public.mark_refunded((select id from t_x where label = 'rf2'), 'REF-2')), 'NON_APPROUVEE', 'and nothing can be paid back meanwhile');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select code from public.approve_refund((select id from t_x where label = 'rf2'))), 'DEMANDEUR_INTERDIT', 'the requester is not the second approver either');
reset role;
select set_config('request.jwt.claims', '{"sub":"e6666666-0000-0000-0000-000000000006","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select status::text from public.approve_refund((select id from t_x where label = 'rf2'))), 'approved', 'a second, different account approves');
select is((select second_approver from public.refund_requests where id = (select id from t_x where label = 'rf2')), 'e6666666-0000-0000-0000-000000000006'::uuid, 'both are recorded');
reset role;
select is((select count(*)::int from public.notifications where kind = 'refund.awaiting_second' and profile_id = 'e7777777-0000-0000-0000-000000000007'), 1, 'the manager is told of the first approval');

-- Daily cap: 10 000 approved today, the cap is 12 000.
select set_config('request.jwt.claims', '{"sub":"e7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.set_payment_settings('aaaaaaaa-0000-0000-0000-0000000000a7', 100000, 12000, 1000) $$, 'the cap is set to 12 000');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select code from public.approve_refund((select id from public.refund_requests where reason = 'double_payment'))), 'PLAFOND_JOURNALIER', 'the daily cap holds');
reset role;
select is((select count(*)::int from public.audit_log where action = 'refund.cap_reached'), 1, 'and is logged');
select set_config('request.jwt.claims', '{"sub":"e7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.set_payment_settings('aaaaaaaa-0000-0000-0000-0000000000a7', 100000, 20000, 1000) $$, 'the manager raises the cap');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select status::text from public.approve_refund((select id from public.refund_requests where reason = 'double_payment'))), 'approved', 'the priority refund of a double payment is approved');
select is((select ok from public.mark_refunded((select id from public.refund_requests where reason = 'double_payment'), 'MOOV-REF-77')), true, 'and paid back');
reset role;
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000707'), 'paid',
  'the first payment of that file still holds its place (only the surplus is refunded)');

-- Refusing a request, and asking again.
select set_config('request.jwt.claims', '{"sub":"e5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select code from public.reject_refund((select id from public.refund_requests where reason = 'late_no_seat'), 'non')), 'MOTIF_REQUIS', 'a refusal says why');
select is((select ok from public.reject_refund((select id from public.refund_requests where reason = 'late_no_seat'), 'Doublon avec la demande du guichet')), true, 'Finance refuses a request');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select ok from public.request_refund((select pay from t_ref where n = 6), 'late_no_seat', 'À rembourser')), true, 'a new request can follow a refused one');
reset role;

-- A refund of a file that is still valid is refused.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select private.transition_registration('d0000000-0000-0000-0000-000000000713', 'documents_review', 'test');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select code from public.request_refund((select pay from t_ref where n = 13), 'error')), 'DOSSIER_ENCORE_VALIDE', 'a file still valid keeps its place or its money, not both');
reset role;

-- Who reads what.
create temp table t_own as select
  (select count(*)::int from public.refund_requests r join public.registrations g on g.id = r.registration_id where g.created_by = 'e2222222-0000-0000-0000-000000000002') as refunds,
  (select count(*)::int from public.refund_requests) as all_refunds;
grant all on t_own to public;
select set_config('request.jwt.claims', '{"sub":"e2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.refund_requests), (select refunds from t_own), 'the owner reads the refunds of their own files only');
select ok((select refunds from t_own) < (select all_refunds from t_own), 'who does not own every refund of the event');
select is((select count(*)::int from public.receipts), (select count(*)::int from public.receipts r join public.registrations g on g.id = r.registration_id where g.created_by = 'e2222222-0000-0000-0000-000000000002'),
  'and their receipts only');
select is((select count(*)::int from public.payment_settings), 0, 'a participant reads no finance setting');
reset role;
select set_config('request.jwt.claims', '{"sub":"eaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.refund_requests), 0, 'a document verifier reads no refund');
select is((select count(*)::int from public.receipts), 0, 'no receipt');
select is((select count(*)::int from public.cash_sessions), 0, 'no cash session');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok((select count(*)::int from public.refund_requests) >= 5, 'Finance reads the refunds of its events');
select ok((select count(*)::int from public.webhook_events) >= 10, 'and the raw notifications');
select ok((select count(*)::int from public.payment_journal) >= 5, 'and the journal');
reset role;

-- ---------------------------------------------------------------- D-082: a payment moves the file along
-- Nothing asked (event 2): validated at once. A paper asked and already deposited (event 1): in review. A paper asked and
-- not deposited: it stays `paid` (the p1 file above).
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex)
select ('f0000000-0000-0000-0000-0000000007' || n::text)::uuid, 'e2222222-0000-0000-0000-000000000002', 'Exemple', 'Joueur' || n,
       current_date - interval '30 years', 'male'
from generate_series(18, 19) n;
select set_config('app.registration_transition', 'on', true);
select pg_temp.reg(18, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e2', 'cccccccc-0000-0000-0000-0000000007a2', 'pending_payment', interval '10 minutes', 2000);
select pg_temp.reg(19, 'e2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000007e1', 'cccccccc-0000-0000-0000-0000000007a1', 'pending_payment', interval '10 minutes', 5000);
select set_config('app.registration_transition', 'off', true);
insert into public.documents (id, registration_id, event_id, type, status, storage_path, content_type, size_bytes, uploaded_by, delete_after) values
  ('99999999-0000-0000-0000-000000000719', 'd0000000-0000-0000-0000-000000000719', 'eeeeeeee-0000-0000-0000-0000000007e1', 'identity', 'pending',
   'e2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-000000000719/99999999-0000-0000-0000-000000000719.jpg', 'image/jpeg', 120000,
   'e2222222-0000-0000-0000-000000000002', now() + interval '40 days');
select pg_temp.pending(18);
select pg_temp.pending(19);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select decision from public.apply_webhook_event('mock', 'evt-18', (select unique_reference from public.payments where registration_id = 'd0000000-0000-0000-0000-000000000718'),
  'success', 2000, 'XAF', 'mock-18', '{}')), 'confirmed', 'a payment on a file with no paper asked is confirmed');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000718'), 'validated', 'and the file is validated at once');
select is((select reason from public.registration_status_history where registration_id = 'd0000000-0000-0000-0000-000000000718' and to_status = 'validated'),
  'no_document_required', 'for that reason');
select is((select decision from public.apply_webhook_event('mock', 'evt-19', (select unique_reference from public.payments where registration_id = 'd0000000-0000-0000-0000-000000000719'),
  'success', 5000, 'XAF', 'mock-19', '{}')), 'confirmed', 'a payment on a file whose paper was deposited first is confirmed');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-000000000719'), 'documents_review', 'and the file goes to the review of its paper');
select is((select count(*)::int from public.registration_status_history where registration_id = 'd0000000-0000-0000-0000-000000000719' and to_status = 'paid'), 1,
  'having passed through paid once');
reset role;

select * from finish();
rollback;
