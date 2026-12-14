-- X1-02 (review of release R1, docs/securite/REVUE_2026-12-04_R1.md): once the papers of a person are in review or
-- approved, who that person is (name, birth date, sex) cannot be rewritten by the account holder: the verifier read the
-- paper against this identity, and a place could otherwise be handed to somebody else after the check (SEC-05, T07, RG-14).
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

delete from public.events where organization_id = '00000000-0000-4000-8000-000000000241';

insert into auth.users (id, phone) values
  ('c1111111-0000-0000-0000-000000000001', '24165000001'), -- A: adult whose papers are verified
  ('c3333333-0000-0000-0000-000000000003', '24165000003'), -- V: document verifier
  ('c5555555-0000-0000-0000-000000000005', '24165000005'); -- P: parent
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-0000000000b1', 'Exemple Org X1', 'exemple-org-x1');
insert into public.events (id, organization_id, name, slug, sport) values
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b1', 'Exemple X1', 'exemple-x1', 'Football');
insert into public.event_sessions (event_id, name, starts_at, ends_at) values
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'Exemple', now() + interval '8 days', now() + interval '8 days 6 hours');
insert into public.members (organization_id, profile_id, role, event_id, expires_at) values
  ('aaaaaaaa-0000-0000-0000-0000000000b1', 'c3333333-0000-0000-0000-000000000003', 'document_verifier', null, null);
insert into public.categories (id, event_id, label, age_min, age_max, quota, price_fcfa) values
  ('cccccccc-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'Exemple adultes', 18, 40, 20, 3000),
  ('cccccccc-0000-0000-0000-0000000000a3', 'eeeeeeee-0000-0000-0000-0000000000b1', 'Exemple enfants', 12, 14, 20, 3000);
insert into public.required_documents (event_id, category_id, type, applies_to) values
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'cccccccc-0000-0000-0000-0000000000a1', 'identity', 'all'),
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'cccccccc-0000-0000-0000-0000000000a3', 'identity', 'all');
update public.profiles set first_name = 'Exemple', last_name = 'Adulte ' || right(id::text, 1), birth_date = current_date - interval '30 years 3 months', sex = 'female'
 where id in ('c1111111-0000-0000-0000-000000000001', 'c5555555-0000-0000-0000-000000000005');
insert into public.participants (id, account_id, profile_id, first_name, last_name, birth_date, sex)
select ('f' || right(id::text, 35))::uuid, id, id, first_name, last_name, birth_date, sex
from public.profiles where id = 'c1111111-0000-0000-0000-000000000001';
insert into public.participants (id, account_id, first_name, last_name, birth_date, sex) values
  ('c1111111-0000-0000-0000-0000000000c1', 'c5555555-0000-0000-0000-000000000005', 'Exemple', 'Enfant', current_date - interval '13 years 6 months', 'male');
insert into public.guardian_links (guardian_id, participant_id, relationship, consent_at) values
  ('c5555555-0000-0000-0000-000000000005', 'c1111111-0000-0000-0000-0000000000c1', 'mother', now());

