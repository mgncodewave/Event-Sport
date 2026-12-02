# CLAUDE.md : Event Sport

Plateforme web mobile-first (PWA) de gestion d'événements sportifs : inscription, paiement Mobile Money, vérification d'âge, billet QR, accueil hors ligne. Marché : Libreville, Gabon. Utilisateurs sur Android d'entrée de gamme, réseau mobile instable, paiement par Airtel Money et Moov Money.

## Sources de vérité (à lire avant toute tâche, ne rien inventer qui les contredise)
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

## Stack (vérifier la documentation de la version installée, ne pas se fier à la mémoire)
- Next.js (App Router, dernière version stable), React, TypeScript **strict**, Tailwind CSS, composants accessibles basés sur Radix (style shadcn/ui) habillés avec les jetons de la charte.
- Supabase : PostgreSQL, Auth, Storage privé, Realtime, RLS, Edge Functions si utile. Client via `@supabase/ssr`.
- Validation Zod partout (entrées, variables d'environnement, réponses de fournisseurs).
- PWA : Serwist pour le service worker ; Dexie (IndexedDB) pour l'accueil hors ligne.
- Signature des billets : Ed25519 via `@noble/curves` (compatibilité navigateurs mobiles). QR : bibliothèque légère de génération ; lecture : bibliothèque de scan avec travailleur (Web Worker), à tester sur Android 8+ d'entrée de gamme.
- Icônes : `lucide-react`. Pas de bibliothèque de graphiques lourde (SVG simples).
- Tests : Vitest, Playwright (+ axe), pgTAP via `supabase test db`, k6 pour la charge (script écrit, exécuté en préproduction).
- Qualité : ESLint, Prettier, `tsc --noEmit`, commits conventionnels (feat, fix, chore, test, docs), GitHub Actions.
- Hébergement cible : Vercel + Supabase. Fournisseurs externes **derrière des interfaces** (voir plus bas).

## Langue et nommage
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

## Structure du dépôt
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

## Règles de travail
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

## Interdits absolus
- Ne jamais lire, modifier, afficher ni committer un fichier `.env*` ou un secret. Utiliser `.env.example` (valeurs factices) et la validation Zod.
- Ne jamais utiliser de clés de production ni de paiement réel. Les agrégateurs se testent en mode bac à sable ou avec le `mock`.
- Ne jamais exposer la clé de service Supabase ni une clé privée au navigateur (aucun secret dans une variable `NEXT_PUBLIC_*`).
- Ne jamais désactiver la RLS, une règle de lint ou un test pour « faire passer ».
- Ne jamais logguer de données personnelles, de code de connexion, de jeton ni de contenu de document.
- Ne jamais installer une dépendance sans justification : privilégier le natif, vérifier maintenance et poids, verrouiller les versions.
- Ne pas exécuter de commande destructive sur une base distante ; les migrations passent par la CLI et un fichier versionné.

## Définition de « terminé » (par phase)
`pnpm typecheck`, `pnpm lint`, `pnpm test`, `supabase test db`, `pnpm e2e` (parcours de la phase) verts ; axe sans violation critique sur les écrans ajoutés ; contrôles de sécurité de la phase (références SEC-xx et T-xx du prompt de phase) vérifiés ; `docs/PROGRESS.md` et `docs/DECISIONS.md` mis à jour ; migration et seed rejouables depuis zéro (`supabase db reset`).

## Protocole de session (le contexte est limité : l'état vit dans les fichiers)
- **Début** : lire `CLAUDE.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, puis le prompt de la phase en cours.
- **Pendant** : tenir une liste de tâches ; noter dans `docs/DECISIONS.md` toute hypothèse.
- **Fin** : mettre à jour `docs/PROGRESS.md` (fait, reste à faire, points bloquants, questions pour Richard, commandes pour reprendre), committer, résumer en 10 lignes maximum.
- **Point d'arrêt humain** : quand le prompt de phase indique « ARRÊT », ne pas poursuivre : présenter ce qui doit être validé et attendre.

## Commandes attendues (à créer en phase 1)
`pnpm dev`, `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm e2e`, `pnpm db:reset`, `pnpm db:test`, `pnpm db:types`, `pnpm check` (enchaîne tout sauf e2e).
