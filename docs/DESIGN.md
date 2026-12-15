# Direction artistique Events Sporting (lot E1, phase E4)

Statut : **proposition à valider par Richard** (ARRÊT E4). Source de vérité des jetons : `src/app/globals.css`.

## 0. Point de départ et choix tranchés

- **Charte conservée** (décision de Richard du 14/12/2026) : Events Sporting, vert nuit, lime, corail (D-094). Le prompt E4 parle de la charte Sporting 241 (bleu, vert, jaune) : elle n'est plus la marque (D-097). On garde Events Sporting, on la rend plus nette.
- **Ce qu'on retire** (audit E0, section 2) : cadre vert autour de chaque page, halos et traînées lumineuses animés, cartes « verre » à dégradé, bandes diagonales lime et corail, bandeau défilant, titres tout en capitales, grilles de tuiles identiques avec une icône dans un carré, sections vides de l'accueil (avis, partenaires, études de cas tant qu'il n'y a rien à montrer), sur-titres numérotés « 01 — ».
- **Ce qu'on garde** : thème nuit du back-office (modèles de tableaux de bord fournis par Richard, D-107), billet perforé, Lucide comme unique famille d'icônes, aucun emoji, les deux polices déjà servies.
- **Ce qu'on ajoute** : un langage « tableau d'affichage » pour les chiffres (grands, tabulaires, alignés), des aplats francs, des filets fins à la place des ombres, une seule hiérarchie de surfaces.

## 1. Couleurs : rôles et niveaux

Contrastes calculés (formule WCAG 2.x) ; texte ≥ 4,5:1, composants et grands textes ≥ 3:1.

| Rôle | Jeton | Valeur | Usage | Contraste vérifié |
|---|---|---|---|---|
| Encre (texte) | `ink` | #0B1714 | texte courant sur clair | 17,2 sur `paper` |
| Encre secondaire | `muted` | #4F5A55 | légendes, aides | 6,7 sur `paper` |
| Fond de page | `paper` | #F7F8F4 | fond clair unique | — |
| Surface | `surface` | #FFFFFF | cartes, champs | — |
| Filet | `line` | #DDE3D8 | séparateurs décoratifs | décoratif (1,3) |
| Filet fort | `line-strong` | #7D8A83 | bord des champs, cases | 3,6 sur blanc (1.4.11) |
| Primaire | `forest` | #1D6B3A | liens, boutons secondaires, état actif sur clair | 6,5 sur blanc ; blanc dessus 6,5 |
| Nuit | `night` / `ink-2` | #050D0B / #13241F | bandeaux, tableau d'affichage, billet, accueil | blanc dessus 19 |
| Accent | `lime` | #B8F23B | action principale (aplat), page courante, chiffre clé sur nuit | encre dessus 13,8 ; lime sur nuit 12,3 |
| Signal | `coral` | #FF704D | « en direct », compte à rebours, une seule touche par écran | sur nuit 6,7 ; jamais en texte sur clair |
| Succès | `green-ink` / `green-bg` | #155C2C / #E9F6E3 | payé, validé | 7,2 |
| Alerte | `warning` / `warning-bg` | #8A4B00 / #FFF3E8 | à vérifier, échéance | 6,2 |
| Danger | `danger` / `danger-bg` | #B42318 / #FDECEC | refusé, erreur | 5,8 |

