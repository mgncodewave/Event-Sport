# Journal des décisions

Format : date, contexte, décision, raison. Une décision métier devient un **paramètre** avec la valeur par défaut du cahier des charges. Statut : *Prise* (technique, appliquée), *Proposée* (attend la validation de Richard ou d'une direction).

Hiérarchie en cas de conflit : 09 (sécurité) > 08 (conformité) > 01 (fonctionnel) > 02 (technique) > 03 (design).

---

### D-001 · 02/12/2026 · Identifiants en anglais · Prise
- **Contexte** : les documents de conception nomment tables, colonnes et statuts en français (`inscriptions`, `reservee_jusqu_a`, `en_attente_paiement`).
- **Décision** : tout le code, les tables, colonnes, types énumérés et fonctions SQL sont en anglais (`registrations`, `reserved_until`, `pending_payment`), selon la table de correspondance de `CLAUDE.md`. Les libellés affichés restent ceux du cahier des charges, centralisés dans `src/messages/fr.ts`.
- **Raison** : cohérence avec l'écosystème (Supabase, types générés, bibliothèques), lisibilité pour un renfort externe. Les extraits SQL du document 02 sont illustratifs et seront traduits.

### D-002 · 02/12/2026 · Fournisseurs externes derrière des interfaces avec `mock` · Prise
- **Contexte** : ni l'agrégateur de paiement (pawaPay, E-Billing, API directes) ni la passerelle SMS ni l'e-mail ne sont choisis ; la société n'a pas encore de RCCM.
- **Décision** : interfaces `PaymentProvider`, `SmsProvider`, `EmailProvider`, `ScanProvider` dans `src/server/`. Chacune a une implémentation `mock` complète (scénarios déterministes, boîte de réception consultable), utilisée en local, en test et en préproduction. Sélection par variable d'environnement validée par Zod (`PAYMENT_PROVIDER=mock`, etc.). Aucun appel à une API réelle, aucune spécification de fournisseur devinée.
- **Raison** : débloquer tout le développement sans contrat ; brancher le fournisseur réel sans toucher au code métier.

### D-003 · 02/12/2026 · Expiration des réservations calculée à la lecture · Prise
- **Contexte** : RG-04 et RG-09 (15 minutes). Une tâche planifiée peut tomber en panne ou être en retard.
- **Décision** : une place est occupée si l'inscription est `paid`, `documents_review`, `validated`, `present`, **ou** si `reserved_until > now()` pour `pending_payment` et `reserved_cash`. Le calcul se fait dans `reserve_place()` sous verrou `for update` de la catégorie et dans toutes les requêtes de places restantes. La tâche périodique ne fait que du nettoyage (passage effectif à `expired`, `abandoned`).
- **Raison** : aucune sur-réservation ni place « fantôme » même si le planificateur est arrêté ; même logique pour l'ouverture et la clôture des inscriptions (comparaison de dates, RG-06).

### D-004 · 02/12/2026 · Montants entiers en FCFA, dates en UTC · Prise
- **Décision** : colonnes `integer` (ou `bigint` pour les cumuls) nommées `*_fcfa`, jamais `numeric` à décimales ni `float` ; affichage « 5 000 FCFA » avec espace insécable fine (U+202F). Dates `timestamptz` en UTC, affichées en `Africa/Libreville` via `Intl.DateTimeFormat` avec `timeZone` explicite, jamais le fuseau du navigateur.
- **Raison** : RG-07 ; le Gabon est en UTC+1 sans heure d'été, mais le code ne doit pas le supposer.

### D-005 · 02/12/2026 · Âge : deux paramètres par événement · Proposée (Q1)
- **Contexte** : RG-01 laisse ouverte la définition exacte (âge révolu ou année de naissance) ; M03-04 laisse le choix de la date de référence.
- **Décision** : `events.age_calculation` (`completed_years` | `birth_year`) et `events.age_reference_mode` (`first_match` | `jan_1`). Valeurs par défaut proposées : `completed_years` + `first_match`. Fonction pure `age.ts` et fonction SQL équivalente, testées des deux côtés avec les mêmes jeux de cas.
- **Raison** : décision métier non tranchée, donc paramètre. À valider par la Direction des opérations.

### D-006 · 02/12/2026 · Minorité à la date d'inscription, catégorie à la date de référence · Proposée (Q2)
- **Contexte** : RG-02 (minorité appréciée à la date d'inscription) et RG-01 (catégorie appréciée à la date de référence) peuvent diverger : un joueur de 17 ans qui aura 18 ans avant le match.
- **Décision** : la minorité, donc l'obligation d'un parent lié et des consentements, se calcule **à la date d'inscription et en âge révolu**, quel que soit le mode de l'événement (protection juridique). La catégorie suit RG-01. Une personne majeure à la date de l'événement mais mineure à l'inscription reste sur le parcours mineur.
- **Raison** : hiérarchie 08 > 01 ; le consentement parental doit exister au moment de la collecte des données.

### D-007 · 02/12/2026 · Remboursement : cas minimal du MVP · Prise
- **Décision** : en MVP, uniquement les demandes de remboursement manuelles (`refund_requests`) pour le paiement tardif sans place (RG-09), l'annulation par l'organisateur (RG-20) et les cas traités par Finance. Approbation par `finance`, double validation au-delà d'un seuil paramétrable, exécution manuelle sur le portail de l'opérateur. Remboursements automatisés et politique RG-10 complète en V1. La politique RG-10 est stockée par événement (texte et paramètres) pour affichage dans le règlement.
- **Raison** : périmètre du cahier des charges (M05-08 en V1) et absence d'agrégateur.

### D-008 · 02/12/2026 · Connexion du personnel · Prise
- **Décision** : personnel à pouvoir (`platform_admin`, `finance`, `event_manager`, `document_verifier`, `communication`) : e-mail + mot de passe + TOTP (`aal2` exigé par les politiques RLS et les routes). Le code SMS ne compte jamais comme second facteur. Agents d'accueil (`door_agent`) : comptes temporaires nominatifs créés par un gestionnaire, connexion par code SMS, PIN d'appareil (P09), expiration à fin d'événement + 4 h.
- **Raison** : doc 09 SEC-01 et 6.2 (qui inclut le Vérificateur, absent de M01-06 du doc 01 : la sécurité prévaut). `communication` ajouté par le prompt P02 ; durées de session selon doc 09 section 6.3.

### D-009 · 02/12/2026 · Multi-organisation dès le MVP · Prise
- **Décision** : toute table métier porte `organization_id` (non nul) et les politiques RLS filtrent dessus, même si une seule organisation (Sporting 241) existe en MVP. Les tests pgTAP par paires d'organisations (SEC-36) sont préparés dès P01 et complétés en V2.
- **Raison** : doc 02 principe 4 ; éviter une migration risquée à l'ouverture aux tiers.

### D-010 · 02/12/2026 · Registre de risques minimal (S17) · Proposée (Q6)
- **Contexte** : S17 est marqué « V1 » dans le catalogue des écrans (doc 03), alors que M11-01 et M11-02 sont MVP (doc 01, doc 07 épopée 12).
- **Décision** : S17 en version minimale dans le MVP : bibliothèque initialisée depuis les 58 risques du document 05 (seed), instanciation par événement, cotation P × I, statut, responsable, échéance, matrice 5 × 5 en SVG (couleur + score), journal d'incidents simple (création depuis l'accueil et le back-office). Plans B activables, alertes automatiques, revue Go/No-go et retour d'expérience restent en V1.
- **Raison** : le registre est l'objectif n° 2 du projet (« réduire les imprévus ») ; une version minimale coûte peu (effort S).

### D-011 · 02/12/2026 · Seuils de sécurité retenus quand les documents divergent · Prise
- **Décision** : on applique la valeur du document 09 quand il est plus strict : dépôt de fichier 8 Mo (et non 10 Mo, M06-01), formats JPEG, PNG, WebP, PDF ; envois de code 3 / 15 min et 10 / 24 h (et non 3 / heure, M01-07) ; renvoi de code après 60 s (et non 30 s, doc 03) ; TOTP pour le Vérificateur. Budget JavaScript initial : 150 Ko compressés (`CLAUDE.md`) plutôt que 170 Ko (doc 01 section 8).
- **Raison** : hiérarchie 09 > 01 > 03 ; la règle la plus stricte satisfait aussi la plus souple.

### D-012 · 02/12/2026 · Unicité d'une inscription active · Prise
- **Contexte** : doc 02 propose un index unique `(participant_id, categorie_id)`, RG-03 exige l'unicité par participant, **événement et session**.
- **Décision** : `event_id` dénormalisé dans `registrations` (cohérence garantie par contrainte) et index unique partiel `(participant_id, event_id, event_session_id)` hors statuts `expired`, `abandoned`, `cancelled`, `refunded` (`rejected` reste actif : le participant redépose). Quand l'événement n'a qu'une session, `event_session_id` pointe sur la session unique créée automatiquement.
- **Raison** : RG-03 prévaut ; l'index du doc 02 laisserait un participant s'inscrire deux fois au même événement dans deux catégories.

---

## Validation de l'ARRÊT 00 (02/12/2026)

Richard a donné son feu vert : les propositions de `PLAN.md` §3.1 sont **appliquées**. D-005, D-006 et D-010 passent de *Proposée* à *Prise*, avec leurs valeurs par défaut, qui restent des paramètres. Les questions Q1 à Q20 seront posées une à une quand elles deviendront bloquantes.

### D-014 · 02/12/2026 · Propositions appliquées (PLAN §3.1) · Prise
| Point | Décision appliquée |
|---|---|
| 2 | Documents déposables dès le brouillon ; la transition vers `documents_review` exige `paid`. S11 avant S07, avec « Déposer plus tard ». |
| 3 | Modèle multi-sessions dès P03 ; un événement à session unique crée sa session automatiquement. Le mode d'inscription (par session ou pour l'ensemble) devient un paramètre `events.registration_scope` (`per_session` \| `all_sessions`, défaut `all_sessions`). |
| 5 | `quota >= 0`. |
| 6 | Statut `abandoned` ajouté. |
| 7 | Transition `reserved_cash → expired` ; durée `events.cash_hold_hours` (défaut 48, plafonnée à la clôture). |
| 8 | Mode de paiement `free` ; `draft → paid` atomique si le prix calculé vaut 0. |
| 9 | `mismatch` est un statut de paiement ; l'inscription reste `pending_payment` sans expiration tant que Finance n'a pas tranché. |
| 15 | Clé de la liste d'accueil : PBKDF2 (PIN + secret de session reçu avec le manifeste). |
| 16 | Bris de glace : motif, double approbation (gérant), durée 1 h, alerte. |
| 17 | Finance lit les seules entrées financières du journal d'audit. |
| 18 | Table `incidents` minimale en MVP. |
| 19 | État complet : bouton « Me prévenir » (intérêt enregistré, sans promesse) ; liste d'attente réelle en V1. |
| 20 | Consentement promotionnel recueilli dès S05, désinscription en un geste. |
| 21 | Page de santé technique simple en P11. |
| 22 | Seed des 58 risques du document 05. |
| 23 | Codes de connexion par SMS seulement en MVP. |
| 24 | Anonymisation des données d'inscription à 24 mois : tâche ajoutée en P12. |
| 25 | Fonctions `security definer` : `set search_path = ''`, noms qualifiés, contrôle explicite de l'appelant. |
| 26 | Canaux de contact officiels en configuration (`src/config/contact.ts`), jamais en dur dans les composants. |

