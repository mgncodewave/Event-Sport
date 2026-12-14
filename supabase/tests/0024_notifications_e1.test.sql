-- Lot E1, phase E1: in-app notifications and e-mails by preference. One entry point (private.notify), once per fact,
-- each account reads only its own rows, the outbox stays closed to every client role, security and payment e-mails cannot
-- be turned off, organizer e-mails are grouped per 15 minutes, a message that gives up is written in audit_log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

insert into auth.users (id, phone, email) values
  ('e7111111-0000-0000-0000-000000000001', '24166400001', 'adulte-e1@exemple.test'),   -- PAR: participant account
  ('e7222222-0000-0000-0000-000000000002', '24166400002', 'autre-e1@exemple.test'),    -- OTH: another account
  ('e7333333-0000-0000-0000-000000000003', null, 'organisateur-e1@exemple.test'),      -- MGR: event manager
  ('e7444444-0000-0000-0000-000000000004', null, 'verif-e1@exemple.test');             -- VER: document verifier
insert into public.profiles (id, phone, email) values
  ('e7111111-0000-0000-0000-000000000001', '+24166400001', 'adulte-e1@exemple.test'),
  ('e7222222-0000-0000-0000-000000000002', '+24166400002', 'autre-e1@exemple.test'),
  ('e7333333-0000-0000-0000-000000000003', null, 'organisateur-e1@exemple.test'),
  ('e7444444-0000-0000-0000-000000000004', null, 'verif-e1@exemple.test')
  on conflict (id) do update set phone = excluded.phone, email = excluded.email;
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000e1', 'Exemple Org E1', 'exemple-org-e1');
insert into public.events (id, organization_id, name, slug, sport, venue) values
  ('eeeeeeee-0000-0000-0000-000000000e01', 'aaaaaaaa-0000-0000-0000-0000000000e1', 'Exemple E1 <b>gras</b>', 'exemple-e1', 'Football', 'Stade Exemple');
insert into public.event_sessions (id, event_id, name, starts_at, ends_at, position) values
  ('55555555-0000-0000-0000-000000000e01', 'eeeeeeee-0000-0000-0000-000000000e01', 'Samedi', timestamptz '2027-03-13 10:00+01', timestamptz '2027-03-13 14:00+01', 0);
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'e7333333-0000-0000-0000-000000000003', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'e7444444-0000-0000-0000-000000000004', 'document_verifier', 'eeeeeeee-0000-0000-0000-000000000e01', null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-000000000e01', 'eeeeeeee-0000-0000-0000-000000000e01', 'Exemple E1 tous', 5, 80, 1, 0);
insert into public.participants (id, account_id, profile_id, first_name, last_name, birth_date, sex) values
  ('f0000000-0000-0000-0000-000000000e01', 'e7111111-0000-0000-0000-000000000001', 'e7111111-0000-0000-0000-000000000001', 'Exemple', 'Adulte', current_date - interval '30 years', 'male');

create function pg_temp.inapp(p_profile text, p_kind text) returns bigint language sql as $$
  select count(*) from public.notifications where profile_id = p_profile::uuid and kind = p_kind
$$;
create function pg_temp.mails(p_profile text, p_kind text) returns bigint language sql as $$
  select count(*) from public.notification_outbox where recipient_id = p_profile::uuid and kind = p_kind and channel = 'email'
$$;
create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', 'aal1')::text, true)
$$;

-- ---------------------------------------------------------------- A: tables closed by default
select ok((select relrowsecurity from pg_class where oid = 'public.notification_channel_preferences'::regclass), 'preferences: RLS on');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'),
  'notifications are published to Realtime (the RLS of the table filters what each account hears)');

-- ---------------------------------------------------------------- B: one entry point, once per fact
select private.notify('e7111111-0000-0000-0000-000000000001', 'security.login', 'login-1', '{}'::jsonb);
select private.notify('e7111111-0000-0000-0000-000000000001', 'security.login', 'login-1', '{}'::jsonb);
select is(pg_temp.inapp('e7111111-0000-0000-0000-000000000001', 'security.login'), 1::bigint, 'a replayed fact gives one in-app notification');
select is(pg_temp.mails('e7111111-0000-0000-0000-000000000001', 'security.login'), 1::bigint, 'and one e-mail');
select private.notify('e7222222-0000-0000-0000-000000000002', 'security.login', 'login-2', '{}'::jsonb);

-- ---------------------------------------------------------------- C: each account reads its own rows only
select pg_temp.as_user('e7222222-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*) from public.notifications where profile_id = 'e7111111-0000-0000-0000-000000000001'), 0::bigint,
  'an account never sees the notification of another');