-- A: papers in review. The child: a draft.
select set_config('app.registration_transition', 'on', true);
insert into public.registrations (id, event_id, participant_id, category_id, created_by, status, amount_fcfa, age_at_reference) values
  ('d0000000-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'f1111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-0000000000a1', 'c1111111-0000-0000-0000-000000000001', 'documents_review', 3000, 30),
  ('d0000000-0000-0000-0000-0000000000c1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'c1111111-0000-0000-0000-0000000000c1', 'cccccccc-0000-0000-0000-0000000000a3', 'c5555555-0000-0000-0000-000000000005', 'draft', 3000, 13);
select set_config('app.registration_transition', 'off', true);
insert into public.documents (id, registration_id, event_id, type, status, storage_path, content_type, size_bytes, uploaded_by, delete_after) values
  ('0b000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'identity', 'pending',
   'c1111111-0000-0000-0000-000000000001/d0000000-0000-0000-0000-0000000000a1/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 'image/jpeg', 100, 'c1111111-0000-0000-0000-000000000001', now() + interval '38 days');

-- ---------------------------------------------------------------- nothing is in review: the person edits freely
select set_config('request.jwt.claims', '{"sub":"c5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ update public.participants set first_name = 'Corrige' where id = 'c1111111-0000-0000-0000-0000000000c1' $$,
  'a draft file: the parent may still correct the name of the child');
reset role;

-- ---------------------------------------------------------------- the papers of A are in review
select set_config('request.jwt.claims', '{"sub":"c1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ update public.participants set first_name = 'Autre' where id = 'f1111111-0000-0000-0000-000000000001' $$,
  'P0001', 'identity_locked', 'papers in review: the first name cannot be rewritten');
select throws_ok($$ update public.participants set last_name = 'Autre' where id = 'f1111111-0000-0000-0000-000000000001' $$,
  'P0001', 'identity_locked', 'nor the last name');
update public.profiles set first_name = 'Zoe', last_name = 'Substitut', birth_date = current_date - interval '45 years', sex = 'male'
 where id = 'c1111111-0000-0000-0000-000000000001';
select lives_ok($$ select public.ensure_self_participant() $$, 'refreshing the participant from the profile still works...');
select results_eq($$ select first_name, last_name, birth_date, sex::text from public.participants where id = 'f1111111-0000-0000-0000-000000000001' $$,
  $$ select 'Exemple'::text, 'Adulte 1'::text, (current_date - interval '30 years 3 months')::date, 'female'::text $$,
  '...but it leaves the identity that is being verified untouched');
select lives_ok($$ update public.participants set city = 'Libreville' where id = 'f1111111-0000-0000-0000-000000000001' $$,
  'the city, which no paper proves, stays editable');
reset role;

-- ---------------------------------------------------------------- approved and validated: still frozen
update public.documents set status = 'approved', verified_by = 'c3333333-0000-0000-0000-000000000003', verified_at = now()
 where id = '0b000000-0000-0000-0000-000000000001';
select set_config('app.registration_transition', 'on', true);
update public.registrations set status = 'validated' where id = 'd0000000-0000-0000-0000-0000000000a1';
select set_config('app.registration_transition', 'off', true);
select set_config('request.jwt.claims', '{"sub":"c1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ update public.participants set first_name = 'Revendu' where id = 'f1111111-0000-0000-0000-000000000001' $$,
  'P0001', 'identity_locked', 'validated: the name of a verified person cannot be handed to somebody else');
reset role;
select is((select birth_date from public.participants where id = 'f1111111-0000-0000-0000-000000000001'),
  (current_date - interval '30 years 3 months')::date, 'and the birth date read on the paper is still the one on the file');

-- ---------------------------------------------------------------- a refusal gives back the right to correct
update public.documents set status = 'rejected', rejection_code = 'name_mismatch' where id = '0b000000-0000-0000-0000-000000000001';
select set_config('app.registration_transition', 'on', true);
update public.registrations set status = 'rejected' where id = 'd0000000-0000-0000-0000-0000000000a1';
select set_config('app.registration_transition', 'off', true);
select set_config('request.jwt.claims', '{"sub":"c1111111-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ update public.participants set first_name = 'Exemple', last_name = 'Corrigee' where id = 'f1111111-0000-0000-0000-000000000001' $$,
  'after a refusal for a mismatch (nothing approved), the person can correct their data');
reset role;

-- ---------------------------------------------------------------- a guardian cannot rename a child under review
select set_config('app.registration_transition', 'on', true);
update public.registrations set status = 'documents_review' where id = 'd0000000-0000-0000-0000-0000000000c1';
select set_config('app.registration_transition', 'off', true);
select set_config('request.jwt.claims', '{"sub":"c5555555-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ update public.participants set last_name = 'Autre' where id = 'c1111111-0000-0000-0000-0000000000c1' $$,
  'P0001', 'identity_locked', 'a guardian cannot rename a child whose papers are in review');
reset role;
select is((select count(*)::int from pg_trigger where tgrelid = 'public.participants'::regclass and tgname = 'participants_identity_lock'), 1,
  'the lock is a trigger of the table, not a check of the screen');

select * from finish();
rollback;
