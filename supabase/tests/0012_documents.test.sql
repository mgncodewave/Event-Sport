-- P06: deposit and verification of documents.
-- T14 (a verifier of another event, with an expired role or without the second factor, is refused and logged),
-- T36 (deletion 30 days after the event, with a report), SEC-10 / SEC-11 (nothing readable through the API, quota,
-- every consultation logged), RG-14 (a refusal has a reason, three refusals go to a manager).
-- T13 (fake files, EXIF) is checked on the server code, where the bytes are read (src/server/documents/__tests__).
begin;
create extension if not exists pgtap with schema extensions;
select plan(123);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email := coalesce(new.email, new.id || '@staff.exemple.test'); new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('b1111111-0000-0000-0000-000000000001', '24164000001'), -- A: adult
  ('b2222222-0000-0000-0000-000000000002', '24164000002'), -- P: parent of a minor
  ('b3333333-0000-0000-0000-000000000003', '24164000003'), -- S: a stranger (adult, no document asked)
  ('b4444444-0000-0000-0000-000000000004', '24164000004'), -- V: document verifier of the organization
  ('b5555555-0000-0000-0000-000000000005', '24164000005'), -- W: verifier of ANOTHER event only
  ('b6666666-0000-0000-0000-000000000006', '24164000006'), -- M: event manager
  ('b7777777-0000-0000-0000-000000000007', '24164000007'), -- X: platform admin
  ('b8888888-0000-0000-0000-000000000008', '24164000008'), -- D: adult with a draft file
  ('b9999999-0000-0000-0000-000000000009', '24164000009'), -- E: verifier whose role has expired
  ('baaaaaaa-0000-0000-0000-00000000000a', '24164000010'), -- Q: verifier for the quota test
  ('bbbbbbbb-0000-0000-0000-00000000000b', '24164000011'); -- R: rate limit
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000a6', 'Exemple Org P06', 'exemple-org-p06');
update public.profiles set first_name = 'Vérificateur', last_name = 'Exemple' where id = 'b4444444-0000-0000-0000-000000000004';

-- Two events (the second only exists so that a verifier can be scoped to it). Drafts: no blocker to publish here.
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000006e1', 'aaaaaaaa-0000-0000-0000-0000000000a6', 'Exemple P06', 'exemple-p06', 'Football'),
  ('eeeeeeee-0000-0000-0000-0000000006e2', 'aaaaaaaa-0000-0000-0000-0000000000a6', 'Exemple P06 autre', 'exemple-p06-autre', 'Football');
