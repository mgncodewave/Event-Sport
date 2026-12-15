-- P11 (part 1): risk register and incidents. The library holds the 58 risks of doc 05; a manager copies it into an event and
-- rates it; any staff member of the event reports an incident, only the manager resolves it; strangers see nothing; every change is audited.
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email := coalesce(new.email, new.id || '@staff.exemple.test'); new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('e1111111-0000-0000-0000-000000000001', '24166300001'), -- MGR
  ('e2222222-0000-0000-0000-000000000002', '24166300002'), -- AG: door agent
  ('e3333333-0000-0000-0000-000000000003', '24166300003'), -- FIN: finance
  ('e4444444-0000-0000-0000-000000000004', '24166300004'), -- STR: stranger
  ('e5555555-0000-0000-0000-000000000005', '24166300005'); -- MGR2: manager of another organization
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'Exemple Org P11', 'exemple-org-p11'),
  ('aaaaaaaa-0000-0000-0000-0000000000d2', 'Exemple Autre Org P11', 'exemple-autre-org-p11');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000011e1', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'Exemple P11', 'exemple-p11', 'Football'),
  ('eeeeeeee-0000-0000-0000-0000000011e2', 'aaaaaaaa-0000-0000-0000-0000000000d2', 'Exemple P11 autre', 'exemple-p11-autre', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'e1111111-0000-0000-0000-000000000001', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'e2222222-0000-0000-0000-000000000002', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000011e1', now() + interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'e3333333-0000-0000-0000-000000000003', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000d2', 'e5555555-0000-0000-0000-000000000005', 'event_manager', null, null);

-- The library: 58 risks, 6 critical (score 15 and above), ratings within bounds.
select is((select count(*)::integer from public.risk_library), 58, 'the library holds the 58 risks of doc 05');
select is((select count(*)::integer from public.risk_library where probability * impact >= 15), 6, 'six risks are critical');
select is((select probability * impact from public.risk_library where id = 'R50'), 20, 'R50 (company not formalised) is rated 5 x 4 = 20');

-- Staff roles need aal2 (the door agent excepted).
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is(public.risks_instantiate('eeeeeeee-0000-0000-0000-0000000011e1'), 58, 'a manager copies the library into their event');
select is(public.risks_instantiate('eeeeeeee-0000-0000-0000-0000000011e1'), 0, 'a second copy adds nothing');
select is((select count(*)::integer from public.event_risks where event_id = 'eeeeeeee-0000-0000-0000-0000000011e1'), 58, 'the manager reads the 58 event risks');
select throws_ok($$ select public.risks_instantiate('eeeeeeee-0000-0000-0000-0000000011e2') $$, 'P0002', 'not_found', 'a manager cannot copy into another organization''s event');

select lives_ok($$ select public.risk_update((select id from public.event_risks where library_id = 'R29' and event_id = 'eeeeeeee-0000-0000-0000-0000000011e1'),
  p_probability => 2, p_status => 'mitigating', p_owner_id => 'e2222222-0000-0000-0000-000000000002', p_note => 'Test hors ligne fait') $$,
  'the manager rates a risk, sets a status, an owner and a note');
select is((select score from public.event_risks where library_id = 'R29' and event_id = 'eeeeeeee-0000-0000-0000-0000000011e1'), 6, 'the score follows the rating (2 x 3)');
select throws_ok($$ select public.risk_update((select id from public.event_risks where library_id = 'R29' and event_id = 'eeeeeeee-0000-0000-0000-0000000011e1'), p_probability => 6) $$,
  '23514', null, 'a probability above 5 is refused');
select throws_ok($$ select public.risk_update((select id from public.event_risks where library_id = 'R29' and event_id = 'eeeeeeee-0000-0000-0000-0000000011e1'),
  p_owner_id => 'e4444444-0000-0000-0000-000000000004') $$, '22023', 'owner_not_staff', 'the owner must be a staff member');
select lives_ok($$ select public.risk_update((select id from public.event_risks where library_id = 'R29' and event_id = 'eeeeeeee-0000-0000-0000-0000000011e1'),
  p_owner_id => '00000000-0000-0000-0000-000000000000') $$, 'the nil uuid clears the owner');
