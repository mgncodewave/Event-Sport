-- P09: door check-in. RG-12 (first pass valid, the second refused, minor without consent waits), RG-13 (offline scans sync
-- in timestamp order, the oldest wins, an incident is raised), SEC-19/20/21 (devices, remote revocation, expiry of the
-- temporary accounts), T24 (same ticket on two devices), T26 (account expired), RLS (nothing readable by agents or strangers).
begin;
create extension if not exists pgtap with schema extensions;
select plan(73);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('d1111111-0000-0000-0000-000000000001', '24166200001'), -- AG1: door agent
  ('d2222222-0000-0000-0000-000000000002', '24166200002'), -- AG2: second door agent
  ('d3333333-0000-0000-0000-000000000003', '24166200003'), -- MGR: event manager
  ('d4444444-0000-0000-0000-000000000004', '24166200004'), -- STR: stranger
  ('d5555555-0000-0000-0000-000000000005', '24166200005'); -- OWN: owner of the files
insert into public.profiles (id, phone) values ('d5555555-0000-0000-0000-000000000005', '+24166200005') on conflict (id) do update set phone = excluded.phone;
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000c9', 'Exemple Org P09', 'exemple-org-p09');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000009e1', 'aaaaaaaa-0000-0000-0000-0000000000c9', 'Exemple P09', 'exemple-p09', 'Football'),
  ('eeeeeeee-0000-0000-0000-0000000009e2', 'aaaaaaaa-0000-0000-0000-0000000000c9', 'Exemple P09 autre', 'exemple-p09-autre', 'Football');
insert into public.event_sessions (id, event_id, name, starts_at, ends_at, position) values
  ('55555555-0000-0000-0000-000000000901', 'eeeeeeee-0000-0000-0000-0000000009e1', 'Samedi', now() + interval '10 days', now() + interval '10 days 4 hours', 0),
  ('55555555-0000-0000-0000-000000000902', 'eeeeeeee-0000-0000-0000-0000000009e1', 'Dimanche', now() + interval '11 days', now() + interval '11 days 4 hours', 1),
  ('55555555-0000-0000-0000-000000000903', 'eeeeeeee-0000-0000-0000-0000000009e2', 'Samedi', now() + interval '10 days', now() + interval '10 days 4 hours', 0);
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000c9', 'd1111111-0000-0000-0000-000000000001', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000009e1', now() + interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000c9', 'd2222222-0000-0000-0000-000000000002', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000009e1', now() + interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000c9', 'd3333333-0000-0000-0000-000000000003', 'event_manager', null, null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000009a1', 'eeeeeeee-0000-0000-0000-0000000009e1', 'Exemple P09 tous', 5, 80, 500, 0),
  ('cccccccc-0000-0000-0000-0000000009a2', 'eeeeeeee-0000-0000-0000-0000000009e2', 'Exemple P09 autre', 5, 80, 500, 0);

-- Participants 1..12: 1-9 and 12 adults, 10 a minor, 11 an adult of the other event; 50 more for the batch test.
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex)
select ('f0000000-0000-0000-0000-000000009' || lpad(n::text, 3, '0'))::uuid, 'd5555555-0000-0000-0000-000000000005',
       'Exemple', 'Joueur' || n,
       case when n = 10 then current_date - interval '12 years' else current_date - interval '30 years' end, 'male'
from generate_series(1, 62) n;

create function pg_temp.reg(n integer, p_event uuid, p_category uuid, p_consent boolean default true) returns void
language sql as $$
  insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, reserved_until, amount_fcfa, age_at_reference, consent_participation_at)
  values (('d0000000-0000-0000-0000-000000009' || lpad(n::text, 3, '0'))::uuid, p_event,
          ('f0000000-0000-0000-0000-000000009' || lpad(n::text, 3, '0'))::uuid, p_category,
          'd5555555-0000-0000-0000-000000000005', 'draft', null, 0, 30, case when p_consent then now() end)