insert into public.event_sessions (event_id, name, starts_at, ends_at) values
  ('eeeeeeee-0000-0000-0000-0000000006e1', 'Exemple', now() + interval '8 days', now() + interval '8 days 6 hours'),
  ('eeeeeeee-0000-0000-0000-0000000006e2', 'Exemple', now() + interval '9 days', now() + interval '9 days 6 hours');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000a6', 'b4444444-0000-0000-0000-000000000004', 'document_verifier', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a6', 'b5555555-0000-0000-0000-000000000005', 'document_verifier', 'eeeeeeee-0000-0000-0000-0000000006e2', null),
  ('aaaaaaaa-0000-0000-0000-0000000000a6', 'b6666666-0000-0000-0000-000000000006', 'event_manager', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a6', 'b7777777-0000-0000-0000-000000000007', 'platform_admin', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a6', 'b9999999-0000-0000-0000-000000000009', 'document_verifier', null, now() - interval '1 day'),
  ('aaaaaaaa-0000-0000-0000-0000000000a6', 'baaaaaaa-0000-0000-0000-00000000000a', 'document_verifier', null, null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000006a1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'Exemple adultes', 18, 40, 20, 3000),
  ('cccccccc-0000-0000-0000-0000000006b1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'Exemple 12-14', 12, 14, 20, 3000),
  ('cccccccc-0000-0000-0000-0000000006c1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'Exemple sans papier', 18, 40, 20, 3000);
-- Adults: an identity paper. 12-14: identity for everybody, parental authorization for minors only.
insert into public.required_documents (event_id, category_id, type, applies_to) values
  ('eeeeeeee-0000-0000-0000-0000000006e1', 'cccccccc-0000-0000-0000-0000000006a1', 'identity', 'all'),
  ('eeeeeeee-0000-0000-0000-0000000006e1', 'cccccccc-0000-0000-0000-0000000006b1', 'identity', 'all'),
  ('eeeeeeee-0000-0000-0000-0000000006e1', 'cccccccc-0000-0000-0000-0000000006b1', 'parental_authorization', 'minors');

update public.profiles set first_name = 'Exemple', last_name = 'Adulte ' || right(id::text, 1), birth_date = current_date - interval '30 years 3 months', sex = 'male'
 where id in ('b1111111-0000-0000-0000-000000000001', 'b2222222-0000-0000-0000-000000000002', 'b3333333-0000-0000-0000-000000000003',
              'b8888888-0000-0000-0000-000000000008', 'bbbbbbbb-0000-0000-0000-00000000000b');
insert into public.participants (id, account_id, profile_id, first_name, last_name, birth_date, sex)
select ('f' || right(id::text, 35))::uuid, id, id, first_name, last_name, birth_date, sex
from public.profiles where id in ('b1111111-0000-0000-0000-000000000001', 'b3333333-0000-0000-0000-000000000003',
  'b8888888-0000-0000-0000-000000000008', 'bbbbbbbb-0000-0000-0000-00000000000b');
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex) values
  ('c1111111-0000-0000-0000-0000000006c1', 'b2222222-0000-0000-0000-000000000002', 'Exemple', 'Enfant', current_date - interval '13 years 6 months', 'male');
insert into public.guardian_links (guardian_id, participant_id, relationship, consent_at) values
  ('b2222222-0000-0000-0000-000000000002', 'c1111111-0000-0000-0000-0000000006c1', 'mother', now());

-- Files: A (adult, paid), child (paid), S (paid, nothing asked), D (draft), R (draft, rate limit).
select set_config('app.registration_transition', 'on', true);
insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, amount_fcfa, age_at_reference) values
  ('d0000000-0000-0000-0000-0000000006a1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000006a1', 'b1111111-0000-0000-0000-000000000001', 'paid', 3000, 30),
  ('d0000000-0000-0000-0000-0000000006b1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'c1111111-0000-0000-0000-0000000006c1', 'cccccccc-0000-0000-0000-0000000006b1', 'b2222222-0000-0000-0000-000000000002', 'paid', 3000, 13),
  ('d0000000-0000-0000-0000-0000000006c1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'f3333333-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-0000000006c1', 'b3333333-0000-0000-0000-000000000003', 'paid', 3000, 30),
  ('d0000000-0000-0000-0000-0000000006d1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'f8888888-0000-0000-0000-000000000008', 'cccccccc-0000-0000-0000-0000000006a1', 'b8888888-0000-0000-0000-000000000008', 'draft', 3000, 30),
  ('d0000000-0000-0000-0000-0000000006e1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'fbbbbbbb-0000-0000-0000-00000000000b', 'cccccccc-0000-0000-0000-0000000006a1', 'bbbbbbbb-0000-0000-0000-00000000000b', 'draft', 3000, 30);
select set_config('app.registration_transition', 'off', true);

create temp table t_docs (label text primary key, id uuid);
grant all on t_docs to public;

-- ---------------------------------------------------------------- nothing is open to the data API
select case when to_regclass('storage.buckets') is null
  then skip('this stack runs without the storage service: the server creates the bucket on first use', 3)
  else collect_tap(
    results_eq($$ select public from storage.buckets where id = 'documents' $$, $$ values (false) $$, 'the bucket is private'),
    results_eq($$ select file_size_limit from storage.buckets where id = 'documents' $$, $$ values (8388608::bigint) $$,
      'the bucket stops a file over 8 MiB'),
    is_empty($$ select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' $$,
      'no storage policy: the bytes only move through the server')
  ) end;

set local role anon;
select throws_ok($$ select * from public.documents $$, '42501', null, 'the public reads no document row');
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'identity', 'image/jpeg', 1000) $$, '42501', null,
  'the public cannot start a deposit');
reset role;

-- ---------------------------------------------------------------- A: deposit, step 1
select set_config('request.jwt.claims', '{"sub":"b1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.documents $$, '42501', null, 'a signed-in user reads no document row either');
select is((select count(*)::int from public.document_access_log), 0, 'nor an entry of the consultation log (platform administrators only)');
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006b1', 'identity', 'image/jpeg', 1000) $$,
  'P0002', 'not_found', 'someone else''s child file is not found (T05)');
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'parental_authorization', 'image/jpeg', 1000) $$,
  'P0001', 'document_not_required', 'a paper the category does not ask for is refused');
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'identity', 'image/gif', 1000) $$,
  'P0001', 'unsupported_type', 'a claimed format that is not photo or PDF is refused');
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'identity', 'application/pdf', 8388609) $$,
  'P0001', 'file_too_large', 'a file over 8 MiB is refused');
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'identity', 'application/pdf', 0) $$,
  'P0001', 'file_too_large', 'an empty file is refused');
