-- E2: manual Airtel / Moov payment. State machine, ownership (IDOR), one transaction for one payment, no self-confirmation,
-- partial amounts, receipts (code, snapshot, voiding, never deleted), public check, RLS of the new tables.
begin;
create extension if not exists pgtap with schema extensions;
select plan(63);

insert into auth.users (id, phone) values
  ('e1000000-0000-0000-0000-0000000000e2', '24166000001'), -- P1: participant
  ('e2000000-0000-0000-0000-0000000000e2', '24166000002'), -- P2: another participant
  ('e3000000-0000-0000-0000-0000000000e2', '24166000003'), -- FIN: finance of the event, also owner of a file
  ('e4000000-0000-0000-0000-0000000000e2', '24166000004'), -- OFIN: finance of ANOTHER organization
  ('e5000000-0000-0000-0000-0000000000e2', '24166000005'); -- DOOR: door agent of the event
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000e2', 'Exemple Org E2', 'exemple-org-e2'),
  ('aaaaaaaa-0000-0000-0000-0000000000f2', 'Exemple Org E2 autre', 'exemple-org-e2-autre');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000000e2', 'aaaaaaaa-0000-0000-0000-0000000000e2', 'Exemple E2', 'exemple-e2', 'Football'),
  ('eeeeeeee-0000-0000-0000-0000000000f2', 'aaaaaaaa-0000-0000-0000-0000000000f2', 'Exemple E2 autre', 'exemple-e2-autre', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000e2', 'e3000000-0000-0000-0000-0000000000e2', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000f2', 'e4000000-0000-0000-0000-0000000000e2', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e2', 'e5000000-0000-0000-0000-0000000000e2', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000000e2', now() + interval '3 days');
-- E3 (D-133): a staff account acts only with a verified e-mail address; the test staff get one here.
update auth.users u set email = coalesce(u.email, u.id || '@staff.exemple.test'), email_confirmed_at = coalesce(u.email_confirmed_at, now())
 where exists (select 1 from public.members m where m.profile_id = u.id and m.role not in ('participant', 'door_agent'));
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000000e2', 'eeeeeeee-0000-0000-0000-0000000000e2', 'Exemple E2 adultes', 18, 40, 50, 5000);

insert into public.participants (id, account_id, first_name, last_name, birth_date, sex)
select ('f0000000-0000-0000-0000-0000000e2' || lpad(n::text, 3, '0'))::uuid,
       case when n = 2 then 'e2000000-0000-0000-0000-0000000000e2'::uuid
            when n = 9 then 'e3000000-0000-0000-0000-0000000000e2'::uuid
            else 'e1000000-0000-0000-0000-0000000000e2'::uuid end,
       'Exemple', 'Joueur' || n, current_date - interval '30 years', 'male'
from generate_series(1, 9) n;
select set_config('app.registration_transition', 'on', true);
insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, reserved_until, amount_fcfa, age_at_reference)
select ('d0000000-0000-0000-0000-0000000e2' || lpad(n::text, 3, '0'))::uuid, 'eeeeeeee-0000-0000-0000-0000000000e2',
       ('f0000000-0000-0000-0000-0000000e2' || lpad(n::text, 3, '0'))::uuid, 'cccccccc-0000-0000-0000-0000000000e2',
       case when n = 2 then 'e2000000-0000-0000-0000-0000000000e2'::uuid
            when n = 9 then 'e3000000-0000-0000-0000-0000000000e2'::uuid
            else 'e1000000-0000-0000-0000-0000000000e2'::uuid end,
       'pending_payment', case when n = 8 then now() - interval '1 minute' else now() + interval '10 minutes' end, 5000, 30
from generate_series(1, 9) n;
select set_config('app.registration_transition', 'off', true);

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated', 'aal', 'aal2')::text, true)
$$;
create function pg_temp.reg(n integer) returns uuid language sql as $$ select ('d0000000-0000-0000-0000-0000000e2' || lpad(n::text, 3, '0'))::uuid $$;
create function pg_temp.pay(n integer) returns uuid language sql as $$
  select p.id from public.payments p where p.registration_id = pg_temp.reg(n) and p.mode = 'manual' order by p.created_at desc, p.amount_fcfa desc limit 1
$$;
create function pg_temp.hash(n integer) returns text language sql as $$ select encode(extensions.digest('sender' || n, 'sha256'), 'hex') $$;