### D-013 · 02/12/2026 · Patron RLS · Prise
1. **Refus par défaut.** Chaque table du schéma `public` (et `private`) a `enable row level security`. On n'utilise pas `force row level security` : le propriétaire des tables n'est jamais utilisé par l'application, et les fonctions `security definer` qu'il possède sont justement le contournement explicite et contrôlé (écriture d'audit, réservation, transitions). `revoke all` est fait pour `anon` et `authenticated`, puis seuls les privilèges nécessaires sont rendus (`grant select …`).
2. **Une politique par commande et par rôle Postgres** (`to authenticated`, `to anon`), jamais `using (true)` hors lecture publique explicite.
3. **Prédicats factorisés** dans des fonctions `stable security definer set search_path = ''` du schéma `private` (non exposé par l'API) : `private.has_org_role(org, roles[])`, `private.is_event_staff(event, roles[])`, `private.is_platform_admin()`, `private.is_aal2()`. Le rôle `authenticated` n'a que le droit `execute` sur ces fonctions, et ne peut ni lire ni modifier le schéma `private`. Elles sont appelées sous la forme `(select private.fn(...))` pour que Postgres les évalue une seule fois par requête.
4. **Personnel = `aal2`.** Toute politique qui ouvre un droit de personnel combine le rôle **et** `private.is_aal2()`.
5. **Écritures sensibles par fonctions.** Les transitions d'état, les réservations et l'audit passent par des fonctions `security definer` qui revérifient l'appelant ; les tables concernées n'accordent pas `update` direct.
6. **Tests.** Chaque table a un test pgTAP par rôle (lecture, écriture, suppression) ; un test global vérifie qu'aucune table de `public` n'est sans RLS.

## Décisions de la phase P01

### D-015 · 02/12/2026 · CSP à nonce et pages statiques · Prise (à revoir en P04)
La CSP utilise un nonce par requête et `'strict-dynamic'` (doc 09 §7.2). Next.js n'applique le nonce qu'aux pages rendues à la demande ; les pages prérendues (accueil, futures pages vitrine) n'en reçoivent pas. La CSP est donc envoyée en **mode rapport seulement** pendant R1 (`CSP_MODE=enforce` pour l'appliquer). En P04, choisir entre : rendre la vitrine dynamique (nonce partout, un peu plus de charge serveur) ou activer l'intégrité des sous-ressources (SRI, expérimentale dans Next 16) pour garder les pages statiques. Recommandation : SRI si elle est stable à ce moment, sinon rendu dynamique. La CSP passe en `enforce` avant la fin de P04.

### D-016 · 02/12/2026 · Textes de `/styleguide` en dur · Prise
`/styleguide` est une page interne (non indexée, 404 en production). Ses textes de démonstration restent en dur dans la page au lieu de `src/messages/fr.ts`. Tous les écrans du produit passent par `fr.ts`.

### D-017 · 02/12/2026 · Police Poppins · Prise
Quatre fichiers servis localement (`next/font/local`) : Regular, Medium, Bold et Bold Italic (le Bold Italic porte les titres de la maquette). Aucun appel à Google Fonts : pas de dépendance réseau tierce et pas de fuite d'adresse IP.

### D-018 · 02/12/2026 · Anniversaire un 29 février · Prise
Une personne née un 29 février atteint son âge le **1er mars** les années non bissextiles. Même règle en TypeScript (`src/lib/age.ts`) et en SQL (`private.age_at`), vérifiée par les mêmes cas de test (`src/lib/age.cases.ts` et `supabase/tests/0002_age.sql`).

### D-019 · 02/12/2026 · Table `members` créée en P01 · Prise
Les fonctions de rôle (`current_roles`, `has_org_role`, `is_event_staff`) ont besoin des attributions de rôles : la table `members` est créée en P01 et sera complétée en P02. Tant que `events` n'existe pas, `is_event_staff` reçoit l'organisation en paramètre ; P03 ajoute une version qui la déduit de l'événement.

### D-020 · 02/12/2026 · Vert du texte sur fond vert clair · Prise
Le vert de marque `#00873A` n'atteint que 4,1:1 sur le fond `#E8F5EC` (axe le signale). Ajout du jeton `green-ink` `#006B2E` (6:1) pour le texte des badges « validé ». Le vert de marque reste utilisé pour les aplats et les icônes.

### D-021 · 02/12/2026 · Cibles tactiles des cases à cocher · Prise
Les cases et boutons radio dessinent un carré de 24 px ; la cible tactile est toute la ligne étiquetée (au moins 44 px de haut), ce que vérifie le test e2e.

### D-022 · 02/12/2026 · Tests de base sans Docker · Prise
Le conteneur de développement n'a pas Docker. Les tests pgTAP tournent sur un PostgreSQL 16 local avec une couche de compatibilité Supabase (`scripts/db-test-local.sh`). La CI GitHub utilise le vrai Supabase local (`supabase start`, `supabase test db`), qui reste la référence.

## Décisions de la phase P02

### D-023 · 02/12/2026 · Envoi des codes SMS par le crochet de Supabase Auth · Prise
Supabase Auth crée, hache et vérifie les codes de connexion. L'envoi passe par son crochet « Send SMS » (HTTP signé au format Standard Webhooks, vérifié dans la documentation Supabase le 02/12/2026) vers `POST /api/hooks/send-sms`, qui appelle `SmsProvider`. Aucun opérateur n'est codé en dur. La vérification de signature est écrite avec Web Crypto (`src/lib/standard-webhooks.ts`, 40 lignes testées) plutôt qu'avec une dépendance. Le crochet refuse les pays non autorisés et applique le budget SMS quotidien (alerte à 50 %, blocage à 100 %).

En local et en CI, la CLI Supabase 3.5 coupe la connexion par téléphone si aucun fournisseur SMS n'est activé, même quand le crochet l'est. `supabase/config.jsonc` active donc un fournisseur Twilio factice, avec des valeurs volontairement invalides : le crochet a la priorité, et sans lui l'envoi échoue au lieu de partir chez un vrai fournisseur. Ce fichier ne règle pas le projet Supabase hébergé (voir DEPLOIEMENT).

### D-024 · 02/12/2026 · Types de la base écrits à la main · Provisoire
`src/lib/supabase/database.types.ts` est écrit à la main au format de `supabase gen types`, faute de Docker dans l'environnement de développement. À régénérer avec `pnpm db:types` et à comparer dès qu'un Supabase local tourne (poste de Richard ou CI).

### D-025 · 02/12/2026 · Règles des codes de connexion · Prise
- Validité de 10 minutes appliquée par l'application : le crochet enregistre l'heure d'envoi (numéro haché) et `/api/auth/verify` refuse un code plus ancien, quel que soit le réglage de Supabase.
- « 5 essais par code puis 15 minutes de pause » est appliqué comme **5 essais par numéro et par fenêtre de 15 minutes**. C'est un peu plus strict quand un nouveau code est demandé entre deux essais.
- Réponses neutres : la demande de code répond de la même façon que le numéro ait un compte ou non.
- Le champ S04 garde l'indicatif +241 fixe tant que la liste de la diaspora (Q12) n'est pas validée. L'API accepte déjà les indicatifs de `SMS_ALLOWED_COUNTRY_CODES`.

### D-026 · 02/12/2026 · Durées de session par rôle · Prise
Supabase ne gère qu'une durée de session globale. Les durées du doc 09 §6.3 sont appliquées en plus, par le proxy (console du personnel) et par les gardes serveur (toutes les pages). La référence est l'heure de la dernière authentification complète (horodatage `amr` du jeton) : sans horodatage, l'accès est refusé. L'inactivité du personnel est mesurée par un cookie signé (HMAC, HttpOnly). Le jeton d'accès dure 15 minutes (`jwt_expiry` 900) : une déconnexion de tous les appareils prend effet en 15 minutes au plus.

### D-027 · 02/12/2026 · Agents d'accueil créés par le gestionnaire · Prise
SEC-07 réserve l'attribution des rôles à l'administrateur, SEC-21 demande que le gestionnaire crée les agents d'accueil. Exception retenue : un gestionnaire (TOTP) peut attribuer **uniquement** le rôle `door_agent`, limité à un événement de son organisation, pour 7 jours au plus. En P03, la limite devient « fin de l'événement + 4 h ». Toute attribution est journalisée et notifiée.

### D-028 · 02/12/2026 · Codes de secours du personnel · Prise
Supabase n'a pas de codes de secours natifs. Dix codes de 10 caractères sont générés à l'activation du TOTP, affichés une seule fois et stockés hachés. Un code valide supprime l'ancien facteur TOTP, et la personne en active immédiatement un nouveau. Chaque usage est journalisé (`mfa.recovery_code_used`) et signalé dans les journaux. La régénération des codes exige le TOTP et une authentification de moins de 5 minutes.

### D-029 · 02/12/2026 · Changement de numéro · Prise
Un code est envoyé à l'ancien numéro, puis un autre au nouveau. Ces codes sont générés par l'application, hachés, valables 10 minutes et limités à 5 essais.
- **Participant** : changement immédiat, puis SMS d'avertissement sur l'ancien numéro.
- **Personnel** : demande enregistrée, appliquée 24 h plus tard par la tâche `/api/cron/phone-changes`, avec un SMS d'avertissement immédiat sur l'ancien numéro.

La tâche est horaire dans `vercel.json`. Sur l'offre gratuite de Vercel, les tâches planifiées sont quotidiennes : le délai peut alors aller jusqu'à 48 h.

### D-030 · 02/12/2026 · Lecture des SMS en développement · Prise
Les codes ne sont jamais journalisés, y compris en développement. Le fournisseur `mock` garde les messages en mémoire, lisibles par `GET /api/dev/sms?phone=…`. Cette route n'existe qu'en `APP_ENV` local ou test : elle répond 404 en préproduction et en production. Le fournisseur `console` n'écrit que des métadonnées (identifiant, numéro masqué, longueur).

### D-031 · 02/12/2026 · Inscription par e-mail via l'API Supabase · Risque accepté jusqu'en P12
L'inscription Supabase reste ouverte pour la connexion par téléphone. Techniquement, quelqu'un peut donc aussi créer un compte par e-mail via l'API publique. Un tel compte n'a que les droits d'un participant sans numéro vérifié, et ne peut ni s'attribuer un rôle ni voir d'autres données (RLS). Parade prévue en P12 : crochet `before_user_created` qui refuse les créations par e-mail hors API d'administration.

## Décisions de la phase P03

### D-032 · 02/12/2026 · Un événement est entièrement paramétrable · Prise
Tout ce qui change d'un événement à l'autre est une colonne (règles d'âge, remboursement, fenêtre d'inscription, catégories, documents, règlement), jamais une constante du code. Le statut ne change que par fonctions SQL (`change_event_status`, `extend_registration`, `cancel_event`) : aucune politique RLS ne permet d'écrire `status` directement. Le public ne lit que les événements `public` ; un brouillon, un événement privé, clos ou annulé reste dans le back-office.

### D-033 · 02/12/2026 · Verrouillage après le brouillon, audit à partir de la publication · Prise
- Les modifications d'un brouillon ne sont pas journalisées (l'enregistrement automatique créerait du bruit) ; la création, la suppression et toute modification d'un événement publié le sont.
- Le lien public (`slug`) et les règles d'âge (date de référence, définition de l'âge) ne bougent plus dès que l'événement quitte le brouillon : des gens se sont inscrits avec ces règles.
- Un événement annulé est gelé : aucune écriture, y compris sur ses enfants.

