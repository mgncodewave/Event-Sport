-- P11 (part 1): risk register and incident log (M13, S17 minimal version, RG-18).
--
--   risk_library: the 58 risks of doc 05 (seed, never edited by the app); event_risks: the copy an event works on, with its own
--   rating (P x I), status and owner; event_incidents: the day-of journal. Writes go through functions that check the role and write
--   the audit log; staff read what concerns their event.

create type public.risk_status as enum ('open', 'mitigating', 'accepted', 'closed');
create type public.incident_severity as enum ('low', 'medium', 'high', 'critical');
create type public.incident_status as enum ('open', 'resolved');

create table public.risk_library (
  id text primary key check (id ~ '^R[0-9]{2}$'),
  category text not null,
  title text not null,
  probability integer not null check (probability between 1 and 5),
  impact integer not null check (impact between 1 and 5),
  prevention text not null,
  plan_b text not null
);

create table public.event_risks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  library_id text references public.risk_library (id),
  category text not null check (char_length(category) between 2 and 40),
  title text not null check (char_length(title) between 3 and 200),
  probability integer not null check (probability between 1 and 5),
  impact integer not null check (impact between 1 and 5),
  score integer generated always as (probability * impact) stored,
  prevention text not null default '' check (char_length(prevention) <= 600),
  plan_b text not null default '' check (char_length(plan_b) <= 600),
  status public.risk_status not null default 'open',
  owner_id uuid references public.profiles (id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index event_risks_library_once on public.event_risks (event_id, library_id) where library_id is not null;
create index event_risks_event_idx on public.event_risks (event_id, score desc);

create table public.event_incidents (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  risk_id uuid references public.event_risks (id) on delete set null,
  title text not null check (char_length(title) between 3 and 120),
  description text check (description is null or char_length(description) <= 1000),
  severity public.incident_severity not null default 'medium',
  status public.incident_status not null default 'open',
  reported_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id),
  resolution text check (resolution is null or char_length(resolution) <= 500)
);
create index event_incidents_event_idx on public.event_incidents (event_id, created_at desc);

