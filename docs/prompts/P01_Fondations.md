# P01 : Fondations (épopée 1)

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
