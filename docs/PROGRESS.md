# Avancement du MVP Event Sport

Dernière mise à jour : 2 décembre 2026 (fin de P01).
Phase en cours : **P01 terminée, en attente de validation de Richard (ARRÊT P01)**. Prochaine phase : P02 Comptes, authentification, rôles.

## Tableau des phases

| Phase | Contenu | Release | Statut | Date | Points ouverts |
|---|---|---|---|---|---|
| 00 | Lancement : lecture, plan, décisions | — | Validé | 02/12/2026 | Propositions appliquées (D-014) |
| P01 | Fondations (projet, design system, base, audit, en-têtes, CI) | R1 | Terminé (ARRÊT) | 02/12/2026 | Dépôt GitHub à créer (Q16) ; CI non encore exécutée sur GitHub |
| P02 | Comptes, authentification, rôles | R1 | À faire | | Fournisseur SMS (mock en attendant), préfixes diaspora (Q12) |
| P03 | Événements, back-office de création (S20) | R1 | À faire | | Multi-sessions Weekend Cup (Q3) |
| P04 | Vitrine publique (S01 à S03) | R1 | À faire | | Photos, logos partenaires, textes réels |
| P05 | Inscription adulte et mineur, réservation | R1 | À faire | | Définition de l'âge (Q1), ordre documents / paiement (Q4) |
| P06 | Documents et vérification d'âge (S11, S13, S14) | R1 | À faire | | Textes juridiques à relire ; X1 périmètre R1 |
| P07 | Paiement Mobile Money (mock), espèces, rapprochement | R2 | À faire | | Agrégateur non choisi, société non formalisée (bloquant pour le réel, pas pour le mock) |
| P08 | Billets QR et espace participant (S09, S10) | R2 | À faire | | |
| P09 | Accueil hors ligne (S21, S22) | R2 | À faire | | Test sur vrais téléphones (ARRÊT obligatoire) |
| P10 | Notifications SMS et e-mail | R2 | À faire | | Nom d'expéditeur SMS, adresse d'envoi |
| P11 | Tableau de bord, participants, exports, risques, admin, audit | R2 | À faire | | X1 et X2 périmètre R2 |
| P12 | Qualité, sécurité, mise en production | — | À faire | | Test d'intrusion externe, relecture juridique |

## Fait

### Phase 00
- Dépôt initialisé, documents de conception, maquette et prompts dans `docs/`. `DECISIONS.md` et `PLAN.md`.

### Phase P01
- Next.js 16.4, React 19.3, TypeScript strict, Tailwind 4.3, pnpm 10 (versions exactes, `.npmrc` `save-exact`).
- Environnement validé par Zod au démarrage (`src/lib/env.ts`), erreurs d'API uniformes (`src/lib/errors.ts`, `src/lib/api/handler.ts`), journal structuré qui masque les données personnelles (`src/lib/log.ts`), textes dans `src/messages/fr.ts`.
- Utilitaires `money` (FCFA entiers), `dates` (Africa/Libreville), `age` (deux modes, 29 février), `rate-limit` (mémoire et base) : 51 tests Vitest.
- Design system : jetons Tailwind, Poppins locale, composants (bouton, champ, cases, radio, liste, badge de statut, tableau en cartes sur mobile, fenêtre, onglets, notification, squelette, état vide). Page `/styleguide`.
- Base : migration `20261202150000_foundations.sql` (organisations, profils, membres, `audit_log` en écriture seule, limitation de débit, `age_at`) avec le patron RLS D-013 : 46 assertions pgTAP.
- En-têtes de sécurité et CSP à nonce (`src/proxy.ts`), CSP en rapport seulement (D-015).
- Playwright (Android 360 px, ordinateur, 3G ralentie) + axe : 14 tests verts.
- CI GitHub Actions (`.github/workflows/ci.yml`) : format, typecheck, lint, tests, build, e2e, migrations + pgTAP, gitleaks, audit des dépendances. Dependabot.
- `docs/DEPLOIEMENT.md` et `vercel.json` (région Paris). Aucun déploiement exécuté.
- Page d'accueil provisoire avec le logo Sporting 241.

## Reste à faire

P02 à P12.

## Points bloquants

- Pas de dépôt GitHub : la CI est écrite mais n'a pas encore tourné ; `supabase db reset` (Docker) n'a pas pu être lancé ici, les migrations sont vérifiées par le banc PostgreSQL local (D-022).
- Paiement réel bloqué tant que la société n'est pas formalisée et l'agrégateur non choisi : le MVP se construit sur le `MockProvider`.
- Canaux de contact officiels provisoires (Gmail) à remplacer avant production.

## Questions pour Richard

Voir `docs/PLAN.md`, section 3. Prochaine question bloquante : Q16 (dépôt GitHub).

## Commandes pour reprendre

```
claude
> Lis docs/prompts/X3_Reprise_de_session.md et exécute-le.
```
Après validation de l'ARRÊT P01 : `> Lis docs/prompts/P02_Comptes_et_roles.md et exécute-le.`