insert into public.risk_library (id, category, title, probability, impact, prevention, plan_b) values
  ('R01', 'Inscription', 'Le formulaire ne fonctionne pas sur de vieux téléphones', 3, 4, 'Tests Android 8+, version légère, aucune dépendance lourde', 'Inscription au guichet ; formulaire papier'),
  ('R02', 'Inscription', 'Sur-réservation d’une catégorie', 2, 4, 'Réservation atomique en base, quota bloquant', 'Création d’une catégorie ou liste d’attente'),
  ('R03', 'Inscription', 'Mauvaise catégorie choisie par erreur', 3, 3, 'Catégorie calculée automatiquement, alerte d’écart avec le document', 'Correction par le gestionnaire, trace dans le journal'),
  ('R04', 'Inscription', 'Doublons (même personne, deux dossiers)', 3, 2, 'Détection nom + naissance + téléphone', 'Fusion manuelle'),
  ('R05', 'Inscription', 'Parent qui n’arrive pas à inscrire son enfant', 3, 3, 'Parcours guidé, aide par téléphone, inscription assistée', 'Guichet avec agent formé'),
  ('R06', 'Inscription', 'Date de naissance saisie avec erreur', 3, 3, 'Contrôle de cohérence, confirmation, comparaison au document', 'Vérification à l’entrée sur pièce'),
  ('R07', 'Inscription', 'Pic d’inscriptions à l’ouverture', 3, 3, 'Annonce de l’heure, test à 100 simultanés, transactions courtes', 'Message d’attente, ouverture par vagues'),
  ('R08', 'Paiement', 'Notification de paiement non reçue', 3, 4, 'Rapprochement toutes les 10 minutes, écran de rattrapage', 'Rattrapage manuel par Finance avec relevé de l’agrégateur'),
  ('R09', 'Paiement', 'Paiement débité mais inscription non confirmée', 3, 5, 'Idempotence, journal brut, rapprochement', 'Confirmation manuelle immédiate, SMS d’excuse'),
  ('R10', 'Paiement', 'Agrégateur indisponible', 2, 5, 'Surveillance, second moyen (guichet)', 'Bascule sur espèces ; communication'),
  ('R11', 'Paiement', 'Opérateur non couvert (Moov)', 4, 4, 'Vérifier la couverture avant ouverture, annoncer les modes disponibles', 'Espèces ou virement sur le lieu'),
  ('R12', 'Paiement', 'Montant reçu différent du montant attendu', 2, 3, 'Vérification serveur, état « écart »', 'Décision de Finance, remboursement ou complément'),
  ('R13', 'Paiement', 'Fraude ou faux justificatif de paiement', 2, 4, 'Confirmation uniquement par webhook ou rapprochement', 'Refus et signalement'),
  ('R14', 'Paiement', 'Erreur de caisse au guichet', 3, 3, 'Reçus numérotés, clôture de caisse par agent', 'Recomptage et justification'),
  ('R15', 'Paiement', 'Remboursement contesté', 3, 3, 'Politique affichée, acceptée à l’inscription', 'Médiation par la direction'),
  ('R16', 'Documents', 'Photos illisibles', 4, 2, 'Conseils de cadrage, détection de flou', 'Nouveau dépôt, régularisation à l’entrée'),
  ('R17', 'Documents', 'Faux ou falsifié', 2, 4, 'Double validation des cas douteux, contrôle à l’entrée', 'Refus d’entrée, signalement'),
  ('R18', 'Documents', 'Accumulation de dossiers à valider avant l’événement', 3, 4, 'Alertes J-7 et J-3, plusieurs vérificateurs', 'Renfort d’équipe ; régularisation à l’entrée'),
  ('R19', 'Documents', 'Fuite de documents de mineurs', 1, 5, 'Stockage privé, liens signés, accès journalisés', 'Procédure de notification de violation'),
  ('R20', 'Documents', 'Parent sans pièce d’identité', 3, 3, 'Alternatives acceptées (attestation, carte scolaire)', 'Décision de la direction des opérations'),
  ('R21', 'Données', 'Perte de la base de données', 1, 5, 'Sauvegarde quotidienne, test de restauration', 'Restauration, feuilles d’émargement imprimées'),
  ('R22', 'Données', 'Accès non autorisé à un compte administrateur', 2, 5, 'Second facteur obligatoire, journal d’audit', 'Révocation immédiate, rotation des clés'),
  ('R23', 'Données', 'Export de la liste des participants diffusé', 2, 4, 'Exports journalisés, filtrés selon le rôle', 'Notification et enquête'),
  ('R24', 'Technique', 'Mise en production défectueuse la veille', 2, 5, 'Gel 48 h avant, retour arrière en un clic', 'Retour arrière'),
  ('R25', 'Technique', 'Panne d’un fournisseur (hébergement, base)', 2, 4, 'Surveillance, page de statut', 'Accueil hors ligne, feuilles papier'),
  ('R26', 'Technique', 'Passerelle SMS en panne', 3, 3, 'Repli e-mail et WhatsApp, affichage dans l’application', 'Annonce sur réseaux sociaux'),
  ('R27', 'Technique', 'Faille de sécurité dans une dépendance', 2, 4, 'Audit automatique, mises à jour', 'Correctif d’urgence'),
  ('R28', 'Technique', 'Fuseau horaire erroné sur la clôture', 2, 3, 'Fuseau Africa/Libreville fixé, tests', 'Prolongation tracée'),
  ('R29', 'Accueil', 'Aucune connexion le jour J', 5, 3, 'Accueil hors ligne, liste préchargée', 'Mode hors ligne ; feuille d’émargement'),
  ('R30', 'Accueil', 'Téléphone d’accueil en panne ou déchargé', 4, 3, 'Batteries externes, 2 appareils minimum, PIN', 'Appareil de secours, recherche sur liste papier'),
  ('R31', 'Accueil', 'QR illisible (écran cassé, soleil)', 4, 2, 'Recherche par nom et téléphone, billet imprimé', 'Recherche manuelle'),
  ('R32', 'Accueil', 'Files d’attente trop longues', 3, 3, 'Plusieurs portes, pré-enregistrement, horaires échelonnés', 'Ouverture d’une file supplémentaire'),
  ('R33', 'Accueil', 'Billet partagé ou photographié', 3, 3, 'Usage unique, affichage du premier passage', 'Contrôle d’identité'),
  ('R34', 'Accueil', 'Double passage détecté après synchronisation', 3, 2, 'Le plus ancien gagne, incident créé', 'Vérification par la direction'),
  ('R35', 'Accueil', 'Participant mineur sans autorisation validée', 3, 4, 'Billet en attente avec motif, file de régularisation', 'Accompagnement par un parent, sinon refus'),
  ('R36', 'Logistique', 'Terrain indisponible ou impraticable', 2, 5, 'Confirmation écrite, terrain de repli', 'Report, communication immédiate'),
  ('R37', 'Logistique', 'Matériel manquant (maillots, médailles, sono)', 3, 3, 'Check-list J-30 à J-1, confirmation des prestataires', 'Solution de remplacement identifiée'),
  ('R38', 'Logistique', 'Prestataire absent', 2, 4, 'Contrat, rappel J-2, second contact', 'Remplaçant désigné'),
  ('R39', 'Logistique', 'Staff ou bénévole absent', 3, 3, 'Planning confirmé, réserve de 20 %', 'Redistribution des postes'),
  ('R40', 'Logistique', 'Retard du programme', 4, 2, 'Marge entre matchs, responsable de planning', 'Raccourcir les matchs ou les pauses'),
  ('R41', 'Logistique', 'Conflit de planning (même équipe, même terrain)', 3, 3, 'Détection automatique des conflits (V1)', 'Réaffectation, notification sous 10 minutes'),
  ('R42', 'Sécurité', 'Accident ou blessure', 3, 5, 'Équipe de secours, convention avec structure de santé, numéros affichés', 'Évacuation, assurance, contact parent'),
  ('R43', 'Sécurité', 'Bousculade ou débordement à l’entrée', 2, 5, 'Capacité maximale, barrières, agents formés', 'Fermeture temporaire, appel aux forces de l’ordre'),
  ('R44', 'Sécurité', 'Intempéries (pluie, chaleur)', 4, 3, 'Plan météo, eau, abris, suivi de prévision', 'Report ou salle de repli'),
  ('R45', 'Sécurité', 'Enfant perdu ou non récupéré', 2, 5, 'Registre de sortie, contact d’urgence, identification', 'Procédure de recherche, appel au parent'),
  ('R46', 'Sécurité', 'Incident disciplinaire sur le terrain', 3, 3, 'Règlement accepté, arbitres formés', 'Sanction selon règlement'),
  ('R47', 'Juridique', 'Absence d’autorisation ou d’assurance', 2, 5, 'Check-list d’autorisations à J-30', 'Report'),
  ('R48', 'Juridique', 'Contestation du règlement ou de l’âge d’un participant', 3, 3, 'Règlement clair, preuves archivées', 'Médiation et décision écrite'),
  ('R49', 'Juridique', 'Non-conformité sur les données de mineurs', 2, 5, 'Revue juridique, minimisation, consentements', 'Suspension de la collecte concernée'),
  ('R50', 'Juridique', 'Entité commerciale non formalisée bloquant les paiements', 4, 5, 'Lancer tôt la formalisation', 'Paiement au guichet'),
  ('R51', 'Communication', 'Information erronée diffusée (date, lieu)', 2, 4, 'Relecture avant envoi, modèles validés', 'Rectificatif immédiat sur tous les canaux'),
  ('R52', 'Communication', 'Rumeur ou polémique sur les réseaux', 3, 3, 'Veille, porte-parole désigné', 'Communiqué clair'),
  ('R53', 'Communication', 'Messages promotionnels envoyés sans consentement', 2, 3, 'Segmentation par consentement', 'Excuse et désinscription immédiate'),
  ('R54', 'Finance', 'Écart entre recettes et dépenses', 3, 3, 'Budget suivi, rapprochement quotidien', 'Revue avec la direction'),
  ('R55', 'Finance', 'Retard de paiement d’un prestataire', 3, 2, 'Calendrier de paiement', 'Négociation, avance'),
  ('R56', 'Organisation', 'Surcharge de la Direction technique', 4, 4, 'Périmètre strict, prestataire ponctuel', 'Plan B manuel, priorisation'),
  ('R57', 'Organisation', 'Départ ou indisponibilité d’une personne clé', 2, 4, 'Documentation, rôles doublés', 'Reprise par un suppléant'),
  ('R58', 'Organisation', 'Faible adoption par les équipes', 3, 3, 'Formation, guide d’une page', 'Accompagnement individuel');

