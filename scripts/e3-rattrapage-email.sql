-- E3 (D-136) : rattrapage des comptes du personnel dont l'adresse e-mail n'est pas confirmée.
-- À exécuter par un administrateur, dans l'éditeur SQL Supabase (rôle postgres), APRÈS la migration
-- 20261217090000_staff_email_verification.sql. Rejouable sans risque : ne touche que les comptes encore non confirmés.
--
-- 1. Voir qui est concerné (aucune donnée n'est modifiée) :
select p.id, p.email, m.role, g.until as grace_jusqu_au
  from public.profiles p
  join public.members m on m.profile_id = p.id and m.role not in ('participant', 'door_agent')
  join auth.users u on u.id = p.id
  left join public.staff_email_grace g on g.profile_id = p.id
 where u.email_confirmed_at is null;

-- 2. Accorder (ou prolonger) 14 jours de grâce et prévenir chaque compte par e-mail.
--    Modifier l'intervalle si la direction en décide autrement. Décommenter pour exécuter.
-- with targets as (
--   select distinct u.id
--     from auth.users u join public.members m on m.profile_id = u.id
--    where m.role not in ('participant', 'door_agent') and u.email_confirmed_at is null
-- ), granted as (
--   insert into public.staff_email_grace (profile_id, until, notified_at)
--   select id, now() + interval '14 days', now() from targets
--   on conflict (profile_id) do update set until = excluded.until, notified_at = excluded.notified_at
--   returning profile_id, until
-- )
-- select private.notify(profile_id, 'security.email_verification_required', 'grace:' || until::date,
--                       jsonb_build_object('until', until))
--   from granted;
--
-- 3. Chaque personne vérifie son adresse depuis /staff/connexion/verifier-email (bouton « Renvoyer le lien »).
--    Une fois l'adresse confirmée, la ligne de grâce ne sert plus ; elle expire seule.
