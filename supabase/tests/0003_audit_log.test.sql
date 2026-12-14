-- audit_log is append-only (SEC-13, T16) and only writable through write_audit.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111');
-- profile created by the auth trigger (P02)
insert into public.organizations (id, name, slug) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Exemple Org', 'exemple-org');
insert into public.members (organization_id, profile_id, role)
  values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'platform_admin');

-- service_role (server) writes through the function
set local role service_role;
select isnt(public.write_audit('system', 'test.entry', 'test', '1'), null, 'service_role writes through write_audit');
select throws_ok($$ insert into public.audit_log (category, action) values ('system', 'forged.entry') $$, '42501', null, 'service_role cannot insert directly');
select throws_ok($$ update public.audit_log set action = 'tampered' $$, '42501', null, 'service_role cannot update');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'service_role cannot delete');
reset role;

-- authenticated platform admin with aal2
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok((select count(*) from public.audit_log) >= 2, 'platform admin (aal2) reads the audit log');
select throws_ok($$ select public.write_audit('system', 'forged.entry') $$, '42501', null, 'authenticated cannot call write_audit');
select throws_ok($$ select private.write_audit('system', 'forged.entry') $$, '42501', null, 'authenticated cannot call private.write_audit');
select throws_ok($$ update public.audit_log set action = 'tampered' $$, '42501', null, 'authenticated cannot update');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'authenticated cannot delete');
reset role;

-- even the table owner is blocked by the trigger
select throws_ok($$ update public.audit_log set action = 'tampered' $$, '42501', 'audit_log is append-only', 'owner update blocked by trigger');
select throws_ok($$ truncate public.audit_log $$, '42501', 'audit_log is append-only', 'owner truncate blocked by trigger');

select * from finish();
rollback;
