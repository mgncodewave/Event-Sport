# Design : Events Sporting (lot E4)

Charte conservée à la demande de Richard (14 décembre 2026) : vert sombre, lime, corail, titres Sora, texte Inter. Le lot E4 ne change pas la marque : il retire ce qui faisait « généré » et fixe des règles que chaque écran doit suivre.

## Jetons (src/app/globals.css)
| Rôle | Jeton | Valeur |
|---|---|---|
| Fond nuit | `--color-night` / `--color-ink` | #050d0b / #0b1714 |
| Panneau sombre | `--color-ink-2` | #13241f (fixe : le thème nuit le redéfinit, utiliser la valeur littérale sur les panneaux sombres) |
| Marque | `--color-forest`, `--color-green` | #1d6b3a, #1e7d3e |
| Accent principal | `--color-lime` | #b8f23b |
| Accent secondaire | `--color-coral` | #ff704d |
| Papier (thème clair) | `--color-paper`, `--color-surface` | #f7f8f4, #ffffff |
| Texte secondaire | `--color-muted` | #4f5a55 (clair), #c2cec7 (sombre) |
| Alertes | `--color-danger`, `--color-warning` | #b42318, #8a4b00 |
Rayons : cartes 24 px, champs 14 px, pastilles 999 px. Ombres : `--shadow-soft`, `--shadow-soft-sm` seulement (la lueur lime `--shadow-glow` est réservée au focus).

## Règles
1. **Lisibilité d'abord** (retour de Richard) : texte blanc au moins à 85 %, petits textes au moins 14 px (16 px pour les libellés de section), contraste AA vérifié par axe sur chaque écran.
2. **Titres** : Sora. Les majuscules sont réservées au grand titre de l'accueil, aux billets et aux cartes d'événement. Les titres de section et de page sont en casse normale.
3. **Pas d'étiquette décorative** : aucune ligne de petites majuscules espacées au-dessus d'un titre, aucune numérotation « 01 / 02 » sauf sur une vraie suite d'étapes (les trois étapes de l'inscription).
4. **Pas d'effet de fond** : aucun dégradé diffus, aucune tache floue, aucun ruban diagonal en en-tête. Les surfaces sont pleines. Le dégradé du hero « stade » et les rayures du billet restent : ils font partie de l'identité (la piste, le billet).
5. **Hiérarchie des actions** : une action principale (lime, pleine) par zone, les autres en bouton contour, la suppression et l'annulation séparées et en rouge. Les listes d'actions sont regroupées par moment (préparer, pendant l'événement, argent).
6. **Rien de vide à montrer** : une section sans contenu réel (avis, partenaires) n'est pas affichée. Aucun faux avis, aucun faux logo.
7. **Un seul jeu d'icônes** (lucide), toujours accompagnées d'un libellé ou d'un nom accessible.
8. **Mouvement** : seulement ce qui répond à un geste ; `prefers-reduced-motion` respecté.
9. **Hors ligne et lenteur** : chaque écran critique garde un état de chargement et un message clair sans réseau.

## Fait dans E4 (lot 1)
- Accueil : en-têtes de section sans numéro ni étiquette, avis et partenaires masqués tant qu'il n'y a rien de réel, panneaux « cas » et « contact » en surface pleine.
- Espace du personnel : coque sans taches floues ni ruban diagonal, en-tête de page uni, intitulés de menu lisibles.
- Page d'un événement : actions regroupées en trois blocs avec « Modifier » comme seule action principale.
- Tableaux : en-têtes en casse normale et en gras.
- Titres de section en casse normale.

## Reste à faire (hors de ce lot, listé honnêtement)
Tableau de bord (tuiles identiques), page d'accueil encore longue (8 000 px sur mobile), données d'exemple visibles dans le catalogue de démonstration, bascule complète des cartes d'événement. Ces points sont notés dans `docs/PROGRESS.md`.

## Captures
Avant : `docs/design/avant/`. Après : `docs/design/apres/` (mêmes 29 écrans, 390 px et 1280 px).