-- ---------------------------------------------------------------------
-- Access: the library has no policy (read through the instantiation only); staff of the event read its risks and incidents.
-- ---------------------------------------------------------------------
alter table public.risk_library enable row level security;
alter table public.event_risks enable row level security;
alter table public.event_incidents enable row level security;
revoke all on public.risk_library, public.event_risks, public.event_incidents from anon, authenticated;
grant select on public.event_risks, public.event_incidents to authenticated;
create policy event_risks_select on public.event_risks for select to authenticated
  using ((select private.can_read_event(event_id)));
create policy event_incidents_select on public.event_incidents for select to authenticated
  using ((select private.can_read_event(event_id)));

-- ---------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------
create function public.risks_instantiate(p_event_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
  v_org uuid;
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.event_risks (event_id, library_id, category, title, probability, impact, prevention, plan_b)
  select p_event_id, l.id, l.category, l.title, l.probability, l.impact, l.prevention, l.plan_b from public.risk_library l
  on conflict (event_id, library_id) where library_id is not null do nothing;
  get diagnostics v_n = row_count;
  if v_n > 0 then
    select organization_id into v_org from public.events where id = p_event_id;
    perform private.write_audit('events', 'risks.instantiated', 'event', p_event_id::text, null,
      jsonb_build_object('count', v_n), v_org);
  end if;
  return v_n;
end $$;
revoke all on function public.risks_instantiate(uuid) from public, anon;
grant execute on function public.risks_instantiate(uuid) to authenticated;

create function public.risk_add(p_event_id uuid, p_category text, p_title text, p_probability integer, p_impact integer,
                                p_prevention text default '', p_plan_b text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_org uuid;
begin
  if not private.can_manage_event(p_event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.event_risks (event_id, category, title, probability, impact, prevention, plan_b)
  values (p_event_id, trim(p_category), trim(p_title), p_probability, p_impact, coalesce(trim(p_prevention), ''), coalesce(trim(p_plan_b), ''))
  returning id into v_id;
  select organization_id into v_org from public.events where id = p_event_id;
  perform private.write_audit('events', 'risk.added', 'event_risk', v_id::text, null,
    jsonb_build_object('title', trim(p_title), 'p', p_probability, 'i', p_impact), v_org);
  return v_id;
end $$;
revoke all on function public.risk_add(uuid, text, text, integer, integer, text, text) from public, anon;
grant execute on function public.risk_add(uuid, text, text, integer, integer, text, text) to authenticated;

-- Every argument is optional: only what is passed changes (the owner is cleared with the nil uuid).
create function public.risk_update(p_risk_id uuid, p_probability integer default null, p_impact integer default null,
                                   p_status public.risk_status default null, p_owner_id uuid default null,
                                   p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.event_risks;
  v_org uuid;
begin
  select * into r from public.event_risks where id = p_risk_id;
  if not found or not private.can_manage_event(r.event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_owner_id is not null and p_owner_id <> '00000000-0000-0000-0000-000000000000'
     and not exists (select 1 from public.members m where m.profile_id = p_owner_id and m.role <> 'participant') then
    raise exception 'owner_not_staff' using errcode = '22023';
  end if;
  update public.event_risks set
    probability = coalesce(p_probability, probability),
    impact = coalesce(p_impact, impact),
    status = coalesce(p_status, status),
    owner_id = case when p_owner_id is null then owner_id when p_owner_id = '00000000-0000-0000-0000-000000000000' then null else p_owner_id end,
    note = case when p_note is null then note else nullif(left(trim(p_note), 500), '') end,
    updated_at = now()
   where id = r.id;
  select organization_id into v_org from public.events where id = r.event_id;
  perform private.write_audit('events', 'risk.updated', 'event_risk', r.id::text,
    jsonb_build_object('p', r.probability, 'i', r.impact, 'status', r.status),
    jsonb_build_object('p', coalesce(p_probability, r.probability), 'i', coalesce(p_impact, r.impact), 'status', coalesce(p_status, r.status)), v_org);
end $$;
revoke all on function public.risk_update(uuid, integer, integer, public.risk_status, uuid, text) from public, anon;
grant execute on function public.risk_update(uuid, integer, integer, public.risk_status, uuid, text) to authenticated;

-- Any staff member of the event can report an incident (door agents included); serious ones alert the manager.
create function public.incident_create(p_event_id uuid, p_title text, p_description text default null,
                                       p_severity public.incident_severity default 'medium', p_risk_id uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_org uuid;
begin
  if v_uid is null or not private.can_read_event(p_event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_risk_id is not null and not exists (select 1 from public.event_risks x where x.id = p_risk_id and x.event_id = p_event_id) then
    raise exception 'risk_not_found' using errcode = 'P0002';
  end if;
  insert into public.event_incidents (event_id, risk_id, title, description, severity, reported_by)
  values (p_event_id, p_risk_id, trim(p_title), nullif(trim(coalesce(p_description, '')), ''), p_severity, v_uid)
  returning id into v_id;
  select organization_id into v_org from public.events where id = p_event_id;
  perform private.write_audit('events', 'incident.created', 'event_incident', v_id::text, null,
    jsonb_build_object('severity', p_severity), v_org);
  if p_severity in ('high', 'critical') then
    perform private.notify_staff(p_event_id, array['event_manager']::public.app_role[], 'incident.reported',
      jsonb_build_object('incident_id', v_id, 'severity', p_severity));
  end if;
  return v_id;
end $$;
revoke all on function public.incident_create(uuid, text, text, public.incident_severity, uuid) from public, anon;
grant execute on function public.incident_create(uuid, text, text, public.incident_severity, uuid) to authenticated;

create function public.incident_resolve(p_incident_id uuid, p_resolution text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.event_incidents;
  v_org uuid;
begin
  select * into i from public.event_incidents where id = p_incident_id;
  if not found or not private.can_manage_event(i.event_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if char_length(trim(coalesce(p_resolution, ''))) < 3 then
    raise exception 'resolution_required' using errcode = '22023';
  end if;
  update public.event_incidents set status = 'resolved', resolved_at = coalesce(resolved_at, now()), resolved_by = auth.uid(),
         resolution = left(trim(p_resolution), 500) where id = i.id and status = 'open';
  select organization_id into v_org from public.events where id = i.event_id;
  perform private.write_audit('events', 'incident.resolved', 'event_incident', i.id::text, null, null, v_org);
end $$;
revoke all on function public.incident_resolve(uuid, text) from public, anon;
grant execute on function public.incident_resolve(uuid, text) to authenticated;