### D-034 · 02/12/2026 · Ouverture et clôture calculées, dérogation tracée · Prise
L'état des inscriptions (`open`, `not_open`, `closed`, `cancelled`, `unavailable`) est calculé par comparaison de dates (`event_registration_state`, jumeau TypeScript `registrationState`), sans tâche planifiée. Vide à l'ouverture : ouvertes dès la publication. Vide à la clôture : closes au début de la première session. La clôture ne peut pas dépasser la fin de la dernière session. Une dérogation (`extend_registration`) n'est possible que sur un événement publié ou privé ; elle exige un motif de 10 à 500 caractères et une date future au plus tard à la fin de la dernière session, et elle est inscrite dans `audit_log` avec son motif (RG-06).

### D-035 · 02/12/2026 · Règlement versionné, marqueurs « À compléter » bloquants · Prise
Une seule version active par événement ; après le brouillon, une modification crée la version suivante et l'ancienne reste lisible (chaque acceptation du règlement en P05 pointera vers le texte exact). Le plan type (annexe C) ne contient que des intitulés et des passages « [À compléter] » : l'application refuse de publier tant qu'il en reste. La base, elle, vérifie seulement qu'un règlement actif existe (la liste de contrôle SQL `event_publish_blockers` ne connaît pas ce marqueur). Aucun texte juridique n'est inventé : relecture par un juriste avant publication.

