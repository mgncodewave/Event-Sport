-- P10: notifications outbox. Queued in the business transaction, once per fact (replay key), to the right person (RG-17 a
-- minor never reaches a number of their own), promotions only with consent and never about a minor (RG-15, RG-16), reminders
-- by query, retries with growing waits then an e-mail takes over, the journal holds no recipient and no text.
begin;
create extension if not exists pgtap with schema extensions;
select plan(68);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email := coalesce(new.email, new.id || '@staff.exemple.test'); new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone, email) values
  ('e1111111-0000-0000-0000-000000000001', '24166300001', 'owner@exemple.test'), -- OWN: adult account, parent of a child
  ('e2222222-0000-0000-0000-000000000002', '24166300002', null),                 -- GRD: guardian of the child
  ('e3333333-0000-0000-0000-000000000003', '24166300003', null),                 -- KID: a minor with an account of their own
  ('e4444444-0000-0000-0000-000000000004', '24166300004', null),                 -- COM: communication role
  ('e5555555-0000-0000-0000-000000000005', '24166300005', null),                 -- STR: stranger
  ('e6666666-0000-0000-0000-000000000006', '24166300006', null);                 -- NOP: adult with no phone on the profile
insert into public.profiles (id, phone, email) values
  ('e1111111-0000-0000-0000-000000000001', '+24166300001', 'owner@exemple.test'),
  ('e2222222-0000-0000-0000-000000000002', '+24166300002', null),
  ('e3333333-0000-0000-0000-000000000003', '+24166300003', null),
  ('e6666666-0000-0000-0000-000000000006', null, null)
  on conflict (id) do update set phone = excluded.phone, email = excluded.email;
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'Exemple Org P10', 'exemple-org-p10');
insert into public.events (id, organization_id, name, slug, sport, venue) values
  ('eeeeeeee-0000-0000-0000-000000000a01', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'Exemple P10', 'exemple-p10', 'Football', 'Stade Exemple'),
  ('eeeeeeee-0000-0000-0000-000000000a02', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'Exemple P10 autre', 'exemple-p10-autre', 'Football', 'Salle Exemple');
insert into public.event_sessions (id, event_id, name, starts_at, ends_at, position) values
  ('55555555-0000-0000-0000-000000000a01', 'eeeeeeee-0000-0000-0000-000000000a01', 'Samedi', timestamptz '2027-03-13 10:00+01', timestamptz '2027-03-13 14:00+01', 0),
  ('55555555-0000-0000-0000-000000000a02', 'eeeeeeee-0000-0000-0000-000000000a02', 'Samedi', timestamptz '2027-03-13 10:00+01', timestamptz '2027-03-13 14:00+01', 0);
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'e4444444-0000-0000-0000-000000000004', 'communication', 'eeeeeeee-0000-0000-0000-000000000a01', null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-000000000a01', 'eeeeeeee-0000-0000-0000-000000000a01', 'Exemple P10 tous', 5, 80, 500, 0),
  ('cccccccc-0000-0000-0000-000000000a02', 'eeeeeeee-0000-0000-0000-000000000a02', 'Exemple P10 autre', 5, 80, 500, 0);

-- Participants: 1 adult (OWN, self), 2 child of OWN with GRD as guardian, 3 minor with an account of their own and no
-- guardian, 4 adult registered by OWN for someone else, 5 adult with no phone on the account.
insert into public.participants (id, account_id, profile_id, first_name, last_name, birth_date, sex) values
  ('f0000000-0000-0000-0000-000000000a01', 'e1111111-0000-0000-0000-000000000001', 'e1111111-0000-0000-0000-000000000001', 'Exemple', 'Adulte', current_date - interval '30 years', 'male'),
  ('f0000000-0000-0000-0000-000000000a02', 'e1111111-0000-0000-0000-000000000001', null, 'Exemple', 'Enfant', current_date - interval '12 years', 'male'),
  ('f0000000-0000-0000-0000-000000000a03', 'e3333333-0000-0000-0000-000000000003', 'e3333333-0000-0000-0000-000000000003', 'Exemple', 'Ado', current_date - interval '15 years', 'female'),
  ('f0000000-0000-0000-0000-000000000a04', 'e1111111-0000-0000-0000-000000000001', null, 'Exemple', 'Tiers', current_date - interval '25 years', 'male'),
  ('f0000000-0000-0000-0000-000000000a05', 'e6666666-0000-0000-0000-000000000006', 'e6666666-0000-0000-0000-000000000006', 'Exemple', 'SansTel', current_date - interval '28 years', 'male');
