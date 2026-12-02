# Event Sport : prompts Claude Code pour réaliser le MVP

**Sporting 241 · Direction technique · version 1.0 · 2 décembre 2026**

Ce document réunit, dans l'ordre d'utilisation : le mode d'emploi, le fichier `CLAUDE.md` (règles permanentes du dépôt), le prompt de lancement, les 12 prompts de phase (P01 à P12) et 3 prompts transverses (revue de sécurité, revue d'accessibilité et de performance, reprise de session). Chaque partie est aussi fournie comme fichier séparé dans le ZIP du kit.

## Sommaire

- [Mode d'emploi](#mode-demploi)
- [CLAUDE.md](#claudemd)
- [00 : Lancement du projet Event Sport](#00--lancement-du-projet-event-sport)
- [P01 : Fondations (épopée 1)](#p01--fondations-épopée-1)
- [P02 : Comptes, authentification et rôles (épopée 2)](#p02--comptes-authentification-et-rôles-épopée-2)
- [P03 : Événements, back-office de création (épopée 3)](#p03--événements-back-office-de-création-épopée-3)
- [P04 : Vitrine publique (épopée 4)](#p04--vitrine-publique-épopée-4)
- [P05 : Inscription adulte et mineur, réservation de place (épopée 5)](#p05--inscription-adulte-et-mineur-réservation-de-place-épopée-5)
- [P06 : Documents et vérification d'âge (épopée 6)](#p06--documents-et-vérification-dâge-épopée-6)
- [P07 : Paiement Mobile Money, espèces au guichet, rapprochement (épopée 7)](#p07--paiement-mobile-money-espèces-au-guichet-rapprochement-épopée-7)
- [P08 : Billets QR et espace participant (épopée 8)](#p08--billets-qr-et-espace-participant-épopée-8)
- [P09 : Accueil hors ligne, application d'accueil (épopée 9)](#p09--accueil-hors-ligne-application-daccueil-épopée-9)
- [P10 : Notifications SMS et e-mail (épopée 10)](#p10--notifications-sms-et-e-mail-épopée-10)
- [P11 : Tableau de bord, participants, exports, risques, administration et audit (épopées 11 et 12 + M15)](#p11--tableau-de-bord-participants-exports-risques-administration-et-audit-épopées-11-et-12--m15)
- [P12 : Qualité, sécurité, durcissement et mise en production (épopée 13)](#p12--qualité-sécurité-durcissement-et-mise-en-production-épopée-13)
- [X1 : Revue de sécurité indépendante (à lancer dans une session neuve, après P06, P08 et P11)](#x1--revue-de-sécurité-indépendante-à-lancer-dans-une-session-neuve-après-p06-p08-et-p11)
- [X2 : Revue d'accessibilité et de performance (après P04 et P11)](#x2--revue-daccessibilité-et-de-performance-après-p04-et-p11)
- [X3 : Reprise de session](#x3--reprise-de-session)

---

## Mode d'emploi

Ce kit transforme les documents de conception (01 à 09) en un plan d'exécution pour Claude Code. Il contient : `CLAUDE.md` (règles permanentes), `prompts/00_Lancement.md` (premier prompt), `prompts/P01` à `P12` (un prompt par phase) et trois prompts transverses (`X1`, `X2`, `X3`).

### Mise en place (une fois, environ 30 minutes)
1. Créer le dépôt : `mkdir event-sport && cd event-sport && git init`.
2. Copier dans le dépôt : `CLAUDE.md` (racine), le dossier `prompts/` (dans `docs/prompts/`), les documents Markdown du dossier `Event_Sport/Markdown` (dans `docs/conception/`, avec `diagrammes/` et `assets/`) et la maquette (dans `docs/maquette/`).
3. Prérequis machine : Node.js LTS, pnpm, Git, GitHub CLI, CLI Supabase. **Windows** : Docker Desktop (avec WSL2, environ 4 Go de mémoire libre) pour Supabase local ; si la machine est trop juste, créer un projet Supabase de **développement** (jamais la production) et le dire à Claude Code au lancement.
4. Créer un compte Supabase et Vercel (offres de départ), un dépôt GitHub privé. Ne pas communiquer de clés à Claude Code : il travaille avec `.env.example` et les valeurs locales.
5. Lancer `claude` à la racine du dépôt.

### Déroulement
- **Une phase = une ou deux sessions.** Coller le contenu du prompt de la phase (ou écrire « Lis docs/prompts/P03_Evenements.md et exécute-le »). Faire `/clear` entre deux phases : l'état est dans `docs/PROGRESS.md`.
- **Ordre** : 00, puis P01 à P12 dans l'ordre. P01 à P06 forment la release R1 (recette interne) ; P07 à P11 la release R2 (pilote restreint) ; P12 clôt le MVP.
- **Validation humaine aux ARRÊTS** : les prompts indiquent où vous devez vérifier avant de continuer (choix du SMS, règle d'âge, agrégateur de paiement, tests sur vrai téléphone, test d'intrusion).
- **Reprise après interruption** : utiliser `prompts/X3_Reprise_de_session.md`.
- **Revues transverses** : `X1` (sécurité) à lancer après P06, P08 et P11 ; `X2` (accessibilité et performance) après P04 et P11.

### Ce que Claude Code ne fait pas à votre place
- Il ne choisit pas l'agrégateur de paiement ni le fournisseur SMS : le MVP est construit avec des **mock** complets ; l'intégration réelle se fait quand les contrats existent (blocage : société non formalisée).
- Il ne remplace ni la revue de conformité par un juriste, ni le test d'intrusion externe, ni les essais sur de vrais téléphones d'accueil.
- Il peut se tromper sur les versions récentes des bibliothèques : le prompt lui impose de lire la documentation de la version installée. Relisez vous-même le code de paiement, de signature et les politiques RLS avant tout usage réel.

### Réalisme
La feuille de route (document 07) estime 9 à 11 semaines pour R1 et R2 avec une personne. Claude Code accélère l'écriture, pas les validations (métier, finance, juridique) ni les essais terrain ; ne comptez pas diviser le calendrier par deux. Le Weekend Cup du 5 décembre 2026 reste couvert par le plan B manuel (release R0).

---

## CLAUDE.md

*À enregistrer tel quel à la racine du dépôt, sous le nom `CLAUDE.md`.*


Plateforme web mobile-first (PWA) de gestion d'événements sportifs : inscription, paiement Mobile Money, vérification d'âge, billet QR, accueil hors ligne. Marché : Libreville, Gabon. Utilisateurs sur Android d'entrée de gamme, réseau mobile instable, paiement par Airtel Money et Moov Money.

### Sources de vérité (à lire avant toute tâche, ne rien inventer qui les contredise)
Les documents de conception sont dans `docs/conception/` (Markdown). La maquette interactive est dans `docs/maquette/` (référence visuelle et comportementale des 24 écrans S01 à S24).

| Besoin | Document |
|---|---|
| Fonctionnalités, rôles, règles de gestion RG-01 à RG-25, statuts, user stories | `01_Cahier_des_charges.md` |
| Architecture, modèle de données, API, paiement, QR, sécurité de base | `02_Fiche_technique.md` |
| Charte, design system, écrans, accessibilité | `03_Fiche_design_UX_UI.md` |
| Risques et plan du jour J | `05_Risques_et_plan_jour_J.md` |
| Cas de test et recette | `06_Plan_de_tests_et_recette.md` |
| Releases et backlog | `07_Roadmap_et_backlog_MVP.md` |
| Conformité, mineurs, consentements | `08_Conformite_donnees_et_juridique.md` |
| Sécurité détaillée (contrôles SEC-xx, tests T01 à T41) | `09_Fiche_securite.md` |

Hiérarchie en cas de conflit : 09 (sécurité) > 08 (conformité) > 01 (fonctionnel) > 02 (technique) > 03 (design). Un conflit ou une ambiguïté se note dans `docs/DECISIONS.md` avec la décision prise et la raison ; une décision métier (âge, remboursement, tarif) devient un **paramètre configurable** avec la valeur par défaut du cahier des charges.

### Stack (vérifier la documentation de la version installée, ne pas se fier à la mémoire)
- Next.js (App Router, dernière version stable), React, TypeScript **strict**, Tailwind CSS, composants accessibles basés sur Radix (style shadcn/ui) habillés avec les jetons de la charte.
- Supabase : PostgreSQL, Auth, Storage privé, Realtime, RLS, Edge Functions si utile. Client via `@supabase/ssr`.
- Validation Zod partout (entrées, variables d'environnement, réponses de fournisseurs).
- PWA : Serwist pour le service worker ; Dexie (IndexedDB) pour l'accueil hors ligne.
- Signature des billets : Ed25519 via `@noble/curves` (compatibilité navigateurs mobiles). QR : bibliothèque légère de génération ; lecture : bibliothèque de scan avec travailleur (Web Worker), à tester sur Android 8+ d'entrée de gamme.
- Icônes : `lucide-react`. Pas de bibliothèque de graphiques lourde (SVG simples).
- Tests : Vitest, Playwright (+ axe), pgTAP via `supabase test db`, k6 pour la charge (script écrit, exécuté en préproduction).
- Qualité : ESLint, Prettier, `tsc --noEmit`, commits conventionnels (feat, fix, chore, test, docs), GitHub Actions.
- Hébergement cible : Vercel + Supabase. Fournisseurs externes **derrière des interfaces** (voir plus bas).

### Langue et nommage
- Interface, messages d'erreur, e-mails, SMS : **français** (tutoiement pour les jeunes, vouvoiement pour les parents), phrases courtes, **aucun emoji**. Toutes les chaînes dans `src/messages/fr.ts` (typé), jamais en dur dans les composants.
- Code, noms de variables, tables et colonnes : **anglais**, `snake_case` en base, `camelCase` en TypeScript. Les documents de conception utilisent des noms français : table de correspondance ci-dessous.
- Montants : **entiers en FCFA** (RG-07), affichés « 5 000 FCFA » (espace insécable fine). Jamais de décimaux ni de `float`.
- Dates : stockées en UTC (`timestamptz`), affichées en **Africa/Libreville**, jamais calculées avec le fuseau du navigateur.

| Document (FR) | Code (EN) | Document (FR) | Code (EN) |
|---|---|---|---|
| organisations | `organizations` | paiements | `payments` |
| profils | `profiles` | documents | `documents` |
| membres | `members` | documents_requis | `required_documents` |
| participants | `participants` | billets | `tickets` |
| liens_tuteur | `guardian_links` | scans | `scans` |
| evenements | `events` | risques, incidents | `risks`, `incidents` |
| sessions (événement) | `event_sessions` | notifications | `notifications` |
| categories | `categories` | audit | `audit_log` |
| inscriptions | `registrations` | | |

Statuts d'inscription (RG, section 6 du cahier des charges) : `draft`, `pending_payment`, `reserved_cash`, `paid`, `documents_review`, `rejected`, `validated`, `present`, `expired`, `abandoned`, `cancelled`, `refunded`. Les libellés français restent ceux du cahier des charges.
Rôles : `participant`, `guardian` (déduit de `guardian_links`), `door_agent`, `event_manager`, `document_verifier`, `finance`, `communication`, `platform_admin` (V2 : `tenant_admin`, `coach`).

### Structure du dépôt
```
event-sport/
  CLAUDE.md
  docs/conception/        documents 01 à 09 (+ diagrammes, assets)
  docs/maquette/          maquette HTML et sources
  docs/PROGRESS.md        état d'avancement (voir protocole de session)
  docs/DECISIONS.md       décisions, hypothèses, écarts
  supabase/migrations/    SQL versionné, réversible quand possible
  supabase/tests/         tests pgTAP (RLS, contraintes, réservation)
  supabase/seed.sql       données fictives uniquement
  src/app/                routes : (public), (participant), (staff), (accueil) + api/
  src/components/ui/      composants du design system
  src/features/<module>/  auth, events, registrations, documents, payments, tickets, checkin, notifications, dashboard, risks, audit
  src/lib/                supabase, env, errors, money, dates, age, rate-limit, crypto, audit
  src/server/             payments/providers, sms, email, jobs
  src/messages/fr.ts
  e2e/                    Playwright
  scripts/                k6, utilitaires
```

### Règles de travail
1. **Planifier avant de coder** : annoncer le plan de la tâche, puis implémenter par petits incréments, commit par incrément (message conventionnel, une idée par commit).
2. **Tout est testé** : toute règle de gestion implémentée a un test (unitaire ou base). Un parcours utilisateur a un test Playwright. Aucune tâche n'est « terminée » avec un test rouge, un avertissement TypeScript ou un lint en échec.
3. **Le serveur décide** : prix, catégorie, âge, quota, statut de paiement et droits sont calculés côté serveur et en base. Rien de ce qui vient du navigateur n'est cru (document 09, section 1.3).
4. **RLS d'abord** : une table sans RLS n'existe pas. Chaque migration qui crée une table active la RLS et ajoute ses tests pgTAP dans la même livraison.
5. **Fournisseurs derrière des interfaces** : `SmsProvider`, `EmailProvider`, `PaymentProvider`. Chaque interface a une implémentation `mock` complète (utilisée en local, en test et en préproduction) ; les fournisseurs réels s'ajoutent sans toucher au code métier. Choix par variable d'environnement validée par Zod.
6. **Accessibilité et légèreté par construction** : contrastes WCAG AA, cibles tactiles de 44 px minimum, focus visible, un statut n'est jamais indiqué par la couleur seule, formulaires étiquetés, messages d'erreur utiles. Budget : page publique ≤ 150 Ko de JavaScript initial compressé, LCP ≤ 2,5 s en 3G rapide, images WebP, Poppins 3 graisses sous-ensemble latin.
7. **Hors ligne** : l'espace public et l'application d'accueil fonctionnent avec un réseau dégradé (squelettes, reprise automatique des envois, cache des ressources publiques uniquement).
8. **Journal d'audit** : toute action sensible écrit dans `audit_log` (qui, quoi, objet, avant/après) via une fonction dédiée ; la table est en écriture seule (document 09, SEC-13).
9. **Conformité mineurs** : collecte minimale, consentements séparés et horodatés, documents visibles des seuls vérificateurs de l'événement, suppression à J+30, aucune donnée réelle hors production (documents 08 et 09).
10. **Ne rien inventer** : pas de faux lieu, faux chiffre, fausse rareté (M02-05), faux partenaire ni fausse référence légale. Les données fictives n'existent que dans `seed.sql` et les tests, clairement marquées.

### Interdits absolus
- Ne jamais lire, modifier, afficher ni committer un fichier `.env*` ou un secret. Utiliser `.env.example` (valeurs factices) et la validation Zod.
- Ne jamais utiliser de clés de production ni de paiement réel. Les agrégateurs se testent en mode bac à sable ou avec le `mock`.
- Ne jamais exposer la clé de service Supabase ni une clé privée au navigateur (aucun secret dans une variable `NEXT_PUBLIC_*`).
- Ne jamais désactiver la RLS, une règle de lint ou un test pour « faire passer ».
- Ne jamais logguer de données personnelles, de code de connexion, de jeton ni de contenu de document.
- Ne jamais installer une dépendance sans justification : privilégier le natif, vérifier maintenance et poids, verrouiller les versions.
- Ne pas exécuter de commande destructive sur une base distante ; les migrations passent par la CLI et un fichier versionné.

### Définition de « terminé » (par phase)
`pnpm typecheck`, `pnpm lint`, `pnpm test`, `supabase test db`, `pnpm e2e` (parcours de la phase) verts ; axe sans violation critique sur les écrans ajoutés ; contrôles de sécurité de la phase (références SEC-xx et T-xx du prompt de phase) vérifiés ; `docs/PROGRESS.md` et `docs/DECISIONS.md` mis à jour ; migration et seed rejouables depuis zéro (`supabase db reset`).

### Protocole de session (le contexte est limité : l'état vit dans les fichiers)
- **Début** : lire `CLAUDE.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, puis le prompt de la phase en cours.
- **Pendant** : tenir une liste de tâches ; noter dans `docs/DECISIONS.md` toute hypothèse.
- **Fin** : mettre à jour `docs/PROGRESS.md` (fait, reste à faire, points bloquants, questions pour Richard, commandes pour reprendre), committer, résumer en 10 lignes maximum.
- **Point d'arrêt humain** : quand le prompt de phase indique « ARRÊT », ne pas poursuivre : présenter ce qui doit être validé et attendre.

### Commandes attendues (à créer en phase 1)
`pnpm dev`, `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm e2e`, `pnpm db:reset`, `pnpm db:test`, `pnpm db:types`, `pnpm check` (enchaîne tout sauf e2e).

---

## 00 : Lancement du projet Event Sport

*Fichier : `prompts/00_Lancement.md`*

Tu es l'ingénieur principal d'Event Sport, plateforme de gestion d'événements sportifs de Sporting 241 (Libreville, Gabon). Tu travailles avec Richard NGOUBADJAMBO, directeur technique, qui relit et valide. L'objectif est de livrer le **MVP** (releases R1 et R2 du document 07) : inscription adulte et mineur, paiement Mobile Money et espèces, vérification d'âge, billet QR, accueil hors ligne, notifications, tableau de bord, audit.

### Étape 1 : prendre connaissance (ne pas coder)
1. Lis `CLAUDE.md` en entier : ce sont tes règles permanentes.
2. Lis `docs/conception/01_Cahier_des_charges.md` (sections 2, 4, 5, 6, 12), `02_Fiche_technique.md` (sections 2 à 9), `09_Fiche_securite.md` (sections 1, 5, 6, 8) et le résumé des écrans de `03_Fiche_design_UX_UI.md`. Ouvre `docs/maquette/` pour comprendre l'aspect et le comportement attendus.
3. Vérifie l'environnement : `node -v`, `pnpm -v`, `git --version`, `supabase --version`, `docker info` (si Supabase local). Signale ce qui manque.

### Étape 2 : produire le plan (sans modifier de code applicatif)
Crée ces fichiers :
- `docs/PROGRESS.md` : tableau des 12 phases (P01 à P12) avec statut (à faire, en cours, terminé, bloqué), date, points ouverts.
- `docs/DECISIONS.md` : journal de décisions (date, contexte, décision, raison). Premières entrées : choix d'identifiants en anglais, fournisseurs derrière interfaces avec `mock`, expiration des réservations calculée dans les requêtes (pas seulement par tâche planifiée).
- `docs/PLAN.md` : pour chaque phase, les tâches découpées en incréments de 1 à 3 heures, les dépendances, les risques techniques, et les **incohérences ou ambiguïtés** relevées dans les documents (liste numérotée, avec ta proposition).

Points à examiner particulièrement et à consigner :
- Écran S17 (risques) marqué « V1 » dans la carte des écrans alors que le module M11 (registre de risques) figure dans le MVP du cahier des charges et de la feuille de route : proposer une version minimale pour le MVP.
- Définition exacte de l'âge (âge révolu ou année de naissance) : RG-01, à valider par la Direction des opérations ; implémenter les deux comme paramètre d'événement.
- Remboursement : seulement le cas minimal du MVP (paiement tardif, RG-09) ; remboursements complets en V1.
- Connexion du personnel : e-mail + mot de passe + second facteur par application (M01-06) ; agents d'accueil par comptes temporaires nominatifs avec code de connexion par SMS et PIN d'appareil.

### Étape 3 : ARRÊT
Présente à Richard : (a) l'état de l'environnement, (b) le plan en 15 lignes, (c) la liste numérotée des questions et incohérences, (d) les prérequis à fournir (projet Supabase de développement si Docker indisponible, dépôt GitHub, noms de domaine). **N'écris aucun code applicatif avant sa réponse.**

---

## P01 : Fondations (épopée 1)

*Fichier : `prompts/P01_Fondations.md`*

**Lire** : `CLAUDE.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md` ; doc 02 sections 2, 3, 9, 12 ; doc 03 (design system, jetons, composants) ; doc 09 sections 1, 7.2, 11 ; maquette `docs/maquette/` (CSS et composants).
**Contrôles de sécurité visés** : SEC-04 (modèle RLS), SEC-08 (en-têtes, validation), SEC-13 (audit écriture seule), SEC-22, SEC-23, SEC-24.

### Objectif
Un squelette qui démarre, se teste, se déploie en préproduction et impose les bonnes pratiques à tout le code futur.

### Tâches
1. **Projet** : initialiser Next.js (App Router, TypeScript strict, Tailwind, ESLint, Prettier), pnpm, alias `@/`. Structure du dépôt de `CLAUDE.md`. Scripts `dev`, `build`, `typecheck`, `lint`, `test`, `e2e`, `db:reset`, `db:test`, `db:types`, `check`.
2. **Environnement** : `src/lib/env.ts` valide avec Zod les variables (public/serveur séparés). `.env.example` complet avec valeurs factices. Échec explicite au démarrage si une variable obligatoire manque.
3. **Design system** : jetons Tailwind issus de la charte (document 03) : `#000C30` nuit, `#00873A` vert, `#FCAB0A` or, `#003A9B` bleu roi, CTA `#FFC72C`, brume `#F2F5FB`, police Poppins (3 graisses, sous-ensemble latin, auto-hébergée via `next/font`), rayon 14 px, boutons en pilule, séparateur tricolore. Mode sombre pour l'accueil si prévu par le document 03. Composants : Button, Input, Select, Checkbox, RadioGroup, Dialog, Toast, Badge de statut (couleur + icône + texte), Card, Table, Tabs, Skeleton, EmptyState, FormField avec erreur. Page `/styleguide` (non indexée, désactivée en production) qui les présente.
4. **Base** : projet Supabase local. Première migration : extensions utiles, types énumérés (rôles, statuts d'inscription et de paiement), table `audit_log` en écriture seule (privilèges retirés, insertion via fonction `security definer` `write_audit(...)`), fonctions utilitaires `current_roles()`, `is_event_staff(event_id, role)`. **Modèle RLS** : documenter dans `docs/DECISIONS.md` le patron utilisé et l'appliquer à `profiles` et `organizations` (créer ces deux tables). Tests pgTAP : RLS activée sur toutes les tables du schéma public (requête de contrôle de l'annexe C du doc 09), `audit_log` non modifiable.
5. **Sécurité applicative de base** : middleware (ou `proxy` selon la version de Next.js) posant les en-têtes du doc 09 section 7.2 (CSP avec nonce en mode « rapport seul » d'abord, HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP). Format d'erreur uniforme `{ code, message, action }` (doc 02 section 5) avec un module `src/lib/errors.ts` et un gestionnaire de routes typé.
6. **Utilitaires métier purs et testés** : `money.ts` (formatage FCFA), `dates.ts` (UTC ↔ Africa/Libreville), `age.ts` (calcul à une date de référence, deux modes : âge révolu / année de naissance), `rate-limit.ts` (interface + implémentation base de données).
7. **Qualité** : Vitest configuré, Playwright configuré (mobile émulé + réseau lent), axe branché sur les tests e2e. GitHub Actions : typecheck, lint, tests, pgTAP, build, détection de secrets (gitleaks), audit des dépendances. Branche principale protégée (à documenter pour Richard si non automatisable).
8. **Déploiement** : `vercel.json` si nécessaire, procédure de préproduction documentée dans `docs/DEPLOIEMENT.md` (sans exécuter de déploiement réel sans accord).
9. **Page d'accueil provisoire** : « Event Sport » avec logo (`docs/conception/assets/logo_sporting241.png`), pour vérifier la chaîne complète.

### Critères d'acceptation
- [ ] `pnpm check` et `supabase db reset` passent depuis un clone neuf.
- [ ] Les tests unitaires de `age.ts` couvrent : mineur à 17 ans 364 jours, majeur le jour des 18 ans, les deux modes de date de référence, années bissextiles.
- [ ] pgTAP : aucune table sans RLS ; `audit_log` refuse UPDATE et DELETE pour tous les rôles applicatifs.
- [ ] En-têtes de sécurité présents (test e2e) ; aucun secret dans le dépôt (gitleaks vert).
- [ ] `/styleguide` : axe sans violation critique ; contrastes AA.
- [ ] `docs/PROGRESS.md` à jour.

### ARRÊT
Présente à Richard : la version des dépendances retenues et leur justification, l'arborescence, le patron RLS, la capture du styleguide. Attendre sa validation avant P02.

---

## P02 : Comptes, authentification et rôles (épopée 2)

*Fichier : `prompts/P02_Comptes_et_roles.md`*

**Lire** : doc 01 module M01, section 2 (rôles et matrice), RG-02, RG-19 ; doc 02 section 9 ; doc 09 sections 3, 6 et SEC-01, SEC-02, SEC-03, SEC-07, SEC-21 ; écrans S04, S05 (maquette) ; doc 08 section 3.
**Contrôles visés** : SEC-01, SEC-02, SEC-03, SEC-04, SEC-07, SEC-21 ; tests T01 à T04, T09.

### Objectif
Connexion par téléphone pour le public, accès renforcé pour le personnel, rôles appliqués côté serveur **et** en base, comptes parents liés à des enfants.

### Décisions d'architecture à appliquer
- **Participants et parents** : authentification Supabase par numéro de téléphone avec code à usage unique. Le **choix du fournisseur SMS n'est pas fait** : utiliser le mécanisme d'envoi personnalisé de Supabase Auth (crochet d'envoi de SMS, à vérifier dans la documentation actuelle) qui appelle l'interface `SmsProvider` ; implémentations `console` (développement) et `mock` (tests, avec boîte de réception consultable par les tests). Aucune dépendance à un opérateur.
- **Personnel** (gestionnaire, vérificateur, finance, communication, admin) : e-mail + mot de passe **et** second facteur TOTP (application d'authentification), niveau d'assurance `aal2` exigé par les politiques RLS et les routes du back-office. Le SMS ne compte pas comme second facteur (doc 09 section 6.2).
- **Agents d'accueil** : comptes nominatifs créés par un gestionnaire pour un événement, avec date d'expiration automatique (SEC-21), connexion par code SMS, PIN d'appareil géré en P09.
- **Rôles** : table `members` (profil, organisation, rôle, événement facultatif, expire_le). Seul `platform_admin` attribue un rôle (doc 09 SEC-07) ; chaque changement écrit dans `audit_log` et crée une notification.

### Tâches
1. Migrations : `profiles` (lié à `auth.users`, téléphone, e-mail facultatif, nom, prénom, date de naissance, sexe, ville, contact d'urgence), `members`, `participants` (adulte ou mineur, `account_id`), `guardian_links` (lien, `consent_at`, statut de vérification), triggers de création de profil. RLS complète + pgTAP par rôle (lecture, écriture, suppression) : un participant ne voit que son profil et ses enfants liés ; le personnel ne voit que son périmètre.
2. Interface `SmsProvider` (`send(to, message)`), implémentations `console` et `mock`, sélection par `SMS_PROVIDER`. Gabarit du SMS de code selon la charte (nom de l'organisation, rappel « ne communiquez jamais ce code », pas de lien).
3. Limites de débit (doc 09 section 6.1) : 3 envois / 15 min et 10 / 24 h par numéro, 20 / h par IP, 60 s entre deux envois, 5 essais par code puis pause de 15 min, liste de préfixes pays autorisés (Gabon +241 et liste de diaspora en configuration), plafond de budget SMS quotidien configurable avec blocage. Réponses neutres : ne jamais révéler si un numéro a un compte.
4. Routes `POST /api/auth/otp` et `POST /api/auth/verify` (Zod, limitées, journalisées sans donnée personnelle). Code haché si stocké côté application.
5. Écrans **S04** (connexion par téléphone : saisie à 8 chiffres avec indicatif +241 fixe, code à 6 chiffres, renvoi après 60 s, messages d'erreur utiles) et **S05** (profil adulte, ajout d'un enfant par un parent, contact d'urgence). Parcours mineur : un mineur n'a pas de connexion propre (RG-02) ; calcul de minorité côté serveur.
6. Connexion du personnel : page dédiée `/staff/connexion`, enrôlement TOTP, codes de secours (affichés une fois), réauthentification pour les actions critiques, sessions selon doc 09 section 6.3 (durées et inactivité par rôle), déconnexion de tous les appareils.
7. Liaison parent-enfant : création par le parent, statut « à vérifier » tant qu'un document de filiation n'est pas validé (finalisé en P06) ; rupture ou changement soumis à vérification.
8. Garde de routes : middleware + helpers serveur `requireRole(...)`, `requireAal2()`. Les routes ne se fient jamais à l'interface seule.
9. Changement de numéro : vérification de l'ancien et du nouveau, notification sur l'ancien ; différé de 24 h pour les rôles à pouvoir.

### Critères d'acceptation
- [ ] T01 : code faux, expiré ou réutilisé refusé ; blocage après 5 essais.
- [ ] T02 : un rôle à pouvoir sans TOTP ne peut accéder à aucune route ni table sensible.
- [ ] T03 : rafale de demandes de code bloquée par numéro et par IP ; plafond de budget testé.
- [ ] T04 : révocation de session fonctionnelle ; session du personnel expirée selon le rôle.
- [ ] T09 : un utilisateur ne peut pas s'attribuer ni modifier un rôle (test base et test API).
- [ ] Matrice pgTAP rôle × table conforme au document 01 section 2.
- [ ] Parcours e2e : inscription par téléphone, création du profil, ajout d'un enfant, déconnexion.
- [ ] axe sans violation critique sur S04 et S05 ; saisie utilisable au clavier et au lecteur d'écran.

### ARRÊT
Demander à Richard : le fournisseur SMS candidat (couverture Gabon, identifiant d'expéditeur) pour préparer l'adaptateur réel ; la liste des préfixes de diaspora ; confirmation du parcours du personnel.

---

## P03 : Événements, back-office de création (épopée 3)

*Fichier : `prompts/P03_Evenements.md`*

**Lire** : doc 01 module M03, RG-01, RG-06, RG-07, section 6, parcours P6 (créer et publier un événement) ; écran S20 (création en 3 étapes, aperçu en direct) ; doc 03 (écrans staff) ; doc 02 section 4 ; annexes B (catégories d'âge) et C (règlement type) du doc 01.
**Contrôles visés** : SEC-04, SEC-05, SEC-07, SEC-13.

### Objectif
Un gestionnaire crée, configure, publie, ouvre et clôt un événement sans développeur ; tout ce qui peut changer d'un événement à l'autre est un paramètre.

### Tâches
1. Migrations : `events` (nom, slug unique, sport, description, lieu texte et lien d'itinéraire, visuel, statut `draft|public|private|closed|cancelled`, `age_reference_mode` `first_match|jan_1`, `age_calculation` `completed_years|birth_year`, politique de remboursement par défaut du doc 01 RG-10, ouverture et clôture automatiques, fuseau Africa/Libreville), `event_sessions`, `categories` (âge min/max, sexe, niveau, quota, prix en entier FCFA, date limite, tarif équipe prévu mais inactif), `required_documents` (types par catégorie), `event_rules` (versions du règlement, texte, version), `members` d'événement pour l'équipe organisatrice. RLS + pgTAP : un gestionnaire n'écrit que sur ses événements ; le public lit seulement les événements `public` et leurs catégories ; brouillons invisibles.
2. Contraintes en base : prix ≥ 0 entier, `age_min ≤ age_max`, quota ≥ 0, dates cohérentes, unicité du slug, une seule version de règlement active.
3. **Écran S20** : assistant en 3 étapes (informations ; catégories et tarifs ; documents et règlement) avec aperçu de la page publique en direct, validation Zod côté client **et** serveur, enregistrement de brouillon automatique, messages d'erreur utiles. Catégories préremplies depuis l'annexe B (proposition modifiable). Prévisualisation avant publication.
4. Publication : liste de contrôle (au moins une catégorie, règlement, dates, lieu) bloquante ; passage `draft → public` journalisé. Ouverture et clôture : calculées par comparaison de dates dans les requêtes (pas de dépendance à une tâche planifiée) ; dérogation de clôture par un gestionnaire, avec motif, tracée dans `audit_log` (RG-06).
5. Équipe organisatrice : un gestionnaire affecte les rôles Opérations, Finance, Vérificateur, Communication, Accueil à des profils pour cet événement (limités à l'événement et à une durée, SEC-07). Seul `platform_admin` crée les comptes à rôle de personnel.
6. Annulation d'événement : change le statut et déclenche l'intention de remboursement et de message (RG-20) ; l'exécution complète est livrée en P07 et P10, ici seulement l'état et l'événement interne.
7. Liste des événements du back-office avec filtres (statut, dates), duplication d'un événement (copie des catégories et du règlement, dates à saisir).
8. Seed : 2 événements fictifs clairement marqués (« Exemple »), dont un ouvert et un complet.

### Critères d'acceptation
- [ ] Un gestionnaire crée un événement de bout en bout en moins de 10 minutes (test e2e chronométré indicatif).
- [ ] Un gestionnaire d'un autre événement ne peut ni lire ni modifier celui-ci (pgTAP + API).
- [ ] Publication impossible sans liste de contrôle complète ; brouillon invisible au public.
- [ ] Le calcul de catégorie d'un participant (tests unitaires de `age.ts` + fonction SQL) respecte les deux modes de date de référence et les deux définitions d'âge.
- [ ] Tous les montants sont des entiers ; affichage « 5 000 FCFA » conforme.
- [ ] S20 : axe sans violation critique ; utilisable à 360 px de large.

---

## P04 : Vitrine publique (épopée 4)

*Fichier : `prompts/P04_Vitrine.md`*

**Lire** : doc 01 module M02 (M02-01 à M02-07), RG-05 ; doc 03 (tokens, hero, compteurs, partage, performances) ; maquette écrans S01, S02, S03 (la page d'accueil reprend le modèle de site fourni : navigation, hero avec visuel dans un anneau néon, grand titre en capitales italiques, bouton d'appel à l'action unique, motifs de points) ; doc 02 section 10.
**Contrôles visés** : SEC-08 (CSP imposée à la fin de la phase), T10.

### Objectif
Un visiteur sur Android d'entrée de gamme comprend l'offre, trouve un événement et clique sur « S'inscrire » en moins de 30 secondes.

### Tâches
1. **S01 Accueil** : navigation, hero (titre, CTA unique), compteurs (inscrits, clubs, événements) **alimentés par la base** (jamais de chiffres inventés ; si 0, afficher un état honnête), « comment ça marche » en 3 étapes, prochains événements, partenaires (liste vide gérée proprement tant qu'aucun logo n'est fourni), contact officiel de la charte. Visuel du hero : emplacement `public/hero/` avec un visuel de remplacement neutre généré (aucune photo de stock, aucun visage) et une documentation indiquant où déposer les vraies photos.
2. **S02 Liste des événements** : filtres sport, date, catégorie d'âge, ville, statut (ouvert, complet, bientôt, clos), recherche par nom ; rendu serveur ; pagination ; état vide utile.
3. **S03 Page événement** : description, sessions, lieu avec lien d'itinéraire, catégories et tarifs, places restantes (calculées en base, M02-05 : aucune fausse rareté), compte à rebours de la date limite, règlement, documents requis, FAQ de base, bouton « S'inscrire » (mène à S04 puis au parcours P05), états complet (liste d'attente annoncée, active en V1) et clos (message et prochain événement).
4. **Partage** : lien court `/e/{slug}`, métadonnées Open Graph et image de partage générée, bouton « Partager sur WhatsApp » (lien `wa.me` avec texte préparé, sans bibliothèque).
5. **Performance** : rendu serveur, composants chargés à la demande, images `next/image` en WebP redimensionnées, polices limitées, aucune vidéo automatique, squelettes, cache des pages publiques avec revalidation courte, texte lisible avant les images. Vérifier le budget de `CLAUDE.md` (150 Ko de JavaScript initial compressé, LCP ≤ 2,5 s en 3G rapide).
6. **Imposer la CSP** (passer du mode « rapport seul » au mode imposé) après vérification qu'aucune ressource légitime n'est bloquée.
7. Pied de page : mentions légales et politique de confidentialité (pages avec texte **provisoire explicitement signalé « à relire par un juriste »**), liens de contact officiels.

### Critères d'acceptation
- [ ] Lighthouse mobile : Performance ≥ 90, Accessibilité ≥ 95 sur S01, S02, S03 (émulation réseau lent).
- [ ] Aucune donnée affichée n'est codée en dur : tout vient de la base ou des fichiers de configuration.
- [ ] Aperçu de partage correct (balises vérifiées par test).
- [ ] Toutes les pages utilisables à 360 px, au clavier, avec un lecteur d'écran (axe sans violation critique).
- [ ] T10 : charges XSS dans les noms et descriptions d'événements échappées.

### ARRÊT
Demander à Richard : validation visuelle contre la maquette et le modèle de site ; fourniture des photos et logos de partenaires ; textes réels du « comment ça marche ».

---

## P05 : Inscription adulte et mineur, réservation de place (épopée 5)

*Fichier : `prompts/P05_Inscription.md`*

**Lire** : doc 01 module M04, RG-01 à RG-06, RG-21 (liste d'attente : V1), section 6 (statuts), parcours P1 et P2, annexe A (champs) ; écrans S06 ; doc 02 sections 4.2 et 6 ; doc 08 sections 3 et 4 ; doc 09 SEC-05, SEC-06.
**Contrôles visés** : SEC-04, SEC-05, SEC-06 ; tests T05 à T08.

### Objectif
Un parent inscrit son enfant, un adulte s'inscrit : la catégorie est calculée par le serveur, la place est réservée sans risque de sur-réservation, le dossier avance de statut en statut sans état impossible.

### Tâches
1. Migrations : `registrations` (participant, catégorie, session, statut énuméré, `reserved_until`, version de règlement acceptée avec horodatage, consentements), contraintes d'unicité (une inscription active par participant, événement et session, RG-03), table d'historique des statuts. **Fonction SQL transactionnelle** `reserve_place(registration_id)` : verrouille la catégorie (`for update`), compte les places occupées = inscriptions `paid`, `documents_review`, `validated`, `present` + réservations non expirées (`reserved_until > now()`), refuse si le quota est atteint (code `PLACE_INDISPONIBLE`, action `liste_attente`). L'expiration est donc **calculée à la lecture** ; une tâche périodique ne fait que du nettoyage.
2. **Machine d'états** : transitions autorisées uniquement selon le diagramme du doc 01 section 6, implémentées en base (fonction `transition_registration`) et testées exhaustivement (transitions valides et invalides). Chaque transition écrit l'historique.
3. **Calcul de catégorie** côté serveur à partir de la date de naissance et des paramètres de l'événement (P03) ; alerte si la catégorie choisie diffère de la catégorie calculée ; aucune valeur de catégorie, de prix ou d'âge du client n'est crue (SEC-05).
4. **Parcours adulte (P1)** : S03 → S04 (connexion) → S05 (profil) → **S06** (catégorie, récapitulatif, acceptation du règlement avec case non précochée, horodatée) → paiement (P07). **Parcours mineur (P2)** : parent connecté → choix de l'enfant (ou création, S05) → catégorie calculée → consentements séparés (participation, santé facultative, droit à l'image, tous non précochés, horodatés) → récapitulatif.
5. **Réservation** : bouton « Réserver ma place » → compte à rebours de 15 minutes visible, expiration propre (message et reprise possible, état `expired` → `pending_payment`), plafond de réservations en attente par compte (10/heure, doc 09 section 7.4), abandon à 24 h (`draft → abandoned` via nettoyage).
6. **Réservation avec paiement au guichet** (`reserved_cash`) : place retenue avec une durée plus longue paramétrable par événement ; l'encaissement par un agent est livré en P07.
7. Brouillon de dossier : reprise du parcours, enregistrement à chaque étape, résistance à la perte de réseau (reprise automatique des envois).
8. **Espace du dossier** : liste « Mes inscriptions » et détail avec badge de statut (couleur + icône + texte) et action attendue (doc 01 section 6) ; ébauche de **S10** (espace participant), complétée en P08.
9. Données de santé : champ facultatif et consentement explicite ; restreint par RLS au rôle prévu (doc 09 section 10.3).

### Critères d'acceptation
- [ ] T08 : 200 réservations simultanées pour 20 places donnent exactement 20 (test base ET test API, avec concurrence réelle).
- [ ] T07 : requête modifiée (prix, catégorie, statut) ignorée ou rejetée.
- [ ] T05 : un participant ne peut lire ni modifier l'inscription d'un autre (pgTAP + API) ; un parent ne voit que ses enfants.
- [ ] Machine d'états : toutes les transitions invalides échouent ; tests exhaustifs.
- [ ] Un mineur ne peut pas s'inscrire sans parent lié ; un parent ne peut pas inscrire un enfant non lié.
- [ ] Parcours e2e : adulte de bout en bout (jusqu'à l'écran de paiement) ; parent + enfant ; expiration de la réservation ; catégorie complète.
- [ ] S06 : axe sans violation critique ; utilisable à 360 px et en réseau lent.

### ARRÊT
Demander à Richard et à la Direction des opérations : validation de la définition de l'âge (RG-01), des catégories proposées (annexe B), de la durée de réservation pour le guichet. Consigner les réponses dans `docs/DECISIONS.md`.

---

## P06 : Documents et vérification d'âge (épopée 6)

*Fichier : `prompts/P06_Documents_et_verification.md`*

**Lire** : doc 01 module M06, RG-14, RG-15, parcours P5 ; écrans S11, S13, S14 ; doc 02 section 9 ; doc 08 sections 3, 4, 5 ; **doc 09 sections 7.3 et 10 en entier** ; SEC-10, SEC-11, SEC-31.
**Contrôles visés** : SEC-10, SEC-11, SEC-12, SEC-31 ; tests T13, T14, T36.

### Objectif
Un parent dépose les pièces de son enfant depuis un téléphone, un vérificateur traite un dossier en moins de 2 minutes, et aucun document ne peut fuir ni survivre au-delà de 30 jours après l'événement.

### Tâches
1. Migrations : `documents` (inscription, type, `storage_path`, statut `pending|approved|rejected`, `rejection_reason`, `verified_by`, `verified_at`, `delete_after`), `document_access_log`, quotas de consultation. Bucket **privé** `documents` avec chemin `account/registration/random-name`. Politiques de stockage (propriétaire en lecture de son dossier ; vérificateurs uniquement par adresse signée générée côté serveur). RLS + pgTAP.
2. **Dépôt (S11)** : route `POST /api/documents/upload-url` (adresse signée de dépôt, durée courte). Côté téléphone : compression d'image avant envoi, capture directe par la caméra, limite 8 Mo, 10 fichiers par inscription, 30 dépôts/heure/compte. Reprise automatique en cas de coupure.
3. **Traitement serveur** après dépôt (route ou fonction) : type réel vérifié par signature de fichier (jamais par l'extension), **ré-encodage des images** (métadonnées GPS et appareil retirées), nom généré, refus des PDF non conformes (taille, pages, scripts) avec demande de photo à la place. Antivirus : interface `ScanProvider` avec implémentation `noop` signalée en V1 (SEC-34).
4. **Consentements (S11)** : consentement parental, droit à l'image séparé, non précochés, horodatés, versionnés (textes provisoires marqués « à relire par un juriste »).
5. **File de vérification (S13)** et **détail du dossier (S14)** : accessibles aux seuls vérificateurs de l'événement, avec second facteur. Affichage du document par adresse signée de 5 minutes, `Cache-Control: no-store`, **filigrane nominatif** (nom du vérificateur, date et heure) superposé, **aucun bouton de téléchargement**. Comparaison côté à côté avec les données saisies (nom, date de naissance, catégorie) et alerte d'écart. Décision « valider » ou « refuser » (motif obligatoire, RG-14) ; après 3 refus, escalade à un gestionnaire. Raccourcis clavier et traitement rapide (cible : moins de 2 minutes par dossier).
6. **Quota et alertes** : nombre maximal de documents consultés par heure et par vérificateur ; alerte en cas de dépassement ou hors horaires de service ; journal de consultation (qui, quoi, quand, appareil).
7. **Lien de filiation** : validation d'un document de filiation passe `guardian_links` à « vérifié » (complète P02).
8. **Suppression programmée** : tâche planifiée supprimant les fichiers à J+30 après l'événement (`delete_after`), avec rapport de suppression ; protégée par secret ; test d'exécution.
9. **Statuts** : `paid → documents_review → validated | rejected` via la machine d'états de P05 ; le billet est activé à la validation (P08).
10. **Exports** : aucun export de documents ; export des listes filtré par rôle et journalisé (SEC-12).

### Critères d'acceptation
- [ ] T13 : faux fichiers (extension trompeuse, polyglotte, 50 Mo) refusés ou neutralisés ; EXIF supprimé (test sur image avec GPS).
- [ ] T14 : adresse expirée, vérificateur d'un autre événement ou sans second facteur : accès refusé et journalisé.
- [ ] T36 : la suppression à J+30 supprime les fichiers et génère le rapport.
- [ ] Aucune URL permanente publique de document ; aucun document dans le cache du navigateur ni du service worker.
- [ ] Parcours e2e : dépôt → file → validation ; refus avec motif → nouveau dépôt ; 3 refus → escalade.
- [ ] S11, S13, S14 : axe sans violation critique ; traitement d'un dossier chronométré.

### ARRÊT (fin de la release R1)
Lancer `docs/prompts/X1_Revue_securite.md` (périmètre R1). Présenter à Richard : démonstration du parcours complet (parent → inscription → documents → validation), état de la recette interne. **Les textes juridiques provisoires doivent être relus par un juriste avant tout usage réel.**

---

## P07 : Paiement Mobile Money, espèces au guichet, rapprochement (épopée 7)

*Fichier : `prompts/P07_Paiement.md`*

**Lire** : doc 01 module M05, RG-04, RG-07 à RG-10, parcours P4 (paiement et reprise après échec) ; écrans S07, S08, S15 ; **doc 02 section 7 en entier** ; **doc 09 sections 8 et annexe B** ; SEC-14 à SEC-17.
**Contrôles visés** : SEC-14, SEC-15, SEC-16, SEC-17, SEC-28 ; tests T17 à T21.

### Contexte important
L'agrégateur de paiement (pawaPay, E-Billing ou API directes Airtel et Moov) **n'est pas choisi** et la société n'est pas encore formalisée : aucun compte marchand n'existe. Tout le MVP est donc construit contre l'interface `PaymentProvider` et son implémentation `mock`, qui simule fidèlement les cas réels. L'adaptateur réel se branchera ensuite sans modifier le code métier. **N'écris aucun appel à une API réelle et ne devine aucune spécification de fournisseur.**

### Tâches
1. **Interface `PaymentProvider`** (`src/server/payments/`) : `initiate({ reference, amountFcfa, devise: 'XAF', msisdn, operator })`, `verifyAndParseWebhook(rawBody, headers)` (lève une erreur typée si la signature, l'horodatage ou le format est invalide), `fetchStatus(providerRef)` (pour le rapprochement). Implémentation **`MockProvider`** : scénarios déterministes pilotés par la fin du numéro de test ou par un paramètre de bac à sable : succès, échec, expiration (aucune réponse), succès tardif après expiration, notification en double, montant différent, signature invalide, lenteur. Le mock émet de vrais appels de webhook signés vers la route de l'application (avec le schéma HMAC de l'annexe B du doc 09, **illustratif**).
2. Migrations : `payments` (inscription, montant entier, mode `mobile_money|cash`, opérateur, `unique_reference` unique, statut `pending|confirmed|failed|expired|mismatch`, `provider_ref`, `raw_webhook` brut, horodatages), `webhook_events` (clé primaire `(provider, event_id)`, idempotence), `cash_sessions` (agent, ouverture, clôture, écart), `receipts` (numérotation continue par événement), `refund_requests`. Machine d'états de paiement en base (ordre autorisé uniquement). RLS + pgTAP : Finance voit tout le périmètre financier ; le propriétaire voit ses paiements ; personne d'autre.
3. **Initiation** : `POST /api/paiements/initier` (propriétaire du dossier, limite 3/heure par numéro payeur et 10/jour par compte, numéro affiché masqué pour confirmation), crée un paiement `pending` avec référence unique, appelle `initiate`. Le **montant et la catégorie viennent de la base**, jamais du client.
4. **Webhook** `POST /api/webhooks/paiement` (doc 09 section 8.2) : lecture du **corps brut**, vérification de signature avec comparaison à temps constant, tolérance d'horodatage de 5 minutes, rejet des rejeux par `webhook_events`, contrôle de la référence, du **montant** et de la devise (écart → statut `mismatch`, billet bloqué, alerte Finance, RG-08), transaction unique : paiement `confirmed` + inscription `paid` + reçu + déclenchement des notifications (événement interne ; envoi en P10). Réponse rapide, traitements longs en asynchrone. Signature invalide : refus, journal, alerte au 3e échec en 10 minutes.
5. **Rapprochement** : route protégée par secret `POST /api/cron/reconcile` appelée toutes les 10 minutes (Vercel Cron ou `pg_cron` + `pg_net`, documenter les deux) : interroge `fetchStatus` pour les paiements `pending` de plus de 5 minutes et applique les mêmes transitions que le webhook. Expiration après 15 minutes (RG-09). **Paiement tardif** : confirmé après expiration → crédité si la place est libre, sinon création d'une `refund_request` prioritaire.
6. **Écrans S07** (choix du mode, opérateur, numéro, messages clairs sur la demande de validation sur le téléphone, jamais de demande de code secret) **et S08** (suivi en temps réel : Realtime avec repli par interrogation espacée adaptative pour réseaux lents ; états : en attente, confirmé, échoué, expiré ; actions de reprise ; le navigateur n'a **jamais** valeur de preuve, SEC-15).
7. **Guichet S15** : agent ouvre une session de caisse, encaisse en espèces (`POST /api/guichet/encaisser`), reçu numéroté imprimable (HTML d'impression, carnet de numéros), clôture de caisse par **une autre personne** (T21), écart tracé. Finance : liste des paiements, états `mismatch` et en attente, rapprochement manuel avec motif, rattrapage manuel journalisé.
8. **Remboursements (cas minimal MVP)** : table `refund_requests` (motif, montant, demandeur, approbateur) ; seul `finance` peut approuver ; **double validation au-delà d'un seuil** paramétrable (valeur par défaut documentée, à fixer par la Direction financière) ; notification au gérant ; plafond journalier ; exécution du virement **manuelle** via le portail de l'opérateur (marquer « remboursé » avec référence). Les remboursements automatisés complets sont en V1.
9. **Journal** : réponses brutes conservées, aucune donnée de carte ni code secret, numéros masqués dans les journaux.
10. **Tests de charge** : script k6 de 100 inscriptions et paiements simultanés avec le mock (exécution en préproduction en P12).

### Critères d'acceptation
- [ ] T17 : signature fausse, absente ou horodatage trop ancien → rejeté ; alerte après le seuil.
- [ ] T18 : même notification reçue 5 fois → un seul effet.
- [ ] T19 : retour navigateur forgé ou capture de confirmation → aucune validation.
- [ ] T20 : remboursement au-dessus du seuil par un seul compte Finance → bloqué en attente.
- [ ] T21 : clôture de caisse par l'agent qui a encaissé → refusée.
- [ ] Les 8 scénarios du mock passent en test e2e (succès, échec, expiration, tardif avec place libre, tardif sans place → remboursement, doublon, écart de montant, signature invalide).
- [ ] 100 transactions d'essai sans paiement perdu (critère de fin du MVP, doc 01 section 12.2).
- [ ] S07, S08, S15 : axe sans violation critique ; utilisables à 360 px en réseau lent.

### ARRÊT
Demander à Richard : choix de l'agrégateur et état des contrats (blocage : société non formalisée) ; politique de remboursement (RG-10) ; seuil de double validation ; couverture Moov Money. Consigner dans `docs/DECISIONS.md`. **Aucun paiement réel avant le test d'intrusion et la revue du gérant.**

---

## P08 : Billets QR et espace participant (épopée 8)

*Fichier : `prompts/P08_Billets_QR.md`*

**Lire** : doc 01 module M07, RG-05, RG-11 ; écrans S09, S10 ; doc 02 section 8.1 ; **doc 09 section 9 et SEC-18** ; doc 03 (billet, impression).
**Contrôles visés** : SEC-18, SEC-22 ; tests T22, T23.

### Objectif
Un billet infalsifiable, activé seulement quand le dossier est complet, consultable même sans réseau, imprimable au guichet.

### Tâches
1. **Signature** (`src/lib/crypto/ticket.ts`, `@noble/curves`) : jeton court `v1.<ticketId>.<sessionId>.<kid>.<signature>` (base64url), signature Ed25519, **aucune donnée personnelle** dans le jeton. Clé privée dans une variable secrète serveur (`TICKET_SIGNING_KEY`), identifiant de clé `kid`, **liste de clés publiques** acceptées (`TICKET_PUBLIC_KEYS`) pour la rotation. Script `scripts/gen-ticket-keys.ts` générant une paire pour développement (jamais committée). Vérification isomorphe (serveur et navigateur) avec tests : jeton valide, modifié, signé par une autre clé, `kid` inconnu, deux clés actives pendant une rotation.
2. Migrations : `tickets` (inscription, session, `token_hash` unique — on stocke le hash, pas le jeton —, statut `pending|active|revoked|used`, émission, révocation avec motif), `ticket_revocations`. RLS + pgTAP.
3. **Règle d'activation** (RG-05, RG-11) : billet créé à l'inscription `paid`, **actif seulement quand l'inscription est `validated`** (paiement confirmé, documents validés, règlement accepté). Réémission : invalide l'ancien (révocation) ; un billet par participant et par session ; non transférable.
4. **S09 Billet** : grand QR contrasté, nom, catégorie, session, lieu, statut, consignes ; conseil de luminosité ; billet **imprimable** (feuille HTML avec CSS d'impression, QR + référence lisible) ; téléchargement en image. **Affichage hors ligne** : le jeton (sans donnée personnelle) est conservé dans IndexedDB sur l'appareil du participant et **purgé à la déconnexion** (doc 09 section 7.5) ; le reste de la page affiche l'état connu avec la mention « dernière mise à jour à… ».
5. **S10 Espace participant** : liste des inscriptions et des billets, statut avec action attendue, rappel des documents manquants, accès aux reçus ; compte parent : onglets par enfant.
6. Route `GET /api/billets/{id}` (propriétaire ou parent lié uniquement) ; jamais d'énumération d'identifiants (UUID aléatoires, réponses identiques pour « inexistant » et « interdit »).
7. Rotation de clé : procédure documentée dans `docs/EXPLOITATION.md` (générer, publier la clé publique, ajouter au manifeste, réémettre si nécessaire) et testée à blanc.

### Critères d'acceptation
- [ ] T22 : QR fabriqué, modifié ou signé avec une autre clé rejeté en ligne et hors ligne.
- [ ] T23 : billet révoqué refusé après synchronisation ; rotation avec deux clés actives valide anciens et nouveaux billets.
- [ ] Un billet d'inscription non validée n'est jamais actif (test de la machine d'états).
- [ ] La clé privée n'apparaît ni dans le dépôt ni dans le paquet livré au navigateur (recherche automatisée).
- [ ] Parcours e2e : inscription validée → billet affiché → coupure réseau → billet toujours affiché → déconnexion → jeton purgé.
- [ ] S09 et S10 : axe sans violation critique ; QR lisible sur écran de faible luminosité (vérification manuelle à noter).

---

## P09 : Accueil hors ligne, application d'accueil (épopée 9)

*Fichier : `prompts/P09_Accueil_hors_ligne.md`*

**Lire** : doc 01 module M08, RG-12, RG-13, RG-24, parcours P7 (accueillir le jour J) ; écrans S21, S22 ; **doc 02 section 8 en entier** ; **doc 09 sections 9.2, 9.3, 13 et SEC-19, SEC-20, SEC-21** ; doc 05 section 5 (plan du jour J) ; doc 06 (cas hors ligne).
**Contrôles visés** : SEC-18, SEC-19, SEC-20, SEC-21 ; tests T24, T25, T26.

### Objectif
Scanner 500 billets sans réseau avec 0 perte, sur des téléphones Android d'entrée de gamme, puis synchroniser sans doublon ni conflit non traité.

### Tâches
1. **PWA d'accueil** : route group `(accueil)` avec son propre périmètre de service worker (Serwist), installable, utilisable hors ligne après préchargement. Seules les ressources statiques sont mises en cache ; aucune réponse d'API privée n'est conservée en cache partagé.
2. **Préchargement** : `GET /api/checkin/manifeste` (agent d'accueil, événement et session de son compte temporaire) renvoie : billets valides (identifiant, nom, catégorie, âge, drapeau mineur, état documents et consentement, statut), liste de révocations, clés publiques, heure du serveur. Réponse `no-store`. **Stockage chiffré** dans IndexedDB (Dexie) : clé AES-GCM dérivée du **PIN de l'agent** (PBKDF2, nombreuses itérations, sel aléatoire, clé jamais stockée) ; verrouillage automatique à 1 minute ; effacement de la liste après N échecs de PIN ; purge à la fin de la session d'accueil.
3. **S21 Scan** : lecture par caméra (bibliothèque avec Web Worker, repli par saisie manuelle de la référence), à chaque scan dans l'ordre : **signature valide → présent dans la liste → non révoqué → non déjà utilisé → bonne session** ; résultat plein écran très lisible (accepté, déjà utilisé avec heure et porte du premier passage, refusé, en attente), vibration et son facultatif, nom, catégorie et âge pour comparaison avec la personne. Billet de **mineur** : état des documents et du consentement ; sans validation, **« en attente » : jamais d'accès automatique** (RG-12). Billet authentique **absent de la liste** : orientation vers S22.
4. **S22 Recherche et régularisation** : recherche locale par nom ou téléphone (masqué), accès à la fiche, régularisation : en ligne, ouverture du parcours d'encaissement ou de vérification ; hors ligne, **entrée sur dérogation** réservée à un responsable (PIN superviseur), motif obligatoire, marquée pour revue. Consigner le choix dans `docs/DECISIONS.md`.
5. **File de scans locale** : chaque scan a un identifiant client (UUID), un horodatage local, l'appareil, la porte, l'agent. Mesure du **décalage d'horloge** à la première connexion avec le serveur ; alerte si important. **Synchronisation** `POST /api/checkin/sync` : envoi par lots, idempotent par identifiant de scan, traitement **dans l'ordre d'horodatage** ; en cas de conflit (même billet sur deux appareils), le plus ancien gagne et un **incident** est créé (RG-13) ; renvoi automatique avec reprise ; indicateur d'état (hors ligne, en attente de synchronisation, à jour).
6. **Comptes temporaires** (SEC-21) : un gestionnaire crée des comptes d'agents nominatifs pour l'événement, expiration automatique (événement + 4 heures) ; session liée à l'appareil, révocable à distance ; aucun compte partagé. Écran de gestion dans le back-office.
7. **Plan papier** : bouton d'impression de la feuille d'émargement par catégorie (liste du manifeste) et rappel du seuil de bascule (RG-24 : plateforme indisponible plus de 15 minutes).
8. **Tests** : scénario Playwright avec coupure réseau (500 billets, 0 perte, synchronisation) ; deux appareils simulés scannant le même billet ; décalage d'horloge ; PIN erroné ; compte expiré. Documenter la procédure de test sur vrais appareils.

### Critères d'acceptation
- [ ] 500 scans hors ligne puis synchronisation : 0 perte, 0 doublon, ordre respecté.
- [ ] T24 : même billet sur deux appareils hors ligne → incident créé, le plus ancien gagne.
- [ ] T25 : stockage de l'appareil illisible sans le PIN ; blocage et effacement après les essais autorisés.
- [ ] T26 : compte temporaire désactivé après la fin de l'événement.
- [ ] Temps de décision à l'écran ≤ 1 s après scan sur un téléphone d'entrée de gamme (mesure à documenter).
- [ ] S21 et S22 : axe sans violation critique ; contrastes élevés ; utilisables d'une main.

### ARRÊT (obligatoire)
Test sur **vrais téléphones** (Android 8 ou 9 d'entrée de gamme, un iPhone si disponible) : lecture du QR au soleil, hors ligne, batterie ; vérifier le comportement du stockage hors ligne sur iOS (purge possible par le système, doc 02 section 8.3). Richard consigne les résultats ; sans ce test, ne pas poursuivre vers le pilote.

---

## P10 : Notifications SMS et e-mail (épopée 10)

*Fichier : `prompts/P10_Notifications.md`*

**Lire** : doc 01 module M12, RG-15 à RG-17, section 7 (messages et exemples conformes à la charte) ; doc 02 section 11 ; doc 08 sections 4 et 5 ; doc 09 SEC-27 (marque et hameçonnage).
**Contrôles visés** : SEC-27, SEC-02 (budget SMS) ; protection de la marque.

### Objectif
Chaque étape du parcours déclenche le bon message, au bon destinataire, une seule fois, dans la voix de la marque, sans jamais envoyer de promotion sans consentement.

### Tâches
1. **Outbox** : table `notifications` utilisée comme file (destinataire, canal, modèle, variables, statut `queued|sent|failed|skipped`, tentatives, prochaine tentative, clé d'idempotence unique `(type, objet, destinataire)`). Insertion **dans la même transaction** que l'événement métier (confirmation de paiement, validation, refus…). Worker `POST /api/cron/notifications` (protégé par secret, appelé chaque minute) : envoi par lots, reprise avec attente croissante, abandon après N tentatives avec alerte.
2. **Interfaces** `SmsProvider` (déjà créée en P02) et `EmailProvider`, implémentations `mock` complètes (boîte de réception consultable en test et en développement) ; un adaptateur e-mail réel peut être ajouté plus tard sans toucher au métier. WhatsApp : hors périmètre MVP (V1), prévoir seulement le type de canal.
3. **Modèles** (typés, en français, dans `src/messages/`) : inscription reçue ; place réservée (avec décompte) ; paiement reçu / échoué / expiré ; documents refusés **avec le motif** ; inscription validée + lien du billet ; rappel J-1 (lieu, heure, pièces à apporter) ; changement important ; annulation d'événement ; code de connexion (P02). Voix : tutoiement pour les jeunes, **vouvoiement** pour les parents, phrases courtes, **aucun emoji**, aucun lieu, date ou tarif codé en dur (variables `{lieu}`, `{date}`…). SMS à 160 caractères quand c'est possible ; signature fixe (nom d'expéditeur unique, doc 09 SEC-27).
4. **Règles de destinataire** : messages concernant un mineur envoyés **au parent ou tuteur** (RG-17) ; messages de service toujours envoyés (RG-16) ; messages promotionnels uniquement avec **consentement** enregistré et désinscription en un geste ; aucun usage commercial des données de mineurs (RG-15).
5. **Rappels planifiés** : J-7 dossiers incomplets, J-3, J-1 ; calculés par requête (pas de dépendance à un minuteur par message).
6. **Repli** : si le SMS échoue après les tentatives, repli par e-mail s'il existe, et message visible dans l'espace participant.
7. **Contrôle des coûts** : respect du plafond de budget SMS (P02), compteur journalier, alerte à 50 %.
8. **Journal** : modèle, statut, horodatage ; **jamais** le contenu ni le numéro en clair ; consultation réservée au rôle Communication et Admin.
9. **Page publique « Comment reconnaître nos messages »** (texte de l'annexe E du doc 09, canaux officiels en configuration, aucun contact inventé).

### Critères d'acceptation
- [ ] Idempotence : un même événement métier rejoué n'envoie qu'un message (test).
- [ ] Mineur : le message part vers le parent, jamais vers un numéro d'enfant ; test dédié.
- [ ] Promotion sans consentement : jamais envoyée (test) ; message de service : toujours envoyé.
- [ ] Panne simulée du fournisseur : reprises puis repli, aucune perte, aucune duplication.
- [ ] Tous les modèles passent un test de lisibilité : longueur, absence d'emoji, variables toutes résolues.
- [ ] Parcours e2e : de l'inscription à la validation, la boîte de réception du mock contient les messages attendus dans l'ordre.

### ARRÊT
Soumettre à la Direction marketing et communication les textes des modèles pour validation de ton ; faire valider le nom d'expéditeur SMS et l'adresse d'envoi des e-mails.

---

## P11 : Tableau de bord, participants, exports, risques, administration et audit (épopées 11 et 12 + M15)

*Fichier : `prompts/P11_Tableau_de_bord.md`*

**Lire** : doc 01 modules M11, M13, M15 ; écrans S12, S16, S17, S24 ; doc 05 (registre des 58 risques et cotation) ; doc 09 SEC-12, SEC-13 et section 14.
**Contrôles visés** : SEC-12, SEC-13, SEC-29 ; tests T15, T16.

### Objectif
La Direction des opérations pilote un événement en un coup d'œil, exporte ce qu'elle a le droit d'exporter, suit les risques et retrouve qui a fait quoi.

### Tâches
1. **S12 Tableau de bord** : indicateurs (inscrits, payés, en attente de paiement, documents à valider, validés, présents, places restantes par catégorie, recettes), liste **« À traiter »** (dossiers bloqués, paiements en écart, documents en attente, incidents), évolution dans le temps en SVG léger ; mise à jour quasi temps réel avec repli par interrogation ; vue adaptée selon le rôle (Finance voit les montants, Vérificateur la file, Gestionnaire tout l'événement).
2. **S16 Participants** : liste filtrable (catégorie, statut, club), recherche, détail, numéros de téléphone **masqués** sauf rôle justifié, actions autorisées par rôle. **Feuille d'émargement** imprimable par catégorie (plan papier du jour J).
3. **Exports** `GET /api/exports/{type}` : CSV et impression PDF (HTML), **colonnes limitées au rôle**, pseudonymisation pour les statistiques, **jamais de documents**, chaque export écrit dans `audit_log` ; alerte au-delà d'un volume ou d'une fréquence (T15).
4. **Risques (version minimale du MVP)** : tables `risks` et `incidents` ; **bibliothèque** initialisée à partir du registre du document 05 (catégorie, risque, probabilité, impact, prévention, plan B) ; instanciation par événement, cotation P×I, matrice de chaleur simple, statut, responsable ; journal d'incidents du jour J (création depuis l'application d'accueil et le back-office). **S17** en version simple ; la version complète reste en V1.
5. **S24 Administration et audit** : gestion des utilisateurs et des rôles (réservée à `platform_admin`, réauthentification, double confirmation, chaque changement dans `audit_log` et notifié), visionneuse du **journal d'audit** en lecture seule (filtres par acteur, action, objet, période ; aucune modification possible), accès d'urgence aux documents sur motif écrit (journalisé, alerte).
6. **Tableau de santé technique** (page staff) : webhooks reçus et rejetés, paiements en attente depuis plus de 30 minutes, file de notifications, échecs de synchronisation d'accueil, dernière sauvegarde.
7. **Journal d'audit** : vérifier que toutes les actions sensibles listées dans le doc 09 section 14.1 écrivent bien une entrée (changements de rôle, consultations de documents, exports, remboursements, dérogations, clôtures de caisse) ; compléter les manquantes.

### Critères d'acceptation
- [ ] T15 : chaque rôle n'obtient que les colonnes autorisées ; export journalisé ; alerte sur gros volume.
- [ ] T16 : toute tentative de modifier ou supprimer une ligne d'audit échoue au niveau de la base.
- [ ] Un gestionnaire ne voit pas les montants globaux de la plateforme ; Finance ne voit pas les documents (pgTAP + e2e).
- [ ] La feuille d'émargement imprimée correspond exactement à la liste du manifeste d'accueil.
- [ ] S12, S16, S17, S24 : axe sans violation critique ; utilisables sur tablette et mobile.
- [ ] Parcours e2e : le gestionnaire suit un événement de l'ouverture à la clôture avec les compteurs corrects.

### ARRÊT (fin de la release R2)
Lancer `docs/prompts/X1_Revue_securite.md` (périmètre R2) et `docs/prompts/X2_Revue_accessibilite_performance.md`. Présenter à Richard l'état de la recette interne et la liste des écarts connus.

---

## P12 : Qualité, sécurité, durcissement et mise en production (épopée 13)

*Fichier : `prompts/P12_Qualite_et_mise_en_production.md`*

**Lire** : doc 06 (plan de tests et recette) ; doc 01 section 12.2 (définition de « terminé ») ; **doc 09 sections 11, 14 à 19** ; doc 02 sections 12, 14 ; doc 05 (plan du jour J).
**Contrôles visés** : SEC-23, SEC-26 à SEC-31, SEC-35 (préparation) ; tests T27 à T41 applicables au MVP.

### Objectif
Prouver que le MVP est prêt pour un pilote restreint, et rendre l'exploitation possible par une équipe de une à deux personnes.

### Tâches
1. **Matrice de couverture** : tableau dans `docs/RECETTE.md` croisant les 40 cas du doc 06 et les tests T01 à T41 du doc 09 avec le test automatisé correspondant ; **combler les trous** (tests manquants) ou les marquer « manuel » avec procédure.
2. **Sécurité** : exécuter la check-list du doc 09 section 19 ; vérifier T27 (secrets dans le dépôt, l'historique et le paquet navigateur), T28 (tables sans RLS, buckets publics, en-têtes), T29 (audit des dépendances, protection de branche), T33 (charge et abus). Corriger tout écart critique ou élevé.
3. **Alertes** (doc 09 section 14.2) : module d'alertes envoyant par SMS et e-mail à une liste d'astreinte configurable (signature de webhook invalide ×3, secret détecté, connexion du personnel depuis un nouvel appareil, utilisation d'un code de secours, changement de rôle, quota de documents, export volumineux, pic d'envois SMS, taux d'erreurs, échec de sauvegarde ou de suppression J+30). Un test par alerte critique (T34).
4. **Performance** : budgets Lighthouse CI en intégration continue (Performance ≥ 90, Accessibilité ≥ 95, LCP ≤ 2,5 s en 3G rapide) ; script k6 : **100 inscriptions simultanées** en préproduction avec le mock ; mesures dans `docs/RECETTE.md`.
5. **Accessibilité** : parcours critiques au clavier et au lecteur d'écran, axe sur tous les écrans, contrastes ; rapport des écarts.
6. **Sauvegarde et restauration** (T35) : script de restauration complète dans un environnement vide, durée mesurée, procédure dans `docs/EXPLOITATION.md` ; export hebdomadaire chiffré hors plateforme (script et procédure) ; test de la suppression J+30 (T36).
7. **Exploitation** : `docs/EXPLOITATION.md` en français : déploiement et retour arrière en un clic, **gel 48 h avant un événement**, rotation des secrets et des clés de billet, ouverture d'inscriptions (checklist), jour J (plan B et bascule papier en moins de 15 minutes), fiches réflexes d'incident (doc 09 section 15.3), calendrier d'astreinte. `docs/FORMATION.md` : guide d'une page par rôle (agent d'accueil, vérificateur, finance, gestionnaire).
8. **Production** : variables d'environnement documentées, environnements séparés, aucune donnée de test, `security.txt` et page de contact (adresse à renseigner), SPF/DKIM/DMARC et domaine (checklist pour Richard, non exécutable ici), `docs/TEST_INTRUSION.md` (périmètre et consignes pour le prestataire externe).
9. **Démonstration** : jeu de données de démonstration fictif complet et script de réinitialisation ; parcours de présentation au gérant en 15 minutes.
10. **Bilan** : tableau « définition de terminé du MVP » (doc 01 section 12.2) avec preuve ou écart pour chaque ligne ; liste des dettes techniques et des éléments V1. Étiqueter `v1.0.0-rc.1`.

### Critères d'acceptation
- [ ] Tous les tests automatisés passent en intégration continue ; aucune vulnérabilité haute ou critique ouverte.
- [ ] 100 transactions d'essai sans paiement perdu ; 500 scans hors ligne sans perte ; vérificateur sous 2 minutes par dossier.
- [ ] Restauration réelle réussie, durée consignée ; suppression J+30 vérifiée.
- [ ] `docs/RECETTE.md`, `docs/EXPLOITATION.md`, `docs/FORMATION.md`, `docs/TEST_INTRUSION.md` complets.
- [ ] Tableau de la définition de « terminé » rempli honnêtement (les écarts sont écrits, pas masqués).

### ARRÊT final
Présenter à Richard le bilan. **Avant toute ouverture du paiement réel** : test d'intrusion externe, relecture juridique (textes de consentement, règlement, mentions), contrat avec l'agrégateur, décision Go ou No-go de sécurité signée par le gérant (doc 09 section 19).

---

## X1 : Revue de sécurité indépendante (à lancer dans une session neuve, après P06, P08 et P11)

*Fichier : `prompts/X1_Revue_securite.md`*

Tu es un relecteur de sécurité **adverse** : tu n'as pas écrit ce code et ton rôle est de le casser. Périmètre : la ou les phases indiquées par Richard. Références : `docs/conception/09_Fiche_securite.md` (registre SEC-01 à SEC-37, tests T01 à T41) et `CLAUDE.md`.

### Méthode
1. Lire le registre des contrôles (doc 09 section 5) et ne retenir que ceux du périmètre.
2. Pour **chaque** contrôle : trouver dans le code et les migrations où il est implémenté, trouver le test qui le prouve, tenter de le contourner (requête modifiée, rôle différent, objet d'un autre utilisateur, rejeu, concurrence). Écrire d'abord un **test qui échoue** quand une faille est trouvée.
3. Recherches systématiques : `service_role` ou clés dans le code et le paquet navigateur ; routes API sans garde de rôle ; tables sans RLS ou politiques trop larges (`using (true)`) ; `dangerouslySetInnerHTML` ; requêtes SQL construites par concaténation ; secrets dans l'historique Git ; journaux contenant des données personnelles, codes ou jetons ; en-têtes manquants ; limites de débit absentes sur une route sensible ; chemins de fichiers prévisibles ; comparaison de signatures non constante.
4. Vérifier les parcours d'abus : énumération de comptes, réutilisation de code, IDOR sur inscription, billet, document, reçu ; double dépense ; webhook rejoué ; scan en double ; élévation de rôle.

### Livrable
`docs/securite/REVUE_<date>_<perimetre>.md` : tableau (réf. contrôle, statut conforme / partiel / non conforme, preuve, correctif), liste des failles classées Critique, Élevé, Moyen, Faible avec scénario d'exploitation concret, corrections appliquées (commits séparés, tests ajoutés) et risques résiduels.
**Règles** : corriger les failles critiques et élevées ; signaler les autres ; ne pas modifier le code hors sujet ; ne jamais affaiblir un test ; ne rien affirmer « conforme » sans preuve exécutée.

---

## X2 : Revue d'accessibilité et de performance (après P04 et P11)

*Fichier : `prompts/X2_Revue_accessibilite_performance.md`*

Tu es un relecteur qualité. Contexte : utilisateurs sur Android d'entrée de gamme, réseau lent, parents peu à l'aise avec le numérique, lecteurs d'écran possibles. Référence : `docs/conception/03_Fiche_design_UX_UI.md` (accessibilité, performance) et `CLAUDE.md` (budgets).

### À faire
1. **Accessibilité** : exécuter axe sur tous les écrans existants ; vérifier au clavier chaque parcours (ordre de tabulation, focus visible, pièges de focus dans les fenêtres) ; vérifier étiquettes de formulaire, messages d'erreur annoncés, contrastes AA, cibles de 44 px, un statut jamais indiqué par la couleur seule, langue de la page, zoom à 200 % sans perte, `prefers-reduced-motion`.
2. **Performance** : Lighthouse mobile (réseau lent émulé) sur S01, S02, S03, S04, S06, S07, S09 ; taille du JavaScript initial par route ; images ; polices ; requêtes inutiles ; hydratation superflue ; rendu côté serveur. Proposer et appliquer les corrections à faible risque.
3. **Parcours sur 360 px** et sur très vieux navigateur mobile (dernières versions de Chrome Android sur Android 8, Safari iOS récent) : inscription complète, dépôt de document, paiement, billet.

### Livrable
`docs/qualite/REVUE_A11Y_PERF_<date>.md` : mesures avant et après, écarts restants classés, corrections committées séparément avec tests. Ne pas affaiblir le design de la charte pour gagner des points : proposer l'alternative accessible.

---

## X3 : Reprise de session

*Fichier : `prompts/X3_Reprise_de_session.md`*

Lis `CLAUDE.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, puis le prompt de la phase en cours (indiquée dans `PROGRESS.md`). Exécute `git status`, `git log --oneline -15`, `pnpm check` et `pnpm db:test` pour connaître l'état réel (pas seulement celui noté).
Présente en 10 lignes maximum : où nous en sommes, ce qui est cassé, ce qui reste dans la phase, les questions en attente pour Richard. Reprends ensuite la tâche suivante de la phase sans refaire ce qui est déjà fait et testé. Si `PROGRESS.md` contredit le dépôt, dis-le et fais confiance au dépôt.
/mnt/project-files/:
uploads

/mnt/project-files/uploads/:
hearth
