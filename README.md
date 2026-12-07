# Event Sport

Plateforme PWA de gestion d’événements sportifs Events Sporting (Libreville) : inscription adulte et mineur, paiement Mobile Money et espèces, vérification d'âge, billet QR signé, accueil hors ligne.

État : **P03 terminée** (comptes, authentification, rôles, back-office des événements). Prochaine phase : P04 Vitrine publique. Voir `docs/PROGRESS.md`.

## Essayer en local (Windows, avec Docker)

Guide pas à pas : `docs/GUIDE_LOCAL_WINDOWS.md` (Docker Desktop, pnpm, `pnpm db:start`, `pnpm dev:env`, `pnpm dev`, comptes de test, codes SMS fictifs). Tout y est factice : aucun SMS ni paiement réel.

## Commandes

```
pnpm install          # dépendances
pnpm check            # typecheck + lint + tests + build
pnpm e2e              # parcours Playwright (Android 360 px et ordinateur)
pnpm db:start         # Supabase local (nécessite Docker)
pnpm db:test          # tests pgTAP (nécessite Docker) ; sans Docker : pnpm db:test:local
```

- Règles permanentes pour Claude Code : `CLAUDE.md`
- Plan, incohérences et questions : `docs/PLAN.md`
- Décisions : `docs/DECISIONS.md`
- Prompts par phase : `docs/prompts/` (mode d'emploi : `docs/prompts/LISEZMOI.md`)
- Conception (01 à 09) : `docs/conception/` ; maquette : `docs/maquette/`

Démarrer la phase suivante : `claude` puis « Lis docs/prompts/P04_Vitrine.md et exécute-le » (après validation de l'ARRÊT P03).
