<p align="center"><img src="assets/logo_sporting241.png" alt="Sporting 241" width="120"></p>

# Cahier des charges fonctionnel

**Plateforme Event Sport**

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

- [1. Présentation du projet](#1-présentation-du-projet)
- [2. Acteurs, rôles et permissions](#2-acteurs-rôles-et-permissions)
- [3. Parcours utilisateurs clés](#3-parcours-utilisateurs-clés)
- [4. Spécifications fonctionnelles par module](#4-spécifications-fonctionnelles-par-module)
- [5. Règles de gestion](#5-règles-de-gestion)
- [6. Statuts et cycles de vie](#6-statuts-et-cycles-de-vie)
- [7. Notifications et messages](#7-notifications-et-messages)
- [8. Exigences non fonctionnelles](#8-exigences-non-fonctionnelles)
- [9. Exigences de données et de conformité](#9-exigences-de-données-et-de-conformité)
- [10. Indicateurs de succès](#10-indicateurs-de-succès)
- [11. User stories et critères d’acceptation](#11-user-stories-et-critères-dacceptation)
- [12. Livraison du MVP](#12-livraison-du-mvp)
- [13. Risques majeurs du projet](#13-risques-majeurs-du-projet)
- [14. Annexes](#14-annexes)


---

## 1. Présentation du projet


### 1.1 Contexte

**Sporting 241** est une agence de développement sportif gabonaise. Elle utilise le sport comme outil d’éducation, d’opportunités et d’autonomie économique, pour les enfants comme pour les athlètes adultes. Sa signature : « Le sport au service de la jeunesse gabonaise ».

L’entreprise a démarré ses activités en 2026 avec un premier club (Big Man TKD) et un premier événement football, la **Weekend Cup 2026** : chaque week-end du 5 au 27 décembre 2026, à Libreville, avec un objectif de 100 joueurs et une inscription à 5 000 FCFA. Ces éléments sont ceux de la charte graphique et des supports de campagne ; ils sont à confirmer par la Direction des opérations avant toute publication dans la plateforme.

Event Sport est la **première solution numérique** de Sporting 241. Elle sert d’abord les événements de l’entreprise (Weekend Cup, Slide Cup, And 1, futurs événements), puis s’ouvrira à d’autres organisateurs contre une commission.


### 1.2 Problème à résoudre

| Aujourd’hui (processus manuel) | Conséquence | Ce que la plateforme change |
|---|---|---|
| Inscriptions par messages WhatsApp, appels ou papier | Doublons, informations incomplètes, liste dispersée | Un formulaire unique, une base unique, des champs obligatoires contrôlés |
| Paiements reçus en Mobile Money ou en espèces, pointés à la main | Erreurs de rapprochement, litiges, temps perdu | Paiement en ligne avec confirmation automatique et journal des transactions |
| Âge vérifié à l’arrivée, sur papier | Joueurs refusés au dernier moment, catégories faussées, risque pour les mineurs | Documents déposés en ligne, âge calculé, validation avant le jour J |
| Plannings et listes faits dans des tableurs | Conflits de terrains, équipes mal informées | Planning contrôlé (conflits détectés) et diffusion automatique |
| Imprévus découverts le jour même | Retards, tensions, image de marque abîmée | Registre de risques, plans B, check-lists, indicateurs d’alerte |
| Aucun chiffre fiable après l’événement | Pas d’apprentissage, pas d’argument pour les sponsors | Tableaux de bord et rapport automatique après chaque événement |


### 1.3 Vision et objectifs

> **Vision**
> Faire d’Event Sport l’outil de référence pour organiser un événement sportif de bout en bout au Gabon : simple pour les jeunes et les parents, fiable pour les organisateurs, utilisable avec une connexion faible.

| Objectif | Indicateur | Cible MVP |
|---|---|---|
| Digitaliser l’organisation de bout en bout | Part des inscriptions faites en ligne | ≥ 80 % des inscrits d’un événement |
| Réduire les imprévus | Incidents critiques le jour J | 0 incident critique ; tout risque coté ≥ 15 a un plan B |
| Faciliter l’enregistrement et la vérification des documents | Dossiers validés avant le jour J | ≥ 95 % à J-2 |
| Faciliter l’accueil | Temps de passage à l’entrée | ≤ 5 secondes par personne |
| Tester en conditions réelles puis ouvrir à d’autres organisateurs | Événements gérés / organisateurs tiers actifs | 2 événements propres, puis 1 organisateur tiers pilote |
| Créer une source de revenus | Commission sur les événements tiers | Modèle validé (voir document 04) |


### 1.4 Périmètre

| Dans le périmètre du MVP | Hors périmètre du MVP (versions suivantes) |
|---|---|
| • Vitrine publique et catalogue d’événements<br>• Inscription individuelle et d’un mineur par son parent<br>• Paiement Mobile Money et espèces au guichet<br>• Dépôt et validation des documents (âge)<br>• Billet QR et contrôle d’accès hors connexion<br>• Tableau de bord, exports, feuilles d’émargement<br>• Notifications SMS et e-mail<br>• Registre de risques de base<br>• Administration, rôles, journal d’audit | • Planning automatique, poules, classements (V1)<br>• Logistique complète, budget, bénévoles (V1)<br>• Plans B activables, alertes automatiques (V1)<br>• Inscription d’équipe complète, liste d’attente (V1)<br>• Organisateurs tiers, commissions, reversements (V2)<br>• Paiement par carte bancaire (V2)<br>• Phases finales automatiques, feuille de match (V2)<br>• Application mobile native (non prévue : la PWA suffit)<br>• Objets connectés et matériel (autre filiale) |

> **Précision sur les délais**
> La Weekend Cup commence le 5 décembre 2026, soit dans quelques jours. Aucune plateforme complète ne sera prête à cette date. Le plan réaliste (document 07) prévoit un **plan B immédiat** (formulaire et tableur) pour le premier week-end, puis la mise en service progressive du MVP sur les week-ends suivants.


### 1.5 Parties prenantes et utilisateurs

| Acteur | Rôle dans le projet | Attentes principales |
|---|---|---|
| Gérant (EKOGHE MENGUE Lucas) | Décideur, sponsor du projet | Visibilité sur les inscrits et les recettes ; image professionnelle ; revenus futurs |
| Direction des opérations | Utilisateur principal du back-office | Moins d’imprévus ; listes fiables ; planning et logistique maîtrisés |
| Direction administrative et financière | Suivi des paiements et remboursements | Rapprochement fiable ; exports comptables ; traçabilité |
| Direction marketing et communication | Promotion et messages | Pages partageables ; envois groupés ; chiffres pour les sponsors |
| Direction technique | Conception, développement, exploitation | Périmètre clair ; décisions rapides ; accès aux comptes de l’entreprise |
| Participants (jeunes et adultes) | Utilisateurs finaux | S’inscrire vite depuis un téléphone ; payer en Mobile Money ; recevoir un billet |
| Parents et tuteurs | Responsables légaux des mineurs | Sécurité, transparence, consentement clair, preuve de paiement |
| Coachs et responsables d’équipe | Inscrivent des groupes | Gagner du temps ; suivre les dossiers de leurs joueurs |
| Agents d’accueil | Contrôle à l’entrée le jour J | Scanner vite, même sans réseau ; savoir quoi faire en cas de problème |
| Fédérations, clubs, organisateurs tiers | Futurs clients (V2) | Un outil prêt à l’emploi, des reversements clairs |
| Sponsors et partenaires | Financeurs (V2) | Chiffres d’audience et d’impact |


### 1.6 Contraintes

- **Connexion variable** : conception hors ligne en priorité, pages légères, reprise automatique après coupure.
- **Mobile Money** : le paiement doit passer par les opérateurs locaux ; la couverture exacte des agrégateurs est à confirmer (voir document 02, section 7).
- **Smartphones d’entrée de gamme** : Android 8 et plus, écrans de 360 px de large, mémoire limitée.
- **Mineurs** : consentement parental, données minimales, accès restreint aux documents (voir document 08).
- **Entreprise en cours de légalisation** : le compte marchand et certains contrats demandent des documents officiels (RCCM, NIF) attendus en décembre 2026.
- **Ressources** : une direction technique réduite ; les choix privilégient des services gérés, peu coûteux et simples à exploiter.
- **Charte graphique** : le logo, les couleurs, la police Poppins et les règles de rédaction de la charte v1.0 sont obligatoires.


### 1.7 Hypothèses et dépendances à confirmer

| N° | Hypothèse / dépendance | Décideur | Échéance conseillée |
|---|---|---|---|
| H1 | Un compte marchand Mobile Money (via un agrégateur ou en direct) peut être ouvert avant la mise en service du paiement | Gérant + Finance | Démarche à lancer dès J0 |
| H2 | Un numéro WhatsApp Business et un fournisseur SMS sont disponibles pour les notifications | Marketing + Technique | J+7 |
| H3 | La Direction des opérations valide les catégories d’âge (définition exacte) et les documents exigés par catégorie | Opérations | J+3 |
| H4 | La politique de remboursement et le règlement de l’événement sont rédigés | Gérant + Finance | J+10 |
| H5 | Les comptes (hébergement, domaine, SMS, paiement) sont ouverts au nom de l’entreprise | Gérant | J+3 |
| H6 | Les textes légaux (mentions, politique de données, CGU) sont relus par un juriste | Gérant | Avant mise en production |
| H7 | Un site de test (répétition) est disponible : club Big Man TKD ou premier week-end de la Weekend Cup | Opérations | J+14 |


### 1.8 Glossaire

| Terme | Définition |
|---|---|
| **Événement** | Compétition ou manifestation sportive ouverte à l’inscription (ex. Weekend Cup 2026) |
| **Session** | Journée ou créneau d’un événement (ex. un week-end de la Weekend Cup) |
| **Catégorie** | Groupe de participants défini par âge, sexe et niveau (ex. U15 garçons) |
| **Inscription** | Dossier d’un participant pour un événement, avec un statut |
| **Billet** | Preuve d’inscription valide, portant un QR code signé |
| **PWA** | Application web installable sur téléphone, utilisable avec ou sans réseau |
| **Mobile Money** | Paiement par portefeuille mobile des opérateurs (Airtel Money, Moov Money) |
| **Agrégateur** | Service qui relie une application à plusieurs opérateurs de paiement par une seule interface |
| **Check-in** | Enregistrement de l’arrivée d’un participant, par scan du QR code |
| **Plan B** | Procédure de remplacement prévue à l’avance pour un risque identifié |
| **RBAC** | Contrôle d’accès par rôles : chaque utilisateur ne voit que ce que son rôle permet |
| **MVP** | Version minimale utilisable en conditions réelles, destinée à apprendre vite |


---

## 2. Acteurs, rôles et permissions

Chaque utilisateur reçoit un ou plusieurs rôles, attribués **par organisation et par événement**. Le principe est le moindre privilège : un rôle ne donne accès qu’à ce dont il a besoin.

| Rôle | Périmètre | Peut faire | Ne peut pas faire |
|---|---|---|---|
| **Visiteur** | Public | Consulter les événements, les règlements et les tarifs | S’inscrire sans compte (V1 : parcours express) |
| **Participant** | Son compte | S’inscrire, payer, déposer ses documents, voir et télécharger son billet, annuler selon la politique | Voir les autres participants |
| **Parent / tuteur** | Ses enfants liés | Tout ce que fait un participant pour ses enfants ; donner et retirer les consentements | Voir les dossiers d’autres familles |
| **Coach / responsable d’équipe** | Son équipe | Créer une équipe, inviter ou saisir des joueurs, suivre l’état des dossiers de l’équipe | Voir les documents des joueurs (seulement l’état) |
| **Agent d’accueil** | Un événement, le jour J | Scanner, rechercher, régulariser un dossier, signaler un incident | Modifier une inscription, voir les documents, rembourser |
| **Gestionnaire d’événement (Opérations)** | Un événement | Créer et configurer l’événement, gérer les inscriptions, le planning, la logistique, les risques | Rembourser, voir les documents (sauf rôle ajouté) |
| **Vérificateur de documents** | Un événement | Voir les documents, valider ou refuser avec motif | Modifier les prix, voir les montants globaux |
| **Finance** | Une organisation | Voir les paiements, rapprocher, rembourser, exporter, gérer les reversements | Voir les documents, modifier le planning |
| **Communication (Marketing)** | Une organisation | Publier les pages, rédiger et envoyer les messages, voir les statistiques agrégées | Voir les documents et les données bancaires |
| **Organisateur tiers (administrateur)** | Sa propre organisation (V2) | Tout ce que fait un gestionnaire, sur ses événements uniquement | Voir les données d’une autre organisation |
| **Administrateur de la plateforme (Direction technique)** | Plateforme | Gérer les utilisateurs, les rôles, les paramètres, la supervision, le journal d’audit | Voir les documents (accès journalisé, sur demande motivée) |


#### Matrice des permissions par ressource

| Ressource | Particip. | Parent | Coach | Agent | Opér. | Vérif. | Finance | Comm. | Admin |
|---|---|---|---|---|---|---|---|---|---|
| Événement (lecture) | L | L | L | L | LE | L | L | LE* | LE |
| Inscriptions | Siennes | Enfants | Équipe (état) | L (jour J) | LE | L | L | Stats | LE |
| Documents | Siens | Enfants | — | — | — | LE | — | — | Sur demande |
| Paiements | Siens | Enfants | — | Encaisse espèces | L | — | LE | — | L |
| Billets / scans | Siens | Enfants | Équipe | LE | L | — | L | — | L |
| Planning | L | L | L | L | LE | — | — | L | LE |
| Logistique et risques | — | — | — | — | LE | — | L | — | LE |
| Messages | Reçoit | Reçoit | Reçoit | — | LE | — | — | LE | LE |
| Journal d’audit | — | — | — | — | — | — | L | — | L |
| Paramètres | — | — | — | — | — | — | LE (frais) | — | LE |

L = lecture ; E = écriture ; * = pages et textes publics seulement. Les droits réels sont appliqués côté base de données (politiques RLS, voir document 02).


---

## 3. Parcours utilisateurs clés

Neuf parcours structurent la plateforme. Chacun est maquetté dans la maquette HTML (écrans S01 à S24, document 03).

| N° | Parcours | Acteur | Étapes principales | Écrans |
|---|---|---|---|---|
| P1 | S’inscrire à un événement (adulte) | Participant | Choisir l’événement → créer son compte par téléphone → profil → catégorie → documents → paiement → billet QR | S01 à S11 |
| P2 | Inscrire un mineur | Parent / tuteur | Date de naissance < 18 ans → compte parent → consentement → documents du parent et de l’enfant → paiement → billet | S04 à S11 |
| P3 | Inscrire une équipe | Coach | Créer l’équipe → inviter les joueurs → suivre les dossiers → paiement groupé ou individuel (V1) | S10 |
| P4 | Payer en Mobile Money, et reprendre après un échec | Participant | Choisir l’opérateur → saisir le numéro → confirmer sur le téléphone → attente → succès, refus ou expiration → reprise | S07, S08 |
| P5 | Vérifier les documents | Vérificateur | Ouvrir la file → contrôler l’identité et l’âge → valider ou refuser avec motif → notification automatique | S13, S14 |
| P6 | Créer et publier un événement | Gestionnaire | Infos → catégories et tarifs → documents et règlement → aperçu → publication | S20 |
| P7 | Accueillir le jour J, avec ou sans réseau | Agent d’accueil | Précharger la liste → scanner → résultat visuel → régulariser ou recevoir un incident → synchroniser | S21, S22 |
| P8 | Annuler et rembourser | Participant, Finance | Demande → validation selon la politique → remboursement → confirmation | S10, S15 |
| P9 | Intégrer un organisateur tiers | Admin, organisateur tiers | Demande → vérification → contrat → paramétrage commission → premier événement (V2) | S23 |

![Parcours d’inscription d’un mineur (P2)](diagrammes/cdc_parcours_mineur.png)

*Parcours d’inscription d’un mineur (P2)*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
flowchart TD
  A["Début de l'inscription"] --> B{"Date de naissance"}
  B -->|"18 ans ou plus"| C["Parcours adulte"]
  B -->|"Moins de 18 ans"| D["Compte parent ou tuteur requis"]
  D --> E["Identité du parent + téléphone vérifié par code"]
  E --> F["Consentement parental et droit à l'image"]
  F --> G["Documents : acte de naissance + pièce du parent"]
  C --> H["Catégorie proposée selon l'âge"]
  G --> H
  H --> I["Paiement"]
  I --> J{"Documents validés ?"}
  J -->|"Oui"| K["Billet QR actif"]
  J -->|"Non"| L["Billet en attente + relance automatique"]
```

</details>


---

## 4. Spécifications fonctionnelles par module

Quinze modules couvrent la plateforme. La colonne **Priorité** indique la version de livraison : **MVP** (releases R1 et R2), **V1** (release R3) et **V2** (release R4 et suivantes). Le détail du calendrier est dans le document 07.


### M01 Comptes et authentification

**Objectif.** Permettre à chacun de créer un compte simplement, avec un téléphone, sans mot de passe à retenir.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M01-01 | Création de compte par téléphone | Numéro à 8 chiffres (indicatif +241) vérifié par un code à 6 chiffres envoyé par SMS ou WhatsApp. L’e-mail est facultatif. | MVP |
| M01-02 | Connexion sans mot de passe | Code à usage unique ; session conservée 30 jours sur l’appareil ; déconnexion possible depuis tous les appareils. | MVP |
| M01-03 | Profil | Nom, prénom, date de naissance, sexe (pour les catégories), ville, contact d’urgence, photo facultative. | MVP |
| M01-04 | Compte parent ou tuteur | Un parent lie un ou plusieurs enfants à son compte ; l’enfant mineur n’a pas de connexion propre. | MVP |
| M01-05 | Rôles et permissions | Rôles par organisation et par événement (section 2), appliqués côté serveur et base de données. | MVP |
| M01-06 | Authentification renforcée du back-office | E-mail, mot de passe et second facteur (application d’authentification) pour Admin, Finance et Gestionnaire. | MVP |
| M01-07 | Protection contre les abus | Verrouillage après 5 codes faux ; maximum 3 envois de code par heure et par numéro ; détection d’automatisation. | MVP |
| M01-08 | Parcours express sans compte préalable | Le compte est créé automatiquement en fin de parcours d’inscription. | V1 |
| M01-09 | Suppression et anonymisation du compte | Demande depuis le profil ; traitement sous 30 jours (en MVP : par demande manuelle à l’administrateur). | V1 |


### M02 Vitrine publique et catalogue d’événements

**Objectif.** Donner envie de s’inscrire, rassurer, et rendre l’information claire en trois secondes.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M02-01 | Page d’accueil | Hero (titre en capitales italiques, appel à l’action unique), compteurs animés (inscrits, clubs, événements), comment ça marche en 3 étapes, prochains événements, partenaires, contact officiel. | MVP |
| M02-02 | Liste des événements et filtres | Filtres : sport, date, catégorie d’âge, ville, statut (ouvert, complet, bientôt, clos) ; recherche par nom. | MVP |
| M02-03 | Page événement | Description, dates et sessions, lieu avec itinéraire, catégories et tarifs, places restantes, règlement, documents requis, FAQ, programme, partenaires, bouton S’inscrire. | MVP |
| M02-04 | Partage | Lien court, aperçu enrichi (image, titre, date) pour WhatsApp et réseaux, bouton « Partager sur WhatsApp ». | MVP |
| M02-05 | Urgence et rareté honnêtes | Compte à rebours de la date limite et jauge de places ; aucune fausse rareté (les chiffres viennent de la base). | MVP |
| M02-06 | États complet et clos | Complet : inscription en liste d’attente ; clos : message clair et prochain événement proposé. | MVP |
| M02-07 | Version légère | Images WebP, polices allégées, aucune vidéo lue automatiquement, texte lisible avant le chargement des images. | MVP |
| M02-08 | Référencement de base | Titres, descriptions, plan du site, données structurées « Event ». | V1 |
| M02-09 | Résultats et classements publics | Pages de résultats par catégorie (alimentées par le module M09). | V1 |
| M02-10 | Pages club et organisateur | Profil public avec ses événements. | V2 |


### M03 Gestion d’événement (back-office)

**Objectif.** Permettre à la Direction des opérations de créer et paramétrer un événement sans développeur.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M03-01 | Création assistée | Assistant en 3 étapes (informations, catégories et tarifs, documents et règlement) avec aperçu en direct. | MVP |
| M03-02 | Paramètres généraux | Nom, sport, dates, lieu, description, visuel, visibilité (brouillon, public, privé sur invitation). | MVP |
| M03-03 | Catégories, quotas et tarifs | Par catégorie : âge minimum et maximum, sexe, niveau, quota, prix, date limite, tarif équipe. | MVP |
| M03-04 | Règle d’âge | Date de référence au choix : date de la première rencontre ou 1er janvier de l’année. | MVP |
| M03-05 | Documents requis | Liste des pièces exigées par catégorie (identité ou acte de naissance, autorisation parentale, certificat médical, photo). | MVP |
| M03-06 | Règlement et clauses | Modèle de règlement avec acceptation obligatoire horodatée. | MVP |
| M03-07 | Ouverture et clôture automatiques | Dates et heures au fuseau Africa/Libreville ; dérogation tracée. | MVP |
| M03-08 | Équipe organisatrice | Affecter les rôles (Opérations, Finance, Vérificateur, Communication, Accueil) à des personnes. | MVP |
| M03-09 | Champs personnalisés | Taille de maillot, poste, club d’origine, allergies, etc. (en MVP : 5 champs standards). | V1 |
| M03-10 | Événements en plusieurs sessions | Plusieurs week-ends ou jours rattachés à un seul événement, avec billet par session. | V1 |
| M03-11 | Codes promo | Remises par code, par club ou par date. | V1 |
| M03-12 | Clonage et archivage | Dupliquer un événement passé ; archiver sans perdre les données. | V1 |


### M04 Inscription

**Objectif.** Rendre l’inscription courte, claire et sûre, sur téléphone, y compris pour un mineur.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M04-01 | Parcours en 4 étapes | Profil, catégorie, documents, récapitulatif et paiement ; barre de progression ; brouillon enregistré automatiquement. | MVP |
| M04-02 | Inscription d’un adulte | Parcours direct avec contrôle des champs en temps réel. | MVP |
| M04-03 | Inscription d’un mineur | Parcours via le parent ou tuteur : identité vérifiée par code, consentements, documents (voir diagramme section 3). | MVP |
| M04-04 | Catégorie proposée automatiquement | Calcul à partir de la date de naissance ; blocage clair si aucune catégorie ne convient, avec alternative proposée. | MVP |
| M04-05 | Réservation temporaire de place | La place est bloquée 15 minutes pendant le paiement, avec décompte visible. | MVP |
| M04-06 | Détection de doublons | Alerte si même nom, date de naissance et téléphone existent déjà pour l’événement. | MVP |
| M04-07 | Inscription assistée au guichet | Un agent saisit pour une personne sans smartphone, encaisse en espèces, remet un reçu et un billet imprimé. | MVP |
| M04-08 | Acceptations horodatées | Règlement, conditions d’utilisation, information sur les données, droit à l’image. | MVP |
| M04-09 | Inscription d’équipe | Un responsable crée l’équipe, invite ses joueurs par lien WhatsApp ou les saisit ; composition modifiable jusqu’à J-1 (en MVP : saisie en lot par l’organisateur). | V1 |
| M04-10 | Liste d’attente | Promotion automatique à la libération d’une place ; 12 heures pour payer. | V1 |
| M04-11 | Modification et annulation | Le participant modifie ses informations avant la clôture et demande une annulation selon la politique (en MVP : via le support). | V1 |
| M04-12 | Import en masse | Fichier CSV fourni par un club ou une école, avec contrôle d’erreurs. | V1 |


### M05 Paiement

**Objectif.** Encaisser de manière fiable avec les moyens utilisés au Gabon, et savoir à tout moment où est l’argent.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M05-01 | Paiement Mobile Money | Airtel Money et Moov Money, selon la couverture de l’agrégateur retenu : initiation, confirmation sur le téléphone, suivi d’état en direct. | MVP |
| M05-02 | Paiement espèces au guichet | La place est réservée ; un agent encaisse, saisit le montant et remet un reçu numéroté. | MVP |
| M05-03 | Confirmation automatique | Le paiement est confirmé par notification de l’agrégateur (webhook), de manière idempotente ; rapprochement manuel possible. | MVP |
| M05-04 | Reçu électronique | PDF avec numéro de reçu, montant, date, référence de transaction. | MVP |
| M05-05 | Frais de service | Paramètre : frais inclus dans le prix ou ajoutés ; affichage du total final avant paiement. | MVP |
| M05-06 | Journal des transactions et export | Toutes les tentatives, statuts, montants, références ; export CSV pour la comptabilité. | MVP |
| M05-07 | Alertes de paiement | Paiement bloqué plus de 30 minutes ; écart de montant ; pic d’échecs. | MVP |
| M05-08 | Remboursement | Total ou partiel, validé par Finance, par l’agrégateur ou en espèces ; trace complète. | V1 |
| M05-09 | Remises et gratuités | Codes promo, tarifs club, invitations. | V1 |
| M05-10 | Paiement par carte bancaire | Selon l’agrégateur retenu. | V2 |
| M05-11 | Paiement groupé et fractionné | Une équipe règle en une fois ; un participant règle en deux fois. | V2 |
| M05-12 | Reversements aux organisateurs tiers | Voir module M14. | V2 |


### M06 Documents et vérification d’âge

**Objectif.** Sécuriser l’âge et l’identité avant le jour J, sans exposer les données des mineurs.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M06-01 | Téléversement mobile | Photo, galerie ou PDF ; compression côté téléphone (cible 400 Ko) ; JPG, PNG ou PDF ; 10 Mo maximum avant compression. | MVP |
| M06-02 | Types de documents | Identité ou acte de naissance, autorisation parentale, certificat médical, photo d’identité, selon l’événement. | MVP |
| M06-03 | File de vérification | Visionneuse (zoom, rotation), liste de contrôle, décision Valider ou Refuser avec motif prédéfini. | MVP |
| M06-04 | Calcul de l’âge | Âge calculé à la date de référence ; alerte si l’âge déclaré et celui du document diffèrent. | MVP |
| M06-05 | Notification de rejet | Message clair avec le motif et un lien de nouveau dépôt. | MVP |
| M06-06 | Stockage privé | Espace chiffré non public, accès par rôle, liens signés valables 5 minutes, journal des consultations. | MVP |
| M06-07 | Suppression programmée | Suppression des fichiers 30 jours après l’événement ; la décision de validation est conservée. | MVP |
| M06-08 | Double validation | Second vérificateur pour les cas litigieux. | V1 |
| M06-09 | Pré-contrôle assisté | Détection de flou, d’orientation et de format (sans lecture automatique du contenu). | V1 |
| M06-10 | Réutilisation de documents | Un participant réutilise ses documents d’un événement à l’autre, avec son accord. | V2 |


### M07 Billets et QR code

**Objectif.** Fournir à chaque participant une preuve d’inscription simple, infalsifiable et utilisable sans réseau.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M07-01 | Génération du billet | Un billet par participant et par session, avec QR code signé (voir document 02, section 8). | MVP |
| M07-02 | Diffusion | Visible dans l’espace participant, envoyé par SMS ou WhatsApp (lien) et par e-mail ; téléchargeable en image ou PDF pour usage hors ligne. | MVP |
| M07-03 | Activation conditionnelle | Billet actif seulement si le paiement est confirmé et, si exigé, les documents validés ; sinon « en attente » avec raison affichée. | MVP |
| M07-04 | Usage unique par session | Le premier scan valide ; les suivants sont refusés avec l’heure et la porte du premier. | MVP |
| M07-05 | Réémission | Un nouveau QR remplace l’ancien, qui devient invalide. | MVP |
| M07-06 | Billet imprimé | Version papier au guichet pour les personnes sans smartphone. | MVP |
| M07-07 | Badge ou bracelet | QR imprimé sur badge pour les événements de plusieurs jours. | V1 |
| M07-08 | Transfert de billet | Changement de titulaire encadré. | V2 |


### M08 Contrôle d’accès du jour J (hors connexion)

**Objectif.** Faire entrer les participants vite et sans erreur, même sans internet.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M08-01 | Application d’accueil installable | PWA ; connexion de l’agent par code PIN ; fonctionne sans réseau après préchargement. | MVP |
| M08-02 | Scan du QR code | Résultat en moins d’une seconde : Valide, Déjà utilisé, Invalide, En attente, Mauvais événement ; signal visuel, sonore et vibration. | MVP |
| M08-03 | Recherche manuelle | Par nom, téléphone ou numéro de billet si le QR est illisible. | MVP |
| M08-04 | Préchargement et synchronisation | Liste chiffrée chargée la veille ; scans mis en file hors ligne et envoyés automatiquement au retour du réseau. | MVP |
| M08-05 | Gestion des doublons entre appareils | Après synchronisation, le plus ancien scan est retenu ; une alerte signale le conflit. | MVP |
| M08-06 | Compteurs en direct | Entrés et attendus, par catégorie, lorsque l’appareil est connecté. | MVP |
| M08-07 | Régularisation à l’entrée | Encaissement espèces ou document manquant : le dossier passe dans une file « à régulariser ». | MVP |
| M08-08 | Incidents d’accueil | Journal des incidents avec type, gravité et action (en MVP : note libre). | V1 |
| M08-09 | Multi-portes et mode kiosque | Plusieurs points d’entrée ; borne en libre-service. | V2 |
| M08-10 | Appel des équipes avant les matchs | Check-in par match. | V2 |


### M09 Planning et compétition

**Objectif.** Produire un planning sans conflit et le diffuser instantanément.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M09-01 | Terrains et créneaux | Définir les espaces, horaires, durées de match et temps de repos. | V1 |
| M09-02 | Poules et tirage | Tirage manuel puis aléatoire avec contraintes (clubs d’origine séparés). | V1 |
| M09-03 | Calendrier des matchs | Génération « tous contre tous » avec détection des conflits (même équipe, même terrain, repos minimal). | V1 |
| M09-04 | Publication et notifications | Planning public ; message automatique aux équipes concernées. | V1 |
| M09-05 | Résultats et classements | Saisie des scores, classement automatique (points, différence de buts, confrontation directe). | V1 |
| M09-06 | Modification du planning | Changement avec diffusion des mises à jour sous 10 minutes. | V1 |
| M09-07 | Planning du staff | Affectation par poste et créneau (voir M10). | V1 |
| M09-08 | Phases finales automatiques | Élimination directe, tableau de rencontres. | V2 |
| M09-09 | Feuille de match numérique | Pour l’arbitre : compositions, buts, cartons. | V2 |

Pour le MVP, le programme est publié sur la page événement (texte et fichier) et préparé hors plateforme par la Direction des opérations.


### M10 Logistique et ressources

**Objectif.** Avoir un seul endroit où voir ce qui est prêt et ce qui manque.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M10-01 | Check-lists par phase | Modèles de J-30 à J+7 ; assignation, échéance, statut, alertes. | V1 |
| M10-02 | Inventaire des ressources | Terrain, sonorisation, médailles, trophées, maillots, eau, secours : quantités requises, confirmées, manquantes. | V1 |
| M10-03 | Staff et bénévoles | Affectation par poste et créneau, contacts, présence. | V1 |
| M10-04 | Prestataires | Contacts, devis, statut, paiement. | V1 |
| M10-05 | Budget de l’événement | Dépenses prévues et réelles ; recettes alimentées par le module Paiement. | V1 |
| M10-06 | Autorisations et assurances | Suivi des pièces (lieu, assurance, secours, mairie). | V1 |
| M10-07 | Plan de site et urgences | Plan en image, zones, accès, numéros d’urgence. | V1 |


### M11 Gestion des risques et incidents

**Objectif.** Identifier à l’avance les failles possibles et savoir quoi faire quand elles surviennent.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M11-01 | Registre de risques | Initialisé depuis une bibliothèque d’environ 60 risques types (document 05) ; modifiable par événement. | MVP |
| M11-02 | Cotation et matrice | Probabilité × impact (1 à 5), matrice thermique, responsable, échéance, statut. | MVP |
| M11-03 | Plans B activables | Chaque risque critique a une procédure ; activation en un clic avec diffusion aux équipes. | V1 |
| M11-04 | Alertes automatiques | Indicateurs tirés de la plateforme : paiement sous 80 %, dossiers non validés à J-3, places vides, échec de synchronisation. | V1 |
| M11-05 | Journal d’incidents | Horodaté, avec gravité, action, clôture, personne responsable. | V1 |
| M11-06 | Revue avant événement | Revue J-7 et J-1 avec décision Go ou No-go signée. | V1 |
| M11-07 | Retour d’expérience | Rapport généré après l’événement ; la bibliothèque de risques est mise à jour. | V1 |


### M12 Communication et notifications

**Objectif.** Informer au bon moment, sur le bon canal, avec le bon ton.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M12-01 | Notifications transactionnelles | Confirmation d’inscription, paiement, billet, rejet de document, rappels J-3 et J-1, changement de planning. | MVP |
| M12-02 | Canaux et repli | SMS et e-mail en MVP ; WhatsApp par lien partagé ; WhatsApp Business ensuite, avec repli automatique vers le SMS. | MVP |
| M12-03 | Modèles de messages | Variables ({prénom}, {événement}, {date}) ; tutoiement pour les jeunes, vouvoiement pour parents et partenaires. | MVP |
| M12-04 | Envois groupés segmentés | Par catégorie, statut, équipe ; estimation du coût avant envoi. | V1 |
| M12-05 | Préférences et désinscription | Les messages promotionnels exigent un consentement ; les messages de service sont toujours envoyés. | V1 |
| M12-06 | Historique et livraison | Statut de chaque envoi (envoyé, remis, échec). | V1 |
| M12-07 | Annonces internes | Messages à l’équipe organisatrice. | V1 |
| M12-08 | Page de statut de l’événement | Retards, météo, changement de lieu, visible sans connexion. | V1 |


### M13 Tableaux de bord et rapports

**Objectif.** Donner à chaque direction les chiffres dont elle a besoin, sans export manuel.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M13-01 | Tableau de bord événement | Inscrits, payés, en attente, documents à valider, places, recettes, répartition par catégorie, courbe quotidienne. | MVP |
| M13-02 | Liste « À traiter » | Tâches prioritaires classées (documents en attente, paiements bloqués, dossiers incomplets). | MVP |
| M13-03 | Exports | CSV et PDF : participants, paiements, présence. | MVP |
| M13-04 | Feuilles d’émargement | Liste imprimable par catégorie, utilisable en secours en cas de panne. | MVP |
| M13-05 | Tableau de bord du jour J | Entrées en direct, incidents, taux de présence. | MVP |
| M13-06 | Rapport post-événement | Document automatique : chiffres, incidents, enseignements. | V1 |
| M13-07 | Enquête de satisfaction | Trois questions envoyées après l’événement. | V1 |
| M13-08 | Tableaux de bord de la plateforme | Multi-événements, croissance, revenus, commissions. | V2 |


### M14 Organisateurs tiers et commissions

**Objectif.** Ouvrir la plateforme à d’autres organisateurs avec un modèle de revenus clair.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M14-01 | Demande et vérification | Identité, structure, contact ; validation par Sporting 241. | V2 |
| M14-02 | Contrat d’utilisation | Acceptation électronique des conditions et du taux de commission. | V2 |
| M14-03 | Espace isolé | Chaque organisateur ne voit que ses données (architecture multi-organisations, prévue dès le MVP). | V2 |
| M14-04 | Paramétrage de la commission | Taux ou forfait, par organisateur ou par événement. | V2 |
| M14-05 | Encaissement et calcul | Montant encaissé, frais d’opérateur, commission, solde dû. | V2 |
| M14-06 | Reversements | Calendrier, relevé, facture de commission. | V2 |
| M14-07 | Marque blanche légère | Logo de l’organisateur avec la mention « propulsé par Event Sport ». | V2 |
| M14-08 | Modération avant publication | Revue des événements tiers (contenu, conformité). | V2 |


### M15 Administration et audit

**Objectif.** Garder le contrôle, la traçabilité et la stabilité de la plateforme.

| ID | Fonctionnalité | Description | Priorité |
|---|---|---|---|
| M15-01 | Utilisateurs, rôles et organisations | Création, suspension, attribution de rôles. | MVP |
| M15-02 | Journal d’audit | Qui a fait quoi, quand, depuis où ; non modifiable ; conservé 12 mois. | MVP |
| M15-03 | Paramètres globaux | Frais, textes légaux, modèles de messages, délais, taux. | MVP |
| M15-04 | Sauvegardes | Indicateur d’état, date de la dernière sauvegarde testée. | MVP |
| M15-05 | Droits des personnes | Traitement des demandes d’accès, de correction, d’opposition et de suppression. | V1 |
| M15-06 | Supervision technique | État des webhooks, des files de messages et des erreurs. | V1 |
| M15-07 | Bibliothèques | Risques types, check-lists, messages, règlements. | V1 |


---

## 5. Règles de gestion

Les règles ci-dessous s’appliquent à tous les modules. Les valeurs entre parenthèses sont des paramètres modifiables par événement.

| N° | Règle | Module |
|---|---|---|
| RG-01 | L’âge est calculé à la date de référence de l’événement (première rencontre ou 1er janvier, au choix). Chaque catégorie a un âge minimum et un âge maximum ; les libellés U7 à U23 sont des libellés d’affichage. La définition exacte (âge révolu ou année de naissance) est à valider par la Direction des opérations. | M03, M04 |
| RG-02 | Est mineure toute personne de moins de 18 ans à la date d’inscription : un parent ou tuteur lié est obligatoire. | M01, M04 |
| RG-03 | Une personne ne peut avoir qu’une inscription active par événement et par session. | M04 |
| RG-04 | Une place est comptée dès la réservation (15 minutes), puis définitivement après paiement ; l’expiration libère la place. | M04, M05 |
| RG-05 | Une inscription est « validée » si : paiement confirmé (ou gratuité, ou espèces encaissées) ET documents validés (si exigés) ET règlement accepté. | M04 à M07 |
| RG-06 | Les inscriptions se clôturent automatiquement à l’heure fixée (fuseau Africa/Libreville). Toute dérogation est faite par un Gestionnaire et tracée. | M03, M04 |
| RG-07 | Les prix sont des entiers en FCFA, sans décimales, affichés « 5 000 FCFA ». | M05 |
| RG-08 | Chaque transaction a une référence unique. Les notifications de paiement répétées n’ont aucun effet supplémentaire. Si le montant reçu diffère du montant attendu, le dossier passe en « écart » et le billet reste bloqué jusqu’à décision de Finance. | M05 |
| RG-09 | Un paiement non confirmé après 15 minutes est « expiré ». Un paiement confirmé après expiration est crédité : la place est rattachée si elle est encore libre, sinon un remboursement prioritaire est lancé. | M05 |
| RG-10 | La politique de remboursement est définie par événement. Proposition par défaut (à valider) : remboursement intégral si l’organisateur annule ; avant J-7, remboursement moins les frais d’opérateur ; après J-7, non remboursable sauf motif médical justifié. | M05 |
| RG-11 | Un billet a un QR unique par participant et par session, non transférable en MVP, à usage unique par session. Une réémission invalide l’ancien QR. | M07 |
| RG-12 | Au scan, le premier passage est valide ; un second passage est refusé avec l’heure et la porte du premier. Un mineur sans autorisation parentale validée n’entre pas sans régularisation. | M08 |
| RG-13 | Hors ligne, l’appareil garde la liste chiffrée et met les scans en file. À la synchronisation, les scans sont traités dans l’ordre d’horodatage ; en cas de conflit, le plus ancien gagne et un incident est créé. | M08 |
| RG-14 | Les documents ne sont visibles que par les vérificateurs de l’événement. Tout refus exige un motif. Après 3 refus, le dossier est escaladé à un Gestionnaire. Les fichiers sont supprimés 30 jours après l’événement. | M06 |
| RG-15 | Données des mineurs : collecte minimale. Aucun usage commercial ou publicitaire sans accord écrit de l’organisme concerné et du représentant légal. Les photos ne sont publiées qu’avec un consentement spécifique. | M04, M06, M12 |
| RG-16 | Les messages de service (confirmation, billet, changement) sont toujours envoyés. Les messages promotionnels exigent un consentement. | M12 |
| RG-17 | Les messages concernant un mineur sont adressés à son parent ou tuteur. | M12 |
| RG-18 | Le journal d’audit est immuable et conservé 12 mois. | M15 |
| RG-19 | Moindre privilège : seule Finance rembourse et rapproche ; seul le Vérificateur voit les documents ; l’administrateur n’accède aux documents que sur demande motivée et journalisée. | M01, M15 |
| RG-20 | Si l’organisateur annule un événement, un remboursement est proposé automatiquement à tous les inscrits et un message est envoyé immédiatement. | M03, M05 |
| RG-21 | Liste d’attente : premier arrivé, premier servi ; 12 heures pour confirmer et payer, puis la place passe au suivant. | M04 |
| RG-22 | Équipe : un responsable ; nombre de joueurs minimum et maximum par catégorie ; remplaçants autorisés jusqu’à J-1 ; composition verrouillée à J-1. | M04, M09 |
| RG-23 | Commission : calculée sur le montant encaissé, hors frais d’opérateur (à valider) ; reversement 48 heures après la fin de l’événement (à valider). | M14 |
| RG-24 | Si la plateforme est indisponible plus de 15 minutes le jour J, l’équipe bascule sur la feuille d’émargement imprimée (document 05). | M08, M13 |
| RG-25 | Tout changement de planning est notifié aux équipes concernées sous 10 minutes. | M09, M12 |


---

## 6. Statuts et cycles de vie

![Cycle de vie d’une inscription](diagrammes/cdc_statuts_inscription.png)

*Cycle de vie d’une inscription*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Brouillon
  Brouillon --> EnAttentePaiement : Paiement choisi
  Brouillon --> Reservee : Paiement au guichet choisi
  Brouillon --> Abandonnee : Inactif 24 h
  EnAttentePaiement --> Payee : Paiement confirmé
  EnAttentePaiement --> Expiree : 15 min dépassées
  Expiree --> EnAttentePaiement : Reprise
  Reservee --> Payee : Encaissé par un agent
  Payee --> DocumentsAValider : Documents envoyés
  Payee --> Validee : Documents déjà conformes
  DocumentsAValider --> Validee : Conformes
  DocumentsAValider --> Refusee : Refusés
  Refusee --> DocumentsAValider : Nouveaux documents
  Validee --> Presente : Scan à l'entrée
  Validee --> Annulee : Annulation
  Payee --> Remboursee : Remboursement
  Annulee --> Remboursee : Remboursement
  Presente --> [*]
```

</details>

| Statut | Libellé affiché | Couleur et icône | Billet | Action attendue |
|---|---|---|---|---|
| Brouillon | Brouillon | Gris, crayon | Aucun | Le participant termine son dossier |
| En attente de paiement | À payer | Jaune, horloge | Aucun | Payer avant la fin du décompte |
| Réservée | À payer au guichet | Jaune, billet | Aucun | Payer sur place |
| Payée | Payée | Bleu roi, coche | En attente | Déposer les documents |
| Documents à valider | Documents en vérification | Bleu roi, document | En attente | Le vérificateur traite le dossier |
| Refusée | Documents refusés | Rouge, alerte | Bloqué | Déposer de nouveaux documents |
| Validée | Inscription validée | Vert, coche | Actif | Venir avec le billet |
| Présente | Présent | Bleu nuit, personne | Utilisé | Aucune |
| Expirée | Délai dépassé | Gris, horloge barrée | Aucun | Reprendre l’inscription |
| Annulée / Remboursée | Annulée / Remboursée | Gris, flèche | Invalidé | Aucune |

Un statut n’est jamais indiqué par la couleur seule : chaque badge porte aussi une icône et un texte (accessibilité).


---

## 7. Notifications et messages

| Déclencheur | Destinataire | Canal | Délai | Contenu essentiel |
|---|---|---|---|---|
| Compte créé | Utilisateur | SMS ou WhatsApp | Immédiat | Code de vérification (6 chiffres), valable 10 minutes |
| Inscription enregistrée | Participant ou parent | SMS, e-mail | Immédiat | Récapitulatif, montant, délai de paiement |
| Paiement confirmé | Participant ou parent | SMS, e-mail | Moins d’1 minute | Reçu, lien du billet |
| Paiement échoué ou expiré | Participant ou parent | SMS | Immédiat | Lien pour reprendre ; place conservée si possible |
| Document refusé | Participant ou parent | SMS, e-mail | Immédiat | Motif, lien de nouveau dépôt, échéance |
| Dossier validé | Participant ou parent | SMS | Immédiat | Billet actif, informations pratiques |
| Rappel J-3 | Inscrits dont le dossier est incomplet | SMS, WhatsApp | J-3, 9h00 | Ce qui manque, lien direct |
| Rappel J-1 | Tous les inscrits validés | SMS, WhatsApp | J-1, 17h00 | Heure, lieu, billet, objets à apporter |
| Changement de planning ou de lieu | Équipes et inscrits concernés | SMS, WhatsApp | Sous 10 minutes | Nouveau créneau ou lieu |
| Annulation de l’événement | Tous les inscrits | SMS, e-mail | Immédiat | Motif, remboursement, contact |
| Après l’événement | Participants présents | SMS, e-mail | J+1 | Remerciement et enquête de satisfaction (3 questions) |


#### Exemples de messages conformes à la charte

> **Participant (tutoiement, phrases courtes, sans émoji)**
> **Paiement confirmé.** Weekend Cup 2026 : ton paiement de 5 000 FCFA est bien reçu. Ton billet QR est prêt : {lien}. Rendez-vous le {date} à {heure} : {lieu}. Sporting 241.
> **Rappel J-1.** Weekend Cup 2026 : c’est demain. Viens avec ton billet QR et une pièce d’identité. Ouverture des portes à {heure}. Sporting 241.

> **Parent ou tuteur (vouvoiement, ton posé)**
> **Document à compléter.** Weekend Cup 2026 : l’inscription de {prénom_enfant} est enregistrée. Il manque l’autorisation parentale. Merci de la déposer avant le {date} : {lien}. Pour toute question : +241 62 97 86 04.
> **Annulation.** Weekend Cup 2026 : l’événement du {date} est reporté. Votre inscription est conservée ; un remboursement est possible sur simple demande : {lien}.

Les montants, dates et noms d’événements suivent les règles de rédaction de la charte : « 5 000 FCFA », « samedi 5 décembre », « Weekend Cup 2026 ». Contact officiel : sporting241contact@gmail.com ; +241 62 97 86 04.


---

## 8. Exigences non fonctionnelles

| Domaine | Exigence | Mesure |
|---|---|---|
| **Performance** | Pages rapides sur réseau lent et téléphone d’entrée de gamme | LCP ≤ 2,5 s en 3G rapide ; page événement ≤ 150 Ko hors images ; JavaScript initial ≤ 170 Ko compressé |
| **Hors ligne** | L’accueil du jour J fonctionne sans réseau pendant au moins 8 heures | Test réseau coupé : 500 scans, 0 perte, synchronisation complète au retour |
| **Disponibilité** | Service stable, surtout autour des événements | 99,5 % hors maintenance ; gel des mises en production 48 h avant un événement |
| **Capacité** | Charge réaliste du MVP | 1 000 inscrits par événement ; 100 inscriptions simultanées au pic ; 5 appareils de scan |
| **Sécurité** | Protection des comptes, des paiements et des documents | OWASP ASVS niveau 1 puis 2 ; politiques de sécurité au niveau base de données ; second facteur pour le back-office ; chiffrement en transit et au repos |
| **Confidentialité** | Données minimales, accès par rôle, durées limitées | Voir document 08 ; revue avant mise en production |
| **Accessibilité** | Utilisable par tous | WCAG 2.1 niveau AA ; contraste 4,5:1 ; cibles tactiles 44 px ; navigation au clavier |
| **Compatibilité** | Appareils courants au Gabon | Android 8+ (Chrome, Samsung Internet), iOS 15+ (Safari), navigateurs de bureau récents |
| **Langue et formats** | Français, FCFA, fuseau Africa/Libreville | Textes externalisés pour ajouter l’anglais plus tard |
| **Sauvegarde et reprise** | Pas de perte de données de paiement | Sauvegarde quotidienne + restauration à un instant donné ; perte maximale visée 1 h ; reprise en 4 h |
| **Observabilité** | Détecter avant les utilisateurs | Journal d’erreurs, surveillance de disponibilité, alertes sur paiements et synchronisation |
| **Maintenabilité** | Code simple à reprendre | TypeScript strict, tests automatisés, documentation, déploiements automatisés |


---

## 9. Exigences de données et de conformité

- **Données collectées** : strictement celles utiles à l’inscription, au paiement, à la sécurité et à la vérification d’âge (liste en annexe A).
- **Mineurs** : consentement du parent ou tuteur, accès restreint, aucun usage commercial sans accord écrit et base légale vérifiée.
- **Cadre légal** : loi gabonaise n° 001/2011 relative à la protection des données à caractère personnel, modifiée par la loi n° 025/2023. L’autorité compétente et les formalités à accomplir sont à confirmer par un juriste (document 08).
- **Hébergement** : les données seront hébergées hors du Gabon ; les conditions de ce transfert sont à encadrer (document 08, section 6).
- **Durées de conservation** : documents supprimés 30 jours après l’événement ; données d’inscription conservées au maximum 24 mois ; journaux de sécurité 12 mois.


---

## 10. Indicateurs de succès

| Indicateur | Cible MVP | Mesure |
|---|---|---|
| Temps médian d’inscription complète (hors dépôt de documents) | ≤ 4 minutes | Horodatages du parcours |
| Taux d’abandon du parcours d’inscription | ≤ 35 % | Entonnoir de conversion |
| Taux de succès des paiements Mobile Money | ≥ 90 % des tentatives | Journal des transactions |
| Délai médian de validation d’un dossier | ≤ 12 heures ouvrées | Journal de vérification |
| Dossiers validés à J-2 | ≥ 95 % | Tableau de bord |
| Temps de passage à l’entrée | ≤ 5 secondes par personne ; file ≤ 10 minutes | Journal des scans |
| Scans valides sans incident | ≥ 98 % | Journal des scans |
| Incidents critiques le jour J | 0 | Journal d’incidents |
| Satisfaction des participants | ≥ 4 sur 5 | Enquête de 3 questions |
| Charge de saisie manuelle de l’équipe | − 70 % par rapport au processus actuel | Comparaison avant et après (à mesurer sur le premier événement) |


---

## 11. User stories et critères d’acceptation

Format : en tant que **[rôle]**, je veux **[action]** afin que **[bénéfice]**. Les critères sont testables et repris dans le plan de tests (document 06).

| ID | Rôle | Je veux | Afin que | Critères d’acceptation |
|---|---|---|---|---|
| US-01 | Participant | m’inscrire avec mon téléphone | je n’ai pas de mot de passe à retenir | Code reçu en moins de 30 s ; 5 essais maximum ; session de 30 jours |
| US-02 | Participant | voir les événements ouverts et leurs tarifs | je choisis facilement | Filtres sport, date, âge ; places restantes affichées |
| US-03 | Participant | recevoir la catégorie correspondant à mon âge | je ne me trompe pas | Catégorie calculée ; blocage clair si hors limites |
| US-04 | Parent | inscrire mon enfant mineur | il puisse participer en sécurité | Consentement obligatoire ; documents enfant et parent ; messages envoyés au parent |
| US-05 | Participant | déposer mes documents avec mon téléphone | je n’aille pas à un guichet | Photo compressée ; formats JPG, PNG, PDF ; aperçu avant envoi |
| US-06 | Participant | payer par Airtel Money ou Moov Money | je règle sans espèces | État affiché en direct ; reprise possible après échec ; reçu envoyé |
| US-07 | Participant | ne pas perdre ma place pendant le paiement | je paie sereinement | Place bloquée 15 min avec décompte |
| US-08 | Participant | reprendre mon inscription interrompue | je ne ressaisisse pas tout | Brouillon enregistré ; lien de reprise par SMS |
| US-09 | Participant | recevoir un billet QR | j’entre rapidement | Billet actif seulement si paiement et documents conformes ; utilisable hors ligne |
| US-10 | Participant | connaître la raison si mon billet est en attente | je sache quoi faire | Motif et bouton d’action affichés |
| US-11 | Participant sans smartphone | être inscrit au guichet | je participe quand même | Agent saisit, encaisse, remet reçu et billet imprimé |
| US-12 | Coach | inscrire mon équipe (V1) | je gère tous les joueurs | Lien d’invitation ; suivi des dossiers ; verrouillage à J-1 |
| US-13 | Vérificateur | voir une file de dossiers à traiter | je valide vite | Tri par ancienneté ; zoom ; liste de contrôle |
| US-14 | Vérificateur | refuser avec un motif prédéfini | le participant corrige | Motif obligatoire ; SMS immédiat ; escalade après 3 refus |
| US-15 | Vérificateur | alerter en cas d’écart d’âge | je sécurise les catégories | Âge calculé comparé à l’âge du document |
| US-16 | Gestionnaire | créer un événement en 3 étapes | je ne dépende pas d’un développeur | Aperçu en direct ; publication contrôlée |
| US-17 | Gestionnaire | paramétrer catégories, quotas et tarifs | l’événement corresponde au règlement | Quota bloquant ; tarifs en FCFA entiers |
| US-18 | Gestionnaire | clore ou prolonger les inscriptions | je gère les imprévus | Dérogation tracée dans le journal |
| US-19 | Finance | rapprocher les paiements | la caisse soit juste | Écarts signalés ; export CSV ; reçus numérotés |
| US-20 | Finance | rembourser un participant | je respecte la politique | Validation, trace, notification |
| US-21 | Direction des opérations | voir un tableau de bord en direct | je pilote l’événement | Inscrits, payés, documents en attente, places |
| US-22 | Direction des opérations | voir une liste « À traiter » | je règle d’abord l’urgent | Tâches classées par criticité |
| US-23 | Direction des opérations | consulter un registre de risques prérempli | je prévois les failles | Bibliothèque de risques ; cotation ; responsables |
| US-24 | Direction des opérations | activer un plan B en un clic (V1) | l’équipe réagisse vite | Procédure affichée ; message diffusé |
| US-25 | Agent d’accueil | scanner un QR et voir le résultat en 1 s | la file avance | Vert, rouge, orange ; vibration ; son |
| US-26 | Agent d’accueil | travailler sans internet | le jour J ne s’arrête pas | Liste préchargée ; synchronisation automatique |
| US-27 | Agent d’accueil | chercher un participant par nom ou téléphone | je gère un QR illisible | Résultats en moins de 2 s |
| US-28 | Agent d’accueil | régulariser un dossier à l’entrée | je ne bloque pas inutilement | Encaissement espèces ; document à compléter ; file dédiée |
| US-29 | Communication | envoyer un message ciblé (V1) | j’informe la bonne catégorie | Segments ; estimation du coût |
| US-30 | Administrateur | consulter le journal d’audit | je retrouve qui a fait quoi | Journal immuable, filtrable |
| US-31 | Administrateur | traiter une demande de suppression de données | je respecte la loi | Traitement tracé sous 30 jours |
| US-32 | Organisateur tiers | publier mon événement et suivre mes recettes (V2) | j’utilise Event Sport | Espace isolé ; relevé de commission |


---

## 12. Livraison du MVP


### 12.1 Priorisation MoSCoW

| Catégorie | Contenu |
|---|---|
| **Must (MVP)** | M01 compte par téléphone ; M02 vitrine et page événement ; M03 création d’événement ; M04 inscription adulte, mineur et guichet ; M05 Mobile Money et espèces ; M06 documents et vérification ; M07 billet QR ; M08 accueil hors ligne ; M11 registre de risques ; M12 notifications SMS et e-mail ; M13 tableau de bord et exports ; M15 audit |
| **Should (V1)** | Équipes, liste d’attente, remboursements, planning, logistique, plans B, envois groupés, rapports |
| **Could (V2)** | Organisateurs tiers, commissions, carte bancaire, résultats avancés, marque blanche |
| **Won’t (pour l’instant)** | Application native sur les stores, billetterie publique ouverte, streaming, boutique en ligne |


### 12.2 Définition de « terminé » du MVP

- Un participant adulte et un parent peuvent s’inscrire, payer en Mobile Money et obtenir un billet sans aide.
- Les paiements sont confirmés automatiquement et rapprochés ; aucun paiement perdu sur 100 transactions d’essai.
- Un vérificateur traite un dossier en moins de 2 minutes.
- L’accueil scanne 500 billets sans réseau avec 0 perte, puis synchronise.
- Les données de test sont supprimées ; les sauvegardes sont testées par une restauration réelle.
- Les tests d’accessibilité et de performance atteignent les seuils du chapitre 8.
- La revue de conformité (document 08) est signée.


### 12.3 Pilote sur un premier événement

| Phase | Contenu | Condition de passage |
|---|---|---|
| Plan B immédiat | Pour le Weekend Cup du 5 décembre (à confirmer) : formulaire en ligne simple, paiement hors plateforme, liste tableur et feuille d’émargement papier | Aucun développement de la plateforme requis ; délai trop court pour le MVP |
| Pilote restreint | Premier événement avec jauge limitée (100 à 150 inscrits), équipe de secours papier | Recette interne réussie, essais de paiement réels de faible montant |
| Pilote élargi | Événement complet avec toutes les catégories | Indicateurs du chapitre 10 atteints sur le pilote restreint |
| Ouverture | Premiers organisateurs tiers sur invitation | Contrat, commission et reversements validés (V2) |

> **Point de vigilance**
> Le Weekend Cup est trop proche pour une mise en production sûre d’une plateforme de paiement. Mieux vaut un processus simple et fiable que la plateforme livrée à la hâte : le premier événement sur Event Sport sera le suivant.


---

## 13. Risques majeurs du projet

| Risque | Probabilité | Impact | Réponse |
|---|---|---|---|
| Couverture ou accès à l’agrégateur de paiement (Moov, compte marchand, formalités de la société) | Élevé | Critique | Lancer tôt la démarche ; paiement en espèces et guichet en solution de repli ; plusieurs agrégateurs à comparer |
| Délai trop court avant le premier événement | Élevé | Élevé | Plan B manuel ; MVP réduit ; gel des fonctionnalités |
| Réseau instable le jour J | Élevé | Élevé | Accueil hors ligne, feuille d’émargement, tests réseau coupé |
| Conformité des données de mineurs | Moyen | Critique | Collecte minimale, consentements, revue juridique avant production |
| Faible adoption (habitudes WhatsApp et espèces) | Moyen | Élevé | Guichet assisté, lien WhatsApp, formation des agents |
| Surcharge d’une seule personne (développement, gestion, support) | Élevé | Élevé | Périmètre strict, outils prêts à l’emploi, recours à un prestataire ponctuel |
| Fraude (faux billets, fausses pièces) | Moyen | Moyen | QR signé, usage unique, double validation V1 |
| Dépendance à un fournisseur (hébergement, SMS) | Moyen | Moyen | Couche d’abstraction, exports réguliers |

Le registre complet et le plan du jour J sont dans le document 05.


---

## 14. Annexes


### Annexe A. Champs de l’inscription

| Champ | Obligatoire | Remarque |
|---|---|---|
| Nom, prénom | Oui | Comme sur la pièce d’identité |
| Date de naissance | Oui | Calcul de la catégorie et de la minorité |
| Sexe | Oui | Catégories mixtes ou séparées selon l’événement |
| Téléphone | Oui | Vérifié par code ; parent pour un mineur |
| E-mail | Non | Pour le reçu en PDF |
| Ville ou quartier | Non | Statistiques agrégées |
| Club ou école | Non | Pour les équipes |
| Contact d’urgence (nom, téléphone) | Oui | Sécurité le jour J |
| Informations médicales utiles (allergies) | Non | Donnée sensible : collectée uniquement si nécessaire, accès restreint |
| Taille de maillot | Selon événement | Champ personnalisé |
| Acceptations (règlement, données, image) | Oui | Horodatées |


### Annexe B. Catégories d’âge (proposition)

| Libellé | Âge à la date de référence | Remarque |
|---|---|---|
| U7 à U9 | 5 à 8 ans | Mini-sport, parent présent |
| U10 à U12 | 9 à 11 ans |  |
| U13 à U15 | 12 à 14 ans |  |
| U16 à U18 | 15 à 17 ans | Mineurs : autorisation parentale |
| U19 à U23 | 18 à 22 ans | Adultes |
| Seniors | 23 ans et plus |  |

Les catégories et leurs bornes sont des paramètres de chaque événement ; cette grille est une base de discussion à valider par la Direction des opérations.


### Annexe C. Règlement type : points à couvrir

- Conditions de participation et âge
- Documents exigés
- Frais, remboursement et annulation
- Sécurité, santé et assurance
- Comportement et sanctions
- Droit à l’image et photos
- Données personnelles
- Responsabilité de l’organisateur
- Contact et réclamations


### Annexe D. Validations nécessaires

| Document ou décision | Valideur | Date | Signature |
|---|---|---|---|
| Périmètre du MVP et priorités | Gérant |  |  |
| Règles de gestion RG-01 à RG-25 | Direction des opérations |  |  |
| Politique de remboursement | Direction administrative et financière |  |  |
| Charte des données et consentements | Gérant et conseil juridique |  |  |
| Choix de l’agrégateur de paiement | Gérant et Direction administrative et financière |  |  |


---
*Sporting 241 – Event Sport – Cahier des charges – v1.0 – 2 décembre 2026*