insert into public.guardian_links (guardian_id, participant_id, relationship, consent_at, status, verified_by, verified_at) values
  ('e2222222-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000a02', 'mother', now(), 'verified', 'e4444444-0000-0000-0000-000000000004', now());

create function pg_temp.reg(n integer, p_event uuid, p_category uuid) returns void
language sql as $$
  insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, reserved_until, amount_fcfa, age_at_reference, consent_participation_at)
  select ('d0000000-0000-0000-0000-000000000a' || lpad(n::text, 2, '0'))::uuid, p_event,
         ('f0000000-0000-0000-0000-000000000a' || lpad(n::text, 2, '0'))::uuid, p_category, x.account_id, 'draft', null, 0, 30, now()
    from public.participants x where x.id = ('f0000000-0000-0000-0000-000000000a' || lpad(n::text, 2, '0'))::uuid
$$;
create function pg_temp.go(n integer, p_to text) returns void
language sql as $$
  select private.transition_registration(('d0000000-0000-0000-0000-000000000a' || lpad(n::text, 2, '0'))::uuid, p_to::public.registration_status, 'test',
    case when p_to in ('pending_payment', 'reserved_cash') then now() + interval '10 minutes' end)
$$;
create function pg_temp.rid(n integer) returns uuid language sql as $$ select ('d0000000-0000-0000-0000-000000000a' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.ob(p_kind text, n integer, p_channel text) returns bigint language sql as $$
  select count(*) from public.notification_outbox where kind = p_kind and registration_id = pg_temp.rid(n) and channel = p_channel::public.notification_channel
$$;

select pg_temp.reg(n, 'eeeeeeee-0000-0000-0000-000000000a01', 'cccccccc-0000-0000-0000-000000000a01') from generate_series(1, 5) n;

-- ---------------------------------------------------------------- A: seat reserved, replay, recipients
select pg_temp.go(1, 'pending_payment');
select is(pg_temp.ob('seat.reserved', 1, 'sms'), 1::bigint, 'a reserved seat queues an SMS');
select is(pg_temp.ob('seat.reserved', 1, 'email'), 1::bigint, 'and an e-mail');
select is((select audience from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(1) and channel = 'sms'), 'self',
  'an adult writing for themselves is addressed informally');
select is((select vars ->> 'event' from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(1) and channel = 'sms'), 'Exemple P10',
  'the variables carry the event name (never typed into a template)');
select is((select vars ->> 'venue' from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(1) and channel = 'sms'), 'Stade Exemple',
  'and the place');
select is(private.queue_notification('seat.reserved', (select object_key from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(1) and channel = 'sms'),
  pg_temp.rid(1), '{}'::jsonb, array['sms', 'email']::text[], true, false), 0, 'the same fact replayed queues nothing (idempotence)');
select is((select count(*) from public.notifications where profile_id = 'e1111111-0000-0000-0000-000000000001' and kind = 'seat.reserved'), 1::bigint,
  'the message is also readable in the participant space, once');

-- RG-17: the child's file reaches the guardian, never the account that holds the child's number or an own phone
select pg_temp.go(2, 'pending_payment');
select is((select recipient_id from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(2) and channel = 'sms'),
  'e2222222-0000-0000-0000-000000000002'::uuid, 'a message about a child goes to the verified guardian (RG-17)');
select is((select audience from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(2) and channel = 'sms'), 'guardian',
  'in the formal voice');
select is((select vars ->> 'person' from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(2) and channel = 'sms'), 'Exemple',
  'naming the child');
select pg_temp.go(3, 'pending_payment');
select is((select count(*) from public.notification_outbox where registration_id = pg_temp.rid(3)), 0::bigint,
  'a minor with an account of their own and no guardian: nothing is sent to their number (RG-17)');
select pg_temp.go(4, 'pending_payment');
select is((select audience from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(4) and channel = 'sms'), 'guardian',
  'an adult registered by someone else: the account holder is addressed formally');
select pg_temp.go(5, 'pending_payment');
select is((select skipped_reason from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(5) and channel = 'sms'), 'no_phone',
  'no phone on the account: the SMS is recorded as skipped, not lost silently');
select is((select count(*) from public.notification_outbox where registration_id = pg_temp.rid(5) and status = 'skipped' and vars = '{}'::jsonb), 2::bigint,
  'skipped rows keep no variables');

-- ---------------------------------------------------------------- B: payment facts and registration steps
select pg_temp.go(1, 'paid');
select private.notify_registration_owner(pg_temp.rid(1), 'payment.confirmed', jsonb_build_object('payment_id', gen_random_uuid()));
select is((select count(*) from public.notification_outbox where kind = 'payment.confirmed'), 0::bigint, 'a payment notice naming an unknown payment queues nothing');

insert into public.payments (id, registration_id, event_id, mode, operator, amount_fcfa, status, expires_at, provider, created_by)
values ('99999999-0000-0000-0000-000000000a01', pg_temp.rid(1), 'eeeeeeee-0000-0000-0000-000000000a01', 'mobile_money', 'airtel', 5000, 'pending', now() + interval '1 hour', 'mock', 'e1111111-0000-0000-0000-000000000001');
select private.notify_registration_owner(pg_temp.rid(1), 'payment.confirmed', jsonb_build_object('payment_id', '99999999-0000-0000-0000-000000000a01'));
select is(pg_temp.ob('payment.confirmed', 1, 'sms'), 1::bigint, 'a confirmed payment queues an SMS');
select is(pg_temp.ob('payment.confirmed', 1, 'email'), 1::bigint, 'and an e-mail');
select is((select (vars ->> 'amount')::int from public.notification_outbox where kind = 'payment.confirmed' and registration_id = pg_temp.rid(1) and channel = 'sms'), 5000,
  'the amount comes from the payment');
select private.notify_registration_owner(pg_temp.rid(1), 'payment.confirmed', jsonb_build_object('payment_id', '99999999-0000-0000-0000-000000000a01'));
select is((select count(*) from public.notification_outbox where kind = 'payment.confirmed'), 2::bigint, 'a replayed payment fact still gives one SMS and one e-mail');
select private.notify_registration_owner(pg_temp.rid(1), 'payment.failed', jsonb_build_object('payment_id', '99999999-0000-0000-0000-000000000a01'));
select is(pg_temp.ob('payment.failed', 1, 'sms'), 1::bigint, 'a failed payment queues an SMS');
select is(pg_temp.ob('payment.failed', 1, 'email'), 0::bigint, 'and no e-mail');

select pg_temp.go(1, 'documents_review');
select is(pg_temp.ob('registration.received', 1, 'sms'), 1::bigint, 'documents received: an SMS');
insert into public.documents (id, registration_id, event_id, type, status, storage_path, content_type, size_bytes, uploaded_by, delete_after)
values ('dddddddd-0000-0000-0000-000000000a01', pg_temp.rid(1), 'eeeeeeee-0000-0000-0000-000000000a01', 'identity', 'pending', 'e1/a/x.jpg', 'image/jpeg', 1000,
        'e1111111-0000-0000-0000-000000000001', now() + interval '60 days');
update public.documents set status = 'rejected', rejection_code = 'unreadable', verified_by = 'e4444444-0000-0000-0000-000000000004', verified_at = now()
 where id = 'dddddddd-0000-0000-0000-000000000a01';
select is(pg_temp.ob('documents.refused', 1, 'sms'), 1::bigint, 'a refused document queues an SMS');
select is(pg_temp.ob('documents.refused', 1, 'email'), 1::bigint, 'and an e-mail');
select is((select vars ->> 'reason' from public.notification_outbox where kind = 'documents.refused' and registration_id = pg_temp.rid(1) and channel = 'sms'), 'unreadable',
  'the reason travels with the message');
select pg_temp.go(1, 'validated');
select is(pg_temp.ob('registration.validated', 1, 'sms'), 1::bigint, 'a validated file queues an SMS');

-- ---------------------------------------------------------------- C: reminders by query
update public.event_sessions set starts_at = timestamptz '2027-03-13 10:00+01', ends_at = timestamptz '2027-03-13 14:00+01' where id = '55555555-0000-0000-0000-000000000a01';
update public.events set status = 'public' where id = 'eeeeeeee-0000-0000-0000-000000000a01';
select is(public.notifications_queue_reminders(timestamptz '2027-03-12 09:00+01'), 1, 'D-1 at 09:00: the validated file gets its reminder (the others are not due yet)');
select is(pg_temp.ob('reminder.j1', 1, 'sms'), 1::bigint, 'the reminder is the J-1 one');
select is(public.notifications_queue_reminders(timestamptz '2027-03-12 09:30+01'), 0, 'run again: nothing more (replay key)');
select is(public.notifications_queue_reminders(timestamptz '2027-03-12 23:00+01'), 0, 'after 20:00 nothing leaves');
select is(public.notifications_queue_reminders(timestamptz '2027-03-11 09:00+01'), 3, 'D-2: unfinished files (3 waiting on payment: 2 adults of the account and the guardian case) get the J-3 reminder');
select is((select vars ->> 'missing' from public.notification_outbox where kind = 'reminder.j3' and registration_id = pg_temp.rid(4) and channel = 'sms'), 'payment', 'it says what is missing');
select is(public.notifications_queue_reminders(timestamptz '2027-03-07 09:00+01'), 3, 'D-6: unfinished files get the J-7 reminder, a slot of its own');

-- ---------------------------------------------------------------- D: promotions (RG-15, RG-16)
select is(private.queue_notification('promo.test', 'p1', pg_temp.rid(1), '{}'::jsonb, array['sms']::text[], false, false), 1,
  'a promotion is recorded');
select is((select skipped_reason from public.notification_outbox where kind = 'promo.test' and object_key = 'p1'), 'no_consent', 'but skipped without consent');
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ select public.set_promotional_consent(true) $$, 'the account consents in one call');
reset role;
select is(private.queue_notification('promo.test', 'p2', pg_temp.rid(1), '{}'::jsonb, array['sms']::text[], false, false), 1, 'a promotion after consent');
select is((select status::text from public.notification_outbox where kind = 'promo.test' and object_key = 'p2'), 'queued', 'is queued');
select private.queue_notification('promo.test', 'p3', pg_temp.rid(2), '{}'::jsonb, array['sms']::text[], false, false);
select is((select skipped_reason from public.notification_outbox where kind = 'promo.test' and object_key = 'p3'), 'minor_data_rg15',
  'a promotion about a minor never leaves (RG-15), even with consent');
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ select public.set_promotional_consent(false) $$, 'and withdraws in one call');
reset role;
create temp table promo_claim as select * from public.notifications_claim(200);
select is((select count(*) from promo_claim where kind = 'promo.test'), 0::bigint, 'a queued promotion is dropped at sending time once consent is withdrawn');
update public.notification_outbox set locked_until = null;
select is((select skipped_reason from public.notification_outbox where kind = 'promo.test' and object_key = 'p2'), 'no_consent', 'and recorded as skipped');

