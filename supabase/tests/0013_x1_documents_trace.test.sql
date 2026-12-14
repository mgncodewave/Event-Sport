-- X1-01 (review of release R1, docs/securite/REVUE_2026-12-04_R1.md): a file that goes away with its category must not
-- leave its objects in the private bucket (SEC-31, T36). The rows of the deposits go with the file (cascade), so the
-- deletion job needs another way to know which objects are owed a deletion.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('c1111111-0000-0000-0000-000000000001', '24165000001'), -- A: adult whose file stays
  ('c2222222-0000-0000-0000-000000000002', '24165000002'), -- B: adult whose file is dropped with its category
  ('c4444444-0000-0000-0000-000000000004', '24165000004'); -- M: event manager
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000b1', 'Exemple Org X1', 'exemple-org-x1');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b1', 'Exemple X1', 'exemple-x1', 'Football');
insert into public.event_sessions (event_id, name, starts_at, ends_at) values
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'Exemple', now() + interval '8 days', now() + interval '8 days 6 hours');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000b1', 'c4444444-0000-0000-0000-000000000004', 'event_manager', null, null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'Exemple adultes', 18, 40, 20, 3000),
  ('cccccccc-0000-0000-0000-0000000000a2', 'eeeeeeee-0000-0000-0000-0000000000b1', 'Exemple retiree', 18, 40, 20, 3000);
insert into public.required_documents (event_id, category_id, type, applies_to) values
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'cccccccc-0000-0000-0000-0000000000a1', 'identity', 'all'),
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'cccccccc-0000-0000-0000-0000000000a2', 'identity', 'all');
update public.profiles set first_name = 'Exemple', last_name = 'Adulte ' || right(id::text, 1), birth_date = current_date - interval '30 years 3 months', sex = 'female'
 where id in ('c1111111-0000-0000-0000-000000000001', 'c2222222-0000-0000-0000-000000000002');
insert into public.participants (id, account_id, profile_id, first_name, last_name, birth_date, sex)
select ('f' || right(id::text, 35))::uuid, id, id, first_name, last_name, birth_date, sex
from public.profiles where id in ('c1111111-0000-0000-0000-000000000001', 'c2222222-0000-0000-0000-000000000002');

-- A (documents in review, stays) and B (hold elapsed: took no seat, holds two objects: a clean copy and an unfinished upload).
select set_config('app.registration_transition', 'on', true);
insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, amount_fcfa, age_at_reference) values
  ('d0000000-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000000a1', 'c1111111-0000-0000-0000-000000000001', 'documents_review', 3000, 30),
  ('d0000000-0000-0000-0000-0000000000b1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'f2222222-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-0000000000a2', 'c2222222-0000-0000-0000-000000000002', 'expired', 3000, 30);
select set_config('app.registration_transition', 'off', true);
insert into public.documents (id, registration_id, event_id, type, status, storage_path, content_type, size_bytes, uploaded_by, delete_after) values
  ('0b000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'identity', 'pending',
   'c1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000000a1/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 'image/jpeg', 100, 'c1111111-0000-0000-0000-000000000001', now() + interval '38 days'),
  ('0b000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-0000000000b1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'identity', 'pending',
   'c2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-0000000000b1/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg', 'image/jpeg', 100, 'c2222222-0000-0000-0000-000000000002', now() + interval '38 days');
insert into public.documents (id, registration_id, event_id, type, status, storage_path, uploaded_by, delete_after) values
  ('0b000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-0000000000b1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'identity', 'uploading',
   'c2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-0000000000b1/dddddddd-dddd-dddd-dddd-dddddddddddd.part', 'c2222222-0000-0000-0000-000000000002', now() + interval '38 days');

-- ---------------------------------------------------------------- the manager removes the category of B
select set_config('request.jwt.claims', '{"sub":"c4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$ select public.replace_event_categories('eeeeeeee-0000-0000-0000-0000000000b1',
  (select jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label, 'age_min', c.age_min, 'age_max', c.age_max, 'sex', c.sex, 'quota', c.quota,
     'price_fcfa', c.price_fcfa, 'documents', jsonb_build_array(jsonb_build_object('type', 'identity', 'applies_to', 'all'))))
   from public.categories c where c.id = 'cccccccc-0000-0000-0000-0000000000a1')) $$,
  'a manager removes a category that only holds a file which took no seat');
reset role;
select is((select count(*)::int from public.registrations where id = 'd0000000-0000-0000-0000-0000000000b1'), 0,
  'the file of that category went with it');
select is((select count(*)::int from public.documents where registration_id = 'd0000000-0000-0000-0000-0000000000b1'), 0,
  'and so did the rows of its deposits');

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select ok(exists (select 1 from public.documents_due_for_deletion(1000)
                  where storage_path = 'c2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-0000000000b1/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg'),
  'the clean copy of the deleted file is still listed for the deletion job (SEC-31)');
select ok(exists (select 1 from public.documents_due_for_deletion(1000)
                  where storage_path = 'c2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-0000000000b1/dddddddd-dddd-dddd-dddd-dddddddddddd.part'),
  'and so is the incoming object of a deposit that never finished');
select ok(not exists (select 1 from public.documents_due_for_deletion(1000) where storage_path like 'c1111111-%'),
  'a file that is still there is not listed before its time');
select is((select count(*)::int from public.documents_due_for_deletion(1000) where storage_path like 'c2222222-%'), 2,
  'exactly the two objects of the deleted file are listed');
select is(public.mark_documents_deleted((select array_agg(id) from public.documents_due_for_deletion(1000) where storage_path like 'c2222222-%')), 0,
  'the job marks them done (no document row is left to update)');
select is((select count(*)::int from public.documents_due_for_deletion(1000) where storage_path like 'c2222222-%'), 0,
  'once removed, an object is no longer listed');
reset role;
select is((select count(*)::int from public.document_storage_tombstones), 0, 'and no trace stays behind');

-- ---------------------------------------------------------------- the job itself must not create work for the next run
insert into public.documents (id, registration_id, event_id, type, status, storage_path, uploaded_by, created_at, delete_after) values
  ('0b000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'medical_certificate', 'uploading',
   'c1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000000a1/eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee.part', 'c1111111-0000-0000-0000-000000000001',
   now() - interval '3 hours', now() + interval '38 days');
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is(public.mark_documents_deleted(array['0b000000-0000-0000-0000-000000000004'::uuid]), 0,
  'an aborted upload removed by the job is deleted...');
reset role;
select is((select count(*)::int from public.document_storage_tombstones), 0, '...without leaving a trace of the object the job has just removed');

select * from finish();
rollback;
