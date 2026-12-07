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
- `SEND_SMS_HOOK_SECRET` : secret du crochet d'envoi de SMS, au format `v1,whsec_…`. C'est la même valeur dans Supabase (Authentication, Hooks, Send SMS) et dans Vercel. Supabase la génère à la création du crochet.
- `SESSION_ACTIVITY_SECRET` : signe le cookie d'inactivité du personnel. Chaîne aléatoire de 32 caractères au moins.
- `DOCUMENT_LINK_SECRET` : signe les liens de 5 minutes qui ouvrent un document à un vérificateur. **Obligatoire en production** (l'application refuse de démarrer sans lui), chaîne aléatoire de 32 caractères au moins, différente des autres. Hors production, une clé est dérivée de `SESSION_ACTIVITY_SECRET`.
- `PAYMENT_WEBHOOK_SECRET` : signe (HMAC) les notifications du fournisseur de paiement. **Obligatoire en production** (l'application refuse de démarrer sans lui), chaîne aléatoire de 32 caractères au moins, différente des autres. Hors production, une clé est dérivée de `SESSION_ACTIVITY_SECRET`. Avec un vrai agrégateur, c'est le secret donné par lui qui s'y met, et le schéma de signature de son adaptateur remplace celui du mock.
- `TICKET_SIGNING_KEY` : clé privée Ed25519 (32 octets, base64url, 43 caractères) qui signe les billets QR (P08). **Obligatoire en production** (l'application refuse de démarrer sans elle), jamais dans le dépôt ni dans une variable publique ; `pnpm tickets:keys` en génère une sans rien écrire. `TICKET_KEY_ID` (défaut `k1`) : identifiant écrit dans chaque billet ; `TICKET_PUBLIC_KEYS` (`kid:clé,kid:clé`) : clés publiques acceptées pendant une rotation. Procédure : `docs/EXPLOITATION.md`. Hors production, une clé est dérivée de `SESSION_ACTIVITY_SECRET` (billets sans valeur).
- `SMS_ALLOWED_COUNTRY_CODES` (défaut `241`) et `SMS_DAILY_BUDGET` (défaut 500) : préfixes autorisés et plafond de SMS par jour.
- `CSP_MODE` : absente = CSP appliquée (`enforce`) sauf avec `next dev` où elle ne fait que signaler ; `report-only` = signalement seulement (interrupteur de secours) ; `enforce` = forcée (voir D-015 et D-059).

## 3. Mise en place de la préproduction (une seule fois)

1. Créer le dépôt GitHub privé et pousser `main`.
2. **Protéger `main`** (Settings, Branches, Add rule) : pull request obligatoire, 1 approbation, contrôles requis `Typecheck, lint, unit tests, build, e2e`, `Migrations and pgTAP`, `Secret scan (gitleaks)`, `Dependency audit` ; interdire le force-push et la suppression. Non automatisable depuis le code : à faire par Richard.
3. Créer le projet Supabase « event-sport-staging » (région Paris), puis régler Authentication :
   - **MFA** : TOTP activé.
   - **Phone** : provider activé, sans fournisseur.
   - **Hooks, Send SMS** : type HTTPS, URL `https://<url-preview>/api/hooks/send-sms`, secret généré, à recopier dans `SEND_SMS_HOOK_SECRET`.
   - **Rate Limits** : SMS 600 par heure (les limites fines sont appliquées par l'application).
   - **Sessions** : durée du jeton 900 s.
4. Lier et appliquer les migrations depuis un poste de confiance :
   ```
   pnpm exec supabase link --project-ref <ref-staging>
   pnpm exec supabase db push        # applique supabase/migrations, jamais de reset à distance
   ```
5. Créer le projet Vercel depuis le dépôt (framework Next.js, `vercel.json` déjà présent), saisir les variables de la section 2.
6. Vérifier : `curl -I https://<url-preview>` doit montrer `strict-transport-security`, `content-security-policy`, `x-content-type-options: nosniff`, et aucun `x-powered-by`. La page `/styleguide` doit être accessible en préproduction et répondre 404 en production.

## 3 bis. Tâches planifiées

`vercel.json` déclare `/api/cron/phone-changes` toutes les heures. Vercel envoie `Authorization: Bearer <CRON_SECRET>`. Sur l'offre gratuite, les tâches ne tournent qu'une fois par jour : le changement de numéro du personnel prend alors jusqu'à 48 h (D-029).

Paiements (P07) : `/api/cron/reconcile` tourne toutes les 10 minutes (`*/10 * * * *`), même `Authorization: Bearer <CRON_SECRET>`. L'offre Vercel Hobby refuse cette fréquence (une fois par jour au plus) : la démonstration en ligne doit donc appeler la route autrement (branche `demo`) ; en production, passer à Vercel Pro ou appeler la route depuis la base avec `pg_cron` + `pg_net` (`select cron.schedule('reconcile','*/10 * * * *', $$select net.http_post(url:='https://<domaine>/api/cron/reconcile', headers:='{"Authorization":"Bearer <CRON_SECRET>"}'::jsonb)$$);`). Le secret des notifications du fournisseur est `PAYMENT_WEBHOOK_SECRET` (section 2).

Test de charge des paiements : `scripts/load/payments.k6.js`, **uniquement contre une préproduction jamais la production** (`THIS_IS_NOT_PRODUCTION=yes`). Variables : `BASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PAYMENT_WEBHOOK_SECRET`, `EVENT_ID` et `CATEGORY_ID` d'un événement neuf, `USERS`. Relever d'abord la limite de connexions de Supabase Auth ; supprimer ensuite les comptes « Charge » créés. Le test échoue si un invariant est violé (places, reçus sans trou, un seul paiement confirmé par dossier).

## 3 ter. Développement local avec Supabase

Guide pas à pas pour Windows : `docs/GUIDE_LOCAL_WINDOWS.md`. En résumé, avec Docker lancé :

1. `pnpm db:start` : écrit `supabase/.env` (secret factice du crochet SMS) et démarre la pile locale allégée (Studio et stockage inclus, sans realtime ni imgproxy).
2. `pnpm db:reset` : migrations et données « Exemple ».
3. `pnpm dev:env` : écrit `.env.local` (clés locales lues dans `supabase status`, secrets aléatoires).
4. `pnpm dev` sur le port 3000 : le crochet appelle `http://host.docker.internal:3000/api/hooks/send-sms`.
5. Avec `SMS_PROVIDER=mock`, les codes reçus se lisent sur `http://127.0.0.1:3000/api/dev/sms?phone=62XXXXXX`.
6. `pnpm dev:staff` crée un compte du personnel local ; `pnpm dev:totp <clé>` donne le code TOTP sans téléphone.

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