select is((select count(*) from public.notifications), 1::bigint, 'it sees its own');
update public.notifications set read_at = now() where profile_id = 'e7111111-0000-0000-0000-000000000001';
reset role;
select is((select count(*) from public.notifications where profile_id = 'e7111111-0000-0000-0000-000000000001' and read_at is not null), 0::bigint,
  'and cannot mark the notification of another as read');
set local role authenticated;
select throws_ok($$ update public.notifications set kind = 'x' $$, '42501', null, 'only read_at can change');
select throws_ok($$ insert into public.notifications (profile_id, kind, payload) values ('e7222222-0000-0000-0000-000000000002', 'x', '{}') $$,
  '42501', null, 'no direct insert from the client');
select throws_ok($$ select count(*) from public.notification_outbox $$, '42501', null, 'the outbox is closed to signed-in accounts');
select throws_ok($$ insert into public.notification_channel_preferences (profile_id, category, email) values ('e7222222-0000-0000-0000-000000000002', 'event', false) $$,
  '42501', null, 'preferences are not written directly');
select throws_ok($$ select public.notify_profile('e7222222-0000-0000-0000-000000000002', 'security.login', 'forged') $$, '42501', null,
  'an account cannot raise a notification');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.notification_outbox $$, '42501', null, 'the outbox is closed to anonymous visitors');
select throws_ok($$ select count(*) from public.notification_channel_preferences $$, '42501', null, 'so are the preferences');
reset role;

