# Déploiement Event Sport

État au 2 décembre 2026 (P01) : **aucun déploiement n'a été exécuté**. Ce document décrit la procédure de préproduction ; elle ne sera lancée qu'avec l'accord de Richard.

## 1. Environnements

| Environnement | `APP_ENV` | Base | Paiement / SMS / e-mail | Usage |
|---|---|---|---|---|
| Local | `local` | Supabase local (`pnpm db:start`, Docker) | `mock` / `console` | Développement |
| Test (CI) | `test` | Supabase local dans GitHub Actions | `mock` | Contrôles automatiques |
| Préproduction | `staging` | Projet Supabase dédié « event-sport-staging » | `mock` (bac à sable de l'agrégateur plus tard) | Recette avec Sporting 241 |
| Production | `production` | Projet Supabase dédié, sauvegardes PITR | fournisseurs réels (P12) | Public |

Région retenue : **Paris** (Vercel `cdg1`, Supabase `eu-west-3`). C'est la région la plus proche de Libreville en latence réseau parmi celles proposées. Hypothèse à confirmer : l'hébergement hors du Gabon doit être déclaré à la CNPDCP (transfert de données personnelles) ; voir le risque correspondant dans le registre et la relecture juridique de P12.

## 2. Variables d'environnement

La liste complète et les règles de format sont dans `src/lib/env.ts` ; `.env.example` contient des valeurs factices. Le serveur refuse de démarrer si une variable manque ou est invalide (message avec le nom de la variable, jamais sa valeur).

- `NEXT_PUBLIC_*` : seules variables envoyées au navigateur. **Aucun secret** dedans.
- `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `RATE_LIMIT_PEPPER` : à saisir dans Vercel (Settings, Environment Variables), portée « Preview » pour la préproduction et « Production » séparément. Valeurs différentes par environnement, générées avec `openssl rand -base64 48`.
- `CSP_MODE` : absente = CSP en mode rapport seulement ; `enforce` = CSP appliquée. Passage en `enforce` prévu en P04 (voir D-015).

## 3. Mise en place de la préproduction (une seule fois)

1. Créer le dépôt GitHub privé et pousser `main`.
2. **Protéger `main`** (Settings, Branches, Add rule) : pull request obligatoire, 1 approbation, contrôles requis `Typecheck, lint, unit tests, build, e2e`, `Migrations and pgTAP`, `Secret scan (gitleaks)`, `Dependency audit` ; interdire le force-push et la suppression. Non automatisable depuis le code : à faire par Richard.
3. Créer le projet Supabase « event-sport-staging » (région Paris). Activer l'authentification TOTP. Garder l'inscription publique par SMS désactivée jusqu'à P02.
4. Lier et appliquer les migrations depuis un poste de confiance :
   ```
   pnpm exec supabase link --project-ref <ref-staging>
   pnpm exec supabase db push        # applique supabase/migrations, jamais de reset à distance
   ```
5. Créer le projet Vercel depuis le dépôt (framework Next.js, `vercel.json` déjà présent), saisir les variables de la section 2.
6. Vérifier : `curl -I https://<url-preview>` doit montrer `strict-transport-security`, `content-security-policy-report-only`, `x-content-type-options: nosniff`, et aucun `x-powered-by`. La page `/styleguide` doit être accessible en préproduction et répondre 404 en production.

## 4. Chaque livraison

1. Branche, pull request, CI verte, relecture.
2. Fusion dans `main` : Vercel déploie la préproduction.
3. Les nouvelles migrations sont appliquées par `supabase db push` **avant** le déploiement du code qui les utilise. Une migration ne supprime jamais une colonne utilisée par la version en ligne (déploiement en deux temps).
4. Recette sur la préproduction, puis promotion en production (à partir de P12 seulement).

## 5. Retour arrière

- Code : « Promote » du déploiement précédent dans Vercel (instantané).
- Base : migration corrective vers l'avant ; jamais de `db reset` sur une base distante. En production, restauration PITR en dernier recours.

## 6. Tests de base de données sans Docker

Si Docker n'est pas disponible, `pnpm db:test:local` lance un PostgreSQL 16 local avec pgTAP et une couche de compatibilité Supabase (`scripts/db/supabase-shim.sql`). C'est un filet pour le développement ; la référence reste `supabase test db` dans la CI.
