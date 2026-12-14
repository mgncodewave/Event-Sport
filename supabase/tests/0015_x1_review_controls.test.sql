-- X1-03 and X1-04 (review of release R1, docs/securite/REVUE_2026-12-04_R1.md).
-- X1-03: nobody decides on their own file, nor on one they act for (RG-14).
-- X1-04: the access log and the audit log cannot be flooded by an account that has no role on the event.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('e1111111-0000-0000-0000-000000000001', '24166000001'), -- A: adult participant, no role
  ('e2222222-0000-0000-0000-000000000002', '24166000002'), -- V: document verifier, registers himself
  ('e3333333-0000-0000-0000-000000000003', '24166000003'), -- W: another document verifier, parent of a child
  ('e4444444-0000-0000-0000-000000000004', '24166000004'), -- M: event manager, registers himself
  ('e5555555-0000-0000-0000-000000000005', '24166000005'); -- X: any signed-in account, no role
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000c1', 'Exemple Org X1b', 'exemple-org-x1b');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'aaaaaaaa-0000-0000-0000-0000000000c1', 'Exemple X1b', 'exemple-x1b', 'Football');
insert into public.event_sessions (event_id, name, starts_at, ends_at) values
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'Exemple', now() + interval '8 days', now() + interval '8 days 6 hours');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000c1', 'e2222222-0000-0000-0000-000000000002', 'document_verifier', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000c1', 'e3333333-0000-0000-0000-000000000003', 'document_verifier', null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000c1', 'e4444444-0000-0000-0000-000000000004', 'event_manager', null, null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000000d1', 'eeeeeeee-0000-0000-0000-0000000000c1', 'Exemple adultes', 18, 60, 20, 3000),
  ('cccccccc-0000-0000-0000-0000000000d3', 'eeeeeeee-0000-0000-0000-0000000000c1', 'Exemple enfants', 12, 14, 20, 3000);
insert into public.required_documents (event_id, category_id, type, applies_to) values
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'cccccccc-0000-0000-0000-0000000000d1', 'identity', 'all'),
  ('eeeeeeee-0000-0000-0000-0000000000c1', 'cccccccc-0000-0000-0000-0000000000d3', 'identity', 'all');
update public.profiles set first_name = 'Exemple', last_name = 'Adulte ' || right(id::text, 1), birth_date = current_date - interval '30 years 3 months', sex = 'male'
 where id in ('e1111111-0000-0000-0000-000000000001', 'e2222222-0000-0000-0000-000000000002', 'e3333333-0000-0000-0000-000000000003', 'e4444444-0000-0000-0000-000000000004');
insert into public.participants (id, account_id, profile_id, first_name, last_name, birth_date, sex)
select ('f' || right(id::text, 35))::uuid, id, id, first_name, last_name, birth_date, sex
from public.profiles where id in ('e1111111-0000-0000-0000-000000000001', 'e2222222-0000-0000-0000-000000000002', 'e4444444-0000-0000-0000-000000000004');
-- W is the parent of a child that W registered.
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex) values
  ('e3333333-0000-0000-0000-0000000000c1', 'e3333333-0000-0000-0000-000000000003', 'Exemple', 'Enfant', current_date - interval '13 years 6 months', 'female');
insert into public.guardian_links (guardian_id, participant_id, relationship, consent_at) values
  ('e3333333-0000-0000-0000-000000000003', 'e3333333-0000-0000-0000-0000000000c1', 'father', now());

