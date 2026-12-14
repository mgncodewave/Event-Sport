-- E2: manual Airtel / Moov payment. Declared by the participant, confirmed / refused / questioned by the organizer's
-- team. Reuses the P07 payment, seat, receipt and audit machinery; this file proves the added rules.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

insert into auth.users (id, phone) values
  ('b1000000-0000-0000-0000-000000000001', '24165100001'), -- OWN: owner of files
  ('b2000000-0000-0000-0000-000000000002', '24165100002'), -- STR: stranger
  ('b3000000-0000-0000-0000-000000000003', '24165100003'), -- FIN: finance of the event
  ('b4000000-0000-0000-0000-000000000004', '24165100004'), -- OFIN: finance of another organization
  ('b5000000-0000-0000-0000-000000000005', '24165100005'); -- FOWN: finance who also owns a file
insert into public.profiles (id, phone) values
  ('b1000000-0000-0000-0000-000000000001', '+24165100001'), ('b2000000-0000-0000-0000-000000000002', '+24165100002'),
  ('b3000000-0000-0000-0000-000000000003', '+24165100003'), ('b4000000-0000-0000-0000-000000000004', '+24165100004'),
  ('b5000000-0000-0000-0000-000000000005', '+24165100005')
  on conflict (id) do update set phone = excluded.phone;
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'Exemple Org E2', 'exemple-org-e2'),
  ('aaaaaaaa-0000-0000-0000-0000000000e2', 'Exemple Org E2 autre', 'exemple-org-e2-autre');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000002e1', 'aaaaaaaa-0000-0000-0000-0000000000e1', 'Exemple E2', 'exemple-e2', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'b3000000-0000-0000-0000-000000000003', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'b5000000-0000-0000-0000-000000000005', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e2', 'b4000000-0000-0000-0000-000000000004', 'finance', null, null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000002a1', 'eeeeeeee-0000-0000-0000-0000000002e1', 'Exemple E2 adultes', 18, 40, 50, 5000);
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex)
select ('f0000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid,
       case when n = 6 then 'b5000000-0000-0000-0000-000000000005'::uuid else 'b1000000-0000-0000-0000-000000000001'::uuid end,
       'Exemple', 'Joueur' || n, current_date - interval '30 years', 'male'
from generate_series(1, 6) n;
create function pg_temp.reg(n integer, p_owner uuid) returns void language sql as $$
  insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, reserved_until, amount_fcfa, age_at_reference)
  values (('d0000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid, 'eeeeeeee-0000-0000-0000-0000000002e1',
          ('f0000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid, 'cccccccc-0000-0000-0000-0000000002a1', p_owner,
          'pending_payment', now() + interval '10 minutes', 5000, 30)
$$;
select set_config('app.registration_transition', 'on', true);
select pg_temp.reg(g, 'b1000000-0000-0000-0000-000000000001') from generate_series(1, 5) g;
select pg_temp.reg(6, 'b5000000-0000-0000-0000-000000000005');
select set_config('app.registration_transition', 'off', true);
create function pg_temp.rid(n integer) returns uuid language sql as $$ select ('d0000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.as_user(p_id text, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"' || p_id || '","role":"authenticated","aal":"' || p_aal || '"}', true)
$$;
create temp table out (k text primary key, v text);
grant all on out to public;

-- Payment methods: staff of the event only.
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000002', 'aal2');
select throws_ok($$ select public.save_payment_method('eeeeeeee-0000-0000-0000-0000000002e1', 'airtel', '+241 07 00 00 00', 'Exemple', null, true) $$, '42501', 'forbidden', 'a stranger cannot set the payment numbers');
select pg_temp.as_user('b4000000-0000-0000-0000-000000000004', 'aal2');
select throws_ok($$ select public.save_payment_method('eeeeeeee-0000-0000-0000-0000000002e1', 'airtel', '+241 07 00 00 00', 'Exemple', null, true) $$, '42501', 'forbidden', 'nor finance of another organization');
select pg_temp.as_user('b3000000-0000-0000-0000-000000000003', 'aal2');
select lives_ok($$ select public.save_payment_method('eeeeeeee-0000-0000-0000-0000000002e1', 'airtel', '+241 07 00 00 00', 'Exemple Asso', 'Mets ton nom en référence.', true) $$, 'finance of the event can');
select is((select count(*)::integer from public.payment_methods), 1, 'one method saved');

-- Declaration.
select pg_temp.as_user('b2000000-0000-0000-0000-000000000002');
select throws_ok($$ select * from public.declare_manual_payment(pg_temp.rid(1), 'airtel', 'MP2612ABC123', '+241 07 •• •• 45', null) $$, 'P0002', 'not_found', 'a stranger cannot declare for another person''s file');
select pg_temp.as_user('b1000000-0000-0000-0000-000000000001');
select is((select code from public.declare_manual_payment(pg_temp.rid(1), 'moov', 'MP2612ABC123', null, null)), 'MODE_INDISPONIBLE', 'no moov number set: refused');
select is((select code from public.declare_manual_payment(pg_temp.rid(1), 'airtel', 'ab', null, null)), 'TRANSACTION_INVALIDE', 'a malformed transaction id is refused');
select throws_ok($$ select * from public.declare_manual_payment(pg_temp.rid(1), 'airtel', 'MP2612ABC123', null, 'd0000000-other/x.png') $$, '22023', 'invalid_proof_path', 'a proof path outside the file is refused');
insert into out select 'p1', (select payment_id::text from public.declare_manual_payment(pg_temp.rid(1), 'airtel', 'mp2612abc123', '+241 07 •• •• 45', pg_temp.rid(1)::text || '/proof.png'));
select ok((select v from out where k = 'p1') is not null, 'a declaration creates a payment');
select is((select code from public.declare_manual_payment(pg_temp.rid(1), 'airtel', 'MP2612ZZZ999', null, null)), 'DEJA_EN_COURS', 'a second declaration for the same file is refused');
select is((select code from public.declare_manual_payment(pg_temp.rid(2), 'airtel', 'MP2612ABC123', null, null)), 'TRANSACTION_DEJA_UTILISEE', 'the same transaction cannot pay two files (any case)');
reset role;
select is((select amount_fcfa from public.payments where id = (select v::uuid from out where k = 'p1')), 5000, 'the amount is the server''s figure');
select is((select provider from public.payments where id = (select v::uuid from out where k = 'p1')), 'manual', 'provider is manual');
select is((select status::text from public.payments where id = (select v::uuid from out where k = 'p1')), 'pending', 'payment is pending');
select ok((select reserved_until > now() + interval '70 hours' from public.registrations where id = pg_temp.rid(1)), 'the seat is kept while the organizer checks');
select is((select count(*)::integer from public.audit_log where action = 'manual_payment.declared'), 1, 'the declaration is audited');
select is((select count(*)::integer from public.notifications where profile_id = 'b3000000-0000-0000-0000-000000000003' and kind = 'inapp.organizer.payment_declared'), 1, 'finance is notified');

-- Visibility.
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000002');
select is((select count(*)::integer from public.manual_payments), 0, 'a stranger sees no declaration');
select is(public.manual_payment_proof_path((select v::uuid from out where k = 'p1')), null, 'nor the proof path');
select pg_temp.as_user('b1000000-0000-0000-0000-000000000001');
select is((select count(*)::integer from public.manual_payments), 1, 'the owner sees theirs');
select throws_ok($$ select * from public.review_manual_payment((select v::uuid from out where k = 'p1'), 'confirm', null) $$, '42501', 'forbidden', 'the owner cannot confirm their own payment');
select pg_temp.as_user('b4000000-0000-0000-0000-000000000004', 'aal2');
select throws_ok($$ select * from public.manual_payments_queue('eeeeeeee-0000-0000-0000-0000000002e1') $$, '42501', 'forbidden', 'finance of another organization has no queue');

-- Organizer decisions.
select pg_temp.as_user('b3000000-0000-0000-0000-000000000003', 'aal2');
select is((select count(*)::integer from public.manual_payments_queue('eeeeeeee-0000-0000-0000-0000000002e1')), 1, 'the team sees the queue');
select is(public.manual_payment_proof_path((select v::uuid from out where k = 'p1')) is not null, true, 'and the proof path');
select is((select code from public.review_manual_payment((select v::uuid from out where k = 'p1'), 'needs_info', null)), 'MOTIF_REQUIS', 'asking for information needs a reason');
select is((select ok from public.review_manual_payment((select v::uuid from out where k = 'p1'), 'needs_info', 'La capture est illisible.')), true, 'information requested');
select is((select state from public.manual_payments where payment_id = (select v::uuid from out where k = 'p1')), 'needs_info', 'state needs_info');
select is((select code from public.review_manual_payment((select v::uuid from out where k = 'p1'), 'confirm', null)), 'DEJA_TRAITE', 'a payment waiting for information cannot be confirmed yet');
select pg_temp.as_user('b2000000-0000-0000-0000-000000000002');
select throws_ok($$ select * from public.complete_manual_payment((select v::uuid from out where k = 'p1'), 'MP2612ABC123', null) $$, 'P0002', 'not_found', 'only the declarer completes');
select pg_temp.as_user('b1000000-0000-0000-0000-000000000001');
select is((select ok from public.complete_manual_payment((select v::uuid from out where k = 'p1'), 'MP2612NEW456', pg_temp.rid(1)::text || '/proof2.png')), true, 'the participant completes');
select pg_temp.as_user('b3000000-0000-0000-0000-000000000003', 'aal2');
select is((select ok from public.review_manual_payment((select v::uuid from out where k = 'p1'), 'confirm', null)), true, 'the organizer confirms');
reset role;
select is((select status::text from public.registrations where id = pg_temp.rid(1)), 'validated', 'the file moves on (no paper asked: validated)');
select is((select status::text from public.payments where id = (select v::uuid from out where k = 'p1')), 'confirmed', 'payment confirmed');
select is((select count(*)::integer from public.receipts where payment_id = (select v::uuid from out where k = 'p1') and verification_code ~ '^[0-9a-f]{12}$'), 1, 'a numbered receipt with a verification code exists');
set local role authenticated;
select pg_temp.as_user('b3000000-0000-0000-0000-000000000003', 'aal2');
select is((select code from public.review_manual_payment((select v::uuid from out where k = 'p1'), 'reject', 'Erreur.')), 'DEJA_TRAITE', 'a decision is final');

-- Rejection keeps the transaction id used; own payment cannot be self-validated.
select pg_temp.as_user('b1000000-0000-0000-0000-000000000001');
insert into out select 'p3', (select payment_id::text from public.declare_manual_payment(pg_temp.rid(3), 'airtel', 'MP2612REJ789', null, null));
select pg_temp.as_user('b3000000-0000-0000-0000-000000000003', 'aal2');
select is((select ok from public.review_manual_payment((select v::uuid from out where k = 'p3'), 'reject', 'Montant différent.')), true, 'the organizer refuses');
select is((select status::text from public.payments where id = (select v::uuid from out where k = 'p3')), 'failed', 'payment failed');
select pg_temp.as_user('b1000000-0000-0000-0000-000000000001');
select is((select code from public.declare_manual_payment(pg_temp.rid(3), 'airtel', 'MP2612REJ789', null, null)), 'TRANSACTION_DEJA_UTILISEE', 'a refused transaction id cannot be sent again');
select pg_temp.as_user('b5000000-0000-0000-0000-000000000005', 'aal2');
insert into out select 'p6', (select payment_id::text from public.declare_manual_payment(pg_temp.rid(6), 'airtel', 'MP2612OWN006', null, null));
select is((select code from public.review_manual_payment((select v::uuid from out where k = 'p6'), 'confirm', null)), 'AUTO_VALIDATION_INTERDITE', 'nobody confirms their own declaration');
reset role;

-- Receipt check: service role only.
select is((select count(*)::integer from public.verify_receipt((select verification_code from public.receipts limit 1))), 1, 'service role can verify a receipt');
set local role anon;
select throws_ok($$ select * from public.verify_receipt('abcdef012345') $$, '42501', null, 'anon cannot call the check directly');
reset role;
select * from finish();
rollback;