$$;
create function pg_temp.go(n integer, p_to text) returns void
language sql as $$
  select private.transition_registration(('d0000000-0000-0000-0000-000000009' || lpad(n::text, 3, '0'))::uuid, p_to::public.registration_status, 'test',
    case when p_to in ('pending_payment', 'reserved_cash') then now() + interval '10 minutes' end)
$$;
create function pg_temp.reg_id(n integer) returns uuid language sql as $$ select ('d0000000-0000-0000-0000-000000009' || lpad(n::text, 3, '0'))::uuid $$;
create function pg_temp.tid(n integer) returns uuid language sql as $$ select id from public.tickets where registration_id = pg_temp.reg_id(n) order by issued_at desc limit 1 $$;

select pg_temp.reg(n, 'eeeeeeee-0000-0000-0000-0000000009e1', 'cccccccc-0000-0000-0000-0000000009a1', n <> 10) from generate_series(1, 10) n;
select pg_temp.reg(n, 'eeeeeeee-0000-0000-0000-0000000009e1', 'cccccccc-0000-0000-0000-0000000009a1') from generate_series(12, 62) n;
select pg_temp.reg(11, 'eeeeeeee-0000-0000-0000-0000000009e2', 'cccccccc-0000-0000-0000-0000000009a2');
select pg_temp.go(n, 'pending_payment') from generate_series(1, 62) n;
select pg_temp.go(n, 'paid') from generate_series(1, 62) n;
-- 1 to 8 and 10 validated, 9 left at "paid" (ticket pending), 11 validated in the other event, 12-62 validated.
select pg_temp.go(n, 'validated') from unnest(array[1, 2, 3, 4, 5, 6, 7, 8, 10, 11]) n;
select pg_temp.go(n, 'validated') from generate_series(12, 62) n;
-- 8 loses its ticket (revoked), 7 stays valid for the sessions test.
select private.revoke_ticket_core(pg_temp.tid(8), 'fraud', 'test revocation', null);

