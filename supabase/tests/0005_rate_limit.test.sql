-- Rate limiting: atomic fixed window, service_role only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

set local role service_role;
select is((select allowed from public.rate_limit_consume('t', 'k', 2, 900)), true, 'first call allowed');
select is((select allowed from public.rate_limit_consume('t', 'k', 2, 900)), true, 'second call allowed');
select is((select allowed from public.rate_limit_consume('t', 'k', 2, 900)), false, 'third call refused');
select ok((select retry_after_seconds from public.rate_limit_consume('t', 'k', 2, 900)) between 1 and 900, 'retry-after within the window');
reset role;

set local role authenticated;
select throws_ok($$ select * from public.rate_limit_consume('t', 'k', 2, 900) $$, '42501', null, 'authenticated cannot consume (would allow resetting others)');
reset role;

select * from finish();
rollback;