select throws_ok($$ select public.start_document_upload(gen_random_uuid(), 'identity', 'image/jpeg', 1000) $$,
  'P0002', 'not_found', 'an unknown file is not found');
insert into t_docs select 'a1', document_id from public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'identity', 'image/jpeg', 1000);
select is((select count(*)::int from t_docs where label = 'a1'), 1, 'a deposit is reserved');
select matches((select upload_path from public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'identity', 'image/png', 1000)),
  '^b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/[0-9a-f-]{36}\.part$',
  'the incoming path is under the account and the file, with no name taken from the client');
select is((select status::text from public.document_upload_info((select id from t_docs where label = 'a1'))), 'uploading', 'the uploader reads their own deposit back');
reset role;
-- The second start above is an abandoned try: the server would discard it.
delete from public.documents where registration_id = 'd0000000-0000-0000-0000-0000000006a1' and id <> (select id from t_docs where label = 'a1');

select set_config('request.jwt.claims', '{"sub":"b3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.document_upload_info((select id from t_docs where label = 'a1'))), 0, 'a stranger does not read the deposit of someone else');
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006c1', 'identity', 'image/jpeg', 1000) $$,
  'P0001', 'document_not_required', 'a category without required papers takes none');
reset role;

-- ---------------------------------------------------------------- deposit, step 3 (the server, with the service key)
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select throws_ok($$ select public.finalize_document_upload((select id from t_docs where label = 'a1'), 'b2222222-0000-0000-0000-000000000002',
  'b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/11111111-1111-1111-1111-111111111111.jpg', 'image/jpeg', 900) $$,
  'P0002', 'not_found', 'the deposit is finalized for the account that started it only');
select throws_ok($$ select public.finalize_document_upload((select id from t_docs where label = 'a1'), 'b1111111-0000-0000-0000-000000000001',
  'b2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-0000000006a1/11111111-1111-1111-1111-111111111111.jpg', 'image/jpeg', 900) $$,
  'P0001', 'invalid_path', 'a path under another account is refused even from the server');
select throws_ok($$ select public.finalize_document_upload((select id from t_docs where label = 'a1'), 'b1111111-0000-0000-0000-000000000001',
  'b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/../../x.jpg', 'image/jpeg', 900) $$,
  'P0001', 'invalid_path', 'a path that climbs out is refused');
select throws_ok($$ select public.finalize_document_upload((select id from t_docs where label = 'a1'), 'b1111111-0000-0000-0000-000000000001',
  'b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/11111111-1111-1111-1111-111111111111.jpg', 'text/html', 900) $$,
  'P0001', 'unsupported_type', 'the type read by the server must be photo or PDF');
select is((select public.finalize_document_upload((select id from t_docs where label = 'a1'), 'b1111111-0000-0000-0000-000000000001',
  'b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/11111111-1111-1111-1111-111111111111.jpg', 'image/jpeg', 900))::text,
  'documents_review', 'the one asked paper sent: a paid file goes to review');
select is((select public.finalize_document_upload((select id from t_docs where label = 'a1'), 'b1111111-0000-0000-0000-000000000001',
  'b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/11111111-1111-1111-1111-111111111111.jpg', 'image/jpeg', 900))::text,
  'documents_review', 'finalizing again (a lost answer) changes nothing');
select throws_ok($$ select public.finalize_document_upload((select id from t_docs where label = 'a1'), 'b1111111-0000-0000-0000-000000000001',
  'b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/22222222-2222-2222-2222-222222222222.jpg', 'image/jpeg', 900) $$,
  'P0001', 'already_finalized', 'a finalized deposit does not take another path');
reset role;
select is((select count(*)::int from public.audit_log where action = 'document.uploaded' and target_id = (select id::text from t_docs where label = 'a1')),
  1, 'the deposit is in the audit log');

-- Authenticated users and the public can not call the server steps.
select set_config('request.jwt.claims', '{"sub":"b1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.finalize_document_upload(gen_random_uuid(), 'b1111111-0000-0000-0000-000000000001', 'x', 'image/jpeg', 1) $$,
  '42501', null, 'a signed-in user cannot finalize a deposit');
select throws_ok($$ select public.discard_document_upload(gen_random_uuid(), 'b1111111-0000-0000-0000-000000000001') $$, '42501', null, 'nor discard one');
select throws_ok($$ select * from public.documents_due_for_deletion() $$, '42501', null, 'nor list the files due for deletion');
select throws_ok($$ select public.mark_documents_deleted(array[gen_random_uuid()]) $$, '42501', null, 'nor mark files deleted');
select throws_ok($$ select public.documents_housekeeping() $$, '42501', null, 'nor purge the log');

