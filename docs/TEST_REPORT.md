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
- Lighthouse rejoué en E6 (voir `docs/PERF_REPORT.md`) ; budget JavaScript de 150 Ko non atteint.

## Seconde exécution (15/12/2026, branche `feat/e4-design-flat`)

Après la fusion de la refonte E4 « à plat » avec main (E4 cloud, E5, E6) et les correctifs de cette passe, sur ma pile locale complète (Realtime et serveur de mail inclus) :

| Suite | Résultat |
|---|---|
| Format, lint, typecheck, build | verts |
| Tests unitaires (vitest) | 670 sur 670 |
| e2e, 2 projets | 131 réussis, 44 ignorés, 3 échecs au premier passage, **tous verts au second** (12 sur 12) |

- Les 4 échecs du premier rapport (vérification d'e-mail, cloche) passent ici : ils venaient bien de la pile réduite.
- Les 3 échecs du premier passage s'arrêtaient au même endroit : l'écran d'enrôlement MFA du personnel (`form code` absent après 15 s), sur trois tests différents. Ils passent tous au second passage, après remise à zéro des limites de débit locales. Ces tests sont donc instables sous charge, sans défaut constaté. À surveiller en CI.
- Corrigés dans cette passe :
  - débordement de la FAQ de l'accueil et de la barre d'enregistrement de l'éditeur d'événement à 360 px ;
  - JavaScript de `/evenements` ramené sous le seuil du test e2e (175 Ko) : 174 Ko, contre 178,6 avant. Pour cela, le repli de la cloche est désormais rendu par le serveur et le lien vers l'autre espace n'est plus préchargé.
- pgTAP non rejoué ici : la base locale contient les données des e2e, et la CI de main est verte sur une base neuve.
- Budget de 150 Ko : toujours non atteint (accueil 164 Ko, `/connexion` 177 Ko, au même niveau que main). Écart justifié dans `docs/PERF_REPORT.md`.