select set_config('app.registration_transition', 'on', true);
insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, amount_fcfa, age_at_reference) values
  ('d0000000-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-0000000000c1', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000000d1', 'e1111111-0000-0000-0000-000000000001', 'documents_review', 3000, 30),
  ('d0000000-0000-0000-0000-0000000000e2', 'eeeeeeee-0000-0000-0000-0000000000c1', 'f2222222-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-0000000000d1', 'e2222222-0000-0000-0000-000000000002', 'documents_review', 3000, 30),
  ('d0000000-0000-0000-0000-0000000000e3', 'eeeeeeee-0000-0000-0000-0000000000c1', 'e3333333-0000-0000-0000-0000000000c1', 'cccccccc-0000-0000-0000-0000000000d3', 'e3333333-0000-0000-0000-000000000003', 'documents_review', 3000, 13),
  ('d0000000-0000-0000-0000-0000000000e4', 'eeeeeeee-0000-0000-0000-0000000000c1', 'f4444444-0000-0000-0000-000000000004', 'cccccccc-0000-0000-0000-0000000000d1', 'e4444444-0000-0000-0000-000000000004', 'documents_review', 3000, 30);
select set_config('app.registration_transition', 'off', true);
insert into public.documents (id, registration_id, event_id, type, status, storage_path, content_type, size_bytes, uploaded_by, delete_after)
select ('0b' || right(r.id::text, 34))::uuid, r.id, r.event_id, 'identity', 'pending',
       r.created_by::text || '/' || r.id::text || '/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 'image/jpeg', 100, r.created_by, now() + interval '38 days'
from public.registrations r where r.event_id = 'eeeeeeee-0000-0000-0000-0000000000c1';
-- documents: ...00e1 (A), ...00e2 (V), ...00e3 (W's child), ...00e4 (M)

-- ---------------------------------------------------------------- X1-03: a verifier does not decide on their own file
select set_config('request.jwt.claims', '{"sub":"e2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.review_document('0b000000-0000-0000-0000-0000000000e2', 'approve') $$, '42501', 'forbidden',
  'a verifier cannot approve the papers of their own registration');
select throws_ok($$ select public.document_review_file('d0000000-0000-0000-0000-0000000000e2') $$, '42501', 'forbidden',
  'nor read their own file in the review screen');
select results_eq($$ select ok, code from public.document_view_grant('0b000000-0000-0000-0000-0000000000e2') $$,
  $$ values (false, 'FORBIDDEN'::text) $$, 'nor open their own paper through the viewer');
select is((select status::text from public.registrations where id = 'd0000000-0000-0000-0000-0000000000e2'), 'documents_review',
  'and the file did not move');
select lives_ok($$ select public.review_document('0b000000-0000-0000-0000-0000000000e1', 'approve') $$,
  'the same verifier still decides on the file of somebody else');
reset role;

-- ---------------------------------------------------------------- X1-03: nor on the file of a person they act for
select set_config('request.jwt.claims', '{"sub":"e3333333-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.review_document('0b000000-0000-0000-0000-0000000000e3', 'approve', null, null, true) $$, '42501', 'forbidden',
  'a verifier who is the guardian of the child cannot approve the papers, nor confirm the family link');
reset role;
select is((select status::text from public.guardian_links where participant_id = 'e3333333-0000-0000-0000-0000000000c1'), 'pending_verification',
  'the family link of that child is still waiting for somebody else');

-- ---------------------------------------------------------------- X1-03: the same after three refusals (a manager decides)
update public.documents set status = 'rejected', rejection_code = 'unreadable', verified_by = 'e3333333-0000-0000-0000-000000000003', verified_at = now()
 where id = '0b000000-0000-0000-0000-0000000000e4';
insert into public.documents (id, registration_id, event_id, type, status, storage_path, content_type, size_bytes, uploaded_by, delete_after, rejection_code, verified_by, verified_at)
select ('0c' || right(gen_random_uuid()::text, 34))::uuid, 'd0000000-0000-0000-0000-0000000000e4', 'eeeeeeee-0000-0000-0000-0000000000c1', 'identity',
       'rejected', 'e4444444-0000-0000-0000-000000000004/d0000000-0000-0000-0000-0000000000e4/bbbbbbbb-bbbb-bbbb-bbbb-' || lpad(n::text, 12, '0') || '.jpg',
       'image/jpeg', 100, 'e4444444-0000-0000-0000-000000000004', now() + interval '38 days',
       'unreadable', 'e3333333-0000-0000-0000-000000000003', now()
from generate_series(1, 2) n;
insert into public.documents (id, registration_id, event_id, type, status, storage_path, content_type, size_bytes, uploaded_by, delete_after)
values ('0b000000-0000-0000-0000-0000000000f4', 'd0000000-0000-0000-0000-0000000000e4', 'eeeeeeee-0000-0000-0000-0000000000c1', 'identity', 'pending',
        'e4444444-0000-0000-0000-000000000004/d0000000-0000-0000-0000-0000000000e4/cccccccc-cccc-cccc-cccc-cccccccccccc.jpg', 'image/jpeg', 100,
        'e4444444-0000-0000-0000-000000000004', now() + interval '38 days');
select set_config('request.jwt.claims', '{"sub":"e4444444-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.review_document('0b000000-0000-0000-0000-0000000000f4', 'approve') $$, '42501', 'forbidden',
  'an event manager cannot decide on their own file either, when it has gone up to the managers');
reset role;

-- ---------------------------------------------------------------- X1-04: an account without role cannot flood the logs
select set_config('request.jwt.claims', '{"sub":"e5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
do $$ begin for i in 1..25 loop perform public.document_view_grant('0b000000-0000-0000-0000-0000000000e1'); end loop; end $$;
reset role;
select is((select count(*)::int from public.document_access_log where actor_id = 'e5555555-0000-0000-0000-000000000005' and action = 'denied'), 11,
  '25 refused openings by an account with no role: 10 rows, then one aggregated row, not 25');
select is((select count(*)::int from public.document_access_log where actor_id = 'e5555555-0000-0000-0000-000000000005' and flag = 'flood'), 1,
  'the aggregated row says so (flag flood)');
select is((select count(*)::int from public.audit_log where category = 'security' and action like 'document.access_denied%'
            and actor_id = 'e5555555-0000-0000-0000-000000000005'), 11,
  'the audit log is bounded the same way');

-- ---------------------------------------------------------------- X1-04: a person with a role keeps one row per refusal
select set_config('request.jwt.claims', '{"sub":"e2222222-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
do $$ begin for i in 1..14 loop perform public.document_view_grant('0b000000-0000-0000-0000-0000000000e2'); end loop; end $$;
reset role;
select is((select count(*)::int from public.document_access_log where actor_id = 'e2222222-0000-0000-0000-000000000002' and action = 'denied' and flag is null), 15,
  'a verifier refused 14 more times on their own paper: one row per refusal (the signal to watch), plus the first one');
select isnt_empty($$ select 1 from public.document_access_log where actor_id = 'e2222222-0000-0000-0000-000000000002' and action = 'denied' $$,
  'those rows carry the actor, so a pattern shows');

select * from finish();
rollback;