select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create temp table dev1 as select public.checkin_enroll_device('eeeeeeee-0000-0000-0000-0000000009e1', 'Porte A') as id;
grant select on dev1 to authenticated;
select ok((select id is not null from dev1), 'a door agent enrols a device for their event');
select throws_ok($$ select public.checkin_enroll_device('eeeeeeee-0000-0000-0000-0000000009e2', 'Porte X') $$, '42501', 'forbidden', 'but not for an event they have no role on');
select throws_ok($$ select public.checkin_enroll_device('eeeeeeee-0000-0000-0000-0000000009e1', '  ') $$, '22023', 'invalid_label', 'a device needs a name');
reset role;
select set_config('request.jwt.claims', '{"sub":"d2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create temp table dev2 as select public.checkin_enroll_device('eeeeeeee-0000-0000-0000-0000000009e1', 'Porte B') as id;
grant select on dev2 to authenticated;
select throws_ok($$ select public.checkin_manifest((select id from dev1)) $$, 'P0002', 'device_unknown', 'a device is usable by its own agent only');
reset role;

-- ---------------------------------------------------------------- manifest
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create temp table m1 as select public.checkin_manifest((select id from dev1)) as j;
grant select on m1 to authenticated;
select is(jsonb_array_length((select j -> 'tickets' from m1)), 60, 'the manifest lists the live tickets of the event only (not the other event, not the revoked one)');
select is(jsonb_array_length((select j -> 'revoked' from m1)), 1, 'it lists the revoked ticket apart');
select ok(not exists (select 1 from m1, jsonb_array_elements(j -> 'tickets') t where length(t ->> 'phone_last4') <> 4), 'phones are masked to the last 4 digits');
select is(jsonb_array_length((select j -> 'sessions' from m1)), 2, 'the manifest carries the sessions of the event for the gate screen');
select ok((select (j ->> 'agent_until')::timestamptz > now() from m1), 'it carries the end of the agent account so that the phone stops by itself (T26)');
select ok(position('+24166200005' in (select j::text from m1)) = 0, 'no full phone number travels');
select ok((select (t ->> 'minor')::boolean and not (t ->> 'consent_ok')::boolean from m1, jsonb_array_elements(j -> 'tickets') t where t ->> 'name' = 'Exemple Joueur10'),
  'a minor without consent is flagged in the manifest');
select ok((select t ->> 'status' = 'pending' and not (t ->> 'docs_ok')::boolean from m1, jsonb_array_elements(j -> 'tickets') t where t ->> 'name' = 'Exemple Joueur9'),
  'a file not validated is pending with documents not ok');
reset role;
select ok(exists (select 1 from public.audit_log where category = 'checkin' and action = 'manifest.downloaded'), 'the download is audited');

-- ---------------------------------------------------------------- scans: RG-12 and idempotence
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create function pg_temp.scan(p_id text, p_n integer, p_at text, p_gate text default 'A', p_kind text default 'scan', p_note text default null, p_session text default '55555555-0000-0000-0000-000000000901') returns jsonb
language sql as $$
  select jsonb_build_object('scan_id', p_id, 'ticket_id', pg_temp.tid(p_n), 'session_id', p_session, 'scanned_at', p_at, 'gate', p_gate, 'kind', p_kind, 'note', p_note)
$$;
grant execute on function pg_temp.scan(text, integer, text, text, text, text, text) to authenticated;
create temp table r1 as select public.checkin_sync((select id from dev1), jsonb_build_array(pg_temp.scan('10000000-0000-0000-0000-000000000001', 1, '2026-12-20T09:00:00Z'))) as j;
grant select on r1 to authenticated;
select is((select j -> 'results' -> 0 ->> 'outcome' from r1), 'accepted', 'a valid ticket is accepted');
reset role;
select is((select status::text from public.registrations where id = pg_temp.reg_id(1)), 'present', 'the file becomes present');
select is((select status::text from public.tickets where id = pg_temp.tid(1)), 'used', 'the ticket becomes used');
select is((select used_at from public.tickets where id = pg_temp.tid(1)), '2026-12-20T09:00:00Z'::timestamptz, 'dated at the moment of the scan, not of the sync');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
create temp table r2 as select public.checkin_sync((select id from dev1), jsonb_build_array(pg_temp.scan('10000000-0000-0000-0000-000000000001', 1, '2026-12-20T09:00:00Z'))) as j;
grant select on r2 to authenticated;
select is((select j -> 'results' -> 0 ->> 'outcome' from r2), 'accepted', 'sending the same scan again returns the same answer');
reset role;
select is((select count(*)::int from public.checkin_scans), 1, 'and records nothing twice');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
create temp table r3 as select public.checkin_sync((select id from dev1), jsonb_build_array(pg_temp.scan('10000000-0000-0000-0000-000000000002', 1, '2026-12-20T09:05:00Z', 'B'))) as j;
grant select on r3 to authenticated;
select is((select j -> 'results' -> 0 ->> 'outcome' from r3), 'duplicate', 'the second pass of a ticket is refused (RG-12)');
select is((select j -> 'results' -> 0 ->> 'first_gate' from r3), 'A', 'with the gate of the first pass');
select ok((select (j -> 'results' -> 0 ->> 'first_at')::timestamptz = '2026-12-20T09:00:00Z' from r3), 'and its time');
reset role;
select is((select count(*)::int from public.checkin_incidents where kind = 'double_pass'), 0, 'a second pass on the same device raises no incident');

-- ---------------------------------------------------------------- T24: the same ticket on two devices, offline
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
-- Device B scanned ticket 2 at 10:00 but syncs first; device A scanned it at 09:50 and syncs later: A is older and wins.
create temp table r4 as select public.checkin_sync((select id from dev2), jsonb_build_array(pg_temp.scan('20000000-0000-0000-0000-000000000001', 2, '2026-12-20T10:00:00Z', 'B'))) as j;
grant select on r4 to authenticated;
select is((select j -> 'results' -> 0 ->> 'outcome' from r4), 'accepted', 'the first to sync is accepted for now');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
create temp table r5 as select public.checkin_sync((select id from dev1), jsonb_build_array(pg_temp.scan('20000000-0000-0000-0000-000000000002', 2, '2026-12-20T09:50:00Z', 'A'))) as j;
grant select on r5 to authenticated;
select is((select j -> 'results' -> 0 ->> 'outcome' from r5), 'accepted', 'the older scan arrives later and takes the first place (RG-13)');
reset role;
select is((select gate from public.checkin_scans where ticket_id = pg_temp.tid(2) and is_first), 'A', 'it is the first pass of record');
select is((select outcome::text from public.checkin_scans where scan_id = '20000000-0000-0000-0000-000000000001'), 'duplicate', 'the newer scan became the duplicate');
select is((select count(*)::int from public.checkin_incidents where kind = 'double_pass' and ticket_id = pg_temp.tid(2)), 1, 'an incident "double passage" is raised (T24)');
select is((select used_at from public.tickets where id = pg_temp.tid(2)), '2026-12-20T09:50:00Z'::timestamptz, 'the ticket carries the time of the oldest pass');
select is((select count(*)::int from public.checkin_scans where ticket_id = pg_temp.tid(2) and is_first), 1, 'there is only one first pass');

-- Same batch out of order: processed in timestamp order whatever the order sent.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
create temp table r6 as select public.checkin_sync((select id from dev1), jsonb_build_array(
  pg_temp.scan('30000000-0000-0000-0000-000000000002', 3, '2026-12-20T11:00:00Z', 'A'),
  pg_temp.scan('30000000-0000-0000-0000-000000000001', 3, '2026-12-20T10:30:00Z', 'A'))) as j;
grant select on r6 to authenticated;
select is((select j -> 'results' -> 0 ->> 'scan_id' from r6), '30000000-0000-0000-0000-000000000001', 'results come back in timestamp order');
select is((select j -> 'results' -> 0 ->> 'outcome' from r6), 'accepted', 'the older one of the batch is the pass');
select is((select j -> 'results' -> 1 ->> 'outcome' from r6), 'duplicate', 'the later one of the batch is the duplicate');
reset role;

-- ---------------------------------------------------------------- refusals
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
create temp table r7 as select public.checkin_sync((select id from dev1), jsonb_build_array(
  pg_temp.scan('40000000-0000-0000-0000-000000000001', 8, '2026-12-20T09:00:00Z'),
  pg_temp.scan('40000000-0000-0000-0000-000000000002', 9, '2026-12-20T09:01:00Z'),
  pg_temp.scan('40000000-0000-0000-0000-000000000003', 10, '2026-12-20T09:02:00Z'),
  pg_temp.scan('40000000-0000-0000-0000-000000000004', 4, '2026-12-20T09:03:00Z', 'A', 'scan', null, '55555555-0000-0000-0000-000000000902'),
  jsonb_build_object('scan_id', '40000000-0000-0000-0000-000000000005', 'ticket_id', '99999999-0000-0000-0000-000000000999', 'session_id', '55555555-0000-0000-0000-000000000901', 'scanned_at', '2026-12-20T09:04:00Z', 'gate', 'A'),
  pg_temp.scan('40000000-0000-0000-0000-000000000006', 11, '2026-12-20T09:05:00Z'))) as j;
grant select on r7 to authenticated;
select is((select j -> 'results' -> 0 ->> 'reason' from r7), 'revoked', 'a revoked ticket is refused');
select is((select j -> 'results' -> 1 ->> 'outcome' from r7), 'pending', 'a ticket of a file not validated waits (never an automatic entry)');
select is((select j -> 'results' -> 2 ->> 'reason' from r7), 'consent_missing', 'a minor without consent waits (RG-12)');
select is((select j -> 'results' -> 3 ->> 'reason' from r7), 'wrong_session', 'a ticket for another session is refused');
select is((select j -> 'results' -> 4 ->> 'reason' from r7), 'unknown_ticket', 'an authentic ticket unknown to the event is refused');
select is((select j -> 'results' -> 5 ->> 'reason' from r7), 'unknown_ticket', 'a ticket of another event is refused');
reset role;
select is((select status::text from public.registrations where id = pg_temp.reg_id(10)), 'validated', 'a refused minor stays validated, not present');
select is((select count(*)::int from public.checkin_incidents where kind = 'unknown_ticket'), 2, 'unknown tickets leave incidents');

-- Waiver (override): a reason is mandatory, the file is not changed, an incident is left for review.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
create temp table r8 as select public.checkin_sync((select id from dev1), jsonb_build_array(
  pg_temp.scan('50000000-0000-0000-0000-000000000001', 10, '2026-12-20T09:10:00Z', 'A', 'override', 'Parent présent, autorisation papier montrée'),
  pg_temp.scan('50000000-0000-0000-0000-000000000002', 9, '2026-12-20T09:11:00Z', 'A', 'override', 'ok'))) as j;
grant select on r8 to authenticated;
select is((select j -> 'results' -> 0 ->> 'outcome' from r8), 'override', 'an entry by waiver is recorded');
select is((select j -> 'results' -> 1 ->> 'reason' from r8), 'reason_required', 'a waiver without a real reason is refused');
reset role;
select is((select status::text from public.registrations where id = pg_temp.reg_id(10)), 'validated', 'the waiver does not change the file');
select is((select count(*)::int from public.checkin_incidents where kind = 'override' and resolved_at is null), 1, 'it is flagged for review');

-- ---------------------------------------------------------------- clock
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
select public.checkin_sync((select id from dev1), '[]'::jsonb, 600000);
reset role;
select is((select clock_offset_ms from public.checkin_devices where label = 'Porte A'), 600000::bigint, 'the clock offset of the device is kept');
select is((select count(*)::int from public.checkin_incidents where kind = 'clock_skew'), 1, 'a large offset raises an incident');

-- ---------------------------------------------------------------- batch: nothing lost (40 scans in two batches, out of order)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
select public.checkin_sync((select id from dev1), (select jsonb_agg(pg_temp.scan(('60000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0')), n + 12, (('2026-12-21T09:00:00Z'::timestamptz + n * interval '1 second')::text)) order by n desc) from generate_series(1, 20) n));
select public.checkin_sync((select id from dev1), (select jsonb_agg(pg_temp.scan(('60000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0')), n + 12, (('2026-12-21T09:00:00Z'::timestamptz + n * interval '1 second')::text)) order by n) from generate_series(21, 40) n));
select public.checkin_sync((select id from dev1), (select jsonb_agg(pg_temp.scan(('60000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0')), n + 12, (('2026-12-21T09:00:00Z'::timestamptz + n * interval '1 second')::text)) order by n) from generate_series(1, 40) n));
reset role;
select is((select count(*)::int from public.checkin_scans where scan_id::text like '60000000%'), 40, '40 scans in two batches then a full resend: none lost, none doubled');
select is((select count(*)::int from public.registrations where status = 'present' and id between pg_temp.reg_id(13) and pg_temp.reg_id(52)), 40, 'all 40 files are present');