-- ---------------------------------------------------------------- the parent sees the state, never the file
select results_eq($$ select type::text, status::text from public.registration_documents('d0000000-0000-0000-0000-0000000006a1') $$,
  $$ values ('identity', 'pending') $$, 'the owner sees the state of each asked paper');
reset role;
select set_config('request.jwt.claims', '{"sub":"b3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.registration_documents('d0000000-0000-0000-0000-0000000006a1')), 0, 'a stranger sees nothing of this file');
reset role;

-- A deposit on a draft file is kept but moves nothing (the payment comes first).
select set_config('request.jwt.claims', '{"sub":"b8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
insert into t_docs select 'd1', document_id from public.start_document_upload('d0000000-0000-0000-0000-0000000006d1', 'identity', 'application/pdf', 5000);
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select public.finalize_document_upload((select id from t_docs where label = 'd1'), 'b8888888-0000-0000-0000-000000000008',
  'b8888888-0000-0000-0000-000000000008/d0000000-0000-0000-0000-0000000006d1/33333333-3333-3333-3333-333333333333.pdf', 'application/pdf', 4000))::text,
  'draft', 'a deposit on a draft file does not move the file');
reset role;

-- ---------------------------------------------------------------- a minor: two papers, one review
select set_config('request.jwt.claims', '{"sub":"b2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
insert into t_docs select 'c-id', document_id from public.start_document_upload('d0000000-0000-0000-0000-0000000006b1', 'identity', 'image/jpeg', 1000);
insert into t_docs select 'c-pa', document_id from public.start_document_upload('d0000000-0000-0000-0000-0000000006b1', 'parental_authorization', 'image/jpeg', 1000);
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select public.finalize_document_upload((select id from t_docs where label = 'c-id'), 'b2222222-0000-0000-0000-000000000002',
  'b2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-0000000006b1/44444444-4444-4444-4444-444444444441.jpg', 'image/jpeg', 900))::text,
  'paid', 'one paper of two: the file waits for the other');
select is((select public.finalize_document_upload((select id from t_docs where label = 'c-pa'), 'b2222222-0000-0000-0000-000000000002',
  'b2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-0000000006b1/44444444-4444-4444-4444-444444444442.jpg', 'image/jpeg', 900))::text,
  'documents_review', 'both papers sent: the file goes to review');
reset role;

-- ---------------------------------------------------------------- the file with nothing asked is validated as soon as it is paid
select is((select private.docs_advance('d0000000-0000-0000-0000-0000000006c1'))::text, 'validated', 'a paid file with no paper asked is validated at once');

-- ---------------------------------------------------------------- T14: who may open a document
select set_config('request.jwt.claims', '{"sub":"b3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq($$ select ok, code from public.document_view_grant((select id from t_docs where label = 'a1')) $$,
  $$ values (false, 'FORBIDDEN') $$, 'a stranger is refused');
select throws_ok($$ select * from public.document_review_queue('eeeeeeee-0000-0000-0000-0000000006e1') $$, '42501', 'forbidden', 'a stranger gets no queue');
select throws_ok($$ select public.document_review_file('d0000000-0000-0000-0000-0000000006a1') $$, '42501', 'forbidden', 'nor a file');
select throws_ok($$ select public.review_document((select id from t_docs where label = 'a1'), 'approve') $$, '42501', 'forbidden', 'nor a decision');
reset role;
select set_config('request.jwt.claims', '{"sub":"b2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select ok, code from public.document_view_grant((select id from t_docs where label = 'c-id')) $$,
  $$ values (false, 'FORBIDDEN') $$, 'the parent has no access to the verifier route either');
reset role;
select set_config('request.jwt.claims', '{"sub":"b5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq($$ select ok, code from public.document_view_grant((select id from t_docs where label = 'a1')) $$,
  $$ values (false, 'FORBIDDEN') $$, 'a verifier of another event is refused (T14)');
select throws_ok($$ select * from public.document_review_queue('eeeeeeee-0000-0000-0000-0000000006e1') $$, '42501', 'forbidden', 'and gets no queue of this event');
reset role;
select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select ok, code from public.document_view_grant((select id from t_docs where label = 'a1')) $$,
  $$ values (false, 'FORBIDDEN') $$, 'a verifier without the second factor is refused (T14)');
reset role;
select set_config('request.jwt.claims', '{"sub":"b9999999-0000-0000-0000-000000000009","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq($$ select ok, code from public.document_view_grant((select id from t_docs where label = 'a1')) $$,
  $$ values (false, 'FORBIDDEN') $$, 'a verifier whose role has expired is refused (T14)');