-- ---------------------------------------------------------------- E: claim, send, retry, fail
create temp table claimed as select * from public.notifications_claim(500);
select ok((select count(*) from claimed) > 5, 'the worker claims the due rows');
select ok((select bool_and(phone is not null or email is not null) from claimed), 'with the address read from the profile at that moment');
select is((select count(*) from public.notifications_claim(500)), 0::bigint, 'a second worker finds nothing: the rows are locked');

select is(public.notifications_mark((select id from claimed where kind = 'seat.reserved' and channel = 'sms' and registration_id = pg_temp.rid(1)), 'sent'), 'sent', 'a sent row closes');
select is((select vars from public.notification_outbox where kind = 'seat.reserved' and registration_id = pg_temp.rid(1) and channel = 'sms'), '{}'::jsonb,
  'and its variables are erased');
select is(public.notifications_mark((select id from claimed where kind = 'seat.reserved' and channel = 'sms' and registration_id = pg_temp.rid(1)), 'sent'), 'ignored', 'closing twice changes nothing');

create temp table victim as select id from claimed where kind = 'registration.received' and registration_id = pg_temp.rid(1) and channel = 'sms';
select is(public.notifications_mark((select id from victim), 'retry', 'provider_down'), 'retry', 'a failed send is retried');
select ok((select next_attempt_at > now() + interval '90 seconds' from public.notification_outbox where id = (select id from victim)), 'after a growing wait');
select is((select count(*) from public.notifications_claim(500) where id = (select id from victim)), 0::bigint, 'and not before');
update public.notification_outbox set next_attempt_at = now(), locked_until = null where id = (select id from victim);
select public.notifications_mark((select id from victim), 'retry', 'provider_down');
select public.notifications_mark((select id from victim), 'retry', 'provider_down');
select public.notifications_mark((select id from victim), 'retry', 'provider_down');
select is(public.notifications_mark((select id from victim), 'retry', 'provider_down'), 'failed', 'the fifth failure closes the row as failed');
select is((select count(*) from public.notification_outbox where kind = 'registration.received' and registration_id = pg_temp.rid(1) and channel = 'email' and status = 'queued'), 1::bigint,
  'and an e-mail takes over (the account has an address)');
