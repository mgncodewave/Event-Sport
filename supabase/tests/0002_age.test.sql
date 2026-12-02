-- SQL twin of src/lib/age.ts: same cases as src/lib/age.cases.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

select is(private.age_at('2008-12-06', '2026-12-05', 'completed_years'), 17, 'veille des 18 ans');
select is(private.age_at('2008-12-05', '2026-12-05', 'completed_years'), 18, 'jour des 18 ans');
select is(private.age_at('2008-12-06', '2026-12-05', 'birth_year'), 18, 'année de naissance, avant l''anniversaire');
select is(private.age_at('2008-12-31', '2026-01-01', 'birth_year'), 18, 'année de naissance, 1er janvier');
select is(private.age_at('2008-12-31', '2026-01-01', 'completed_years'), 17, 'âge révolu au 1er janvier');
select is(private.age_at('2008-02-29', '2026-02-28', 'completed_years'), 17, '29 février, 28 février non bissextile');
select is(private.age_at('2008-02-29', '2026-03-01', 'completed_years'), 18, '29 février, 1er mars non bissextile');
select is(private.age_at('2012-02-29', '2028-02-29', 'completed_years'), 16, '29 février, année bissextile');
select is(private.age_at('2020-06-15', '2020-06-15', 'completed_years'), 0, 'jour de naissance');
select throws_ok($$ select private.age_at('2020-01-02', '2020-01-01', 'completed_years') $$, '22023', null, 'reference before birth is refused');

select * from finish();
rollback;