select results_eq($$ select ok, code from public.document_view_grant(gen_random_uuid()) $$, $$ values (false, 'NOT_FOUND') $$,
  'a document that does not exist answers not found');
reset role;
select is((select count(*)::int from public.document_access_log where action = 'denied'), 5, 'every refusal is in the log (T14)');
select is((select count(*)::int from public.audit_log where action = 'document.access_denied'), 5, 'and in the audit log');
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select * from public.document_view_grant('00000000-0000-0000-0000-000000000000') $$, '42501', 'not_authenticated',
  'a call without an account is refused');
reset role;

-- A signed link that did not hold is logged too (T14), by the server only.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select lives_ok($$ select public.log_document_link_refused((select id from t_docs where label = 'a1'), 'b4444444-0000-0000-0000-000000000004', 'link_expired') $$,
  'the server logs an expired link');
select throws_ok($$ select public.log_document_link_refused((select id from t_docs where label = 'a1'), 'b4444444-0000-0000-0000-000000000004', 'whatever') $$,
  'P0001', 'invalid_reason', 'only the known reasons are accepted');
select lives_ok($$ select public.log_document_link_refused(gen_random_uuid(), 'b4444444-0000-0000-0000-000000000004', 'link_invalid') $$,
  'an unknown document writes nothing and says nothing');
reset role;
select is((select count(*)::int from public.document_access_log where flag = 'link_expired' and action = 'denied'), 1, 'the refusal of the link is in the log');
select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.log_document_link_refused(gen_random_uuid(), 'b4444444-0000-0000-0000-000000000004', 'link_invalid') $$, '42501', null,
  'a signed-in user cannot write to the log themselves');
reset role;

-- ---------------------------------------------------------------- V: the queue, the viewer, the decisions
select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq($$ select participant_name, is_minor, pending_count, refusals from public.document_review_queue('eeeeeeee-0000-0000-0000-0000000006e1') order by participant_name $$,
  $$ values ('Exemple Adulte 1', false, 1, 0), ('Exemple Enfant', true, 2, 0) $$, 'the verifier sees the two files waiting, oldest first by deposit');
select is((select jsonb_array_length(public.document_review_file('d0000000-0000-0000-0000-0000000006b1') -> 'required_types')), 2,
  'the file shows the papers asked');
select is((public.document_review_file('d0000000-0000-0000-0000-0000000006b1') -> 'guardian' ->> 'name'), 'Exemple Adulte 2',
  'the file shows the parent who acts, to compare with the papers');
select ok((public.document_review_file('d0000000-0000-0000-0000-0000000006b1') -> 'age_rule' ->> 'reference_date') is not null
  and (public.document_review_file('d0000000-0000-0000-0000-0000000006b1') -> 'age_rule' ->> 'calculation') in ('completed_years', 'birth_year'),
  'the file carries the event age rule, to test the birth date read on a paper');
select results_eq($$ select ok, code, reviewer_name, doc_type::text, content_type from public.document_view_grant((select id from t_docs where label = 'a1'), 'Tablette 1') $$,
  $$ values (true, 'OK', 'Vérificateur Exemple', 'identity', 'image/jpeg') $$, 'the verifier opens a document: the answer carries their name for the watermark');
reset role;
select results_eq($$ select action, device, flag is null = private.is_service_hours() from public.document_access_log
  where actor_id = 'b4444444-0000-0000-0000-000000000004' and action = 'view' $$,
  $$ values ('view', 'Tablette 1', true) $$, 'the opening is logged with the device, flagged only outside service hours');
select is(private.is_service_hours('2026-12-03 04:59:59+00'), false, 'before 06:00 in Libreville: outside service hours');
select is(private.is_service_hours('2026-12-03 05:00:00+00'), true, '06:00 in Libreville: service hours');
select is(private.is_service_hours('2026-12-03 20:59:59+00'), true, '21:59 in Libreville: service hours');
select is(private.is_service_hours('2026-12-03 21:00:00+00'), false, '22:00 in Libreville: outside service hours');

-- Quota: 120 documents an hour.
insert into public.document_access_log (document_id, registration_id, event_id, actor_id, action)
select (select id from t_docs where label = 'a1'), 'd0000000-0000-0000-0000-0000000006a1', 'eeeeeeee-0000-0000-0000-0000000006e1',
       'baaaaaaa-0000-0000-0000-00000000000a', 'view' from generate_series(1, 120);
select set_config('request.jwt.claims', '{"sub":"baaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq($$ select ok, code from public.document_view_grant((select id from t_docs where label = 'a1')) $$,
  $$ values (false, 'QUOTA') $$, 'the 121st opening of the hour is refused (SEC-11)');