select is((select count(*) from public.notifications where profile_id = 'e4444444-0000-0000-0000-000000000004' and kind = 'notification.failed'), 1::bigint,
  'the communication team is alerted');
select is(public.notifications_mark(gen_random_uuid(), 'sent'), 'ignored', 'an unknown row is ignored');
select throws_ok($$ select public.notifications_mark((select id from public.notification_outbox where status = 'queued' limit 1), 'bogus') $$, '22023', 'invalid_result', 'an unknown result is refused');

-- ---------------------------------------------------------------- F: event changes and cancellation
create function pg_temp.byown(p_kind text, p_channel text) returns bigint language sql as $$
  select count(*) from public.notification_outbox where kind = p_kind and recipient_id = 'e1111111-0000-0000-0000-000000000001' and channel = p_channel::public.notification_channel
$$;
select is(pg_temp.byown('event.changed', 'sms'), 0::bigint, 'nothing about a change yet');
update public.events set venue = 'Nouveau stade' where id = 'eeeeeeee-0000-0000-0000-000000000a01';
select is(pg_temp.byown('event.changed', 'sms'), 1::bigint, 'a change of place tells the registered people, one message per person even with two files');
select is((select vars ->> 'venue' from public.notification_outbox where kind = 'event.changed' and recipient_id = 'e1111111-0000-0000-0000-000000000001' and channel = 'sms'), 'Nouveau stade', 'with the new place');
update public.event_sessions set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = '55555555-0000-0000-0000-000000000a01';
select is(pg_temp.byown('event.changed', 'sms'), 1::bigint, 'a change of time in the same transaction adds no second message');
update public.events set status = 'cancelled', cancelled_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000a01';
select is(pg_temp.byown('event.cancelled', 'sms'), 1::bigint, 'a cancellation reaches every registered person (SMS)');
select is(pg_temp.byown('event.cancelled', 'email'), 1::bigint, '(and e-mail)');

-- ---------------------------------------------------------------- G: access
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.notification_outbox $$, '42501', null, 'a signed-in user cannot read the outbox');
select throws_ok($$ select * from public.notification_journal('eeeeeeee-0000-0000-0000-000000000a01') $$, '42501', 'forbidden', 'nor the journal');
select throws_ok($$ select * from public.notifications_claim(10) $$, '42501', null, 'nor claim messages');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok((select count(*) from public.notification_journal('eeeeeeee-0000-0000-0000-000000000a01')) > 0, 'the communication role reads the journal');
select ok((select bool_and(to_jsonb(j) ?& array['kind', 'channel', 'status'] and not (to_jsonb(j) ? 'recipient_id') and not (to_jsonb(j) ? 'vars'))
             from public.notification_journal('eeeeeeee-0000-0000-0000-000000000a01') j), 'which carries no recipient and no text');
select throws_ok($$ select * from public.notification_journal('eeeeeeee-0000-0000-0000-000000000a02') $$, '42501', 'forbidden', 'only for its own event');
reset role;
select * from finish();
rollback;
