-- Local and test data only (supabase db reset, pgTAP, CI). NEVER applied to production.
-- Everything here is marked « Exemple » (CLAUDE.md: no invented data outside seed and tests).
-- Idempotent: safe to run twice.

insert into public.organizations (id, name, slug)
values ('00000000-0000-4000-8000-000000000241', 'Exemple : Organisation Events Sporting', 'exemple-events-sporting')
on conflict (id) do nothing;

-- Event 1: open. Event 2: full (every category has quota 0 until registrations exist in P05).
insert into public.events (id, organization_id, name, slug, sport, description, venue, venue_map_url,
                           registration_opens_at, registration_closes_at)
values
  ('00000000-0000-4000-8000-0000000e0001', '00000000-0000-4000-8000-000000000241',
   'Exemple : Tournoi de football des jeunes', 'exemple-tournoi-jeunes', 'Football',
   'Exemple de description : un tournoi fictif pour tester la plateforme.',
   'Exemple : stade de démonstration, Libreville', 'https://example.org/itineraire',
   now() - interval '2 days', now() + interval '25 days'),
  ('00000000-0000-4000-8000-0000000e0002', '00000000-0000-4000-8000-000000000241',
   'Exemple : Open de basketball (complet)', 'exemple-open-basketball', 'Basketball',
   'Exemple de description : un événement fictif dont toutes les places sont prises.',
   'Exemple : gymnase de démonstration, Libreville', null,
   now() - interval '10 days', now() + interval '20 days')
on conflict (id) do nothing;

insert into public.event_sessions (id, event_id, name, starts_at, ends_at, position)
values
  ('00000000-0000-4000-8000-0000000a0001', '00000000-0000-4000-8000-0000000e0001', 'Samedi',
   now() + interval '30 days', now() + interval '30 days 8 hours', 0),
  ('00000000-0000-4000-8000-0000000a0002', '00000000-0000-4000-8000-0000000e0001', 'Dimanche',
   now() + interval '31 days', now() + interval '31 days 8 hours', 1),
  ('00000000-0000-4000-8000-0000000a0003', '00000000-0000-4000-8000-0000000e0002', 'Journée unique',
   now() + interval '25 days', now() + interval '25 days 9 hours', 0)
on conflict (id) do nothing;

insert into public.categories (id, event_id, label, age_min, age_max, sex, quota, price_fcfa, position)
values
  ('00000000-0000-4000-8000-0000000c0001', '00000000-0000-4000-8000-0000000e0001', 'U10 à U12', 9, 11, 'any', 40, 5000, 0),
  ('00000000-0000-4000-8000-0000000c0002', '00000000-0000-4000-8000-0000000e0001', 'U13 à U15', 12, 14, 'any', 40, 5000, 1),
  ('00000000-0000-4000-8000-0000000c0003', '00000000-0000-4000-8000-0000000e0001', 'U16 à U18', 15, 17, 'any', 40, 7500, 2),
  ('00000000-0000-4000-8000-0000000c0004', '00000000-0000-4000-8000-0000000e0002', 'U16 à U18', 15, 17, 'any', 0, 5000, 0),
  ('00000000-0000-4000-8000-0000000c0005', '00000000-0000-4000-8000-0000000e0002', 'Seniors', 23, null, 'any', 0, 10000, 1)
on conflict (id) do nothing;

insert into public.required_documents (event_id, category_id, type, applies_to)
select c.event_id, c.id, d.type, d.applies_to
from public.categories c
cross join (values ('identity'::public.document_type, 'all'::public.document_applies_to),
                   ('parental_authorization'::public.document_type, 'minors'::public.document_applies_to)) as d(type, applies_to)
where c.event_id in ('00000000-0000-4000-8000-0000000e0001', '00000000-0000-4000-8000-0000000e0002')
on conflict (category_id, type) do nothing;

insert into public.event_rules (event_id, version, body, is_active)
select e.id, 1, 'Exemple : règlement fictif. Le règlement type complet est proposé dans l’assistant de création.', true
from public.events e
where e.id in ('00000000-0000-4000-8000-0000000e0001', '00000000-0000-4000-8000-0000000e0002')
on conflict (event_id, version) do nothing;

-- Publish after the children exist (the checklist is enforced by change_event_status in normal use).
update public.events set status = 'public'
where id in ('00000000-0000-4000-8000-0000000e0001', '00000000-0000-4000-8000-0000000e0002') and status = 'draft';
