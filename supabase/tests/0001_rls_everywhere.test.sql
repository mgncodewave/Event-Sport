-- No table without RLS (doc 09 annex C), in every schema we own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is_empty(
  $$ select n.nspname || '.' || c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every table in public and private has RLS enabled'
);

select is_empty(
  $$ select tablename from pg_policies
     where schemaname = 'public' and (qual = 'true' or with_check = 'true') $$,
  'no public policy is a blanket using (true) / with check (true)'
);

select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prosecdef
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') $$,
  'every security definer function pins its search_path'
);

select * from finish();
rollback;