### D-036 · 02/12/2026 · « Complet » = quota 0 jusqu'à P05 · Prise
Il n'existe pas encore d'inscriptions : un événement « complet » est un événement dont toutes les catégories ont un quota de 0 (c'est ce que fait le seed). Le calcul réel (places restantes) arrive avec la réservation en P05.

### D-037 · 02/12/2026 · Équipe organisatrice : garde-fous · Prise
- Un gestionnaire attribue un rôle à un compte **existant**, par numéro (8 chiffres) ou par e-mail. Les comptes du personnel restent créés par l'administrateur (SEC-07), sauf l'exception D-027 pour les agents d'accueil.
- Un seul message d'erreur neutre quand le compte n'existe pas ou n'est pas un compte du personnel : on ne peut pas sonder l'existence d'un compte. Sont refusés : s'attribuer un rôle soi-même, un rôle `platform_admin`, une date de fin dépassée ou trop lointaine.
- Plafond de durée : agent d'accueil, 7 jours au plus et jamais plus de 4 h après la fin de l'événement ; autres rôles, 30 jours après la fin de l'événement.
- Compte du personnel déjà rattaché à une autre organisation : l'attribution reste possible (le rôle est limité à cet événement, TOTP obligatoire). À revisiter si une seconde organisation utilise la plateforme.
- Attribuer ou retirer un rôle est une action critique : authentification de moins de 5 minutes, sinon lien « Se reconnecter » qui ramène à la page.

### D-038 · 02/12/2026 · Annulation : l'état et l'intention seulement · Prise
L'annulation (motif de 10 à 500 caractères, TOTP récent) passe l'événement à `cancelled` et inscrit dans la boîte d'envoi interne (`private.outbox`) l'intention de rembourser intégralement et de prévenir les inscrits (RG-20). Rien n'est remboursé ni envoyé en P03 : P07 et P10 consomment cette boîte.

### D-039 · 02/12/2026 · Image de couverture reportée en P04 · Prise
La colonne existe (chemin dans le stockage), mais aucun téléversement n'est proposé en P03 : le stockage (taille, formats, vérification des fichiers) arrive avec la vitrine et les documents. Les écrans n'affichent donc pas d'image pour l'instant.

### D-040 · 02/12/2026 · Enregistrement automatique par section · Prise
S20 enregistre trois sections indépendantes (informations, catégories, règlement) 1,2 s après la dernière frappe, une requête à la fois par section, sans jamais perdre une frappe faite pendant l'envoi. Une section invalide n'est pas envoyée (message « Brouillon non enregistré : corrigez les champs signalés ») ; une section est enregistrée en entier ou pas du tout (fonctions SQL atomiques `replace_event_sessions` et `replace_event_categories`). « Enregistrer et continuer » attend que tout soit enregistré et, sinon, met le focus sur le premier champ à corriger. Une confirmation du navigateur protège contre la fermeture de l'onglet avec des changements non enregistrés.

### D-041 · 02/12/2026 · Grille d'âge de l'annexe B : proposition, jamais un prix inventé · Prise (Q7 reste ouverte)
« Pré-remplir avec la grille proposée » crée les six catégories de l'annexe B avec leurs bornes d'âge, mais laisse **places et tarif vides** : ce sont des décisions de l'organisateur. La grille reste à valider par la Direction des opérations (Q7).

### D-042 · 02/12/2026 · Saisie des montants (défaut corrigé) · Prise
Les montants sont des entiers en FCFA. `parseFcfa` (P01) supprimait **tous** les points : « 5000.50 » devenait 500 050 FCFA, soit cent fois le montant saisi. Corrigé : le point n'est un séparateur de milliers que s'il forme des groupes de 3 chiffres (« 5.000 » = 5 000, « 1.250.000 » = 1 250 000) ; sinon la saisie est refusée comme décimale (« 5000.50 », « 1.25 », « 5.00 »). Les espaces normaux, insécables et fines sont ignorés. Test unitaire ajouté. Aucun événement réel n'avait encore saisi de prix : pas de donnée à corriger.

### D-043 · 02/12/2026 · 404 pour un événement hors périmètre · Prise
Un membre du personnel qui demande un événement qu'il n'a pas le droit de voir reçoit une page « Page introuvable » (en français), pas un renvoi vers la connexion : on ne révèle pas que l'événement existe. Quelqu'un sans aucun rôle du personnel est toujours renvoyé vers `/staff/connexion`.

### D-044 · 02/12/2026 · Liste des événements : dates filtrées après lecture · Provisoire
Le filtre de statut est appliqué par la base, le filtre de dates en JavaScript après lecture (200 événements au plus, tous ceux que la personne peut lire). À revoir (jointure sur les sessions) au-delà.

### D-045 · 02/12/2026 · Pas de test de chronométrage humain dans la CI · Prise
Le critère « un gestionnaire crée un événement en moins de 10 minutes » est vérifié par un test e2e automatisé (indicatif : il prouve qu'il n'y a pas d'étape cachée et mesure le temps machine). Le temps réel d'une personne se mesure à l'ARRÊT P03, avec un chronomètre, sur ordinateur et sur téléphone.

### D-046 · 02/12/2026 · Formulaires envoyés par JavaScript : jamais en GET · Prise
Les formulaires de connexion et de saisie qui s'envoient par JavaScript n'avaient pas de `method`, donc le navigateur les envoyait en GET si le script n'était pas chargé ou était bloqué : le mot de passe et le numéro de téléphone se retrouvaient dans l'adresse (historique, journaux de serveur et de proxy). Constaté sur le PC de Richard (script bloqué sur une adresse non autorisée en développement). Corrigé : `method="post"` sur tous les formulaires concernés ; sans JavaScript, rien n'est envoyé dans l'adresse. Deux tests e2e (désactivation du JavaScript) le vérifient ; le test échoue sans le correctif (constaté).

### D-047 · 02/12/2026 · Lecture des événements : la règle ne relit pas la table · Prise
`INSERT … RETURNING` applique aussi les règles de lecture (RLS) à la ligne qu'il vient d'écrire. La règle `events_select_staff` appelait `can_read_event(id)`, qui relit `events` pour retrouver l'organisation de l'événement : cette relecture ne voit pas la ligne en cours d'insertion (instantané de la requête appelante), l'organisation était nulle et la création d'un événement par un gestionnaire était refusée (42501), alors que `INSERT` sans `RETURNING` passait. Les tests pgTAP n'écrivaient jamais avec `RETURNING`, c'est le test e2e avec le vrai Supabase qui l'a révélé. Corrigé par la migration `20261204100000_events_select_returning.sql` : la règle passe `id` et `organization_id` de la ligne au prédicat à trois arguments (même droit, aucune relecture). Deux assertions pgTAP (création avec `RETURNING`, refus pour un gestionnaire d'une autre organisation) échouent sans le correctif (constaté) et passent avec. Les tables enfants gardent `can_read_event(event_id)` : leur événement existe déjà.

### D-048 · 02/12/2026 · Les tests de base ne supposent pas une base vide · Prise
`supabase test db` tourne aussi sur la base locale d'un développeur, qui contient déjà de vrais comptes de test. L'assertion « un administrateur (aal2) lit tous les profils » comptait toute la table et échouait (4 au lieu de 3) dès qu'un compte existait. Elle ne compte plus que les trois profils créés par le test. Constaté sur le PC de Richard (227 réussites sur 228), corrigé et vérifié avec un compte déjà présent. Règle pour les tests suivants : filtrer sur les identifiants créés par le test, jamais sur toute la table.

### D-049 · 02/12/2026 · Deux défauts vus à l'écran, que les tests ne voyaient pas · Prise
Constatés en pilotant l'application dans le Chrome de Richard (compte de test local) : (1) le QR code d'activation de l'authentification n'apparaissait pas, seulement son texte de remplacement : supabase-js renvoie déjà une adresse `data:image/svg+xml…`, que la route enveloppait une seconde fois ; l'e2e passait parce qu'il saisit la clé écrite sous le QR. Corrigé (`src/lib/qr-source.ts`, test unitaire) et l'e2e vérifie désormais que l'image est réellement dessinée. (2) Après « Publier », le message affiché était « Événement rouvert. » : il était calculé avec le statut déjà rafraîchi ; il est maintenant figé au moment du clic. Règle : un parcours important se vérifie aussi à l'œil dans un vrai navigateur, pas seulement par des sélecteurs.

### D-050 · 02/12/2026 · Publication bloquée tant que le règlement contient « [À compléter] » : règle en base · Prise
Décision de Richard : un règlement qui contient encore un passage « [À compléter] » (plan type inséré, non rempli) ne peut pas être publié. Le blocage existait déjà dans l'interface (action serveur et fiche de l'événement), mais uniquement là : un appel direct à `change_event_status()` pouvait publier. La règle vit maintenant dans `event_publish_blockers()` (migration `20261204110000_publish_blocker_rules_placeholders.sql`, nouvel élément `rules_placeholders`), donc tous les chemins vers la publication, y compris l'API, passent par la même liste de contrôle. Les doublons côté TypeScript (relecture du règlement dans `changeStatus`, ajout dans `loadEvent`) sont supprimés : une seule source de vérité. Le repère reste `[À compléter` (même que `hasRulesPlaceholders()`, qui ne sert plus qu'à l'avertissement de l'étape 3). Message affiché : « Le règlement contient encore des passages « [À compléter] » : remplacez-les avant de publier. » avec le lien « Corriger » vers l'étape 3 ; le bouton « Publier » est désactivé. Trois assertions pgTAP (0008) et un passage dans le test e2e (plan type → publication bloquée → correction → publication).

### D-051 · 02/12/2026 · Développement local sur 127.0.0.1 : origine autorisée pour le canal de développement · Prise
Cause réelle du symptôme de D-046 (formulaires sans effet). Next 16 bloque en développement les ressources de son canal interne (`/_next/webpack-hmr`, rechargement à chaud) quand la page est ouverte depuis une origine qui n'est pas autorisée, et `127.0.0.1` n'est pas `localhost`. Le navigateur affichait alors le HTML rendu côté serveur, mais React ne s'hydratait jamais : boutons et formulaires inertes. Or le guide local demande d'ouvrir http://127.0.0.1:3000. Corrigé par `allowedDevOrigins: ["127.0.0.1"]` dans `next.config.ts` (développement seulement, sans effet en production). D-046 (méthode `post`) reste nécessaire : sans script, rien ne doit finir dans l'adresse.

### D-052 · 02/12/2026 · Identité visuelle « piste » (refonte demandée par Richard après le rendu de P03) · À valider (ARRÊT P03)
Richard a jugé le premier rendu « médiocre » et fourni cinq modèles (tableaux de bord sombres et clairs, connexion en écran partagé, accueil à cartes en verre). Partis pris : (1) **Stade** : surface bleu nuit aux couleurs de la charte, avec des lignes de couloir sur lesquelles passent des traînées lumineuses vert/or/bleu/blanc (drapeau gabonais), en CSS pur, sans JavaScript ni filtre, coupées par `prefers-reduced-motion` ; utilisée pour l'accueil, les connexions et le bandeau de titre de chaque page. (2) **Dossard 241** (indicatif du Gabon) comme objet signature de l'accueil et des connexions ; les événements sont des **billets perforés** (date en souche, perforation par masque CSS). (3) **Cadres arrondis** (24 px les cartes, 14 px les champs), cartes en **verre dépoli** sur le stade (flou seulement à partir de 768 px : batterie des téléphones d'entrée de gamme). (4) **Typographie** : Big Shoulders Display ExtraBold (SIL OFL, 14 Ko, hébergée) pour les titres et chiffres, Poppins (charte) conservée pour le texte et les contrôles ; écart assumé avec la charte, qui prévoyait Poppins Bold Italic en capitales pour les titres. (5) **Espacements** : une seule échelle de marges et de rythme par taille d'écran (16/24/32/48 px, `--gutter`, `--space-section`, `--space-stack`) et trois largeurs de page (formulaire, lecture, back-office). (6) Écrans de travail en **clair** (lisibilité au soleil) : papier pâle, cartes blanches. Aucune photo n'est inventée : les héros utilisent le fond animé ; de vraies photos d'événements (WebP) pourront être ajoutées ensuite.

### D-057 · 02/12/2026 · Décor sportif sur toutes les pages, nouveaux sports, micro-animations · À valider (ARRÊT P03)
Demande de Richard : « ajoute-en encore et dans toutes les pages ». (1) **Nouveaux sports** (SVG en traits fins, CSS seul) : volley (ballon qui passe d'un poteau à l'autre au-dessus d'un filet), chrono dont l'aiguille avance seconde par seconde, médaille qui se balance au bout de son ruban, roue de vélo qui traverse le bas de l'écran. (2) **Toutes les pages** : la feuille claire de l'espace équipe et des pages profil porte désormais sa propre scène en version « claire » (`tone="light"` : traits bleu marine, bleu roi et vert, 20 % d'opacité, en dessous du contenu, qui ne bouge pas), et le bandeau sombre des pages profil porte une version réduite (`compact` : ballon shooté, tennis, médaille) pour rester calme dans 200 px de haut. Le décor sombre du cadre de l'espace équipe est retiré : le menu flouté et la feuille le cachaient, il animait pour rien. Le volley n'est affiché que sur l'accueil (seul écran avec une zone libre au milieu : ailleurs il passerait derrière un paragraphe). Médaille et chrono sont retirés sous 1200 / 1280 px (ils tombaient derrière le bouton Contact et le titre). Le styleguide montre les deux versions. (3) **Micro-animations** : l'icône ronde des tuiles de chiffres rebondit à l'entrée à l'écran (CSS `animation-timeline: view()`), l'icône des états vides saute comme un ballon (écrasement à l'atterrissage). Tout est coupé avec « réduire les animations ». Vérifié à 360, 768, 1024, 1366, 1440 : aucun débordement, aucune erreur de contraste.
### D-056 · 02/12/2026 · Décor sportif animé en arrière-plan · À valider (ARRÊT P03)
Demande de Richard : « un ballon qu'on shoote, une raquette de tennis, etc., en arrière-plan ». `SportScene` (`src/components/ui/sport-scene.tsx`) dessine en traits fins, derrière le contenu : un ballon de football shooté vers un but (arc, rotation, il disparaît au fond du filet), une raquette de tennis qui renvoie une balle jaune, un ballon de basket qui rebondit (écrasement à l'impact, ombre qui rétrécit). Règles : SVG en ligne (moins de 3 Ko, aucune image à télécharger), animation CSS sur `translate`, `rotate`, `scale` et `opacity` seulement, aucun JavaScript, `aria-hidden`, `pointer-events: none`. Le calque est à 50 % d'opacité et ne couvre que le **premier écran** (`min(100%, 100dvh)`) : sur une page longue, il ne traîne pas loin sous la ligne de flottaison. Sur téléphone, la scène de tennis est retirée ; avec « réduire les animations » du système, tout le décor disparaît. Activé avec `<Stadium sports>` sur l'accueil, la 404, les connexions et le cadre de l'espace équipe ; `sports="over-track"` place le décor au-dessus de la piste illustrée (qui le cacherait) mais sous le contenu (`z-10`). Les contrôles de contraste et les tests de bout en bout tournent avec « réduire les animations » : le décor n'y est pas rendu, donc il ne peut pas fausser les mesures de lisibilité ; vérification visuelle faite à 360, 768 et 1440 px, sans débordement.
### D-055 · 02/12/2026 · Animations : transitions de page, effet élastique, boutons ressort · À valider (ARRÊT P03)
Demande de Richard : « animations fluides lors des mouvements des pages, animations élastiques en fin de page ». Règles : `transform` et `opacity` seulement (fluide sur un petit téléphone), aucune bibliothèque d'animation (framer-motion ≈ 40 Ko contre un budget de 150 Ko), tout coupé avec « réduire les animations » du système. (1) **Changement de page** : le nouveau contenu monte de 0,9 rem en fondu (`PageEnter`, 0,5 s), seulement après une navigation côté client, jamais au premier chargement (premier affichage non retardé en 3G, contrôles d'accessibilité jamais faits sur du texte à moitié transparent). Le menu latéral et l'en-tête ne bougent pas. L'API `<ViewTransition>` de React a été essayée : elle ne se déclenche pas dans ce routeur (aucun appel à `startViewTransition`, même en dev ni en production), donc abandonnée. (2) **Effet élastique en haut et en bas de page** (`ElasticRoot`, molette et pavé tactile sous Windows, Linux, Android bureau) : la page s'étire (courbe caoutchouc, 96 px au plus) puis revient avec dépassement (`cubic-bezier(0.34, 1.56, 0.64, 1)`, 650 ms). Téléphones, iOS et macOS gardent leur étirement natif (le doubler serait faux) et le « tirer pour actualiser » reste intact. Sans effet dans les zones qui défilent seules (zone de texte, tableau) ni quand une fenêtre est ouverte. Le fond du `body` est bleu roi pour que l'étirement montre le cadre. (3) **Boutons ressort** : au clic, le bouton s'écrase à 95 % et revient avec dépassement ; les cartes de l'accueil se soulèvent au survol. (4) **Apparition au défilement**, CSS seul (`animation-timeline: view()`, Chrome 115+, Safari 26+) sur les étapes de l'accueil, les tuiles de chiffres et les billets ; sans support, tout est simplement visible. (5) Défilement doux vers les ancres (`data-scroll-behavior` pour ne pas gêner les changements de page). Les tests de bout en bout tournent en « réduire les animations ».
### D-054 · 02/12/2026 · Troisième passe : cadrage sur écrans d'ordinateur portable, tableau de bord enrichi · À valider (ARRÊT P03)
Suite à la visite des pages (retour de Richard : « erreurs de cadrage et de responsivité »). Audit à 360, 768, 1024, 1280 et 1440 px, puis à des hauteurs d'écran réalistes (1366×768, 1536×864). (1) **Connexions** : le panneau d'image débordait sur les écrans de portable (accroche coupée, défilement forcé). Le contenu s'adapte désormais à la **hauteur** : dossard dès 740 px, pastilles dès 920 px, médaillon du formulaire dès 800 px ; sur 768 px de haut, la page tient entièrement à l'écran. (2) **Cadre** : l'en-tête des pages étroites (profil, téléphone) suit la largeur de la page (marque alignée sur le titre) ; profil sur deux colonnes dès 1024 px ; aperçu public à côté d'une fiche « Publication » ; création avec rappel des trois étapes. (3) **Téléphone** : actions de la fiche en pleine largeur et alignées, menu de l'espace équipe sur une seule ligne, cartes qui ne débordent plus (grilles `grid-cols-1`). (4) **Détails** : barre d'enregistrement de l'assistant alignée sur la colonne, « Session 1 » (et non « Sessions 1 »), interligne des titres relevé (les accents touchaient la ligne au-dessus), numéros des étapes de l'accueil entièrement visibles, bouton « Filtrer » à hauteur normale. (5) **Tableau de bord** : quatre chiffres clés (événements, inscriptions ouvertes, à venir, brouillons), liste des prochains rendez-vous, carte « Nouvel événement » à la place du raccourci qui doublait le menu, bloc « Besoin d'aide ? » dans le menu latéral. Le test de bout en bout passe par le menu « Événements ». (6) **Cadre bleu roi partout** (retour de Richard : « pourquoi tu as enlevé les bordures bleues ? ») : l'accueil, les connexions, la page 404, l'espace équipe (`StaffShell`) et les pages du compte (`PageShell`) partagent le même liseré bleu roi autour de la surface animée. (7) **Accueil** : l'image devient un panneau de piste en SVG avec le dossard flottant et deux cartes qui mordent sur le bord ; titre réduit sur grand écran pour tenir sur deux lignes. **404** : même cadre que les connexions, dossard « 404 ». (8) **Grands écrans** : page Équipe sur deux colonnes dès 1360 px (liste à gauche, formulaire de 22 rem à droite, champs rôle/date côte à côte seulement si la carte est assez large, via `@container`) ; barre « Enregistrer et continuer » de l'assistant en pastille flottante dès 640 px. (9) **Correctif** : `method="POST"` en majuscules sur les formulaires à action serveur (React rend « POST » : la casse minuscule provoquait un avertissement d'hydratation en développement). (10) **Finitions** : l'accueil montre aussi un panneau de piste avec dossard sur téléphone (SVG, rien à télécharger) ; la carte « Billet QR prêt » ne recouvre plus le QR du dossard ; les sections de l'assistant sont séparées par des filets ; à 360 px, l'en-tête de l'espace équipe tient proprement sur deux lignes (lien « Voir le site » réduit à son icône, avec nom accessible, et pastilles sans icône sous 380 px).
### D-053 · 02/12/2026 · Deuxième passe de design : connexions illustrées, cadre de l'espace équipe · À valider (ARRÊT P03)
Suite au retour de Richard (« encore médiocre »). (1) **Connexions** (modèle Kamion) : le panneau de gauche devient l'image, une piste d'athlétisme en isométrie dessinée en SVG (`TrackScene`, quelques centaines d'octets, aucune image à télécharger), avec le dossard, deux pastilles de preuve (paiement reçu, billet QR) et l'accroche ; à droite le formulaire sur fond blanc, lien vers l'autre espace en haut, pied de page. Sur téléphone, un bandeau compact puis une feuille blanche arrondie qui remonte sur l'image. Champs de 52 px, bouton principal avec flèche. (2) **Espace équipe** (modèles Circle et Raven) : menu latéral en verre dépoli sur grand écran (barre de pastilles sous la marque sur téléphone et tablette), page posée sur une grande feuille arrondie dans le cadre animé ; entrées « Documents » et « Finances » annoncées « Bientôt », non cliquables. Tableau de bord : prochain événement avec compte à rebours en jours calendaires de Libreville (`daysUntil`, testé), anneau de répartition par statut en SVG (`Donut`, légende chiffrée : la couleur n'est jamais seule), accès rapides. (3) Bug corrigé au passage : le dossard réduit de l'écran de connexion mobile se retrouvait en position relative (le `cn()` du kit n'arbitre pas deux utilitaires contradictoires).

### D-058 · 03/12/2026 · Places restantes et compteurs : calculés par la base, lus par le public via la RLS · Prise
La vue `category_places` (quota, places prises, places restantes ; `SECURITY INVOKER`, donc la RLS de `categories` s'applique : le public ne voit que les catégories des événements publiés) et la fonction `public_stats()` (événements publiés, inscriptions ouvertes, sports distincts sans tenir compte de la casse, participants) viennent de la migration `20261205090000_public_catalog.sql`. Rien n'ouvre de nouvelle porte : le public lit ce que la RLS lui montrait déjà. Les inscriptions n'existent qu'avec P05 : `private.category_taken()` répond 0 pour l'instant et P05 en remplace le corps (`CREATE OR REPLACE`), sans toucher aucun écran. Tant que le compteur de participants vaut 0, l'accueil ne l'affiche pas (un « 0 inscrit » mentirait par sa modestie). Un quota de 0 signifie « aucune place », jamais « illimité ». Treize assertions pgTAP (0010).

### D-059 · 03/12/2026 · CSP imposée : toutes les pages sont rendues à chaque requête · Prise
La CSP à nonce et `strict-dynamic` est **imposée** par défaut (rapport seul uniquement avec `next dev`, `resolveCspMode`). Un nonce ne peut exister que si la page est produite pour la requête : le layout racine appelle `await connection()`, donc plus aucune page n'est préfabriquée (le « Partial Prerender » ne sert plus qu'à envoyer l'enveloppe tout de suite). Coût : le serveur travaille à chaque visite au lieu de servir un fichier ; la lecture de la base, elle, reste en cache partagé (D-061). Vérifié en production : zéro violation sur les pages publiques (accueil, liste, fiche, légales, connexions, 404), script d'hydratation compris. Les tests e2e tournent avec `CSP_MODE=enforce`, donc un script ou un style bloqué fait échouer la CI. Procédure de retour en rapport seul dans `docs/DEPLOIEMENT.md`.

### D-060 · 03/12/2026 · Vitrine : quatre choix de produit en attendant Richard · Provisoire (ARRÊT P04)
(1) Le filtre « ville » cherche dans le **lieu** de l'événement : il n'y a pas de colonne ville, et en créer une est une décision de P03 à reprendre. (2) Un événement clos ou annulé n'est plus lisible par le public (la RLS existante ne montre que les événements publiés, et clore ou annuler change le statut) : son lien affiche « Page introuvable ». Si Richard veut qu'un lien partagé affiche « Inscriptions closes », il faut élargir la règle de lecture. (3) « S'inscrire » mène à `/connexion?suite=/evenements/{slug}` : le parcours d'inscription arrive avec P05, la connexion est la seule étape qui existe. (4) Le bouton de droite de l'en-tête est « Connexion » ; le contact officiel est dans le pied de page de chaque page. Foire aux questions, mentions légales et confidentialité : textes provisoires, signalés « à relire par un juriste ».

### D-061 · 03/12/2026 · Lecture publique : cache partagé de 60 s, jamais de nouvel essai, jamais de blocage · Prise
`loadCatalog`, `loadEventDetail` et `loadStats` sont des entrées de cache partagées (`"use cache"`, rafraîchies en 60 s, périmées en 30 s) sans donnée de visiteur ; chaque action d'un organisateur (publier, clore, modifier) appelle `updateTag(CATALOG_TAG)` et la vitrine suit aussitôt. Tout le catalogue est chargé et filtré en mémoire (code pur et testé) plutôt que d'avoir une entrée de cache par recherche : une organisation, quelques dizaines d'événements, plafond de 150. **Défaut trouvé en vérifiant la panne de base** : le client de la base relançait trois fois chaque lecture échouée (1 s, 2 s, 4 s), soit 7 s d'écran vide avant tout message, et la fiche d'un événement inconnu ne répondait plus du tout. Le client public n'a plus de nouvel essai et coupe à 8 s ; l'accueil, la liste et le plan du site répondent immédiatement avec un message honnête (« Le catalogue est momentanément indisponible » et un lien « Réessayer »). Aucune lecture de la base pendant la construction du site (`connection()` avant chaque lecture) : la construction de la CI n'a pas besoin de base.

### D-062 · 03/12/2026 · Lien court `/e/{slug}` et événement inconnu · Prise
Le lien court est une vraie redirection 307 déclarée dans `next.config.ts` (seul endroit où Next peut répondre avant de commencer à envoyer la page) ; une forme de lien impossible renvoie un vrai 404 (test unitaire du fichier de configuration et e2e). **Limite de Next à connaître** : pour un événement bien formé mais inexistant, l'enveloppe de la page est déjà partie avec un statut 200 quand la base répond ; la page affiche « Page introuvable », contient `noindex` et n'apparaît pas dans le plan du site, mais le code HTTP n'est pas 404. Un slug mal formé reçoit un vrai 404 sans interroger la base.

### D-063 · 03/12/2026 · Mise en page des écrans du personnel : requêtes de conteneur, et un contrôle automatique qui voit tout · Prise
Défaut signalé par Richard (carte « Répartition » du tableau de bord qui déborde sur un écran de portable) : sur grand écran, le menu latéral (à partir de 1024 px) rétrécit la zone de contenu, donc les points de rupture sur la **largeur de la fenêtre** (`lg:`, `xl:`) des pages du personnel se déclenchent trop tôt. Règle : dans ces pages, la mise en page suit la largeur de la **carte ou de la colonne** (`@container`, `@3xl:`, `@min-[12rem]:`), jamais celle de la fenêtre. Corrigés : tableau de bord (anneau et légende), tuiles de chiffres, assistant de création (panneau latéral), liste et fiche d'événement, aperçu public, pastilles de statut, tableau de bord. **Pourquoi mon contrôle précédent l'avait laissé passer** : il ignorait les éléments dont un ancêtre masque le débordement (`overflow: hidden`), et le cadre arrondi de chaque page en est un. Le nouveau contrôle (`e2e/layout.ts`, joué par `e2e/layout.spec.ts` à 360, 768, 1024, 1266 et 1536 px) parcourt chaque élément visible et signale ceux qui sortent de leur parent (STICKS) ou dont le contenu est plus large que la boîte (WIDER) ; les décors qui dépassent exprès portent `data-allow-overflow`. Il a aussi trouvé le dossard incliné de l'écran de connexion, qui dépassait de 9 px à 1536 px (décalé de 12 px). Écrans du personnel et fiches publiques : tests marqués `@supabase`, joués dans la CI.

### D-064 · 03/12/2026 · Budget de JavaScript : 188 Ko compressés, au-dessus des 150 Ko visés · À valider (ARRÊT P04)
Mesuré sur la production : l'accueil charge environ 188 Ko de JavaScript compressé (le socle React et Next en pèse 115 Ko ; la page de connexion de P02 en était déjà à 192 Ko). Lighthouse 12 mobile (réseau lent simulé, production locale, données d'exemple) : accessibilité 100, bonnes pratiques 100 et SEO 100 sur les trois écrans ; performance 94 sur l'accueil, 95 sur la fiche événement et **88 à 91 sur la liste**, juste sous ou sur la limite de l'objectif (90) : le LCP simulé est d'environ 3 s, alors que le LCP réellement mesuré sous réseau ralenti est d'environ 0,8 s. À remesurer sur le déploiement réel. Pistes si Richard veut tenir 150 Ko : retirer l'effet élastique et les transitions de page (`ElasticRoot`, `PageEnter`, D-055), qui chargent du JavaScript sur toutes les pages. Non fait sans son accord : ce sont des demandes explicites de sa part.