reset role;
select is((select count(*)::int from public.document_access_log where actor_id = 'baaaaaaa-0000-0000-0000-00000000000a' and action = 'quota_exceeded'), 1,
  'and logged');

-- Decisions.
select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.review_document((select id from t_docs where label = 'c-id'), 'reject') $$, 'P0001', 'reason_required',
  'a refusal always has a reason (RG-14)');
select throws_ok($$ select public.review_document((select id from t_docs where label = 'c-id'), 'reject', 'because') $$, '23514', null,
  'the reason comes from the list');
select throws_ok($$ select public.review_document((select id from t_docs where label = 'c-id'), 'maybe') $$, 'P0001', 'invalid_decision', 'only approve or reject');
select throws_ok($$ select public.review_document((select id from t_docs where label = 'c-pa'), 'approve', null, null, true) $$, 'P0001',
  'guardian_confirm_not_applicable', 'the parent link is confirmed from the identity paper only');
select is((public.review_document((select id from t_docs where label = 'c-id'), 'reject', 'unreadable', 'Photo floue', false, 'Tablette 1') ->> 'registration_status'),
  'rejected', 'a refusal sends the file back to the parent');
reset role;
select set_config('request.jwt.claims', '{"sub":"b2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select type::text, status::text, rejection_code, rejection_comment from public.registration_documents('d0000000-0000-0000-0000-0000000006b1') order by type $$,
  $$ values ('identity', 'rejected', 'unreadable', 'Photo floue'), ('parental_authorization', 'pending', null, null) $$,
  'the parent reads the reason, and the other paper stays pending (RG-14: only the refused paper is asked again)');
reset role;
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-0000000006b1'), 'rejected', 'the file is rejected, its seat is kept (D-065)');

select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((public.review_document((select id from t_docs where label = 'c-pa'), 'approve') ->> 'registration_status'), 'rejected',
  'approving the other paper does not validate a file that still has a refused paper');
reset role;

-- The parent replaces only the refused paper.
select set_config('request.jwt.claims', '{"sub":"b2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006b1', 'parental_authorization', 'image/jpeg', 1000) $$,
  'P0001', 'already_approved', 'an approved paper is not deposited again');
insert into t_docs select 'c-id2', document_id from public.start_document_upload('d0000000-0000-0000-0000-0000000006b1', 'identity', 'image/jpeg', 1000);
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select public.finalize_document_upload((select id from t_docs where label = 'c-id2'), 'b2222222-0000-0000-0000-000000000002',
  'b2222222-0000-0000-0000-000000000002/d0000000-0000-0000-0000-0000000006b1/44444444-4444-4444-4444-444444444443.jpg', 'image/jpeg', 900))::text,
  'documents_review', 'the new paper puts the file back in review');
reset role;
select ok((select delete_after <= now() from public.documents where id = (select id from t_docs where label = 'c-id')),
  'the refused paper is due for deletion at once');

select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((public.review_document((select id from t_docs where label = 'c-id2'), 'approve', null, null, true, 'Tablette 1') ->> 'registration_status'),
  'validated', 'the last asked paper approved: the file is validated');
reset role;
select is((select status::text from public.guardian_links where participant_id = 'c1111111-0000-0000-0000-0000000006c1'), 'verified',
  'the parent link is confirmed by the identity paper (doc 09 §6.4)');
select is((select verified_by from public.guardian_links where participant_id = 'c1111111-0000-0000-0000-0000000006c1'),
  'b4444444-0000-0000-0000-000000000004'::uuid, 'with the name of the verifier');
select results_eq($$ select to_status::text from public.registration_status_history where registration_id = 'd0000000-0000-0000-0000-0000000006b1' order by id $$,
  $$ values ('documents_review'), ('rejected'), ('documents_review'), ('validated') $$, 'the history shows each step');
select is((select count(*)::int from public.document_access_log where action in ('approve', 'reject') and registration_id = 'd0000000-0000-0000-0000-0000000006b1'), 3,
  'every decision is logged');

select set_config('request.jwt.claims', '{"sub":"b2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006b1', 'identity', 'image/jpeg', 1000) $$,
  'P0001', 'status_invalid', 'a validated file takes no new paper');
reset role;

-- ---------------------------------------------------------------- three refusals: a manager decides (RG-14)
-- Adult A: refusal 1 on the first deposit, then two more rounds.
select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((public.review_document((select id from t_docs where label = 'a1'), 'reject', 'wrong_document') ->> 'refusals')::int, 1, 'first refusal');
reset role;