-- ---------------------------------------------------------------------
-- Pure rules
-- ---------------------------------------------------------------------
select ok(private.new_manual_reference() ~ '^ES-[0-9]{4}-[2-9A-HJKMNP-Z]{6}$', 'manual reference: ES-YYYY-XXXXXX, no ambiguous characters');
select ok(private.payment_transition_allowed('declared', 'confirmed') and private.payment_transition_allowed('needs_info', 'declared')
          and private.payment_transition_allowed('rejected', 'declared'), 'allowed manual transitions');
select is((select count(*)::int from unnest(enum_range(null::public.payment_status)) a, unnest(enum_range(null::public.payment_status)) b
            where private.payment_transition_allowed(a, b)), 16, 'sixteen moves in all: ten for the aggregator, six for the manual mode');
select ok(not private.payment_transition_allowed('awaiting_payment', 'confirmed') and not private.payment_transition_allowed('confirmed', 'declared')
          and not private.payment_transition_allowed('rejected', 'confirmed'), 'forbidden manual transitions');

-- ---------------------------------------------------------------------
-- Payment methods: only the event's finance or managers write; a participant reads the active ones of their event.
-- ---------------------------------------------------------------------
select pg_temp.as_user('e1000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select throws_ok($$ select public.set_payment_method('eeeeeeee-0000-0000-0000-0000000000e2', 'airtel', '+24177000001', 'Exemple Club', null, true) $$,
  '42501', null, 'a participant cannot publish a number');
reset role;
select pg_temp.as_user('e4000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select throws_ok($$ select public.set_payment_method('eeeeeeee-0000-0000-0000-0000000000e2', 'airtel', '+24177000001', 'Exemple Club', null, true) $$,
  '42501', null, 'finance of another organization cannot publish a number');
reset role;
select pg_temp.as_user('e3000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select throws_ok($$ select public.set_payment_method('eeeeeeee-0000-0000-0000-0000000000e2', 'airtel', '077000001', 'Exemple Club', null, true) $$,
  '22023', null, 'a number not in +241 format is refused');
select isnt(public.set_payment_method('eeeeeeee-0000-0000-0000-0000000000e2', 'airtel', '+24177000001', 'Exemple Club', 'Motif : la référence.', true), null, 'finance publishes the Airtel number');
select isnt(public.set_payment_method('eeeeeeee-0000-0000-0000-0000000000e2', 'moov', '+24162000001', 'Exemple Club', null, true), null, 'finance publishes the Moov number');
reset role;
select is((select count(*)::int from public.audit_log where action = 'payment_method.saved'), 2, 'each saved number is audited');

