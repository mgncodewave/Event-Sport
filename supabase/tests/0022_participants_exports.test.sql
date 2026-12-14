-- P11 (part 2): participants list (phones masked), pseudonymised statistics, audited exports (T15).
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('e1111111-0000-0000-0000-0000000000a1', '24166400001'), -- MGR
  ('e2222222-0000-0000-0000-0000000000a2', '24166400002'), -- FIN
  ('e3333333-0000-0000-0000-0000000000a3', '24166400003'), -- COM
  ('e4444444-0000-0000-0000-0000000000a4', '24166400004'), -- VER: document verifier
  ('e5555555-0000-0000-0000-0000000000a5', '24166400005'), -- ADM: platform admin
  ('e6666666-0000-0000-0000-0000000000a6', '24166400006'), -- OWN: owner of the files
  ('e7777777-0000-0000-0000-0000000000a7', '24166400007'); -- STR
insert into public.profiles (id, phone) values ('e6666666-0000-0000-0000-0000000000a6', '+24166400006') on conflict (id) do update set phone = excluded.phone;
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000e1', 'Exemple Org P11b', 'exemple-org-p11b');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000012e1', 'aaaaaaaa-0000-0000-0000-0000000000e1', 'Exemple P11b', 'exemple-p11b', 'Football');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'e1111111-0000-0000-0000-0000000000a1', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'e2222222-0000-0000-0000-0000000000a2', 'finance', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'e3333333-0000-0000-0000-0000000000a3', 'communication', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'e4444444-0000-0000-0000-0000000000a4', 'document_verifier', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'e5555555-0000-0000-0000-0000000000a5', 'platform_admin', null, null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000012a1', 'eeeeeeee-0000-0000-0000-0000000012e1', 'Exemple Adultes', 18, 80, 500, 0),
  ('cccccccc-0000-0000-0000-0000000012a2', 'eeeeeeee-0000-0000-0000-0000000012e1', 'Exemple Jeunes', 12, 17, 500, 0);

-- 1-4 adults (men, 30 years), 5 an adult woman, 6 a 14-year-old girl.
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex)
select ('f0000000-0000-0000-0000-000000012' || lpad(n::text, 3, '0'))::uuid, 'e6666666-0000-0000-0000-0000000000a6',
       case when n = 1 then 'Éloïse' else 'Exemple' end, 'Joueur' || n,
       case when n = 6 then current_date - interval '14 years' else current_date - interval '30 years' end,
       case when n in (5, 6) then 'female'::public.sex else 'male'::public.sex end
from generate_series(1, 7) n;
insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, amount_fcfa, age_at_reference, consent_participation_at)
select ('d0000000-0000-0000-0000-000000012' || lpad(n::text, 3, '0'))::uuid, 'eeeeeeee-0000-0000-0000-0000000012e1',
       ('f0000000-0000-0000-0000-000000012' || lpad(n::text, 3, '0'))::uuid,
       case when n = 6 then 'cccccccc-0000-0000-0000-0000000012a2' else 'cccccccc-0000-0000-0000-0000000012a1' end::uuid,
       'e6666666-0000-0000-0000-0000000000a6', 'draft', 0, case when n = 6 then 14 else 30 end, now()
from generate_series(1, 7) n;
-- a draft (7) never appears; the others go to pending_payment.
select private.transition_registration(('d0000000-0000-0000-0000-000000012' || lpad(n::text, 3, '0'))::uuid, 'pending_payment', 'test', now() + interval '10 minutes')
from generate_series(1, 6) n;

-- Manager: the list.
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::integer from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1')), 6, 'the manager lists the 6 files (not the draft)');
select is((select max(total) from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1', p_limit => 2)), 6::bigint, 'the total is returned with a page of 2');
select is((select count(*)::integer from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1', p_limit => 2, p_offset => 4)), 2, 'the last page holds 2 rows');
select is((select count(*)::integer from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1', p_category_id => 'cccccccc-0000-0000-0000-0000000012a2')), 1, 'the category filter works');
select is((select count(*)::integer from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1', p_status => 'paid')), 0, 'the status filter works');
select is((select count(*)::integer from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1', p_search => 'joueur3')), 1, 'the search finds a name');
select is((select count(*)::integer from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1', p_search => 'INS-D0000000')), 6, 'the search finds a file reference');
select is((select phone_masked from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1', p_search => 'joueur2')), '+241 66 •• •• 06', 'the phone is masked');
select ok(not exists (select 1 from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1') where phone_masked like '%400006%'), 'the full number is never returned');

-- Statistics: groups of 3 or more are shown, the rest merged.
select is((select n from public.participants_statistics('eeeeeeee-0000-0000-0000-0000000012e1') where category = 'Exemple Adultes' and sex = 'male'), 4::bigint, 'a group of four men is counted');
select is((select n from public.participants_statistics('eeeeeeee-0000-0000-0000-0000000012e1') where category = 'autres'), 2::bigint, 'the two small groups are merged under "autres"');
select is((select count(*)::integer from public.participants_statistics('eeeeeeee-0000-0000-0000-0000000012e1') where n < 3 and category <> 'autres'), 0, 'no group under 3 is shown');

-- Export gate: manager.
select lives_ok($$ select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'participants', 6) $$, 'the manager logs a participants export');
select throws_ok($$ select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'documents', 6) $$, '22023', 'invalid_type', 'documents can never be exported');
select throws_ok($$ select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'participants', -1) $$, '22023', 'invalid_rows', 'a negative count is refused');
reset role;
select is((select count(*)::integer from public.audit_log where action = 'participants.exported' and target_id = 'eeeeeeee-0000-0000-0000-0000000012e1'), 1, 'the export is audited');
select is((select count(*)::integer from public.audit_log where action = 'export.alert'), 0, 'a small export raises no alert');

-- A big export raises an alert, and so does the third of the hour.
select set_config('request.jwt.claims', '{"sub":"e1111111-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'attendance', 800);
reset role;
select is((select count(*)::integer from public.audit_log where action = 'export.alert'), 1, 'a big export raises an alert');
select is((select count(*)::integer from public.notifications where kind = 'export.alert' and profile_id = 'e5555555-0000-0000-0000-0000000000a5'), 1, 'the platform admin is notified');
set local role authenticated;
select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'statistics', 6);
reset role;
select is((select count(*)::integer from public.audit_log where action = 'export.alert'), 2, 'the third export of the hour raises an alert');

-- Other roles.
select set_config('request.jwt.claims', '{"sub":"e3333333-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'statistics', 6) $$, 'communication exports statistics');
select throws_ok($$ select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'participants', 6) $$, '42501', 'forbidden', 'communication cannot export the participants');
select throws_ok($$ select * from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1') $$, '42501', 'forbidden', 'communication cannot list the participants');
reset role;
select set_config('request.jwt.claims', '{"sub":"e2222222-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'statistics', 6) $$, '42501', 'forbidden', 'finance cannot export statistics');
select throws_ok($$ select * from public.participants_statistics('eeeeeeee-0000-0000-0000-0000000012e1') $$, '42501', 'forbidden', 'finance cannot read statistics');
reset role;
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-0000000000a4","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.log_export('eeeeeeee-0000-0000-0000-0000000012e1', 'participants', 6) $$, '42501', 'forbidden', 'a document verifier cannot export');
reset role;
select set_config('request.jwt.claims', '{"sub":"e7777777-0000-0000-0000-0000000000a7","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.participants_list('eeeeeeee-0000-0000-0000-0000000012e1') $$, '42501', 'forbidden', 'a stranger cannot list the participants');

select * from finish();
rollback;
