<p align="center"><img src="assets/logo_sporting241.png" alt="Sporting 241" width="120"></p>

# Fiche technique du projet

**Architecture, données, sécurité et exploitation**

| | |
|---|---|
| **Projet** | Event Sport, plateforme de gestion d’événements sportifs de Sporting 241 |
| **Version** | 1.0 (pour validation par le gérant) |
| **Date** | 2 décembre 2026 |
| **Rédigé par** | Direction technique, Richard NGOUBADJAMBO |
| **Destinataires** | EKOGHE MENGUE Lucas, gérant ; Direction des opérations ; Direction administrative et financière ; Direction marketing et communication |
| **Statut** | Version de travail : les points marqués « à confirmer » demandent une décision ou une vérification externe |

> Document confidentiel. Destiné à la direction de Sporting 241 et à ses prestataires habilités.


## Sommaire

- [1. Synthèse technique](#1-synthèse-technique)
- [2. Architecture](#2-architecture)
- [3. Environnements et déploiement](#3-environnements-et-déploiement)
- [4. Modèle de données](#4-modèle-de-données)
- [5. Interfaces de programmation (API)](#5-interfaces-de-programmation-api)
- [6. Parcours technique d’inscription](#6-parcours-technique-dinscription)
- [7. Paiements Mobile Money](#7-paiements-mobile-money)
- [8. Billets QR et accueil hors ligne](#8-billets-qr-et-accueil-hors-ligne)
- [9. Sécurité](#9-sécurité)
- [10. Performance et fiabilité](#10-performance-et-fiabilité)
- [11. Notifications](#11-notifications)
- [12. Qualité, tests et observabilité](#12-qualité-tests-et-observabilité)
- [13. Coûts d’exploitation (estimation)](#13-coûts-dexploitation-estimation)
- [14. Plan de reprise et exploitation](#14-plan-de-reprise-et-exploitation)
- [15. Décisions à prendre et points ouverts](#15-décisions-à-prendre-et-points-ouverts)


---

## 1. Synthèse technique

Event Sport est une application web progressive (PWA), pensée pour les téléphones d’entrée de gamme et les réseaux irréguliers. Elle repose sur des services gérés (base de données, authentification, stockage, hébergement) pour limiter la maintenance : une seule personne doit pouvoir exploiter la plateforme.

|   |   |
|---|---|
| **Type** | Application web progressive (PWA), installable, avec mode hors ligne pour l’accueil du jour J |
| **Front-end** | Next.js (App Router), React, TypeScript strict, Tailwind CSS, composants accessibles |
| **Back-end** | Supabase : PostgreSQL, authentification, stockage privé, temps réel, fonctions serveur (Edge Functions) ; routes serveur Next.js pour les webhooks de paiement |
| **Hors ligne** | Service worker (Serwist), IndexedDB (Dexie), file de synchronisation |
| **Paiement** | Agrégateur Mobile Money (pawaPay ou E-Billing, à confirmer, voir section 7), espèces au guichet |
| **Billets** | QR code contenant un jeton signé (Ed25519), vérifiable sans réseau |
| **Messages** | SMS (passerelle locale ou internationale à choisir), e-mail transactionnel, WhatsApp en lien partagé puis WhatsApp Business |
| **Hébergement** | Vercel (plan Pro : le plan gratuit est réservé à un usage non commercial) et Supabase (plan Pro pour les sauvegardes quotidiennes) |
| **Qualité** | Vitest, Playwright, axe, Lighthouse CI, Sentry, GitHub Actions |
| **Budget mensuel indicatif** | Entre 60 et 120 USD hors SMS et frais de paiement (voir section 13), à valider avec les tarifs en vigueur |

> **Principes directeurs**
> **1. Le jour J ne doit jamais dépendre du réseau.** L’accueil fonctionne hors ligne.
> **2. L’argent est la donnée la plus sensible.** Chaque paiement est tracé, idempotent et rapproché.
> **3. Peu de pièces, bien maîtrisées.** Services gérés plutôt que serveurs à maintenir.
> **4. Multi-organisations dès le départ.** Chaque donnée porte un identifiant d’organisation pour ouvrir ensuite aux tiers.
> **5. Léger.** Pages rapides en 3G, images compressées, aucune dépendance superflue.


---

## 2. Architecture

![Architecture générale](diagrammes/tech_architecture.png)

*Architecture générale*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
flowchart LR
  subgraph Clients
    P["PWA participant"]
    A["PWA accueil hors ligne"]
    O["Back-office"]
  end
  subgraph Vercel
    N["Next.js : pages et routes serveur"]
    W["Webhooks de paiement"]
  end
  subgraph Supabase
    AU["Auth"]
    DB[("PostgreSQL + RLS")]
    ST["Stockage privé"]
    RT["Realtime"]
    EF["Edge Functions : tâches planifiées"]
  end
  subgraph Externes
    AG["Agrégateur Mobile Money"]
    SM["Passerelle SMS"]
    EM["E-mail"]
    SE["Sentry"]
  end
  P --> N
  A --> N
  O --> N
  N --> AU
  N --> DB
  N --> ST
  AG --> W
  W --> DB
  N --> AG
  EF --> SM
  EF --> EM
  DB --> RT
  RT --> O
  N --> SE
```

</details>


### 2.1 Choix d’architecture et alternatives

| Décision | Choix retenu | Alternative écartée | Raison |
|---|---|---|---|
| Application | PWA unique avec 3 espaces (participant, accueil, back-office) | Applications natives Flutter | Un seul code, aucune publication sur les stores, mise à jour immédiate ; Flutter reste possible plus tard pour un badge ou un scanner dédié |
| Base de données | PostgreSQL géré (Supabase) | Firebase (Firestore) | Données relationnelles (paiements, quotas, états) et contraintes d’intégrité ; politiques de sécurité par ligne |
| Serveur | Services gérés + fonctions serveur | API Express hébergée sur Railway | Moins de maintenance ; Express reste une option si une logique lourde apparaît |
| Authentification | Code SMS à usage unique | Mot de passe | Adapté à l’usage mobile ; le coût des SMS est à budgéter |
| Hors ligne | Service worker + IndexedDB | Application native | Suffisant pour scanner et synchroniser ; à valider par test sur les téléphones réels |
| Multi-organisation | Colonne organisation_id et RLS | Une base par organisation | Plus simple et moins cher pour le volume visé |


---

## 3. Environnements et déploiement

| Environnement | Usage | Données | Déploiement |
|---|---|---|---|
| Local | Développement | Données fictives | Supabase local (Docker) si disponible, sinon projet de développement |
| Préproduction (staging) | Recette, démonstrations | Données fictives, paiements en mode test | Automatique à chaque fusion sur la branche principale |
| Production | Utilisateurs réels | Réelles | Manuel, après validation ; gel 48 h avant un événement |

- **Dépôt** : GitHub, branche principale protégée, revue obligatoire, commits conventionnels.
- **CI** : typage, lint, tests unitaires, tests de bout en bout, audit d’accessibilité et de performance à chaque demande de fusion.
- **Migrations** : fichiers SQL versionnés ; aucune modification manuelle de la base de production.
- **Secrets** : variables d’environnement du fournisseur ; aucune clé dans le code ; rotation annuelle.
- **Retour arrière** : redéploiement de la version précédente en un clic ; migrations conçues pour être réversibles.


---

## 4. Modèle de données

![Modèle de données simplifié](diagrammes/tech_erd.png)

*Modèle de données simplifié*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
erDiagram
  ORGANISATION ||--o{ EVENEMENT : organise
  ORGANISATION ||--o{ MEMBRE : compte
  PROFIL ||--o{ MEMBRE : est
  EVENEMENT ||--o{ CATEGORIE : contient
  EVENEMENT ||--o{ SESSION : planifie
  EVENEMENT ||--o{ DOCUMENT_REQUIS : exige
  PROFIL ||--o{ PARTICIPANT : represente
  PROFIL ||--o{ LIEN_TUTEUR : parent
  PARTICIPANT ||--o{ LIEN_TUTEUR : enfant
  CATEGORIE ||--o{ INSCRIPTION : accueille
  PARTICIPANT ||--o{ INSCRIPTION : realise
  INSCRIPTION ||--o{ PAIEMENT : regle
  INSCRIPTION ||--o{ DOCUMENT : fournit
  INSCRIPTION ||--o{ BILLET : genere
  BILLET ||--o{ SCAN : subit
  EVENEMENT ||--o{ RISQUE : suit
  EVENEMENT ||--o{ INCIDENT : enregistre
  INSCRIPTION ||--o{ NOTIFICATION : declenche
  PROFIL ||--o{ AUDIT : produit
```

</details>


### 4.1 Tables principales

| Table | Rôle | Champs clés |
|---|---|---|
| organisations | Sporting 241 puis organisateurs tiers | id, nom, slug, taux_commission, statut |
| profils | Un compte utilisateur (lié à l’authentification) | id, téléphone, e-mail, nom, prénom, rôle global |
| membres | Rôle d’un profil dans une organisation | organisation_id, profil_id, rôle |
| participants | Personne qui participe (adulte ou mineur) | id, nom, prénom, date_naissance, sexe, contact_urgence, compte_id |
| liens_tuteur | Lien parent ou tuteur et enfant | tuteur_profil_id, participant_id, lien, consentement_at |
| evenements | Événement | id, organisation_id, nom, sport, dates, lieu, statut, date_reference_age, politique_remboursement |
| sessions | Jour ou week-end d’un événement | id, evenement_id, début, fin |
| categories | Catégorie et tarif | id, evenement_id, âge_min, âge_max, sexe, quota, prix_fcfa, date_limite |
| inscriptions | Dossier d’un participant à un événement | id, participant_id, categorie_id, statut, reservee_jusqu_a, version_reglement |
| paiements | Tentatives et paiements | id, inscription_id, montant_fcfa, mode, référence_unique, statut, id_agregateur, brut_webhook |
| documents | Pièces téléversées | id, inscription_id, type, chemin_stockage, statut, motif_refus, verifie_par, supprime_le |
| billets | QR code | id, inscription_id, session_id, jeton_hash, statut, emis_le |
| scans | Passages à l’entrée | id, billet_id, appareil_id, scanne_le, résultat, source |
| risques, incidents | Registre et journal | id, evenement_id, probabilité, impact, plan_b, statut |
| notifications | Messages envoyés | id, destinataire, canal, modèle, statut, envoyé_le |
| audit | Journal non modifiable | id, acteur, action, objet, avant, après, horodatage |


### 4.2 Règles d’intégrité essentielles

- Montants en entiers (FCFA), jamais en décimaux.
- Unicité : (participant, événement, session) pour une inscription active ; référence de paiement unique ; jeton de billet unique.
- Quota de catégorie contrôlé dans une transaction verrouillée (aucune sur-réservation possible).
- Un paiement ne peut changer d’état que dans l’ordre autorisé (en attente vers confirmé, échoué ou expiré).
- Toutes les dates sont stockées en UTC et affichées au fuseau Africa/Libreville.
- Suppression logique pour les données financières ; suppression réelle des fichiers de documents après le délai fixé.


### 4.3 Extrait de script SQL

```sql
create type inscription_statut as enum (
  'brouillon','en_attente_paiement','reservee','payee','documents_a_valider',
  'validee','refusee','presente','expiree','annulee','remboursee');

create table categories (
  id uuid primary key default gen_random_uuid(),
  evenement_id uuid not null references evenements(id) on delete cascade,
  libelle text not null,
  age_min int not null check (age_min >= 0),
  age_max int not null check (age_max >= age_min),
  quota int not null check (quota > 0),
  prix_fcfa int not null check (prix_fcfa >= 0)
);

create table inscriptions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  participant_id uuid not null references participants(id),
  categorie_id uuid not null references categories(id),
  statut inscription_statut not null default 'brouillon',
  reservee_jusqu_a timestamptz,
  cree_le timestamptz not null default now()
);

create unique index inscription_unique_active
  on inscriptions (participant_id, categorie_id)
  where statut not in ('expiree','annulee','remboursee');

create table paiements (
  id uuid primary key default gen_random_uuid(),
  inscription_id uuid not null references inscriptions(id),
  montant_fcfa int not null check (montant_fcfa >= 0),
  mode text not null check (mode in ('mobile_money','especes','gratuit')),
  reference text not null unique,
  statut text not null default 'en_attente'
    check (statut in ('en_attente','confirme','echoue','expire','ecart')),
  brut_webhook jsonb,
  cree_le timestamptz not null default now()
);

-- Réservation atomique d'une place
create function reserver_place(p_inscription uuid) returns boolean
language plpgsql security definer as $$
declare v_cat uuid; v_quota int; v_pris int;
begin
  select categorie_id into v_cat from inscriptions where id = p_inscription;
  select quota into v_quota from categories where id = v_cat for update;
  select count(*) into v_pris from inscriptions
   where categorie_id = v_cat
     and (statut in ('payee','documents_a_valider','validee','presente')
       or (statut in ('en_attente_paiement','reservee') and reservee_jusqu_a > now()));
  if v_pris >= v_quota then return false; end if;
  update inscriptions set statut='en_attente_paiement',
    reservee_jusqu_a = now() + interval '15 minutes' where id = p_inscription;
  return true;
end $$;
```

Script illustratif : le schéma définitif sera généré par migrations versionnées, avec les politiques de sécurité décrites en section 9.


---

## 5. Interfaces de programmation (API)

Les opérations passent par des routes serveur typées (validation Zod) ou des fonctions SQL. Toutes les routes exigent une session, sauf la lecture publique et les webhooks signés.

| Méthode et route | Rôle | Accès |
|---|---|---|
| GET /api/evenements | Liste publique des événements ouverts | Public |
| GET /api/evenements/{slug} | Détail, catégories, places restantes | Public |
| POST /api/auth/otp | Envoie un code de connexion | Public, limité |
| POST /api/auth/verify | Vérifie le code et ouvre une session | Public, limité |
| POST /api/inscriptions | Crée un brouillon d’inscription | Participant ou parent |
| POST /api/inscriptions/{id}/reserver | Réserve la place 15 minutes | Participant ou parent |
| POST /api/documents/upload-url | Retourne une adresse de dépôt signée | Propriétaire du dossier |
| POST /api/paiements/initier | Lance un paiement Mobile Money | Propriétaire du dossier |
| GET /api/paiements/{id} | État du paiement | Propriétaire, Finance |
| POST /api/webhooks/paiement | Notification de l’agrégateur | Signature vérifiée |
| POST /api/guichet/encaisser | Encaisse en espèces et émet le reçu | Agent, Finance |
| POST /api/verification/{docId}/decision | Valide ou refuse un document | Vérificateur |
| GET /api/billets/{id} | Billet et jeton QR | Propriétaire |
| GET /api/checkin/manifeste | Liste chiffrée pour le mode hors ligne | Agent d’accueil |
| POST /api/checkin/sync | Envoie les scans en attente | Agent d’accueil |
| GET /api/exports/{type} | CSV et PDF | Gestionnaire, Finance |

Format d’erreur uniforme : `{ "code": "PLACE_INDISPONIBLE", "message": "Cette catégorie est complète.", "action": "liste_attente" }`. Les codes sont stables ; les messages sont en français courant.


---

## 6. Parcours technique d’inscription

1. Le participant ou le parent crée un brouillon ; le serveur calcule la catégorie à partir de la date de naissance.
2. Le serveur réserve la place par une transaction verrouillée (15 minutes).
3. Les documents sont téléversés vers un espace privé via une adresse signée à durée courte.
4. Le paiement est initié ; l’état est suivi en temps réel ; la confirmation vient du webhook, pas du navigateur.
5. À la confirmation, une transaction unique passe l’inscription à « payée », génère le reçu et déclenche les notifications.
6. Quand les documents sont validés, le billet est activé.


---

## 7. Paiements Mobile Money

> **À confirmer avant tout engagement**
> La couverture des opérateurs (Airtel Money, Moov Money), les frais et les conditions d’ouverture d’un compte marchand varient selon l’agrégateur et évoluent. Les informations ci-dessous sont issues de sources publiques à vérifier directement auprès de chaque fournisseur.
> Un compte marchand exige en général une entité légale enregistrée (RCCM) : la situation de la société Sporting 241 (SARL non formalisée) est un point bloquant à régler.

| Option | Ce que l’on sait (à vérifier) | Avantages | Points d’attention |
|---|---|---|---|
| pawaPay | Annonce de disponibilité au Gabon en août 2024, Airtel Money d’abord, Moov annoncé ; frais de collecte annoncés autour de 1 % | API moderne, documentation claire, bac à sable, webhooks signés | Couverture Moov à confirmer ; exigences de conformité de l’entreprise |
| E-Billing (Billing Easy) | Plateforme gabonaise ; Airtel Money et MobiCash annoncés ; rappel (callback) avec référence et montant | Acteur local, intégration simple | Couverture Moov à confirmer ; qualité de la documentation et délais à vérifier |
| API directes des opérateurs | Accès commercial via Airtel et Moov | Frais potentiellement plus bas | Délais, contrats séparés, intégration double |
| Espèces au guichet | Aucune dépendance externe | Disponible tout de suite | Saisie manuelle, risque de caisse, rapprochement |


### 7.1 Séquence de paiement

![Séquence d’un paiement Mobile Money](diagrammes/tech_paiement.png)

*Séquence d’un paiement Mobile Money*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
sequenceDiagram
  autonumber
  actor U as Participant
  participant App as PWA
  participant S as Serveur
  participant AG as Agrégateur
  participant OP as Opérateur
  U->>App: Choisit Airtel ou Moov, saisit son numéro
  App->>S: POST /paiements/initier
  S->>S: Crée le paiement (en attente) + référence unique
  S->>AG: Demande de collecte (montant, numéro, référence)
  AG->>OP: Demande de paiement
  OP->>U: Invite de confirmation sur le téléphone
  U->>OP: Saisit son code secret
  OP->>AG: Résultat
  AG->>S: Webhook signé (référence, montant, statut)
  S->>S: Vérifie signature, montant, idempotence
  S->>S: Passe en confirmé, génère reçu et billet
  S-->>App: Mise à jour en temps réel
  App-->>U: Paiement confirmé
```

</details>


### 7.2 Règles de robustesse

- **Idempotence** : une notification déjà traitée est ignorée sans effet.
- **Vérification** : signature, référence connue, montant et devise conformes ; sinon état « écart » et alerte.
- **Rapprochement** : tâche planifiée toutes les 10 minutes qui interroge l’agrégateur sur les paiements restés « en attente » et les corrige.
- **Notification perdue** : le rapprochement rattrape les confirmations manquées ; un écran Finance permet le rattrapage manuel.
- **Paiement tardif** : un paiement confirmé après l’expiration de la place est crédité ; si la place n’est plus libre, remboursement prioritaire.
- **Aucune donnée de carte ou de code secret** ne transite ni n’est stockée par la plateforme.
- **Journal** : toutes les réponses brutes de l’agrégateur sont conservées pour audit.


---

## 8. Billets QR et accueil hors ligne


### 8.1 Contenu du QR code

Le QR contient un jeton court signé : `identifiant de billet + identifiant de session + version + signature Ed25519`. La clé privée reste côté serveur ; la clé publique est embarquée dans l’application d’accueil, qui vérifie la signature sans réseau. Le jeton ne contient aucune donnée personnelle.


### 8.2 Séquence d’accueil hors ligne

![Accueil hors ligne et synchronisation](diagrammes/tech_offline.png)

*Accueil hors ligne et synchronisation*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
sequenceDiagram
  autonumber
  actor AG as Agent d'accueil
  participant PWA as PWA accueil
  participant DB as IndexedDB
  participant S as Serveur
  Note over PWA,S: La veille, avec réseau
  PWA->>S: GET /checkin/manifeste
  S-->>PWA: Liste chiffrée des billets valides
  PWA->>DB: Stocke la liste
  Note over PWA,DB: Le jour J, sans réseau
  AG->>PWA: Scanne un QR
  PWA->>PWA: Vérifie la signature
  PWA->>DB: Cherche le billet, vérifie le statut
  PWA->>DB: Enregistre le scan (file d'attente)
  PWA-->>AG: Vert, rouge ou orange en moins d'une seconde
  Note over PWA,S: Retour du réseau
  PWA->>S: POST /checkin/sync (scans horodatés)
  S->>S: Résolution des doublons (le plus ancien gagne)
  S-->>PWA: Confirmation + mises à jour de la liste
```

</details>


### 8.3 Gestion des conflits et des limites

- Deux appareils hors ligne scannent le même billet : à la synchronisation, le plus ancien horodatage est retenu et un incident « double passage » est créé.
- Horloge de l’appareil : l’horodatage est comparé à l’heure du serveur à la première connexion ; un décalage important déclenche une alerte.
- Un billet émis ou modifié après le dernier préchargement ne sera pas connu hors ligne : recherche manuelle et régularisation, ou synchronisation en zone couverte.
- Un appareil perdu : révocation de la session et remplacement du manifeste ; la liste locale est chiffrée avec un code PIN.
- Sur iOS, le stockage hors ligne d’une PWA peut être purgé par le système : à tester ; la feuille d’émargement imprimée reste le secours.


---

## 9. Sécurité

| Domaine | Mesure |
|---|---|
| **Authentification** | Code SMS à usage unique de 6 chiffres, valable 10 minutes, 5 essais, limitation de débit ; second facteur obligatoire pour Admin, Finance et Gestionnaire |
| **Autorisation** | Politiques de sécurité au niveau des lignes (RLS) sur toutes les tables ; rôles par organisation ; les vérifications ne reposent jamais sur le seul navigateur |
| **Documents** | Stockage privé chiffré, adresses signées de 5 minutes, journal de consultation, suppression programmée |
| **Paiements** | Webhooks signés, montants vérifiés côté serveur, aucune confiance dans le navigateur |
| **Applicatif** | Validation des entrées (Zod), échappement, en-têtes de sécurité (CSP, HSTS), cookies sécurisés, protection contre les requêtes intersites |
| **Abus** | Limitation de débit, détection d’automatisation (captcha discret), plafonds de tentatives de paiement |
| **Données** | Chiffrement en transit et au repos, minimisation, pseudonymisation des exports |
| **Secrets et accès** | Variables d’environnement, principe du moindre privilège, accès administrateur journalisés |
| **Dépendances** | Mises à jour surveillées, audit automatique des vulnérabilités à chaque fusion |
| **Sauvegarde** | Sauvegarde quotidienne du fournisseur, export hebdomadaire chiffré hors plateforme, test de restauration avant production puis chaque trimestre |


#### Exemple de politique de sécurité (RLS)

```sql
alter table documents enable row level security;

-- Un vérificateur de l'événement peut lire; le propriétaire peut lire les siens
create policy documents_lecture on documents for select using (
  exists (select 1 from inscriptions i
          join participants p on p.id = i.participant_id
          where i.id = documents.inscription_id
            and (p.compte_id = auth.uid()
              or est_verificateur(i.organisation_id, auth.uid())))
);
```


---

## 10. Performance et fiabilité

| Sujet | Technique |
|---|---|
| **Poids des pages** | Rendu côté serveur, composants chargés à la demande, images WebP redimensionnées, polices Poppins limitées à 3 graisses (Regular, Medium, Bold) sous-ensemble latin |
| **Réseau lent** | Cache des pages publiques, squelettes de chargement, reprise automatique des envois, compression des photos de documents sur le téléphone |
| **Pic d’inscriptions** | Ouverture des inscriptions annoncée à l’avance ; pool de connexions, transactions courtes ; test de charge à 100 inscriptions simultanées |
| **Jour J** | Gel des mises en production 48 h avant ; préchargement de la liste ; tableaux de bord en lecture seule |
| **Disponibilité** | Page de statut ; surveillance externe toutes les minutes ; alertes par SMS à l’équipe technique |


---

## 11. Notifications

- **File de messages** : table `notifications` consommée par une fonction planifiée ; nouvelles tentatives avec attente croissante ; repli du canal (WhatsApp vers SMS).
- **Modèles** : fichiers versionnés avec variables ; deux registres de ton (tutoiement, vouvoiement).
- **Coûts** : estimation avant tout envoi groupé ; plafond mensuel configurable.
- **Conformité** : les messages de service sont toujours envoyés ; les messages promotionnels exigent un consentement enregistré.


---

## 12. Qualité, tests et observabilité

| Niveau | Outil | Couverture visée |
|---|---|---|
| Unitaire | Vitest | Calcul d’âge, quotas, états de paiement, signature des billets : 90 % des règles métier |
| Base de données | pgTAP ou scripts SQL | Contraintes, RLS, réservation atomique |
| Bout en bout | Playwright | Parcours P1, P2, P4, P5, P7 sur mobile émulé et réseau lent |
| Hors ligne | Playwright + coupure réseau | 500 scans, 0 perte, synchronisation |
| Accessibilité | axe, Lighthouse | Aucune violation critique ; score ≥ 95 |
| Performance | Lighthouse CI, k6 | LCP ≤ 2,5 s en 3G rapide ; 100 inscriptions simultanées |
| Sécurité | Analyse automatique + revue manuelle | OWASP ASVS niveau 1 puis 2 |

Observabilité : Sentry pour les erreurs, journaux structurés avec identifiant de corrélation, tableau de bord de santé (webhooks reçus, files de messages, échecs de synchronisation), alertes sur paiements bloqués et pics d’échecs.


---

## 13. Coûts d’exploitation (estimation)

| Poste | Estimation mensuelle | Remarque |
|---|---|---|
| Vercel Pro | Environ 20 USD par membre | À confirmer sur le tarif en vigueur |
| Supabase Pro | Environ 25 USD + usage | Sauvegardes quotidiennes incluses ; à confirmer |
| Sentry, domaine, e-mail transactionnel | 10 à 30 USD | Niveaux gratuits possibles au démarrage |
| SMS | Variable, selon le volume | Environ 3 à 4 SMS par inscrit ; tarif de la passerelle à comparer |
| Frais de paiement | Environ 1 à 3 % du montant | Selon l’agrégateur ; à répartir entre prix et frais de service |
| Maintenance | Temps de la Direction technique | Prévoir un prestataire ponctuel pour les pics |

Tous les tarifs sont indicatifs et doivent être vérifiés avant budgétisation.


---

## 14. Plan de reprise et exploitation

| Incident | Détection | Réponse | Délai visé |
|---|---|---|---|
| Agrégateur indisponible | Alerte d’échec de paiements | Bandeau d’information, bascule sur le paiement au guichet, réessai automatique | 15 minutes |
| Base de données indisponible | Surveillance externe | Page de statut, accueil sur liste hors ligne, restauration si nécessaire | 1 h |
| Erreur de déploiement | Alertes Sentry | Retour arrière en un clic | 10 minutes |
| Perte de données | Contrôle quotidien | Restauration à un instant donné, vérification des paiements avec l’agrégateur | 4 h |
| Passerelle SMS en panne | Taux de livraison | Repli e-mail et WhatsApp, affichage dans l’application | 30 minutes |


---

## 15. Décisions à prendre et points ouverts

| N° | Question | Décideur | Échéance |
|---|---|---|---|
| T1 | Choix de l’agrégateur de paiement et formalités de l’entité légale | Gérant, Direction administrative et financière | Avant le développement du paiement |
| T2 | Passerelle SMS et tarifs | Direction technique | Avant la recette |
| T3 | Nom de domaine et adresse d’expédition des e-mails | Gérant | Avant la production |
| T4 | Lieu d’hébergement des données et cadre juridique du transfert | Gérant, conseil juridique | Avant la production |
| T5 | Test des téléphones réels de l’accueil (Android et iOS) | Direction des opérations | Pendant la recette |
| T6 | Compte WhatsApp Business | Direction marketing | V1 |


---
*Sporting 241 – Event Sport – Fiche technique – v1.0 – 2 décembre 2026*