-- ---------------------------------------------------------------- SEC-20: remote revocation. SEC-21 / T26: expiry.
select set_config('request.jwt.claims', '{"sub":"d3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.checkin_devices), 2, 'the manager sees the devices of the event');
select ok((select count(*) > 0 from public.checkin_scans), 'and its scans');
select ok((select count(*) > 0 from public.checkin_incidents), 'and its incidents');
select public.revoke_checkin_device((select id from dev2));
select throws_ok($$ select public.resolve_checkin_incident((select id from public.checkin_incidents limit 1), ' ') $$, '22023', 'resolution_required', 'an incident is closed with a written resolution');
select public.resolve_checkin_incident((select id from public.checkin_incidents where kind = 'override'), 'Autorisation papier vérifiée');
reset role;
select ok((select resolved_at is not null from public.checkin_incidents where kind = 'override'), 'the resolution is kept');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select public.checkin_sync((select id from dev2), '[]'::jsonb) $$, '42501', 'device_revoked', 'a revoked device can no longer sync');
select throws_ok($$ select public.checkin_manifest((select id from dev2)) $$, '42501', 'device_revoked', 'nor download the list');
reset role;

update public.members set expires_at = now() - interval '1 minute' where profile_id = 'd1111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.checkin_sync((select id from dev1), '[]'::jsonb) $$, '42501', 'role_expired', 'T26: an expired temporary account can no longer scan');
select throws_ok($$ select public.checkin_manifest((select id from dev1)) $$, '42501', 'role_expired', 'nor download the list');
reset role;

