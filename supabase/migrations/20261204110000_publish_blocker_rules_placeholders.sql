-- P03: the publication checklist now refuses rules that still hold template passages « [À compléter] ».
--
-- Until now only the application (server action and detail page) read the text of the rules; a direct call to
-- change_event_status() could publish them. The check lives in event_publish_blockers() so that every path to
-- publication (the application, the API, a script) goes through the same rule. Same marker as hasRulesPlaceholders()
-- in src/features/events/defaults.ts. Existing callers are unaffected: the function only gains one possible item.
create or replace function public.event_publish_blockers(p_event_id uuid) returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_remove(array[
    case when not exists (select 1 from public.event_sessions s where s.event_id = e.id) then 'no_session' end,
    case when btrim(e.venue) = '' then 'no_venue' end,
    case when not exists (select 1 from public.categories c where c.event_id = e.id) then 'no_category' end,
    case when not exists (select 1 from public.event_rules r where r.event_id = e.id and r.is_active) then 'no_rules' end,
    case when exists (select 1 from public.event_rules r
                      where r.event_id = e.id and r.is_active and strpos(r.body, '[À compléter') > 0)
         then 'rules_placeholders' end,
    case when e.registration_closes_at is not null
          and e.registration_closes_at > (select max(s.ends_at) from public.event_sessions s where s.event_id = e.id)
         then 'registration_closes_after_event' end
  ], null), '{}')
  from public.events e where e.id = p_event_id
$$;