do $$
declare
  r integer;
  v_doc uuid;
begin
  for r in 2..3 loop
    perform set_config('request.jwt.claims', '{"sub":"b1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
    select document_id into v_doc from public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'identity', 'image/jpeg', 1000);
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    perform public.finalize_document_upload(v_doc, 'b1111111-0000-0000-0000-000000000001',
      'b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/5555555' || r || '-5555-5555-5555-555555555555.jpg', 'image/jpeg', 900);
    perform set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
    perform public.review_document(v_doc, 'reject', 'expired');
  end loop;
end $$;
select is(private.document_refusals('d0000000-0000-0000-0000-0000000006a1'), 3, 'three refusals');

select set_config('request.jwt.claims', '{"sub":"b1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
insert into t_docs select 'a4', document_id from public.start_document_upload('d0000000-0000-0000-0000-0000000006a1', 'identity', 'image/jpeg', 1000);
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select public.finalize_document_upload((select id from t_docs where label = 'a4'), 'b1111111-0000-0000-0000-000000000001',
  'b1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000006a1/66666666-6666-6666-6666-666666666666.jpg', 'image/jpeg', 900))::text,
  'documents_review', 'the fourth deposit goes back to review');
reset role;

select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.document_review_queue('eeeeeeee-0000-0000-0000-0000000006e1')), 0, 'the verifier no longer sees an escalated file');
select throws_ok($$ select public.review_document((select id from t_docs where label = 'a4'), 'approve') $$, '42501', 'forbidden', 'nor decides on it');
select results_eq($$ select ok, code from public.document_view_grant((select id from t_docs where label = 'a4')) $$, $$ values (false, 'FORBIDDEN') $$,
  'nor opens its paper');
reset role;
select set_config('request.jwt.claims', '{"sub":"b6666666-0000-0000-0000-000000000006","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq($$ select participant_name, refusals from public.document_review_queue('eeeeeeee-0000-0000-0000-0000000006e1') $$,
  $$ values ('Exemple Adulte 1', 3) $$, 'the manager sees it, with the number of refusals');
select is((public.document_review_file('d0000000-0000-0000-0000-0000000006a1') ->> 'escalated')::boolean, true, 'and that it was escalated');
select is((public.review_document((select id from t_docs where label = 'a4'), 'approve') ->> 'registration_status'), 'validated', 'the manager validates');
reset role;

-- ---------------------------------------------------------------- limits of a deposit
select set_config('request.jwt.claims', '{"sub":"b8888888-0000-0000-0000-000000000008","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.start_document_upload('d0000000-0000-0000-0000-0000000006d1', 'identity', 'image/jpeg', 1000) from generate_series(1, 10) $$,
  'P0001', 'too_many_files', 'ten files at most per file (the draft file already holds one)');
reset role;

do $$
declare
  i integer;
  v_msg text := 'none';
begin
  perform set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated","aal":"aal1"}', true);
  for i in 1..31 loop
    begin
      perform public.start_document_upload('d0000000-0000-0000-0000-0000000006e1', 'identity', 'image/jpeg', 1000);
    exception when sqlstate 'P0001' then
      v_msg := sqlerrm || ' at ' || i;
      exit;
    end;
    delete from public.documents where registration_id = 'd0000000-0000-0000-0000-0000000006e1';
  end loop;
  create temp table t_rate as select v_msg as msg;
end $$;
select is((select msg from t_rate), 'rate_limited at 31', '30 deposits an hour per account, the 31st is refused (SEC-06)');

-- ---------------------------------------------------------------- deletion 30 days after the event (T36)
select ok((select min(delete_after) from public.documents where id = (select id from t_docs where label = 'a4'))
  between now() + interval '38 days' and now() + interval '38 days 7 hours', 'a file is due 30 days after the last session ends');
update public.event_sessions set ends_at = ends_at + interval '2 days' where event_id = 'eeeeeeee-0000-0000-0000-0000000006e1';
select ok((select delete_after from public.documents where id = (select id from t_docs where label = 'a4'))
  between now() + interval '40 days' and now() + interval '40 days 7 hours', 'the date follows the event when its dates move');
select ok((select delete_after <= now() from public.documents where id = (select id from t_docs where label = 'c-id')),
  'a file already due stays due when the dates move');

