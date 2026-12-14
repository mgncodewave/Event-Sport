-- P07: an export of payments is audited, and only Finance of the event may make one.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('e4444444-0000-0000-0000-000000000004', '24165000004'), -- FIN: Finance
  ('e7777777-0000-0000-0000-000000000007', '24165000007'), -- MGR: event manager
  ('e8888888-0000-0000-0000-000000000008', '24165000008'), -- DESK: door agent
  ('ebbbbbbb-0000-0000-0000-00000000000b', '24165000011'); -- OFIN: Finance of another organization
insert into public.organizations (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-0000000000a8', 'Exemple Org P07 export', 'exemple-org-p07-export'),
  ('aaaaaaaa-0000-0000-0000-0000000000b8', 'Exemple Org P07 export autre', 'exemple-org-p07-export-autre');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000008e1', 'aaaaaaaa-0000-0000-0000-0000000000a8', 'Exemple export', 'exemple-p07-export', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000a8', 'e4444444-0000-0000-0000-000000000004', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a8', 'e7777777-0000-0000-0000-000000000007', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a8', 'e8888888-0000-0000-0000-000000000008', 'door_agent', 'eeeeeeee-0000-0000-0000-0000000008e1', now() + interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-0000000000b8', 'ebbbbbbb-0000-0000-0000-00000000000b', 'finance', null, null);

set local role anon;
select throws_ok($$ select public.log_payments_export('eeeeeeee-0000-0000-0000-0000000008e1', 3) $$, '42501', null, 'the public cannot log an export');
reset role;

select set_config('request.jwt.claims', '{"sub":"e8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.log_payments_export('eeeeeeee-0000-0000-0000-0000000008e1', 3) $$, '42501', 'forbidden', 'a desk agent exports no payment');
reset role;

select set_config('request.jwt.claims', '{"sub":"e7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.log_payments_export('eeeeeeee-0000-0000-0000-0000000008e1', 3) $$, '42501', 'forbidden', 'the event''s manager reads no payment, so exports none');
reset role;

select set_config('request.jwt.claims', '{"sub":"ebbbbbbb-0000-0000-0000-00000000000b","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.log_payments_export('eeeeeeee-0000-0000-0000-0000000008e1', 3) $$, '42501', 'forbidden', 'Finance of another organization exports nothing here');
reset role;

select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.log_payments_export('eeeeeeee-0000-0000-0000-0000000008e1', -1) $$, '22023', 'invalid_rows', 'a negative row count is refused');
select lives_ok($$ select public.log_payments_export('eeeeeeee-0000-0000-0000-0000000008e1', 12) $$, 'Finance of the event exports');
reset role;

select is((select (after ->> 'rows')::int from public.audit_log where action = 'payments.exported' and target_id = 'eeeeeeee-0000-0000-0000-0000000008e1'),
  12, 'the export is in the audit log, with its row count');

select * from finish();
rollback;