select pg_temp.as_user('e1000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select count(*)::int from public.payment_methods), 2, 'a participant with a file reads the two active numbers');
select throws_ok($$ insert into public.payment_methods (event_id, operator, phone_e164, beneficiary_name) values ('eeeeeeee-0000-0000-0000-0000000000e2', 'moov', '+24162000002', 'Pirate') $$,
  '42501', null, 'no direct write on payment_methods');
reset role;
select pg_temp.as_user('e4000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select count(*)::int from public.payment_methods), 0, 'a stranger reads no number');
reset role;

-- ---------------------------------------------------------------------
-- Start: owner only, one open manual payment, hold moved to the deadline.
-- ---------------------------------------------------------------------
select pg_temp.as_user('e2000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select throws_ok($$ select * from public.start_manual_payment(pg_temp.reg(1)) $$, 'P0002', null, 'another account cannot start the payment of my file (IDOR)');
reset role;
select pg_temp.as_user('e1000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select code from public.start_manual_payment(pg_temp.reg(1))), 'OK', 'the owner starts a manual payment');
select is((select code from public.start_manual_payment(pg_temp.reg(1))), 'DEJA_EN_COURS', 'a second start returns the same payment');
select is((select code from public.start_manual_payment(pg_temp.reg(8))), 'RESERVATION_EXPIREE', 'an expired hold cannot start a payment');
reset role;
select is((select status::text from public.payments where id = pg_temp.pay(1)), 'awaiting_payment', 'the payment waits');
select ok((select reserved_until > now() + interval '47 hours' from public.registrations where id = pg_temp.reg(1)), 'the seat is held until the deadline (48 h)');
select is((select count(*)::int from public.notifications where kind = 'payment.instructions' and payload ->> 'object' = pg_temp.pay(1)::text), 1, 'the participant gets the instructions in the account');
select throws_ok($$ update public.payments set status = 'confirmed' where id = pg_temp.pay(1) $$, 'P0001', null, 'the status never changes outside a transition');

-- ---------------------------------------------------------------------
-- Declare
-- ---------------------------------------------------------------------
select pg_temp.as_user('e1000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select code from public.declare_manual_payment(pg_temp.pay(1), 'orange', '+241 77 •• •• 01', pg_temp.hash(1), 'TX0001', now())), 'OPERATEUR_INVALIDE', 'an unknown operator is refused');
select is((select code from public.declare_manual_payment(pg_temp.pay(1), 'airtel', '+241 77 •• •• 01', pg_temp.hash(1), 'TX0001', now() + interval '1 day')), 'DATE_INVALIDE', 'a date in the future is refused');
select is((select code from public.declare_manual_payment(pg_temp.pay(1), 'airtel', '+241 77 •• •• 01', pg_temp.hash(1), ' tx0001 ', now() - interval '5 minutes')), 'OK', 'the owner declares the transfer');
select is((select code from public.declare_manual_payment(pg_temp.pay(1), 'airtel', '+241 77 •• •• 01', pg_temp.hash(1), 'TX0001', now())), 'DEJA_DECLARE', 'a declared payment is not declared twice');
select is((select transaction_id from public.payments where id = pg_temp.pay(1)), 'TX0001', 'the transaction id is normalised (trim, upper case)');
-- File 3 tries to reuse the same transfer.
select is((select code from public.start_manual_payment(pg_temp.reg(3))), 'OK', 'second file started');
select is((select code from public.declare_manual_payment(pg_temp.pay(3), 'airtel', '+241 77 •• •• 01', pg_temp.hash(1), 'TX0001', now())), 'TRANSACTION_DEJA_UTILISEE', 'the same transaction cannot pay two files');
reset role;
select throws_ok($$ select set_config('app.payment_transition', 'on', true);
  update public.payments set status = 'declared', operator = 'airtel', transaction_id = 'TX0001', declared_at = now() where id = pg_temp.pay(3) $$,
  '23505', null, 'the unique index refuses a reused transaction even without the function');
select is((select count(*)::int from public.notifications n join public.members m on m.profile_id = n.profile_id
            where n.kind = 'organizer.payment_declared' and m.profile_id = 'e3000000-0000-0000-0000-0000000000e2'), 1, 'finance is told a payment waits for a check');
select ok((select reserved_until > now() + interval '20 days' from public.registrations where id = pg_temp.reg(1)), 'a declared payment keeps the seat while it is checked');

-- ---------------------------------------------------------------------
-- Organizer queue and decisions
-- ---------------------------------------------------------------------
select pg_temp.as_user('e4000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select count(*)::int from public.manual_payments_to_verify()), 0, 'finance of another organization sees an empty queue');
select throws_ok($$ select * from public.verify_manual_payment(pg_temp.pay(1), 'confirm', 5000) $$, 'P0002', null, 'and cannot decide (IDOR)');
reset role;
select pg_temp.as_user('e5000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select throws_ok($$ select * from public.verify_manual_payment(pg_temp.pay(1), 'confirm', 5000) $$, 'P0002', null, 'a door agent cannot decide');
reset role;
select pg_temp.as_user('e3000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select count(*)::int from public.manual_payments_to_verify('eeeeeeee-0000-0000-0000-0000000000e2')), 1, 'finance sees the declared payment');
select is((select code from public.verify_manual_payment(pg_temp.pay(1), 'confirm', 4000)), 'MONTANT_DIFFERENT', 'a different amount needs an explicit choice');
select is((select code from public.verify_manual_payment(pg_temp.pay(1), 'reject', null, 'non')), 'MOTIF_REQUIS', 'a refusal needs a reason');
select is((select code from public.verify_manual_payment(pg_temp.pay(1), 'needs_info', null, 'Envoie la capture du SMS')), 'OK', 'finance asks for more');
reset role;
select is((select status::text from public.payments where id = pg_temp.pay(1)), 'needs_info', 'the payment needs information');
select pg_temp.as_user('e1000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select code from public.declare_manual_payment(pg_temp.pay(1), 'airtel', '+241 77 •• •• 01', pg_temp.hash(1), 'TX0001', now())), 'OK', 'the participant answers by declaring again');
reset role;
select pg_temp.as_user('e3000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select code from public.verify_manual_payment(pg_temp.pay(1), 'reject', null, 'Aucun transfert reçu sur ce numéro')), 'OK', 'finance refuses');
reset role;
select pg_temp.as_user('e1000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select code from public.declare_manual_payment(pg_temp.pay(1), 'moov', '+241 62 •• •• 01', pg_temp.hash(1), 'MV0001', now())), 'OK', 'after a refusal the participant declares the right transfer');
reset role;
select pg_temp.as_user('e3000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select decision from public.verify_manual_payment(pg_temp.pay(1), 'confirm', 5000)), 'confirmed', 'finance confirms the whole amount');
reset role;
select is((select status::text from public.registrations where id = pg_temp.reg(1)), 'validated', 'the file is paid, and validated at once (no document asked, D-082)');
select is((select count(*)::int from public.audit_log where target_id = pg_temp.pay(1)::text and action like 'payment.%'), 7, 'every move of the payment is audited');

-- Self-confirmation: FIN owns file 9.
select pg_temp.as_user('e3000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select code from public.start_manual_payment(pg_temp.reg(9))), 'OK', 'finance starts a payment for its own file');
select is((select code from public.declare_manual_payment(pg_temp.pay(9), 'moov', '+241 62 •• •• 09', pg_temp.hash(9), 'MV0009', now())), 'OK', 'and declares it');
select is((select code from public.verify_manual_payment(pg_temp.pay(9), 'confirm', 5000)), 'PROPRE_PAIEMENT', 'nobody confirms a payment of their own file');
reset role;

-- Partial: file 4 pays 3 000 of 5 000.
select pg_temp.as_user('e1000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select code from public.start_manual_payment(pg_temp.reg(4));
select code from public.declare_manual_payment(pg_temp.pay(4), 'airtel', '+241 77 •• •• 04', pg_temp.hash(1), 'TX0004', now());
reset role;
select pg_temp.as_user('e3000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select manual.same_sender from public.manual_payments_to_verify() manual where manual.payment_id = pg_temp.pay(4)), 1, 'the same sender on another file is flagged');
select is((select decision from public.verify_manual_payment(pg_temp.pay(4), 'confirm', 3000, null, true)), 'partial', 'a smaller amount, accepted, is partial');
reset role;
select is((select amount_fcfa from public.payments where registration_id = pg_temp.reg(4) and status = 'awaiting_payment'), 2000, 'the balance is a new payment of 2 000 FCFA');
select is((select status::text from public.registrations where id = pg_temp.reg(4)), 'pending_payment', 'the file is not paid yet');

-- ---------------------------------------------------------------------
-- Receipts
-- ---------------------------------------------------------------------
select is((select array_agg(number order by number) from public.receipts where event_id = 'eeeeeeee-0000-0000-0000-0000000000e2'), array[1, 2], 'receipts numbered 1, 2 without gap');
select is((select amount_fcfa from public.receipts where registration_id = pg_temp.reg(4)), 3000, 'the receipt shows what was received');
select ok((select verification_code ~ '^[2-9A-HJKMNP-Z]{12}$' and snapshot ->> 'participant' = 'Exemple Joueur1' from public.receipts where registration_id = pg_temp.reg(1)),
  'a receipt has a verification code and frozen labels');
select throws_ok($$ delete from public.receipts where registration_id = pg_temp.reg(1) $$, '42501', null, 'a receipt is never deleted');
select throws_ok($$ update public.receipts set amount_fcfa = 1 where registration_id = pg_temp.reg(1) $$, 'P0001', null, 'a receipt never changes');
select is((select valid from public.verify_receipt((select verification_code from public.receipts where registration_id = pg_temp.reg(1)))), true, 'the public check says valid');
select pg_temp.as_user('e3000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select is((select code from public.void_receipt((select id from public.receipts where registration_id = pg_temp.reg(1)), 'Erreur de saisie')), 'OK', 'finance voids a receipt with a reason');
reset role;
select is((select voided from public.verify_receipt((select verification_code from public.receipts where registration_id = pg_temp.reg(1)))), true, 'the public check then says voided');

-- RLS of proofs (no direct write) and of the queue function for anon.
set local role anon;
select throws_ok($$ select * from public.manual_payments_to_verify() $$, '42501', null, 'anon cannot read the queue');
select throws_ok($$ select * from public.verify_receipt('ABCDEFGHJKMN') $$, '42501', null, 'anon calls the receipt check only through the server');
reset role;
select pg_temp.as_user('e1000000-0000-0000-0000-0000000000e2');
set local role authenticated;
select throws_ok($$ insert into public.payment_proofs (payment_id, storage_path, content_type, size_bytes, uploaded_by)
  values (pg_temp.pay(1), 'x', 'image/png', 1, 'e1000000-0000-0000-0000-0000000000e2') $$, '42501', null, 'no direct write on payment_proofs');
reset role;

select * from finish();
rollback;
