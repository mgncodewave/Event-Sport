-- Phone change codes (doc 09 §6.1): hashed, single use, 5 attempts, 10 minutes; staff change delayed 24 h.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Test accounts are staff accounts with a verified e-mail (E3): confirm every address inserted below, in this transaction only.
create function pg_temp.zz_confirm() returns trigger language plpgsql as $$ begin new.email_confirmed_at := coalesce(new.email_confirmed_at, now()); return new; end $$;
create trigger zz_confirm before insert on auth.users for each row execute function pg_temp.zz_confirm();

insert into auth.users (id, phone) values ('11111111-1111-1111-1111-111111111111', '24162000001');

select throws_ok($$ set local role authenticated; select public.app_otp_create('11111111-1111-1111-1111-111111111111',
  'phone_change_old', '+24162000001', '+24162000009', repeat('a', 64)) $$, '42501', null, 'codes are server-only');
reset role;

select isnt(public.app_otp_create('11111111-1111-1111-1111-111111111111', 'phone_change_old', '+24162000001', '+24162000009', repeat('a', 64)),
  null, 'service creates a code');
select is(public.app_otp_verify('11111111-1111-1111-1111-111111111111', 'phone_change_old', repeat('b', 64)), null, 'wrong code refused');
select is(public.app_otp_verify('11111111-1111-1111-1111-111111111111', 'phone_change_old', repeat('a', 64)), '+24162000009',
  'right code returns the target number');
select is(public.app_otp_verify('11111111-1111-1111-1111-111111111111', 'phone_change_old', repeat('a', 64)), null, 'a code works once');

select public.app_otp_create('11111111-1111-1111-1111-111111111111', 'phone_change_new', '+24162000009', '+24162000009', repeat('c', 64));
select public.app_otp_verify('11111111-1111-1111-1111-111111111111', 'phone_change_new', repeat('d', 64)) from generate_series(1, 5);
select is(public.app_otp_verify('11111111-1111-1111-1111-111111111111', 'phone_change_new', repeat('c', 64)), null,
  'after 5 failures the code is burnt (T01)');

select public.app_otp_create('11111111-1111-1111-1111-111111111111', 'phone_change_new', '+24162000009', '+24162000009', repeat('e', 64));
update private.app_otps set expires_at = now() - interval '1 second' where code_hash = repeat('e', 64);
select is(public.app_otp_verify('11111111-1111-1111-1111-111111111111', 'phone_change_new', repeat('e', 64)), null, 'expired code refused');

select isnt(public.phone_change_request_create('11111111-1111-1111-1111-111111111111', '+24162000009', now(), now(), interval '24 hours'),
  null, 'staff phone change is recorded');
select is_empty($$ select * from public.phone_change_requests_due() $$, 'not applied before 24 h');
update private.phone_change_requests set effective_at = now() - interval '1 minute';
select results_eq($$ select new_phone from public.phone_change_requests_due() $$, $$ values ('+24162000009') $$, 'due after 24 h');

select * from finish();
rollback;
