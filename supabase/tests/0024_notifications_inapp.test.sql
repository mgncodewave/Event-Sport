-- E1: in-app notifications and per-category preferences. One entry point (notify_profile): replay writes nothing twice,
-- switched-off categories stay silent except the critical ones, an e-mail is queued only with an address, extra optional
-- e-mails past 5 an hour stay in the app only, each person sees and marks only their own notifications.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

insert into auth.users (id, phone, email) values
  ('a1000000-0000-0000-0000-000000000001', '24166400001', 'ann@exemple.test'),
  ('a2000000-0000-0000-0000-000000000002', '24166400002', null);
insert into public.profiles (id, phone, email) values
  ('a1000000-0000-0000-0000-000000000001', '+24166400001', 'ann@exemple.test'),
  ('a2000000-0000-0000-0000-000000000002', '+24166400002', null)
  on conflict (id) do update set phone = excluded.phone, email = excluded.email;

-- Not callable by the app's own roles.
set local role authenticated;
select throws_ok($$ select public.notify_profile('a1000000-0000-0000-0000-000000000001', 'inapp.x.y', 'k0', 'event', 't', 'b') $$,
  '42501', null, 'authenticated cannot call notify_profile');
reset role;
set local role anon;
select throws_ok($$ select public.notify_profile('a1000000-0000-0000-0000-000000000001', 'inapp.x.y', 'k0', 'event', 't', 'b') $$,
  '42501', null, 'anon cannot call notify_profile');
reset role;

-- First call writes the in-app row and queues the e-mail.
select ok(public.notify_profile('a1000000-0000-0000-0000-000000000001', 'inapp.event.changed', 'k1', 'event', 'Événement modifié', 'Le lieu a changé.', '/inscriptions', null, null) is not null,
  'a first call returns the notification id');
select is((select count(*)::integer from public.notifications where profile_id = 'a1000000-0000-0000-0000-000000000001' and dedupe_key = 'k1'), 1, 'one in-app row');
select is((select count(*)::integer from public.notification_outbox where recipient_id = 'a1000000-0000-0000-0000-000000000001' and object_key = 'k1' and status = 'queued' and channel = 'email'), 1, 'one e-mail queued');
select is((select vars -> 'generic' ->> 'title' from public.notification_outbox where object_key = 'k1'), 'Événement modifié', 'the e-mail text travels with the row');

-- Replay: nothing twice.
select is(public.notify_profile('a1000000-0000-0000-0000-000000000001', 'inapp.event.changed', 'k1', 'event', 'Événement modifié', 'Le lieu a changé.', '/inscriptions', null, null), null, 'a replay returns null');
select is((select count(*)::integer from public.notifications where dedupe_key = 'k1'), 1, 'still one in-app row');
select is((select count(*)::integer from public.notification_outbox where object_key = 'k1'), 1, 'still one outbox row');

-- No address: in-app only, e-mail skipped with its reason.
select public.notify_profile('a2000000-0000-0000-0000-000000000002', 'inapp.event.changed', 'k2', 'event', 't', 'b', '/inscriptions', null, null);
select is((select skipped_reason from public.notification_outbox where object_key = 'k2'), 'no_email', 'no address: skipped, reason kept');
select is((select count(*)::integer from public.notifications where dedupe_key = 'k2'), 1, 'but the in-app row exists');

-- Preferences: an optional category can be switched off, a critical one cannot be.
insert into public.notification_channel_preferences (profile_id, category, in_app, email) values
  ('a1000000-0000-0000-0000-000000000001', 'event', false, false),
  ('a1000000-0000-0000-0000-000000000001', 'payment', false, false);
select is(public.notify_profile('a1000000-0000-0000-0000-000000000001', 'inapp.event.changed', 'k3', 'event', 't', 'b'), null, 'a switched-off category writes nothing');
select is((select count(*)::integer from public.notification_outbox where object_key = 'k3'), 0, 'and queues nothing');
select ok(public.notify_profile('a1000000-0000-0000-0000-000000000001', 'inapp.payment.confirmed', 'k4', 'payment', 'Paiement confirmé', 'b') is not null, 'a critical category ignores the switch');
select is((select count(*)::integer from public.notification_outbox where object_key = 'k4' and status = 'queued'), 1, 'and still sends its e-mail');

-- Anti-spam: past 5 optional e-mails in an hour, the rest stay in the app.
delete from public.notification_channel_preferences where category = 'event';
delete from public.notification_outbox where recipient_id = 'a1000000-0000-0000-0000-000000000001';
select public.notify_profile('a1000000-0000-0000-0000-000000000001', 'inapp.event.changed', 's' || g, 'event', 't', 'b') from generate_series(1, 7) g;
select is((select count(*)::integer from public.notification_outbox where recipient_id = 'a1000000-0000-0000-0000-000000000001' and object_key like 's%' and status = 'queued'), 5, 'five e-mails go');
select is((select count(*)::integer from public.notification_outbox where object_key like 's%' and skipped_reason = 'throttled'), 2, 'two are held back');
select is((select count(*)::integer from public.notifications where dedupe_key like 's%'), 7, 'all seven stay readable in the app');

-- Each person sees and marks only their own.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::integer from public.notifications), 1, 'a person sees only their own notifications');
select is(public.notifications_unread_count(), 1, 'unread count is their own');
select is(public.notifications_mark_all_read(), 1, 'mark all read touches their own only');
reset role;
select is((select count(*)::integer from public.notifications where profile_id = 'a1000000-0000-0000-0000-000000000001' and read_at is not null), 0, 'the other person still has everything unread');

-- A person cannot change the preferences of a critical category.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ insert into public.notification_channel_preferences (profile_id, category, in_app, email) values ('a2000000-0000-0000-0000-000000000002', 'account', false, false) $$,
  '42501', null, 'a critical category cannot be switched off');
reset role;
select * from finish();
rollback;
