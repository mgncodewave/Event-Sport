-- =====================================================================
-- Event Sport · P04 Public showcase (vitrine)
-- Places left per category and public counters, computed by the database (M02-04, M02-06, RG-05).
-- The public reads through the existing RLS (published events only): nothing here opens a new door.
-- =====================================================================

-- Seats already taken in a category. Registrations arrive with P05: until then nobody is registered, so the honest
-- answer is zero. P05 replaces the body of this function (CREATE OR REPLACE) with the count of registrations that hold
-- a seat; every screen and every counter keeps working without a change.
create function private.category_taken(p_category_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select 0
$$;
revoke all on function private.category_taken(uuid) from public;
grant execute on function private.category_taken(uuid) to anon, authenticated, service_role;

-- One row per category the caller may read: quota, seats taken, seats left. SECURITY INVOKER, so the RLS of
-- `categories` applies (anon only sees the categories of published events). A quota of zero means "no seat".
create view public.category_places with (security_invoker = true) as
select c.id as category_id,
       c.event_id,
       c.quota,
       private.category_taken(c.id) as taken,
       greatest(c.quota - private.category_taken(c.id), 0) as remaining
from public.categories c;
revoke all on public.category_places from public, anon, authenticated;
grant select on public.category_places to anon, authenticated;

-- Counters of the home page (S01). Never invented: they are counted from what the caller may read, so for the public
-- only published events count. `participants` is zero until registrations exist (P05).
create function public.public_stats()
returns table (events_published integer, events_open integer, sports integer, participants integer)
language sql stable set search_path = '' as $$
  select count(*)::integer,
         (count(*) filter (where public.event_registration_state(e.id) = 'open'))::integer,
         count(distinct lower(e.sport))::integer,
         coalesce(sum((select sum(private.category_taken(c.id)) from public.categories c where c.event_id = e.id)), 0)::integer
  from public.events e
$$;
revoke all on function public.public_stats() from public;
grant execute on function public.public_stats() to anon, authenticated;