select is((select owner_id from public.event_risks where library_id = 'R29' and event_id = 'eeeeeeee-0000-0000-0000-0000000011e1'), null::uuid, 'the owner is cleared');
select ok(public.risk_add('eeeeeeee-0000-0000-0000-0000000011e1', 'Logistique', 'Sono en panne', 3, 2, 'Second ampli', 'Mégaphone') is not null, 'a manager adds an event-specific risk');

-- Incidents: any staff member reports, the manager resolves.
reset role;
select set_config('request.jwt.claims', '{"sub":"e2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create temp table inc as select public.incident_create('eeeeeeee-0000-0000-0000-0000000011e1', 'Joueur blessé', 'Entorse, secours appelés', 'high') as id;
grant select on inc to authenticated;
select ok((select id is not null from inc), 'a door agent reports an incident');
select is((select count(*)::integer from public.event_incidents), 1, 'the agent reads the incident of their event');
select is((select count(*)::integer from public.event_risks), 59, 'the agent reads the event risks');
select throws_ok($$ select public.incident_resolve((select id from inc), 'Pris en charge') $$, 'P0002', 'not_found', 'a door agent cannot resolve an incident');
select throws_ok($$ select public.risks_instantiate('eeeeeeee-0000-0000-0000-0000000011e1') $$, 'P0002', 'not_found', 'a door agent cannot copy the library');
select throws_ok($$ insert into public.event_risks (event_id, category, title, probability, impact) values ('eeeeeeee-0000-0000-0000-0000000011e1', 'x', 'direct write', 1, 1) $$,
  '42501', null, 'nobody writes the register directly');
select throws_ok($$ select public.incident_create('eeeeeeee-0000-0000-0000-0000000011e2', 'Autre événement') $$, 'P0002', 'not_found', 'an agent cannot report on another event');

reset role;
select is((select count(*)::integer from public.notifications where kind = 'incident.reported'), 1, 'a serious incident alerts the manager');

select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.incident_resolve((select id from inc), '') $$, '22023', 'resolution_required', 'a resolution is required');
select lives_ok($$ select public.incident_resolve((select id from inc), 'Pris en charge par les secours') $$, 'the manager resolves the incident');
select is((select status::text from public.event_incidents where id = (select id from inc)), 'resolved', 'the incident is resolved');

-- Strangers and other organizations see nothing.
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::integer from public.event_risks), 0, 'a stranger reads no risk');
select is((select count(*)::integer from public.event_incidents), 0, 'a stranger reads no incident');
reset role;
select set_config('request.jwt.claims', '{"sub":"e5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::integer from public.event_risks where event_id = 'eeeeeeee-0000-0000-0000-0000000011e1'), 0, 'a manager of another organization reads nothing');
select throws_ok($$ select * from public.risk_library $$, '42501', null, 'the library is not readable directly');

-- Audit: every change is recorded.
reset role;
select ok((select count(*) from public.audit_log where action = 'risks.instantiated' and target_id = 'eeeeeeee-0000-0000-0000-0000000011e1') = 1, 'the copy is audited');
select ok((select count(*) from public.audit_log where action in ('risk.updated', 'incident.created', 'incident.resolved')) >= 4, 'updates, incident reports and resolutions are audited');


-- Technical health: platform admin only, counts only.
reset role;
insert into public.members (organization_id, profile_id, role) values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'e4444444-0000-0000-0000-000000000004', 'platform_admin');
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((public.platform_health() ->> 'incidents_open')::integer, 0, 'the health board counts open incidents (the only one is resolved)');
select is((public.platform_health() ->> 'critical_risks_open')::integer, 5, 'the health board counts the open critical risks (R29 was lowered)');
select ok(public.platform_health() ? 'last_audit_at', 'the health board returns the last audit time');
reset role;
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.platform_health() $$, '42501', 'forbidden', 'a manager cannot read the health board');

-- Audit viewer: platform admins read, filters work, nobody rewrites the log.
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok((select count(*) from public.audit_search()) > 0, 'a platform admin reads the audit log');
select ok((select count(*) from public.audit_search(p_action => 'risks.instantiated')) >= 1, 'the action filter finds the copy of the risks');
select is((select count(*)::integer from public.audit_search(p_action => 'risks.instantiated', p_from => now() + interval '1 day')), 0, 'the period filter excludes it');
select throws_ok($$ update public.audit_log set action = 'tampered.xx' $$, '42501', null, 'nobody can rewrite the audit log');
reset role;
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select * from public.audit_search() $$, '42501', 'forbidden', 'a manager cannot read the audit log');

select * from finish();
rollback;
