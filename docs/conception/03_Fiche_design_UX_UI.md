<p align="center"><img src="assets/logo_sporting241.png" alt="Sporting 241" width="120"></p>

# Fiche design UX/UI

**Design system, écrans et règles d’interface**

| | |
|---|---|
| **Projet** | Event Sport, plateforme de gestion d’événements sportifs de Sporting 241 |
| **Version** | 1.0 (pour validation par le gérant) |
| **Date** | 2 décembre 2026 |
| **Rédigé par** | Direction technique, Richard NGOUBADJAMBO |
| **Destinataires** | EKOGHE MENGUE Lucas, gérant ; Direction des opérations ; Direction administrative et financière ; Direction marketing et communication |
| **Statut** | Version de travail : les points marqués « à confirmer » demandent une décision ou une vérification externe |

> Document confidentiel. Destiné à la direction de Sporting 241 et à ses prestataires habilités.


## Sommaire

- [1. Intentions de design](#1-intentions-de-design)
- [2. Analyse du modèle de site fourni](#2-analyse-du-modèle-de-site-fourni)
- [3. Design system](#3-design-system)
- [4. Navigation et architecture de l’information](#4-navigation-et-architecture-de-linformation)
- [5. Catalogue des écrans](#5-catalogue-des-écrans)
- [6. Spécification des écrans clés](#6-spécification-des-écrans-clés)
- [7. Accessibilité (WCAG 2.1 AA)](#7-accessibilité-wcag-21-aa)
- [8. Ton et rédaction](#8-ton-et-rédaction)
- [9. Micro-interactions et états](#9-micro-interactions-et-états)
- [10. Livraison design et prochaines étapes](#10-livraison-design-et-prochaines-étapes)


---

## 1. Intentions de design

Event Sport doit donner la même impression que Sporting 241 : sérieuse, énergique, rassurante. Les parents confient leurs enfants ; les jeunes décident en quelques secondes ; les agents d’accueil travaillent debout, au soleil, avec une file qui attend. Chaque écran est pensé pour l’un de ces trois moments.

| Principe | Ce que cela veut dire |
|---|---|
| **Premium et sportif** | Fonds bleu nuit profonds, typographie Poppins en capitales italiques pour les grands titres, accents or, dynamisme des diagonales et des anneaux |
| **Mobile d’abord** | Conception à 360 px de large, usage à une main, cibles tactiles de 44 px minimum |
| **Une action principale par écran** | Un seul bouton jaune par écran ; le reste est secondaire |
| **Confiance visible** | Montants totaux avant paiement, statut toujours lisible, messages d’erreur qui disent quoi faire |
| **Léger** | Peu d’images lourdes, aucune vidéo automatique, animations sobres respectant le mode « réduire les animations » |
| **Accessible** | Contraste, taille de texte, ordre de lecture, statuts jamais portés par la seule couleur |


---

## 2. Analyse du modèle de site fourni

Le modèle montre une page d’accueil sombre : barre de navigation (logo, liens, recherche, bouton d’inscription), grande image d’une personne cadrée dans un anneau lumineux, titre massif à droite, court paragraphe, bouton « READ MORE » et motifs de points décoratifs.

| Élément du modèle | Adaptation pour Event Sport | Raison |
|---|---|---|
| Fond très sombre | Dégradé bleu nuit #000C30 vers #0A1741 | Charte : couleur principale |
| Anneau lumineux rose | Anneau or #FCAB0A avec halo doux | Éviter une couleur étrangère à la charte |
| Personne cadrée dans l’anneau | Photo réelle d’un sportif de Sporting 241 (emplacement prévu) | La charte exige des photos réelles ; le modèle fourni est une image de banque d’images à ne pas réutiliser |
| Titre massif « GET START » | Titre en Poppins italique capitales : « INSCRIS-TOI. JOUE. GAGNE. » (proposition) | Voix de marque, appel à l’action |
| Bouton « READ MORE » | Bouton pilule jaune #FFC72C : « Voir les événements » | Style bouton de la charte |
| Motifs de points | Grille de points discrète en bas à gauche et en haut à droite | Reprise fidèle, effet sportif |
| Barre de navigation | Logo à gauche (non modifié), liens, recherche, bouton « Se connecter » | Structure conservée |

> **Règles non négociables**
> Le logo n’est ni recoloré, ni incliné, ni orné d’effets ; il garde une zone de protection d’un huitième de sa hauteur et une taille minimale de 48 px.
> Le logo est placé sur fond sombre dans sa version à fond transparent ; texte alternatif « Sporting 241 ».
> Les photos sont celles de l’organisation et de ses événements.


---

## 3. Design system


### 3.1 Couleurs

| Rôle | Nom | Valeur | Usage | Contraste |
|---|---|---|---|---|
| Principale | Bleu nuit | #000C30 | Fonds, titres, texte sur clair | 19:1 sur blanc |
| Succès, validation | Vert Sporting | #00873A | Statuts validés, accents | 4,6:1 sur blanc |
| Accent | Or | #FCAB0A | Anneaux, filets, accents | Décoratif seulement |
| Information | Bleu roi | #003A9B | Liens, informations, icônes | 9:1 sur blanc |
| Action principale | Jaune CTA | #FFC72C | Boutons principaux (texte bleu nuit) | 12:1 avec #000C30 |
| Surface claire | Brume | #F2F5FB | Fonds de cartes et pages claires |  |
| Dégradé héro | Bleu profond | #193FA2 vers #0A1741 | Hero et en-têtes |  |
| Erreur | Rouge | #B42318 | Erreurs et refus (avec icône) | 6,5:1 sur blanc |
| Alerte | Ambre | #8A5A00 sur #FFF6DD | Avertissements (avec icône) | 5,9:1 |

Rouge et ambre sont des extensions fonctionnelles de la charte pour les états d’erreur et d’alerte ; elles sont à valider par la Direction marketing. Les trois couleurs du logo (vert, or, bleu) servent de filet tricolore sous les titres de section.


### 3.2 Typographie

| Style | Police et graisse | Taille mobile / bureau | Usage |
|---|---|---|---|
| Titre héro | Poppins Bold Italic, capitales | 34 / 64 px, interligne 1,05 | Hero, titres d’événement |
| Titre de section | Poppins Bold Italic, capitales | 24 / 36 px | Sections |
| Sous-titre | Poppins Bold | 18 / 22 px | Cartes, formulaires |
| Corps | Poppins Regular | 16 / 17 px, interligne 1,6 | Texte courant (minimum 16 px) |
| Corps fort | Poppins Medium | 16 px | Libellés, boutons |
| Petit texte | Poppins Regular | 13 px | Mentions, aides (jamais pour une information essentielle) |

Polices limitées à trois graisses en latin pour réduire le poids. Poppins est embarquée dans la maquette ; en production, elle est auto-hébergée (pas de dépendance à un service externe).


### 3.3 Espacements, formes, ombres

- **Grille d’espacement** : multiples de 4 px (4, 8, 12, 16, 24, 32, 48, 64).
- **Rayon** : 14 px pour les cartes et champs ; boutons en forme de pilule (999 px).
- **Largeur maximale** : 1 200 px ; marges latérales de 16 px sur mobile.
- **Points de rupture** : 480, 768, 1 024, 1 280 px.
- **Ombres** : douces et bleutées (0 8 24 rgba(0,12,48,0.12)) ; aucune ombre sur le logo.
- **Mouvement** : 150 à 250 ms, courbes douces ; désactivé si « réduire les animations » est actif.


### 3.4 Composants

| Composant | Variantes et états | Règles |
|---|---|---|
| Bouton | Principal jaune, secondaire contour, discret, danger ; états normal, survol, appui, désactivé, chargement | Un seul principal par écran ; libellé verbe + objet ; hauteur 48 px |
| Champ de saisie | Texte, téléphone (+241), date, sélection ; états neutre, focus, erreur, succès | Libellé toujours visible, aide sous le champ, erreur en texte et icône |
| Code à 6 chiffres | Six cases, collage automatique, lecture du SMS si supporté | Chiffres au clavier numérique ; renvoi après 30 s |
| Carte événement | Standard, à la une, complet, bientôt, clos | Date, lieu, sport, prix à partir de, jauge de places |
| Badge de statut | Brouillon, à payer, payée, en vérification, refusée, validée, présent, expirée, annulée | Couleur + icône + texte (jamais la couleur seule) |
| Jauge de places | Normale, presque complète, complète | Chiffres issus de la base, jamais inventés |
| Barre de progression | Étapes numérotées de l’inscription | Étape courante annoncée aux lecteurs d’écran |
| Téléversement | Vide, aperçu, envoi, erreur, validé | Prise de photo directe ; compression ; conseils de cadrage |
| Tableau de données | Tri, filtres, sélection, action en lot | Sur mobile : cartes empilées |
| Alerte et toast | Info, succès, avertissement, erreur | Rôle ARIA adapté ; ne disparaît pas seule si elle contient une action |
| Modale et tiroir | Confirmation, détails | Piège de focus, fermeture à la touche Échap |
| Résultat de scan | Valide (vert), déjà utilisé (rouge), invalide (rouge), en attente (orange) | Plein écran, icône géante, texte, vibration et son |
| Jauge de risque | Matrice 5 × 5 | Couleur + score numérique |
| Compteur animé | Inscrits, clubs, événements | Valeur finale lisible sans animation |


---

## 4. Navigation et architecture de l’information

![Plan de la plateforme](diagrammes/ux_sitemap.png)

*Plan de la plateforme*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
flowchart TD
  A["Public"] --> A1["S01 Accueil"]
  A --> A2["S02 Événements"]
  A2 --> A3["S03 Page événement"]
  A3 --> B["Inscription"]
  B --> B1["S04 Connexion"]
  B1 --> B2["S05 Profil"]
  B2 --> B3["S06 Catégorie"]
  B3 --> B4["S11 Documents"]
  B4 --> B5["S07 Paiement"]
  B5 --> B6["S08 Suivi"]
  B6 --> B7["S09 Billet QR"]
  B7 --> C["S10 Espace participant"]
  D["Back-office"] --> D1["S12 Tableau de bord"]
  D1 --> D2["S13 Vérification"]
  D2 --> D3["S14 Dossier"]
  D1 --> D4["S15 Paiements"]
  D1 --> D5["S16 Participants"]
  D1 --> D6["S17 Risques"]
  D1 --> D7["S18 Communication"]
  D1 --> D8["S19 Planning"]
  D --> D9["S20 Création d'événement"]
  D --> D10["S23 Tiers"]
  D --> D11["S24 Administration"]
  E["Accueil jour J"] --> E1["S21 Scan"]
  E1 --> E2["S22 Recherche et régularisation"]
```

</details>

- **Public** : barre supérieure (logo, Événements, Comment ça marche, FAQ, Contact, Se connecter).
- **Participant sur mobile** : barre inférieure à 3 entrées (Événements, Mes inscriptions, Profil).
- **Back-office** : menu latéral sur bureau (replié en icônes sur tablette), menu en tiroir sur mobile ; les entrées dépendent du rôle.
- **Accueil** : mode plein écran, deux onglets (Scanner, Rechercher), indicateur de réseau et de synchronisation toujours visible.


---

## 5. Catalogue des écrans

Vingt-quatre écrans sont maquettés dans la maquette HTML. Les numéros sont identiques dans le cahier des charges.

| ID | Écran | Acteur | Objectif | Éléments clés |
|---|---|---|---|---|
| S01 | Accueil | Visiteur | Donner envie et orienter | Hero, compteurs, 3 étapes, prochains événements, partenaires, contact |
| S02 | Liste des événements | Visiteur | Trouver son événement | Filtres, cartes événement, badges de statut |
| S03 | Page événement | Visiteur | Informer et convertir | Infos clés, catégories, tarifs, jauge, programme, FAQ, bouton S’inscrire |
| S04 | Connexion par téléphone | Participant, parent | Créer ou ouvrir son compte | Champ +241, code à 6 chiffres, renvoi du code |
| S05 | Profil du participant | Participant, parent | Identifier la personne à inscrire | Choix adulte ou enfant, identité, naissance, urgence |
| S06 | Catégorie et récapitulatif | Participant, parent | Valider le choix | Catégorie calculée, tarif, règlement, total |
| S07 | Paiement | Participant, parent | Choisir le mode de paiement | Airtel Money, Moov Money, guichet, décompte de 15 minutes |
| S08 | Suivi du paiement | Participant, parent | Rassurer pendant l’attente | Étapes animées, succès, échec, expiration, reprise |
| S09 | Billet QR | Participant, parent | Fournir la preuve d’entrée | QR, statut, informations pratiques, ajout à l’écran d’accueil |
| S10 | Espace participant | Participant, parent, coach | Suivre ses dossiers | Inscriptions, statuts, billets, équipe (V1), demande d’annulation |
| S11 | Documents et consentements | Participant, parent | Fournir les pièces | Dépôt photo, aperçu, liste de pièces, consentement parental |
| S12 | Tableau de bord événement | Opérations, Gestionnaire | Piloter | Indicateurs, courbe, liste À traiter, alertes |
| S13 | File de vérification | Vérificateur | Traiter vite | Liste triée, filtres, temps d’attente |
| S14 | Détail du dossier | Vérificateur | Décider avec certitude | Visionneuse, liste de contrôle, âge calculé, motifs de refus |
| S15 | Paiements et caisse | Finance | Rapprocher et rembourser | Tableau des transactions, écarts, remboursement, export |
| S16 | Participants | Opérations, Gestionnaire | Consulter et exporter | Tableau filtrable, recherche, export, feuille d’émargement |
| S17 | Registre de risques | Opérations | Anticiper les failles | Matrice thermique, liste, plans B, responsables |
| S18 | Communication | Communication, Opérations | Informer les bons publics | Modèles, segments, aperçu, estimation du coût (V1) |
| S19 | Planning et logistique | Opérations | Organiser le jour J | Calendrier des matchs, check-lists, ressources (V1) |
| S20 | Création d’événement | Gestionnaire | Publier sans développeur | Assistant en 3 étapes avec aperçu en direct |
| S21 | Accueil : scan | Agent d’accueil | Faire entrer vite | Caméra, résultat plein écran, compteurs, état du réseau |
| S22 | Accueil : recherche et régularisation | Agent d’accueil | Gérer les exceptions | Recherche, encaissement espèces, file à régulariser, synchronisation |
| S23 | Organisateurs tiers | Admin | Ouvrir la plateforme (V2) | Demandes, contrat, commission, reversements |
| S24 | Administration et audit | Admin | Contrôler | Utilisateurs, rôles, journal d’audit, paramètres |


---

## 6. Spécification des écrans clés


### S01 Accueil

- **Hero** : fond dégradé bleu nuit, anneau or autour d’une photo réelle, titre en capitales italiques, paragraphe de 2 lignes, bouton jaune « Voir les événements » et lien secondaire « Comment ça marche ».
- **Compteurs** : inscrits, clubs, événements (valeurs réelles uniquement).
- **Comment ça marche** : trois étapes (Choisis, Inscris-toi, Reçois ton billet) avec icônes.
- **Prochains événements** : trois cartes maximum, puis lien « Tous les événements ».
- **Confiance** : partenaires, contact officiel (sporting241contact@gmail.com, +241 62 97 86 04), mentions légales.
- **États** : aucun événement ouvert → message « Prochaine date bientôt » et formulaire de rappel par téléphone.


### S03 Page événement

- En-tête : nom, sport, date, lieu avec itinéraire, statut.
- Bandeau d’action collé en bas sur mobile : prix à partir de, places restantes, bouton « S’inscrire ».
- Sections : catégories et tarifs, documents requis, programme, règlement, FAQ, partenaires.
- États : ouvert, presque complet, complet (liste d’attente, V1), clos.


### S05 à S11 Parcours d’inscription

- Une seule question principale par écran, barre de progression en 4 étapes, bouton « Retour » toujours disponible.
- Brouillon enregistré à chaque étape ; si la connexion coupe, message rassurant et reprise automatique.
- Mineur : bascule claire « Je m’inscris » ou « J’inscris mon enfant » ; explications simples du rôle du parent et des consentements.
- Catégorie : calculée et affichée avec la raison (« Né en 2012, catégorie U13 à U15 »). Si aucune catégorie ne convient : alternative proposée.
- Documents : prise de photo directe, conseils de cadrage (bien éclairé, sans reflet), aperçu et possibilité de reprendre.
- Paiement : total affiché avant tout, décompte de la réservation, aucun champ superflu.


### S08 Suivi du paiement

| État | Message | Action |
|---|---|---|
| En attente | Confirme le paiement sur ton téléphone. Cela peut prendre une minute. | Aucune ; bouton « Changer de mode » |
| Confirmé | Paiement reçu. Ton billet est prêt. | Voir mon billet |
| Refusé | Le paiement n’a pas abouti. Vérifie ton solde et réessaie. | Réessayer ; contacter l’aide |
| Expiré | Le délai est dépassé. Ta place n’est plus réservée. | Reprendre l’inscription |
| Incertain | Nous vérifions ton paiement. Tu seras prévenu par SMS. | Aucune ; ne pas repayer |


### S13 et S14 Vérification de documents

- Liste triée par ancienneté, filtres par catégorie et statut, minuteur d’attente.
- Visionneuse : zoom, rotation, comparaison côte à côte avec les informations déclarées ; âge calculé et alerte d’écart.
- Liste de contrôle (document lisible, nom conforme, date conforme, signature du parent).
- Décision en un geste : Valider, ou Refuser avec motif prédéfini et commentaire facultatif.


### S21 Accueil : scan

- Plein écran, caméra en haut, résultat en bas ; contraste maximal.
- Résultat : fond vert (valide), rouge (déjà utilisé ou invalide), orange (en attente de régularisation) ; icône géante, nom, catégorie, heure du premier passage en cas de doublon.
- Retour sonore et vibration ; détail du participant accessible d’un geste.
- Indicateur permanent : en ligne, hors ligne, nombre de scans en attente de synchronisation.


### S12 Tableau de bord événement

- Rangée de 4 indicateurs (inscrits, payés, documents à valider, places restantes) ; courbe d’inscriptions par jour ; répartition par catégorie.
- Liste « À traiter » classée par urgence avec lien direct vers l’écran concerné.
- Alertes de risque (paiements sous 80 %, dossiers à J-3).


---

## 7. Accessibilité (WCAG 2.1 AA)

| Exigence | Mise en œuvre |
|---|---|
| **Contraste** | 4,5:1 pour le texte, 3:1 pour les composants ; vérification automatique à chaque version |
| **Clavier** | Tout est utilisable au clavier ; focus visible (anneau or de 3 px) ; ordre logique |
| **Lecteurs d’écran** | Repères sémantiques, libellés, annonces des changements d’état (paiement, scan) via régions vivantes |
| **Cibles tactiles** | 44 px minimum, espacement suffisant |
| **Texte** | Agrandissement jusqu’à 200 % sans perte ; corps 16 px minimum |
| **Couleur** | Jamais la seule information : statuts avec icône et texte |
| **Mouvement** | Animations désactivées si le système le demande ; aucun clignotement |
| **Formulaires** | Libellés visibles, erreurs expliquées en texte, autocomplétion activée |
| **Langage** | Phrases courtes, vocabulaire courant, lisible pour les jeunes et les parents |


---

## 8. Ton et rédaction

| Public | Registre | Exemple |
|---|---|---|
| Jeunes participants | Tutoiement, phrases courtes, énergique, sans émoji | Ton billet est prêt. Rendez-vous samedi à 8 h. |
| Parents et partenaires | Vouvoiement, posé, précis | L’inscription de votre enfant est enregistrée. Merci de déposer l’autorisation parentale. |
| Équipe interne | Direct, opérationnel | 3 dossiers à valider avant midi. |

- Formats : « 5 000 FCFA », « samedi 5 décembre 2026 », « Weekend Cup 2026 ».
- Les erreurs disent ce qui s’est passé et quoi faire. Jamais de reproche à l’utilisateur.
- Aucun émoji dans l’interface, conformément à la charte.


---

## 9. Micro-interactions et états

| Moment | Comportement |
|---|---|
| Chargement | Squelettes de la forme du contenu ; texte lisible avant les images |
| Succès de paiement | Coche animée courte, puis billet ; version sans animation si demandé |
| Scan valide | Flash vert, vibration courte, son aigu ; invalide : flash rouge, vibration double, son grave |
| Hors ligne | Bandeau discret « Hors ligne : tes actions sont enregistrées » ; synchronisation visible au retour du réseau |
| Erreur serveur | Message humain, bouton « Réessayer », identifiant d’incident pour le support |
| Liste vide | Illustration sobre et prochaine action proposée |


---

## 10. Livraison design et prochaines étapes

- **Maquette HTML** livrée avec cette fiche : 24 écrans interactifs, sélecteur de rôle, aperçu mobile, bureau, notes de conception par écran.
- **Tokens** : variables CSS reprises telles quelles dans Tailwind.
- **Éléments à fournir** : photos réelles de l’organisation, version vectorielle du logo, partenaires autorisés, texte légal.
- **Tests utilisateurs** : 5 parents et 5 jeunes sur la maquette avant développement (parcours P1, P2 et P4) ; 3 agents d’accueil sur S21 en conditions réelles.
- **Décisions à valider** : couleurs d’erreur et d’alerte, slogan du héro, ordre des étapes d’inscription.


---
*Sporting 241 – Event Sport – Fiche design UX/UI – v1.0 – 2 décembre 2026*