-- One decided file and one aborted upload become due.
update public.documents set delete_after = now() - interval '1 day' where id = (select id from t_docs where label = 'a4');
insert into public.documents (id, registration_id, event_id, type, status, storage_path, uploaded_by, delete_after, created_at) values
  ('99999999-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-0000000006d1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'identity', 'uploading',
   'b8888888-0000-0000-0000-000000000008/d0000000-0000-0000-0000-0000000006d1/99999999-0000-0000-0000-000000000001.part',
   'b8888888-0000-0000-0000-000000000008', now() + interval '40 days', now() - interval '3 hours');

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select ok((select count(*) from public.documents_due_for_deletion()) >= 2, 'the job lists the files due, and the uploads that never finished');
select ok(exists (select 1 from public.documents_due_for_deletion() where id = (select id from t_docs where label = 'a4')), 'the validated file is due');
select ok(exists (select 1 from public.documents_due_for_deletion() where id = '99999999-0000-0000-0000-000000000001'), 'and the aborted upload');
select is(public.mark_documents_deleted(array[(select id from t_docs where label = 'a4'), '99999999-0000-0000-0000-000000000001'::uuid]), 1,
  'once the objects are removed, the files are marked: the aborted upload leaves no row, the decided file keeps its decision');
select is(public.record_documents_purge(2, 2, 0, now() - interval '1 day') > 0, true, 'the run is reported');
reset role;
select results_eq($$ select status::text, storage_path is null, deleted_at is not null from public.documents where id = (select id from t_docs where label = 'a4') $$,
  $$ values ('approved', true, true) $$, 'the decision stays, the path is gone');
select is((select count(*)::int from public.documents where id = '99999999-0000-0000-0000-000000000001'), 0, 'the aborted upload is gone');
select ok(not exists (select 1 from public.documents_due_for_deletion() where id = (select id from t_docs where label = 'a4')), 'a deleted file is not due again');
select results_eq($$ select due, deleted, failed from public.document_purge_reports $$, $$ values (2, 2, 0) $$, 'the report holds the counts');
select is((select count(*)::int from public.audit_log where action = 'document.purge_run'), 1, 'the run is in the audit log');
select set_config('request.jwt.claims', '{"sub":"b4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.document_purge_reports), 0, 'a verifier does not read the reports');
select is((select count(*)::int from public.document_access_log), 0, 'nor the consultation log');
reset role;
select set_config('request.jwt.claims', '{"sub":"b7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.document_purge_reports), 1, 'a platform administrator (second factor) reads the reports');
select cmp_ok((select count(*)::int from public.document_access_log), '>', 0, 'and the consultation log');
reset role;
select set_config('request.jwt.claims', '{"sub":"b7777777-0000-0000-0000-000000000007","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.document_purge_reports), 0, 'not without the second factor');
reset role;

-- ---------------------------------------------------------------- consents are tied to the version of the texts
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select consent_texts_version from public.registrations where id = 'd0000000-0000-0000-0000-0000000006e1'), null,
  'a file without any consent has no texts version');
select lives_ok($$ select public.save_registration_draft('d0000000-0000-0000-0000-0000000006e1', 'cccccccc-0000-0000-0000-0000000006a1', false, false, true, false, null) $$,
  'the image consent is saved');
select is((select consent_texts_version from public.registrations where id = 'd0000000-0000-0000-0000-0000000006e1'), '2026-12-provisoire-1',
  'the version of the texts shown is recorded with it (stamped by the server)');
select lives_ok($$ select public.save_registration_draft('d0000000-0000-0000-0000-0000000006e1', 'cccccccc-0000-0000-0000-0000000006a1', false, false, false, false, null) $$,
  'unticking everything is saved');
select is((select consent_texts_version from public.registrations where id = 'd0000000-0000-0000-0000-0000000006e1'), null,
  'no consent left, no version kept');
select throws_ok($$ update public.registrations set consent_texts_version = 'x' where id = 'd0000000-0000-0000-0000-0000000006e1' $$, '42501',
  null, 'the person cannot write the version themself');
reset role;

-- ---------------------------------------------------------------- the consultation log is append-only
select throws_ok($$ update public.document_access_log set flag = null $$, '42501', 'document_access_log is append-only', 'an entry cannot be edited');
select throws_ok($$ delete from public.document_access_log $$, '42501', 'document_access_log is append-only', 'nor deleted');
insert into public.document_access_log (at, registration_id, event_id, actor_id, action) values
  (now() - interval '13 months', 'd0000000-0000-0000-0000-0000000006a1', 'eeeeeeee-0000-0000-0000-0000000006e1', 'b4444444-0000-0000-0000-000000000004', 'view');
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is(public.documents_housekeeping(), 1, 'housekeeping removes only the entries older than 12 months');
reset role;
select cmp_ok((select count(*)::int from public.document_access_log), '>', 5, 'the recent entries stay');

select * from finish();
rollback;