Thème nuit (back-office, `.theme-night`) : mêmes rôles, valeurs claires (`ink` #EEF3EA sur `paper` #0C1A16 : 15,9 ; `muted` #C2CEC7 sur `surface` #12231E : 10,1 ; statuts éclaircis, tous ≥ 7:1).

Règles : lime n'est jamais du texte sur fond clair (1,3:1) ; corail n'est jamais du texte sur fond clair (2,7:1) ; un statut n'est jamais porté par la couleur seule (icône + libellé).

## 2. Typographie

- **Titres et chiffres : Sora Bold** (déjà auto-hébergée, 1 fichier). Écrite en **casse de phrase** (plus de capitales partout) ; les capitales sont réservées aux étiquettes courtes de type dossard (catégorie, « PAYÉ » sur le billet).
- **Texte : Inter** (Regular et SemiBold). Justification de l'écart à la consigne « éviter Inter » : elle est déjà servie (0 octet de plus), très lisible en petit sur les écrans Android d'entrée de gamme, et ses chiffres tabulaires (`tnum`) servent le langage tableau d'affichage. Changer de police coûterait du poids et un téléchargement de fichiers sans gain de lisibilité.
- 2 familles, 3 fichiers au total, sous-ensemble latin, `font-display: swap` (inchangé).
- Échelle (mobile → bureau) : affichage 40 → 72 px (interligne 0,95) ; titre de page 28 → 40 (1,1) ; titre de section 22 → 28 (1,2) ; sous-titre 18 (1,3) ; corps 16 (1,55) ; petit 14 (1,45). Aucun texte utile sous 14 px.
- Chiffres : `font-variant-numeric: tabular-nums` partout où l'on aligne ou compare (montants, places, compte à rebours, tableaux).

## 3. Univers sportif

- **Tableau d'affichage** : les chiffres clés (places restantes, inscrits, montant, J-x) sont de grands chiffres Sora sur aplat nuit, séparés par des filets verticaux, comme un panneau de score ; pas de tuile avec icône.
- **Billet et dossard** : le billet garde la perforation et devient la pièce signature (aplat nuit, catégorie en étiquette dossard, QR sur blanc pur). Le reçu imprimable reste noir et blanc, mis en page comme une souche de billetterie.
- **Grille nette** : colonnes alignées, filets de 1 px plutôt que cartes ombrées ; une carte n'existe que si elle regroupe une action.
- **Motif de marque** : les couloirs de piste (lignes fines, fixes, à 11°) remplacent halos et traînées animées. Utilisés seulement derrière les bandeaux nuit.

## 4. Principes

- Espacements : échelle de 4 px (Tailwind). Gouttière 16 / 24 / 32 / 48 px selon l'écran (inchangé).
- Rayons : 3 niveaux : 6 px (étiquettes), 10 px (champs, boutons rectangulaires), 16 px (cartes, fenêtres). Pastille complète réservée aux boutons d'action et aux étiquettes de statut.
- Ombres : 2 niveaux : aucune (défaut), `lift` (fenêtres, menus, billet). Pas d'ombre sur les cartes posées.
- Icônes : Lucide, trait 2 px, 20 px (24 px dans l'application d'accueil). Jamais seules pour porter un sens : libellé visible ou `aria-label`.
- Mouvement : 150 à 250 ms, une seule animation significative par écran, rien si `prefers-reduced-motion`. Plus d'animation en boucle (halos, traînées, scènes).
- Cibles tactiles ≥ 44 px ; focus : anneau lime 3 px + cœur encre (visible sur clair et sur nuit).

## 5. Liste noire (vérifiée à la revue)

Dégradés décoratifs ; halos ; verre dépoli ; grilles de 3 ou 4 cartes identiques avec icône dans un cercle ou un carré ; hero à formule creuse ; ombres et bordures sur tout ; même grand rayon partout ; badges décoratifs sans fonction ; texte de remplissage, noms anglais fictifs ; illustrations vectorielles génériques ; sur-titres numérotés ; titres en capitales ; bandeau défilant ; sections vides.

## 6. Contenu

- Français direct, tutoiement côté participant, vouvoiement côté personnel et parents : « Envoie 5 000 FCFA au 07 XX XX XX, puis déclare ton paiement. »
- Données d'exemple marquées « Exemple : » (seed et tests seulement), lieux et clubs plausibles de Libreville ; aucun chiffre ni avis inventé.
- Photographie : emplacement prévu sur la fiche événement pour l'affiche ou la photo de l'organisateur ; à défaut, aplat nuit + motif de couloirs (pas de photo de stock ni d'image générée).

## 7. Composants et états

Chaque composant documente repos, survol, focus visible, désactivé, erreur, chargement : bouton (principal lime, secondaire, discret, danger), champ, liste déroulante, cases et boutons radio, carte, tableau (cartes sur mobile), étiquette de statut, onglets, fenêtre, notification éphémère, état vide, squelette, page d'erreur, bandeau hors ligne. Vitrine : `/styleguide`.

## 8. Ordre des écrans

1. Vitrine publique et fiche événement. 2. Inscription et paiement. 3. Espace participant (billet, reçu, notifications). 4. Espace organisateur (vérification, paiements). 5. Accueil et scan hors ligne (gros contrastes, grandes zones). 6. Administration.

## 9. Mesure

Captures « après » dans `docs/design/apres/` aux mêmes largeurs que « avant » (390 et 1280 px), base propre (seed seul). Tests axe et débordement existants sans régression. Budget JavaScript inchangé (aucune dépendance ajoutée).

## Repris du premier passage E4 (PR #55)
- Hiérarchie des actions : une action principale (lime, pleine) par zone, les autres en contour, suppression et annulation séparées et en rouge. Sur la page d'un événement, les actions sont groupées par moment (préparer, pendant l'événement, argent).
- Lisibilité : texte blanc au moins à 85 % d'opacité sur fond sombre, petits textes de 14 px minimum.
- Les rayons 24/14 px et le dégradé du stade de ce premier passage sont remplacés par les règles ci-dessus (D-146).
