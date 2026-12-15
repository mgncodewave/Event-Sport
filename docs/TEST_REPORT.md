# Rapport de tests E6 (lot E1)

Exécution du 15/12/2026 sur `main` après la fusion de E5 (PR #57), pile Supabase locale réduite (sans Realtime ni serveur de mail), build de production.

| Suite | Résultat |
|---|---|
| Format, lint, typecheck | verts |
| Tests unitaires (vitest) | 670 sur 670 |
| pgTAP | 27 fichiers, 1 245 assertions, tous verts |
| e2e (Playwright, 2 projets : android-360 et desktop, `@supabase` inclus, axe inclus) | 126 réussis, 44 ignorés (projet ou tag non applicable), **4 échecs** |
| CI GitHub sur main (PR #56) | 5 contrôles verts, avec Realtime |

## Les 4 échecs

Deux tests, chacun sur 2 projets : `email-verification.spec.ts` (inscription organisateur bloquée jusqu'à la vérification de l'adresse) et `notifications.spec.ts` (cloche : place retenue puis marquée lue). Ils échouent à l'identique sur `main` seul : la pile locale n'a ni Realtime ni serveur de mail, que la CI fournit. Ils ne sont pas désactivés. **Non vérifiés ici de bout en bout** : à confirmer par la CI de main et par la recette manuelle (`docs/RECETTE_E1.md`).

## Non couvert

- Aucun appel réel à un fournisseur (Brevo, SMS, agrégateur) : tout est simulé.
- Caméra du scan et mesure du QR en faible lumière : à faire sur téléphone.
- Mode sombre : non traité en E4.
- Lighthouse non rejoué en E5 ; budget JavaScript de 150 Ko non atteint (165 Ko, voir `docs/PERF_REPORT.md`).
