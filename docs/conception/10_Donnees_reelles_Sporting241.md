# 10 · Données réelles Sporting 241 (sources client)

Synthèse triée des informations réelles fournies par Richard le 03/12/2026, à utiliser pour le contenu de la plateforme (vitrine P04, données d'exemple, textes). Seul l'essentiel est gardé ; tout ce qui n'est pas confirmé est marqué **[À CONFIRMER]** et ne doit pas être publié tel quel.

Sources :
- **S1** `Sporting241_01_Dossier_Informations_Site.docx` (synthèse du site https://sporting-241.vercel.app/, version 1.0, décembre 2026).
- **S2** Export du groupe WhatsApp « SPORTING 241 » (30/10/2026 au 02/12/2026), messages du fondateur.
- **S3** Affiches du dossier `Sporting241/Media` (Weekend Cup 2026).

Écarté volontairement : numéros de téléphone des membres du groupe (données personnelles), notifications d'arrivée dans le groupe, lien Google Forms (remplacé par l'inscription Event Sport), affiche montrant des enfants identifiables (droit à l'image, doc 08).

## 1. Identité

| Élément | Valeur | Source |
|---|---|---|
| Nom | Sporting 241 (SARL en cours de formalisation) | S1 |
| Fondateur et gérant | Lucas EKOGHE MENGUE | S1, S2 |
| Slogan | « Le sport qui construit des hommes, des carrières et un continent. » | S1 |
| Devise | Discipline · Respect · Développement · Solidarité | S1 |
| Accroche Weekend Cup | « Joue. Gagne. Deviens une star. » | S2, S3 |
| Localisation | Libreville et Akanda, Gabon | S1 |
| Téléphone et WhatsApp | +241 62 97 86 04 (écrit aussi « 062 97 86 04 ») | S1, S2, S3 |
| Message WhatsApp pré-rempli | « Bonjour Sporting 241, je souhaite avoir des informations. » | S1 |
| E-mail officiel | Aucun sur le site [À CONFIRMER] (l'application utilise l'adresse Gmail de la charte v1.0) | S1 |
| Réseaux sociaux | « Bientôt en ligne », aucun lien | S1 |
| Couleur thème du site | #0B1F3A (l'application utilise #000C30, charte v1.0) [À CONFIRMER] | S1 |

Téléphone : l'application accepte déjà les deux écritures (8 chiffres, ou 9 chiffres avec un 0 initial) et enregistre « +24162978604 » (`src/lib/phone.ts`).

## 2. Événement réel n° 1 : Weekend Cup 2026 (football)

C'est le premier événement réel à gérer avec Event Sport : ses catégories sont celles des données d'exemple de la plateforme.

| Élément | Valeur retenue (la plus récente) | Source |
|---|---|---|
| Discipline | Football | S2, S3 |
| Dates | Du samedi 5 au dimanche 27 décembre 2026 | S2 (01/12), S3 |
| Rythme | Entraînements le samedi, challenges et classements le dimanche | S2 (05/11) |
| Lieu | Ballon d'Or, Libreville | S2 (01/12), S3 |
| Catégories | U7-U9, U10-U12, U13-U15, U16-U18, U19-U23 (« U » = moins de) | S2 |
| Inscription | 5 000 FCFA avant le 5 décembre | S2, S3 |
| Suite | 20 000 FCFA par semaine ; premier paiement en ligne 25 000 FCFA | S3 (affiche du 01/12) |
| Réduction | Équipes de 5 personnes et plus (montant non précisé) | S3 |
| Places | « Limitées » (nombre non communiqué) | S2, S3 |
| Inscription des mineurs | Les parents remplissent pour les enfants | S2 |
| Avantages annoncés par l'organisateur | Récompense chaque week-end (dont une PS5), clubs observateurs dès la 2e semaine, intégration possible dans des clubs partenaires, sélection pour une télé-réalité football en 2027 | S2, S3 |

À confirmer avant publication dans la plateforme :
- **[À CONFIRMER]** Tarif : le message du 01/12 dit « 5 000 FCFA, vous participez aux 2 premiers week-ends », l'affiche dit « 5 000 FCFA, puis 20 000 FCFA par semaine, premier paiement en ligne 25 000 FCFA ». Grille exacte par catégorie et par semaine ?
- **[À CONFIRMER]** Capacité par catégorie (nombre de places).
- **[À CONFIRMER]** Montant de la réduction équipe.
- **[À CONFIRMER]** Clubs partenaires et télé-réalité 2027 : ne pas les afficher dans la plateforme sans nom ni engagement écrit (règle « ne rien inventer », M02-05).
- Historique, ne plus utiliser : 14/11 au 27/12 puis « dès le 28/11 » à La Sablière (annonces du 05/11 et du 16/11, remplacées).

## 3. Autres activités

| Activité | Informations | Statut | Source |
|---|---|---|---|
| Stage d'initiation au taekwondo | Enfants de 5 à 13 ans, juin 2026, Libreville | Passé (1er événement) | S1 |
| Club Big Man TKD | Nzeng Ayong, montée de Mbélé, deuxième ruelle ; ouvert en octobre 2026 | En activité | S1, S2 |
| Big Man TKD, tarifs | Site : inscription dès 10 000 FCFA, adultes (16 ans et plus) 30 000 FCFA par mois. WhatsApp (31/10) : « 15 à 25 ans, 10 000 FCFA/mois » **[À CONFIRMER]** | Écart | S1, S2 |
| Big Man TKD, horaires | Site : mardi et samedi, 17h30 à 20h30 (adultes). WhatsApp : séances annoncées à 14h, 15h, 15h30 **[À CONFIRMER]** | Écart | S1, S2 |
| Taekwondo à Owendo et au PK12 | Dates, lieux, tarifs non communiqués | En préparation | S1 |
| Sporting TKD (Akanda), club de football | Aucun détail pratique | À venir | S1 |
| Tourisme sportif en Côte d'Ivoire | Vacances scolaires 2027 : stage de taekwondo, rencontres, découverte culturelle ; détails à venir | Annoncé | S2 |
| Offre sur mesure | Écoles, communes, entreprises : stages et journées sportives personnalisés | Ouvert | S1 |

## 4. Images utilisables (WebP, `public/media/`)

| Fichier | Contenu | Poids |
|---|---|---|
| `weekend-cup-2026-teaser-480.webp` / `-960.webp` | Ballon et crampon, logo, « Weekend Cup 2026 » (aucune personne identifiable) | 36 / 84 Ko |
| `weekend-cup-2026-affiche-480.webp` / `-960.webp` | Affiche officielle (joueur de dos, trophée, PS5). Contient l'ancien lieu « La Sablière, dès le 28 novembre » : à n'utiliser qu'en archive | 58 / 139 Ko |
| `weekend-cup-2026-rejoins-480.webp` / `-960.webp` | Affiche « Rejoins la Weekend Cup 2026 » (Ballon d'Or, 5 000 FCFA avant le 5 décembre) | 65 / 154 Ko |

Les affiches contiennent beaucoup de texte incrusté : à utiliser en vignette avec un texte alternatif complet, jamais comme seule source d'une information (accessibilité). Non repris : l'affiche « Plus qu'un tournoi, un avenir » (enfants identifiables, autorisation parentale requise, doc 08) et l'affiche QR Google Forms (remplacée par l'inscription Event Sport).

Disponibles mais non exploitables ici : `Sporting241_Charte_Graphique.pdf` et `Sporting_241_Logo.pdf` sont des PDF composés d'images (pas de texte extractible) ; les couleurs officielles restent à reporter depuis la charte [À CONFIRMER].

## 5. Conséquences pour la plateforme

1. Données d'exemple (`supabase/seed.sql`) : aligner l'événement « ouvert » sur le format Weekend Cup (football, 5 catégories U7 à U23, sessions samedi et dimanche sur 4 week-ends), toujours préfixé « Exemple ».
2. Vitrine P04 : bouton WhatsApp (lien wa.me vers +24162978604 avec le message pré-rempli), slogan et devise officiels, mention honnête « places limitées » seulement si la capacité est saisie.
3. Tarification : le modèle actuel (un prix par catégorie) ne couvre pas « inscription + montant par semaine » ni la réduction d'équipe : besoin à arbitrer dans `docs/DECISIONS.md` avant le paiement (P05/P06).
4. Inscription des mineurs par les parents : conforme au parcours tuteur déjà prévu (doc 01, liens parent-enfant).
