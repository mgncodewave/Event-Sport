-- P08: tickets. RG-05 (active only when the file is validated), RG-11 (one per participant and session, a reissue voids the
-- old one), SEC-18 and T23 (a revoked ticket is refused by the online check), RLS (owner, parent, event staff, nobody else).
-- The signature itself is tested on the server code (src/lib/crypto/__tests__/ticket.test.ts).
begin;
create extension if not exists pgtap with schema extensions;
select plan(85);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('c1111111-0000-0000-0000-000000000001', '24166100001'), -- OWN: owner of most files
  ('c2222222-0000-0000-0000-000000000002', '24166100002'), -- OTH: owner of another file
  ('c3333333-0000-0000-0000-000000000003', '24166100003'), -- STR: a stranger
  ('c4444444-0000-0000-0000-000000000004', '24166100004'), -- MGR: event manager
  ('c5555555-0000-0000-0000-000000000005', '24166100005'), -- DESK: door agent
  ('c6666666-0000-0000-0000-000000000006', '24166100006'), -- OMGR: manager of ANOTHER organization
  ('c7777777-0000-0000-0000-000000000007', '24166100007'); -- GUARD: linked parent of a child
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000a9', 'Exemple Org P08', 'exemple-org-p08'),
  ('aaaaaaaa-0000-0000-0000-0000000000b9', 'Exemple Org P08 autre', 'exemple-org-p08-autre');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000008e1', 'aaaaaaaa-0000-0000-0000-0000000000a9', 'Exemple P08', 'exemple-p08', 'Football'),
  ('eeeeeeee-0000-0000-0000-0000000008e2', 'aaaaaaaa-0000-0000-0000-0000000000a9', 'Exemple P08 sans séance', 'exemple-p08-sans', 'Football');
insert into public.event_sessions (id, event_id, name, starts_at, ends_at, position) values
  ('55555555-0000-0000-0000-000000000801', 'eeeeeeee-0000-0000-0000-0000000008e1', 'Samedi', now() + interval '10 days', now() + interval '10 days 4 hours', 0),
  ('55555555-0000-0000-0000-000000000802', 'eeeeeeee-0000-0000-0000-0000000008e1', 'Dimanche', now() + interval '11 days', now() + interval '11 days 4 hours', 1);
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000a9', 'c4444444-0000-0000-0000-000000000004', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a9', 'c5555555-0000-0000-0000-000000000005', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000008e1', now() + interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000b9', 'c6666666-0000-0000-0000-000000000006', 'event_manager', null, null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000008a1', 'eeeeeeee-0000-0000-0000-0000000008e1', 'Exemple P08 adultes', 18, 40, 50, 5000),
  ('cccccccc-0000-0000-0000-0000000008a2', 'eeeeeeee-0000-0000-0000-0000000008e2', 'Exemple P08 sans séance', 18, 40, 50, 5000);

-- Participants 1 to 9: adults owned by OWN or OTH; participant 10: a child of OTH whose parent GUARD is linked.
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex)
select ('f0000000-0000-0000-0000-0000000008' || lpad(n::text, 2, '0'))::uuid,
       case when n = 8 then 'c2222222-0000-0000-0000-000000000002'::uuid else 'c1111111-0000-0000-0000-000000000001'::uuid end,
       'Exemple', 'Joueur' || n, current_date - interval '30 years', 'male'
from unnest(array[1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12]) n;

-- One file per participant, born at pending_payment and then moved by the real transition function (the trigger follows it).
create function pg_temp.reg(n integer, p_owner uuid, p_event uuid, p_category uuid, p_session uuid default null) returns void
language sql as $$
  insert into public.registrations (id, event_id, session_id, participant_id, category_id, created_by, status, reserved_until, amount_fcfa, age_at_reference)
  values (('d0000000-0000-0000-0000-0000000008' || lpad(n::text, 2, '0'))::uuid, p_event, p_session,
          ('f0000000-0000-0000-0000-0000000008' || lpad(n::text, 2, '0'))::uuid, p_category, p_owner, 'draft', null, 5000, 30)