update public.event_sessions set starts_at = now() + interval '1 hour', ends_at = now() + interval '2 hours' where id = '55555555-0000-0000-0000-000000000903';
select set_config('request.jwt.claims', '{"sub":"d3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.grant_door_agent('d2222222-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-0000000000c9', 'eeeeeeee-0000-0000-0000-0000000009e2', now() + interval '3 days') $$,
  '22023', 'invalid_expiry', 'a door account cannot outlive the event by more than 4 hours (SEC-21)');
select ok(public.grant_door_agent('d2222222-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-0000000000c9', 'eeeeeeee-0000-0000-0000-0000000009e1', now() + interval '2 days') is not null,
  'but it can last until then');
select public.set_checkin_supervisor_pin('eeeeeeee-0000-0000-0000-0000000009e1', repeat('a', 43), repeat('b', 22), 600000);
reset role;

-- ---------------------------------------------------------------- back-office reads
select set_config('request.jwt.claims', '{"sub":"d3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
create temp table ov as select public.checkin_overview('eeeeeeee-0000-0000-0000-0000000009e1') as j;
grant select on ov to authenticated;
select ok(jsonb_array_length((select j -> 'devices' from ov)) >= 2, 'a manager sees the devices with their agent');
select ok((select (j ->> 'supervisor_pin_set')::boolean from ov), 'and whether the supervisor PIN is set');
select ok(jsonb_array_length((select j -> 'incidents' from ov)) >= 1, 'and the incidents');
select ok((select (j ->> 'present')::int from ov) >= 1, 'and the number of people present');
select ok((select count(*) from public.checkin_attendance_sheet('eeeeeeee-0000-0000-0000-0000000009e1')) >= 60, 'the attendance sheet lists the live tickets');
reset role;
select ok(exists (select 1 from public.audit_log where category = 'checkin' and action = 'attendance_sheet.read'), 'reading the sheet is audited');
select set_config('request.jwt.claims', '{"sub":"d1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.checkin_overview('eeeeeeee-0000-0000-0000-0000000009e1') $$, '42501', 'forbidden', 'a door agent reads neither the overview nor the sheet');
reset role;

-- ---------------------------------------------------------------- the surface
select set_config('request.jwt.claims', '{"sub":"d4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.checkin_scans), 0, 'a stranger reads no scan');
select is((select count(*)::int from public.checkin_devices), 0, 'no device');
select throws_ok($$ select public.set_checkin_supervisor_pin('eeeeeeee-0000-0000-0000-0000000009e1', repeat('a', 43), repeat('b', 22), 600000) $$, 'P0002', 'not_found', 'and cannot set the supervisor PIN');
select throws_ok($$ insert into public.checkin_scans (scan_id, device_id, event_id, gate, agent_id, scanned_at, outcome) values (gen_random_uuid(), (select id from public.checkin_devices limit 1), 'eeeeeeee-0000-0000-0000-0000000009e1', 'A', auth.uid(), now(), 'accepted') $$, '42501', null, 'nobody writes a scan from a browser');
reset role;
set local role anon;
select throws_ok($$ select public.checkin_manifest(gen_random_uuid()) $$, '42501', null, 'the public cannot download a manifest');
reset role;
select throws_ok($$ delete from public.checkin_scans $$, '42501', null, 'scans are never deleted, not even by the owner');

select * from finish();
rollback;