-- ---------------------------------------------------------------- D: preferences
select pg_temp.as_user('e7111111-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.set_notification_preference('security', true, false) $$, '22023', 'mandatory_channel', 'security e-mails cannot be turned off');
select throws_ok($$ select public.set_notification_preference('payment', false, true) $$, '22023', 'mandatory_channel', 'nor payment messages');
select lives_ok($$ select public.set_notification_preference('event', true, false) $$, 'event e-mails can be turned off');
select lives_ok($$ select public.set_notification_preference('reminder', false, false) $$, 'reminders can be turned off entirely');
select is((select count(*) from public.notification_channel_preferences), 2::bigint, 'the account reads its preferences');
reset role;
select pg_temp.as_user('e7222222-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*) from public.notification_channel_preferences), 0::bigint, 'and nobody else does');
reset role;

select private.notify('e7111111-0000-0000-0000-000000000001', 'event.changed', 'pref-1', '{}'::jsonb);
select is(pg_temp.inapp('e7111111-0000-0000-0000-000000000001', 'event.changed'), 1::bigint, 'e-mail off: the in-app notification stays');
select is(pg_temp.mails('e7111111-0000-0000-0000-000000000001', 'event.changed'), 0::bigint, 'and no e-mail');
select private.notify('e7111111-0000-0000-0000-000000000001', 'reminder.j3', 'pref-2', '{}'::jsonb);
select is(pg_temp.inapp('e7111111-0000-0000-0000-000000000001', 'reminder.j3') + pg_temp.mails('e7111111-0000-0000-0000-000000000001', 'reminder.j3'),
  0::bigint, 'both off: nothing');
-- A row written by hand cannot silence a mandatory category either.
insert into public.notification_channel_preferences (profile_id, category, in_app, email) values ('e7111111-0000-0000-0000-000000000001', 'payment', false, false);
select private.notify('e7111111-0000-0000-0000-000000000001', 'payment.declared', 'pay-1', '{}'::jsonb);
select is(pg_temp.inapp('e7111111-0000-0000-0000-000000000001', 'payment.declared') + pg_temp.mails('e7111111-0000-0000-0000-000000000001', 'payment.declared'),
  2::bigint, 'payment messages always arrive, in the account and by e-mail');

-- ---------------------------------------------------------------- E: organizer side, grouped e-mails
update public.events set status = 'public' where id = 'eeeeeeee-0000-0000-0000-000000000e01';
select is(pg_temp.inapp('e7333333-0000-0000-0000-000000000003', 'organizer.event_published'), 1::bigint, 'publishing tells the event manager');
select is(pg_temp.mails('e7333333-0000-0000-0000-000000000003', 'organizer.event_published'), 1::bigint, 'by e-mail too');

select private.notify_event_staff('eeeeeeee-0000-0000-0000-000000000e01', array['event_manager']::public.app_role[], 'organizer.registration_new', k, '{}', 15)
  from unnest(array['r1', 'r2', 'r3', 'r3']) k;
select is(pg_temp.inapp('e7333333-0000-0000-0000-000000000003', 'organizer.registration_new'), 3::bigint, 'one in-app line per new file');
select is(pg_temp.mails('e7333333-0000-0000-0000-000000000003', 'organizer.registration_new'), 1::bigint, 'one e-mail for the 15-minute window');
select is((select (vars ->> 'count')::integer from public.notification_outbox where kind = 'organizer.registration_new'), 3,
  'it counts the files, a replayed one only once');
select ok((select next_attempt_at > now() from public.notification_outbox where kind = 'organizer.registration_new'), 'and leaves at the end of the window');

-- ---------------------------------------------------------------- F: business facts
insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, amount_fcfa, age_at_reference, consent_participation_at)
values ('d0000000-0000-0000-0000-000000000e01', 'eeeeeeee-0000-0000-0000-000000000e01', 'f0000000-0000-0000-0000-000000000e01',
        'cccccccc-0000-0000-0000-000000000e01', 'e7111111-0000-0000-0000-000000000001', 'draft', 0, 30, now());
select private.transition_registration('d0000000-0000-0000-0000-000000000e01', 'pending_payment', 'test', now() + interval '10 minutes');
select is(pg_temp.inapp('e7111111-0000-0000-0000-000000000001', 'seat.reserved'), 1::bigint, 'the participant sees the reserved seat');
select is(pg_temp.mails('e7111111-0000-0000-0000-000000000001', 'seat.reserved'), 1::bigint, 'and gets the e-mail');
select is((select payload ->> 'event' from public.notifications where kind = 'seat.reserved'), 'Exemple E1 <b>gras</b>',
  'the event name is stored as text (escaped where it is shown)');
select is(pg_temp.inapp('e7333333-0000-0000-0000-000000000003', 'organizer.registration_new'), 4::bigint, 'the manager hears of the new file');
select is(pg_temp.inapp('e7333333-0000-0000-0000-000000000003', 'organizer.capacity'), 2::bigint,
  'the only seat is taken: the 80 % and 100 % thresholds are each told once');

select private.transition_registration('d0000000-0000-0000-0000-000000000e01', 'paid', 'test', null);
select private.transition_registration('d0000000-0000-0000-0000-000000000e01', 'documents_review', 'test', null);
select is(pg_temp.inapp('e7111111-0000-0000-0000-000000000001', 'registration.received'), 1::bigint, 'file received: the participant is told');
select is(pg_temp.inapp('e7444444-0000-0000-0000-000000000004', 'organizer.documents_pending'), 1::bigint, 'and the verifier has documents to check');

insert into public.documents (id, registration_id, event_id, type, status, storage_path, content_type, size_bytes, uploaded_by, delete_after) values
  ('dddddddd-0000-0000-0000-000000000e01', 'd0000000-0000-0000-0000-000000000e01', 'eeeeeeee-0000-0000-0000-000000000e01', 'identity', 'pending',
   'e1/identity.jpg', 'image/jpeg', 1000, 'e7111111-0000-0000-0000-000000000001', now() + interval '60 days');
update public.documents set status = 'approved', verified_by = 'e7444444-0000-0000-0000-000000000004', verified_at = now()
 where id = 'dddddddd-0000-0000-0000-000000000e01';
select is(pg_temp.inapp('e7111111-0000-0000-0000-000000000001', 'documents.validated'), 1::bigint, 'an approved document is told');

-- A file waiting for a check for more than two days.
update public.registration_status_history set created_at = now() - interval '3 days' where registration_id = 'd0000000-0000-0000-0000-000000000e01';
select public.notifications_queue_reminders(now());
select is(pg_temp.inapp('e7444444-0000-0000-0000-000000000004', 'organizer.registration_stale'), 1::bigint, 'a file waiting for 48 hours is flagged');

select private.transition_registration('d0000000-0000-0000-0000-000000000e01', 'rejected', 'documents faux', null);
select is((select payload ->> 'reason' from public.notifications where kind = 'registration.rejected'), 'documents faux',
  'a refused file is told with its reason');

-- ---------------------------------------------------------------- G: the server entry point, a message that gives up
select lives_ok($$ select public.notify_profile('e7222222-0000-0000-0000-000000000002', 'security.mfa_enabled', 'mfa-1') $$,
  'the server raises a security notification');
select throws_ok($$ select public.notify_profile('e7222222-0000-0000-0000-000000000002', 'promo.anything', 'x') $$, '22023', 'unknown_kind',
  'only the security kinds go through it');

create temp table dead as select id from public.notification_outbox where kind = 'security.mfa_enabled';
select public.notifications_mark((select id from dead), 'retry', 'provider_down') from generate_series(1, 4);
select is(public.notifications_mark((select id from dead), 'retry', 'provider_down'), 'failed', 'the fifth failure gives up');
select is((select count(*) from public.audit_log where action = 'notification.dead' and target_id = (select id::text from dead)), 1::bigint,
  'and leaves a line in the audit log');

select * from finish();
rollback;