$$;
create function pg_temp.go(n integer, p_to text) returns void
language sql as $$
  select private.transition_registration(('d0000000-0000-0000-0000-0000000008' || lpad(n::text, 2, '0'))::uuid, p_to::public.registration_status, 'test',
    case when p_to in ('pending_payment', 'reserved_cash') then now() + interval '10 minutes' end)
$$;
select pg_temp.reg(n, 'c1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000008e1', 'cccccccc-0000-0000-0000-0000000008a1') from generate_series(1, 7) n;
select pg_temp.reg(8, 'c2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000008e1', 'cccccccc-0000-0000-0000-0000000008a1', '55555555-0000-0000-0000-000000000802');
select pg_temp.reg(9, 'c1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000008e2', 'cccccccc-0000-0000-0000-0000000008a2');
select pg_temp.reg(11, 'c1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000008e1', 'cccccccc-0000-0000-0000-0000000008a1');
select pg_temp.reg(12, 'c1111111-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-0000000008e1', 'cccccccc-0000-0000-0000-0000000008a1');
select pg_temp.go(n, 'pending_payment') from unnest(array[1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12]) n;

-- ---------------------------------------------------------------- RG-05: the ticket follows the file
select is((select count(*)::int from public.tickets), 0, 'nothing is issued before the payment');
select pg_temp.go(n, 'paid') from unnest(array[1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12]) n;
select is((select count(*)::int from public.tickets where status = 'pending'), 10, 'a paid file gets a pending ticket (one per file with a session)');
select is((select count(*)::int from public.tickets where status = 'active'), 0, 'no ticket is active before the file is validated');
select is((select count(*)::int from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000809'), 0,
  'an event without any session has nothing to issue');
select is((select session_id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801'),
  '55555555-0000-0000-0000-000000000801'::uuid, 'a file for the whole event gets the first session of the event');
select is((select session_id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000808'),
  '55555555-0000-0000-0000-000000000802'::uuid, 'a file for one session gets that session');

select pg_temp.go(2, 'documents_review');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000802'), 'pending', 'papers in review: the ticket waits');
select pg_temp.go(3, 'documents_review');
select pg_temp.go(3, 'rejected');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000803'), 'pending', 'papers refused: the ticket stays pending');
select is((select count(*)::int from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000803'), 1, 'no second ticket is issued by the later moves');
select pg_temp.go(3, 'documents_review');
select pg_temp.go(3, 'validated');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000803'), 'active', 'validated after a refusal and a new deposit: the ticket becomes active');
select ok((select activated_at is not null from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000803'), 'its activation is dated');
select pg_temp.go(1, 'validated');
select pg_temp.go(4, 'validated');
select pg_temp.go(5, 'validated');
select pg_temp.go(6, 'validated');
select pg_temp.go(7, 'validated');
select pg_temp.go(8, 'validated');
select is((select count(*)::int from public.tickets t join public.registrations r on r.id = t.registration_id
            where t.status = 'active' and r.status <> 'validated'), 0, 'no active ticket for a file that is not validated (RG-05)');
select is((select count(*)::int from public.tickets t join public.registrations r on r.id = t.registration_id
            where t.status = 'pending' and r.status = 'validated'), 0, 'no validated file keeps a pending ticket');

-- Present: used. Refunded and cancelled files lose their ticket.
select pg_temp.go(6, 'present');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000806'), 'used', 'a file that is present has a used ticket');
select pg_temp.go(5, 'cancelled');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000805'), 'revoked', 'a cancelled file loses its ticket');
select is((select reason::text from public.ticket_revocations r join public.tickets t on t.id = r.ticket_id where t.registration_id = 'd0000000-0000-0000-0000-000000000805'),
  'cancelled', 'with its reason');
select pg_temp.go(5, 'refunded');
select is((select count(*)::int from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000805'), 1, 'a refund after the cancellation adds nothing');
select pg_temp.go(12, 'refunded');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000812'), 'revoked', 'a refunded pending file loses its ticket');
select is((select reason::text from public.ticket_revocations r join public.tickets t on t.id = r.ticket_id where t.registration_id = 'd0000000-0000-0000-0000-000000000812'),
  'refunded', 'with the reason refunded');
select ok(exists (select 1 from public.audit_log where action = 'ticket.issued'), 'the issue of a ticket is audited');
select ok(exists (select 1 from public.audit_log where action = 'ticket.activated'), 'and so is its activation');
select ok(exists (select 1 from public.audit_log where action = 'ticket.revoked'), 'and its revocation');

-- ---------------------------------------------------------------- the machine of a ticket and its guard
select is((select count(*)::int from unnest(enum_range(null::public.ticket_status)) a, unnest(enum_range(null::public.ticket_status)) b
            where private.ticket_transition_allowed(a, b)), 5, 'exactly five moves are allowed');
select ok(not private.ticket_transition_allowed('revoked', 'active'), 'a revoked ticket is never reborn');
select ok(not private.ticket_transition_allowed('used', 'active'), 'a used ticket is not active again');
select ok(not private.ticket_transition_allowed('pending', 'used'), 'a ticket is not used before being active');
select throws_ok($$ update public.tickets set status = 'active' where registration_id = 'd0000000-0000-0000-0000-000000000812' $$,
  'P0001', 'invalid_ticket_transition', 'a revoked ticket cannot be switched back on, even by the database owner');
select throws_ok($$ update public.tickets set participant_id = 'f0000000-0000-0000-0000-000000000807' where registration_id = 'd0000000-0000-0000-0000-000000000801' $$,
  'P0001', 'ticket_identity_is_fixed', 'a ticket is not transferable (RG-11)');
select throws_ok($$ update public.tickets set session_id = '55555555-0000-0000-0000-000000000802' where registration_id = 'd0000000-0000-0000-0000-000000000801' $$,
  'P0001', 'ticket_identity_is_fixed', 'nor moved to another session');
select throws_ok($$ delete from public.tickets $$, '42501', null, 'a ticket is never deleted');
select throws_ok($$ insert into public.tickets (registration_id, event_id, session_id, participant_id, status)
  values ('d0000000-0000-0000-0000-000000000801', 'eeeeeeee-0000-0000-0000-0000000008e1', '55555555-0000-0000-0000-000000000801', 'f0000000-0000-0000-0000-000000000801', 'active') $$,
  'P0001', 'a ticket starts pending', 'a ticket cannot be born active');
select throws_ok($$ insert into public.tickets (registration_id, event_id, session_id, participant_id)
  values ('d0000000-0000-0000-0000-000000000801', 'eeeeeeee-0000-0000-0000-0000000008e1', '55555555-0000-0000-0000-000000000801', 'f0000000-0000-0000-0000-000000000801') $$,
  '23505', null, 'one live ticket per participant and session (RG-11)');

-- The hash of the first token is kept once.
select lives_ok($$ select public.record_ticket_token((select id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801'), repeat('a', 64)) $$,
  'the first token hash is recorded');
select lives_ok($$ select public.record_ticket_token((select id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801'), repeat('b', 64)) $$,
  'a second one is ignored without error');
select is((select token_hash from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801'), repeat('a', 64), 'the first hash stands');
select throws_ok($$ update public.tickets set token_hash = repeat('c', 64) where registration_id = 'd0000000-0000-0000-0000-000000000801' $$,
  'P0001', 'token_hash_is_fixed', 'the hash cannot be rewritten');
select throws_ok($$ update public.tickets set token_hash = 'not a hash' where registration_id = 'd0000000-0000-0000-0000-000000000804' $$,
  '23514', null, 'a hash has the form of a SHA-256');

-- ---------------------------------------------------------------- the online check (T22/T23)
select is((select status::text from public.ticket_check((select id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801'), '55555555-0000-0000-0000-000000000801')),
  'active', 'an active ticket is read as active');
select ok((select session_matches from public.ticket_check((select id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801'), '55555555-0000-0000-0000-000000000801')),
  'for its own session');
select ok(not (select session_matches from public.ticket_check((select id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801'), '55555555-0000-0000-0000-000000000802')),
  'and not for another session');
select is((select status::text from public.ticket_check((select id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000812'), '55555555-0000-0000-0000-000000000801')),
  'revoked', 'a revoked ticket is read as revoked (T23)');
select ok(not (select found from public.ticket_check('99999999-0000-0000-0000-000000000999', '55555555-0000-0000-0000-000000000801')), 'an unknown ticket is not found');

-- ---------------------------------------------------------------- the surface: nothing is written from a browser
set local role anon;
select throws_ok($$ select * from public.tickets $$, '42501', null, 'the public reads no ticket');
select throws_ok($$ select public.reissue_ticket('d0000000-0000-0000-0000-000000000801') $$, '42501', null, 'the public cannot reissue');
select throws_ok($$ select public.ticket_check('99999999-0000-0000-0000-000000000999', '55555555-0000-0000-0000-000000000801') $$, '42501', null, 'the public cannot ask the online check');
reset role;
select set_config('request.jwt.claims', '{"sub":"c1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ update public.tickets set status = 'active' where registration_id = 'd0000000-0000-0000-0000-000000000804' $$, '42501', null, 'a browser activates nothing');
select throws_ok($$ select public.record_ticket_token('99999999-0000-0000-0000-000000000999', repeat('a', 64)) $$, '42501', null, 'a browser records no token hash');
select throws_ok($$ select public.ticket_check('99999999-0000-0000-0000-000000000999', '55555555-0000-0000-0000-000000000801') $$, '42501', null, 'a participant cannot ask the online check');

-- ---------------------------------------------------------------- RLS: who reads which ticket
select is((select count(*)::int from public.tickets), 9, 'the owner reads the tickets of their own files, revoked ones included');
select is((select count(*)::int from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000808'), 0, 'but not the ticket of somebody else''s file');
reset role;

select set_config('request.jwt.claims', '{"sub":"c3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.tickets), 0, 'a stranger reads no ticket (T05)');
select throws_ok($$ select public.reissue_ticket('d0000000-0000-0000-0000-000000000801') $$, 'P0002', 'not_found', 'nor reissues one: the file is simply not found');
reset role;

select set_config('request.jwt.claims', '{"sub":"c5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.tickets), 10, 'the door agent of the event reads all its tickets');
reset role;

select set_config('request.jwt.claims', '{"sub":"c6666666-0000-0000-0000-000000000006","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.tickets), 0, 'the manager of another organization reads none');
reset role;

-- A linked parent reads the ticket of a child.
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex)
values ('f0000000-0000-0000-0000-000000000810', 'c2222222-0000-0000-0000-000000000002', 'Petit', 'Enfant', current_date - interval '10 years', 'male');
insert into public.guardian_links (guardian_id, participant_id, relationship, consent_at, status)
values ('c7777777-0000-0000-0000-000000000007', 'f0000000-0000-0000-0000-000000000810', 'mother', now(), 'verified');
select pg_temp.reg(10, 'c2222222-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-0000000008e1', 'cccccccc-0000-0000-0000-0000000008a1');
select pg_temp.go(10, 'pending_payment');
select pg_temp.go(10, 'paid');
select set_config('request.jwt.claims', '{"sub":"c7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.tickets), 1, 'the linked parent reads the ticket of their child, and only that one');
reset role;

-- ---------------------------------------------------------------- reissue (RG-11)
select set_config('request.jwt.claims', '{"sub":"c1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create temp table t_old (label text primary key, id uuid);
grant all on t_old to public;
insert into t_old select 'one', id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801' and status = 'active';
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000801')), 'OK', 'the owner reissues an active ticket');
reset role;
select is((select status::text from public.tickets where id = (select id from t_old where label = 'one')), 'revoked', 'the old ticket is voided');
select is((select reason::text from public.ticket_revocations where ticket_id = (select id from t_old where label = 'one')), 'reissued', 'with the reason reissued');
select is((select count(*)::int from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801' and status <> 'revoked'), 1,
  'exactly one live ticket remains for the participant and the session');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801' and status <> 'revoked'), 'active',
  'and it is active, as the old one was');
select is((select replaced_by from public.ticket_revocations where ticket_id = (select id from t_old where label = 'one')),
  (select id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000801' and status <> 'revoked'), 'the revocation points at its replacement');
select is((select status::text from public.ticket_check((select id from t_old where label = 'one'), '55555555-0000-0000-0000-000000000801')), 'revoked',
  'the online check refuses the old ticket after the reissue (T23)');
select set_config('request.jwt.claims', '{"sub":"c1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000801')), 'OK', 'a second reissue the same day');
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000801')), 'OK', 'and a third');
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000801')), 'TROP_DE_DEMANDES', 'a fourth is refused');
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000806')), 'DEJA_UTILISE', 'a used ticket is not reissued');
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000805')), 'AUCUN_BILLET', 'a cancelled file has no ticket to reissue');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000811' and status <> 'revoked'), 'pending', 'a pending ticket exists for the file still waiting for its papers');
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000811')), 'OK', 'it can be reissued');
select is((select status::text from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000811' and status <> 'revoked'), 'pending', 'and the new one is pending too: a reissue never activates');
reset role;

-- The desk reissues for somebody without a phone, with no daily limit.
select set_config('request.jwt.claims', '{"sub":"c5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000804')), 'OK', 'the door agent reissues a ticket');
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000804')), 'OK', 'again');
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000804')), 'OK', 'again');
select is((select code from public.reissue_ticket('d0000000-0000-0000-0000-000000000804')), 'OK', 'and a fourth time: the limit is for owners');
reset role;
select set_config('request.jwt.claims', '{"sub":"c6666666-0000-0000-0000-000000000006","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.reissue_ticket('d0000000-0000-0000-0000-000000000804') $$, 'P0002', 'not_found', 'the staff of another organization reissues nothing');
reset role;

-- ---------------------------------------------------------------- revocation by a manager
select set_config('request.jwt.claims', '{"sub":"c4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
create temp table t_target (label text primary key, id uuid);
grant all on t_target to public;
insert into t_target select 'seven', id from public.tickets where registration_id = 'd0000000-0000-0000-0000-000000000807' and status = 'active';
select throws_ok($$ select public.revoke_ticket((select id from t_target where label = 'seven'), 'refunded', 'not a manual reason') $$, '22023', 'invalid_reason', 'only fraud and correction are manual reasons');
select is((select code from public.revoke_ticket((select id from t_target where label = 'seven'), 'fraud', 'ok')), 'MOTIF_REQUIS', 'a manual revocation says why');
select is((select code from public.revoke_ticket((select id from t_target where label = 'seven'), 'fraud', 'Billet copié et présenté deux fois')), 'OK', 'the manager revokes a ticket with a reason');
select is((select code from public.revoke_ticket((select id from t_target where label = 'seven'), 'fraud', 'Billet copié et présenté deux fois')), 'DEJA_REVOQUE', 'twice is refused');
select ok((select count(*) >= 1 from public.ticket_revocations), 'the manager reads the revocations of the event');
reset role;
select is((select status::text from public.ticket_check((select id from t_target where label = 'seven'), '55555555-0000-0000-0000-000000000801')), 'revoked', 'the online check refuses the revoked ticket (T23)');
select is((select note from public.ticket_revocations where ticket_id = (select id from t_target where label = 'seven')), 'Billet copié et présenté deux fois', 'the reason stays on the record');

select set_config('request.jwt.claims', '{"sub":"c5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.revoke_ticket((select id from public.tickets limit 1), 'fraud', 'Un agent ne révoque pas') $$, 'P0002', 'not_found', 'a door agent revokes no ticket');
select is((select count(*)::int from public.ticket_revocations), 0, 'and reads no revocation');
reset role;
select set_config('request.jwt.claims', '{"sub":"c6666666-0000-0000-0000-000000000006","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.revoke_ticket((select id from t_target where label = 'seven'), 'fraud', 'Autre organisation') $$, 'P0002', 'not_found', 'nor the manager of another organization');
reset role;

select * from finish();
rollback;
