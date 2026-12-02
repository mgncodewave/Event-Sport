<p align="center"><img src="assets/logo_sporting241.png" alt="Sporting 241" width="120"></p>

# Registre de risques et plan du jour J

**Anticiper les failles, prévoir les plans B**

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

- [1. Objectif](#1-objectif)
- [2. Risques prioritaires](#2-risques-prioritaires)
- [3. Bibliothèque complète des risques](#3-bibliothèque-complète-des-risques)
- [4. Check-lists par phase](#4-check-lists-par-phase)
- [5. Plan du jour J](#5-plan-du-jour-j)
- [6. Retour d’expérience](#6-retour-dexpérience)


---

## 1. Objectif

La Direction des opérations doit pouvoir répondre à une question simple : « qu’est-ce qui peut mal tourner, et que fait-on alors ? ». Ce document fournit une bibliothèque de 58 risques types, leur cotation, les mesures de prévention et le plan B correspondant, puis les check-lists et le plan du jour J. Il alimente le module M11 de la plateforme.


### Méthode de cotation

Score = probabilité (1 à 5) × impact (1 à 5). Niveaux : **Critique** 15 et plus ; **Élevé** de 10 à 14 ; **Moyen** de 5 à 9 ; **Faible** moins de 5. Les cotes proposées sont une première estimation à ajuster par la Direction des opérations selon l’expérience terrain.

| Niveau | Nombre de risques |
|---|---|
| Critique | 6 |
| Élevé | 14 |
| Moyen | 38 |
| Faible | 0 |


---

## 2. Risques prioritaires

| ID | Catégorie | Risque | P | I | Score | Niveau |
|---|---|---|---|---|---|---|
| R09 | Paiement | Paiement débité mais inscription non confirmée | 3 | 5 | 15 | Critique |
| R11 | Paiement | Opérateur non couvert (Moov) | 4 | 4 | 16 | Critique |
| R29 | Accueil | Aucune connexion le jour J | 5 | 3 | 15 | Critique |
| R42 | Sécurité | Accident ou blessure | 3 | 5 | 15 | Critique |
| R50 | Juridique | Entité commerciale non formalisée bloquant les paiements | 4 | 5 | 20 | Critique |
| R56 | Organisation | Surcharge de la Direction technique | 4 | 4 | 16 | Critique |


---

## 3. Bibliothèque complète des risques

| ID | Catégorie | Risque | P | I | Score | Niveau | Prévention | Plan B |
|---|---|---|---|---|---|---|---|---|
| R01 | Inscription | Le formulaire ne fonctionne pas sur de vieux téléphones | 3 | 4 | 12 | Élevé | Tests Android 8+, version légère, aucune dépendance lourde | Inscription au guichet ; formulaire papier |
| R02 | Inscription | Sur-réservation d’une catégorie | 2 | 4 | 8 | Moyen | Réservation atomique en base, quota bloquant | Création d’une catégorie ou liste d’attente |
| R03 | Inscription | Mauvaise catégorie choisie par erreur | 3 | 3 | 9 | Moyen | Catégorie calculée automatiquement, alerte d’écart avec le document | Correction par le gestionnaire, trace dans le journal |
| R04 | Inscription | Doublons (même personne, deux dossiers) | 3 | 2 | 6 | Moyen | Détection nom + naissance + téléphone | Fusion manuelle |
| R05 | Inscription | Parent qui n’arrive pas à inscrire son enfant | 3 | 3 | 9 | Moyen | Parcours guidé, aide par téléphone, inscription assistée | Guichet avec agent formé |
| R06 | Inscription | Date de naissance saisie avec erreur | 3 | 3 | 9 | Moyen | Contrôle de cohérence, confirmation, comparaison au document | Vérification à l’entrée sur pièce |
| R07 | Inscription | Pic d’inscriptions à l’ouverture | 3 | 3 | 9 | Moyen | Annonce de l’heure, test à 100 simultanés, transactions courtes | Message d’attente, ouverture par vagues |
| R08 | Paiement | Notification de paiement non reçue | 3 | 4 | 12 | Élevé | Rapprochement toutes les 10 minutes, écran de rattrapage | Rattrapage manuel par Finance avec relevé de l’agrégateur |
| R09 | Paiement | Paiement débité mais inscription non confirmée | 3 | 5 | 15 | Critique | Idempotence, journal brut, rapprochement | Confirmation manuelle immédiate, SMS d’excuse |
| R10 | Paiement | Agrégateur indisponible | 2 | 5 | 10 | Élevé | Surveillance, second moyen (guichet) | Bascule sur espèces ; communication |
| R11 | Paiement | Opérateur non couvert (Moov) | 4 | 4 | 16 | Critique | Vérifier la couverture avant ouverture, annoncer les modes disponibles | Espèces ou virement sur le lieu |
| R12 | Paiement | Montant reçu différent du montant attendu | 2 | 3 | 6 | Moyen | Vérification serveur, état « écart » | Décision de Finance, remboursement ou complément |
| R13 | Paiement | Fraude ou faux justificatif de paiement | 2 | 4 | 8 | Moyen | Confirmation uniquement par webhook ou rapprochement | Refus et signalement |
| R14 | Paiement | Erreur de caisse au guichet | 3 | 3 | 9 | Moyen | Reçus numérotés, clôture de caisse par agent | Recomptage et justification |
| R15 | Paiement | Remboursement contesté | 3 | 3 | 9 | Moyen | Politique affichée, acceptée à l’inscription | Médiation par la direction |
| R16 | Documents | Photos illisibles | 4 | 2 | 8 | Moyen | Conseils de cadrage, détection de flou | Nouveau dépôt, régularisation à l’entrée |
| R17 | Documents | Faux ou falsifié | 2 | 4 | 8 | Moyen | Double validation des cas douteux, contrôle à l’entrée | Refus d’entrée, signalement |
| R18 | Documents | Accumulation de dossiers à valider avant l’événement | 3 | 4 | 12 | Élevé | Alertes J-7 et J-3, plusieurs vérificateurs | Renfort d’équipe ; régularisation à l’entrée |
| R19 | Documents | Fuite de documents de mineurs | 1 | 5 | 5 | Moyen | Stockage privé, liens signés, accès journalisés | Procédure de notification de violation |
| R20 | Documents | Parent sans pièce d’identité | 3 | 3 | 9 | Moyen | Alternatives acceptées (attestation, carte scolaire) | Décision de la direction des opérations |
| R21 | Données | Perte de la base de données | 1 | 5 | 5 | Moyen | Sauvegarde quotidienne, test de restauration | Restauration, feuilles d’émargement imprimées |
| R22 | Données | Accès non autorisé à un compte administrateur | 2 | 5 | 10 | Élevé | Second facteur obligatoire, journal d’audit | Révocation immédiate, rotation des clés |
| R23 | Données | Export de la liste des participants diffusé | 2 | 4 | 8 | Moyen | Exports journalisés, filtrés selon le rôle | Notification et enquête |
| R24 | Technique | Mise en production défectueuse la veille | 2 | 5 | 10 | Élevé | Gel 48 h avant, retour arrière en un clic | Retour arrière |
| R25 | Technique | Panne d’un fournisseur (hébergement, base) | 2 | 4 | 8 | Moyen | Surveillance, page de statut | Accueil hors ligne, feuilles papier |
| R26 | Technique | Passerelle SMS en panne | 3 | 3 | 9 | Moyen | Repli e-mail et WhatsApp, affichage dans l’application | Annonce sur réseaux sociaux |
| R27 | Technique | Faille de sécurité dans une dépendance | 2 | 4 | 8 | Moyen | Audit automatique, mises à jour | Correctif d’urgence |
| R28 | Technique | Fuseau horaire erroné sur la clôture | 2 | 3 | 6 | Moyen | Fuseau Africa/Libreville fixé, tests | Prolongation tracée |
| R29 | Accueil | Aucune connexion le jour J | 5 | 3 | 15 | Critique | Accueil hors ligne, liste préchargée | Mode hors ligne ; feuille d’émargement |
| R30 | Accueil | Téléphone d’accueil en panne ou déchargé | 4 | 3 | 12 | Élevé | Batteries externes, 2 appareils minimum, PIN | Appareil de secours, recherche sur liste papier |
| R31 | Accueil | QR illisible (écran cassé, soleil) | 4 | 2 | 8 | Moyen | Recherche par nom et téléphone, billet imprimé | Recherche manuelle |
| R32 | Accueil | Files d’attente trop longues | 3 | 3 | 9 | Moyen | Plusieurs portes, pré-enregistrement, horaires échelonnés | Ouverture d’une file supplémentaire |
| R33 | Accueil | Billet partagé ou photographié | 3 | 3 | 9 | Moyen | Usage unique, affichage du premier passage | Contrôle d’identité |
| R34 | Accueil | Double passage détecté après synchronisation | 3 | 2 | 6 | Moyen | Le plus ancien gagne, incident créé | Vérification par la direction |
| R35 | Accueil | Participant mineur sans autorisation validée | 3 | 4 | 12 | Élevé | Billet en attente avec motif, file de régularisation | Accompagnement par un parent, sinon refus |
| R36 | Logistique | Terrain indisponible ou impraticable | 2 | 5 | 10 | Élevé | Confirmation écrite, terrain de repli | Report, communication immédiate |
| R37 | Logistique | Matériel manquant (maillots, médailles, sono) | 3 | 3 | 9 | Moyen | Check-list J-30 à J-1, confirmation des prestataires | Solution de remplacement identifiée |
| R38 | Logistique | Prestataire absent | 2 | 4 | 8 | Moyen | Contrat, rappel J-2, second contact | Remplaçant désigné |
| R39 | Logistique | Staff ou bénévole absent | 3 | 3 | 9 | Moyen | Planning confirmé, réserve de 20 % | Redistribution des postes |
| R40 | Logistique | Retard du programme | 4 | 2 | 8 | Moyen | Marge entre matchs, responsable de planning | Raccourcir les matchs ou les pauses |
| R41 | Logistique | Conflit de planning (même équipe, même terrain) | 3 | 3 | 9 | Moyen | Détection automatique des conflits (V1) | Réaffectation, notification sous 10 minutes |
| R42 | Sécurité | Accident ou blessure | 3 | 5 | 15 | Critique | Équipe de secours, convention avec structure de santé, numéros affichés | Évacuation, assurance, contact parent |
| R43 | Sécurité | Bousculade ou débordement à l’entrée | 2 | 5 | 10 | Élevé | Capacité maximale, barrières, agents formés | Fermeture temporaire, appel aux forces de l’ordre |
| R44 | Sécurité | Intempéries (pluie, chaleur) | 4 | 3 | 12 | Élevé | Plan météo, eau, abris, suivi de prévision | Report ou salle de repli |
| R45 | Sécurité | Enfant perdu ou non récupéré | 2 | 5 | 10 | Élevé | Registre de sortie, contact d’urgence, identification | Procédure de recherche, appel au parent |
| R46 | Sécurité | Incident disciplinaire sur le terrain | 3 | 3 | 9 | Moyen | Règlement accepté, arbitres formés | Sanction selon règlement |
| R47 | Juridique | Absence d’autorisation ou d’assurance | 2 | 5 | 10 | Élevé | Check-list d’autorisations à J-30 | Report |
| R48 | Juridique | Contestation du règlement ou de l’âge d’un participant | 3 | 3 | 9 | Moyen | Règlement clair, preuves archivées | Médiation et décision écrite |
| R49 | Juridique | Non-conformité sur les données de mineurs | 2 | 5 | 10 | Élevé | Revue juridique, minimisation, consentements | Suspension de la collecte concernée |
| R50 | Juridique | Entité commerciale non formalisée bloquant les paiements | 4 | 5 | 20 | Critique | Lancer tôt la formalisation | Paiement au guichet |
| R51 | Communication | Information erronée diffusée (date, lieu) | 2 | 4 | 8 | Moyen | Relecture avant envoi, modèles validés | Rectificatif immédiat sur tous les canaux |
| R52 | Communication | Rumeur ou polémique sur les réseaux | 3 | 3 | 9 | Moyen | Veille, porte-parole désigné | Communiqué clair |
| R53 | Communication | Messages promotionnels envoyés sans consentement | 2 | 3 | 6 | Moyen | Segmentation par consentement | Excuse et désinscription immédiate |
| R54 | Finance | Écart entre recettes et dépenses | 3 | 3 | 9 | Moyen | Budget suivi, rapprochement quotidien | Revue avec la direction |
| R55 | Finance | Retard de paiement d’un prestataire | 3 | 2 | 6 | Moyen | Calendrier de paiement | Négociation, avance |
| R56 | Organisation | Surcharge de la Direction technique | 4 | 4 | 16 | Critique | Périmètre strict, prestataire ponctuel | Plan B manuel, priorisation |
| R57 | Organisation | Départ ou indisponibilité d’une personne clé | 2 | 4 | 8 | Moyen | Documentation, rôles doublés | Reprise par un suppléant |
| R58 | Organisation | Faible adoption par les équipes | 3 | 3 | 9 | Moyen | Formation, guide d’une page | Accompagnement individuel |


---

## 4. Check-lists par phase

| Échéance | Actions | Responsable |
|---|---|---|
| J-30 | Confirmer le lieu et les autorisations ; fixer le budget ; ouvrir l’événement en brouillon ; revue du registre de risques | Direction des opérations |
| J-21 | Publier l’événement ; lancer la communication ; confirmer prestataires et staff | Opérations, Communication |
| J-14 | Point inscriptions et paiements ; relances ; sécurité et secours confirmés | Opérations, Finance |
| J-7 | Revue de risques et décision Go ou No-go ; clôture des inscriptions si prévue ; test des appareils d’accueil | Opérations, Technique |
| J-3 | Relance des dossiers incomplets ; planning final ; briefing du staff | Opérations, Communication |
| J-2 | Gel des mises à jour de la plateforme ; sauvegarde vérifiée ; impression des feuilles d’émargement | Technique, Opérations |
| J-1 | Préchargement de la liste sur les appareils ; recharge des batteries ; rappel J-1 aux inscrits ; installation du site | Technique, Accueil |
| Jour J | Voir section 5 | Tous |
| J+1 | Remerciements et enquête ; clôture de caisse ; sauvegarde | Communication, Finance |
| J+7 | Retour d’expérience et mise à jour de la bibliothèque de risques ; rapport | Direction des opérations |


---

## 5. Plan du jour J


### 5.1 Déroulé type

| Heure | Action | Responsable |
|---|---|---|
| H-3 | Arrivée de l’équipe, installation des points d’accueil, test réseau et appareils | Accueil, Technique |
| H-2 | Connexion des appareils, synchronisation, test avec un billet d’essai | Technique |
| H-1 | Briefing de l’équipe ; répartition des portes ; vérification des secours | Opérations |
| H0 | Ouverture des portes ; scans | Accueil |
| Pendant | Suivi du tableau de bord ; journal d’incidents ; point toutes les heures | Opérations |
| Fin | Synchronisation finale ; clôture de caisse ; sauvegarde des feuilles papier | Technique, Finance |


### 5.2 Équipement d’accueil par point d’entrée

- 2 téléphones scanner chargés, avec batterie externe
- 1 liste imprimée par catégorie (feuille d’émargement)
- 1 appareil de secours
- 1 carnet de reçus numérotés et une caisse sécurisée
- Affiche des consignes et du numéro d’aide
- Brassards ou gilets d’identification de l’équipe


### 5.3 Procédures de secours (plans B)

| Situation | Seuil de déclenchement | Action |
|---|---|---|
| Plateforme indisponible | Plus de 15 minutes | Passage à la feuille d’émargement papier ; saisie ultérieure ; scan hors ligne sur appareils préchargés |
| Réseau coupé | Immédiat | Mode hors ligne ; aucune action requise |
| Appareil en panne | Immédiat | Appareil de secours ; recherche sur liste papier |
| QR illisible | Par cas | Recherche par nom ou téléphone ; billet imprimé au guichet |
| Participant non inscrit | Par cas | Régularisation : inscription et encaissement au guichet si places disponibles |
| Mineur sans autorisation | Par cas | Contacter le parent ; sinon accès refusé jusqu’à régularisation |
| Foule à l’entrée | File > 15 minutes | Ouvrir une porte supplémentaire ; réduire les contrôles non essentiels |
| Blessure | Immédiat | Équipe de secours, contact d’urgence, journal d’incident |
| Intempéries | Prévision ou observation | Abri, pause, report selon décision de la Direction des opérations |


### 5.4 Chaîne de décision

![Escalade d’un incident le jour J](diagrammes/risk_escalade.png)

*Escalade d’un incident le jour J*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
flowchart TD
  A["Incident signalé par un agent"] --> B{"Gravité"}
  B -->|"Mineure"| C["Traité sur place par le responsable de poste"]
  B -->|"Moyenne"| D["Responsable des opérations informé + note au journal"]
  B -->|"Critique"| E["Direction des opérations décide : plan B, pause, arrêt"]
  E --> F["Gérant informé immédiatement"]
  E --> G["Message aux participants si nécessaire"]
  D --> H["Suivi jusqu'à clôture"]
  C --> H
  F --> H
```

</details>


---

## 6. Retour d’expérience

- Réunion de 45 minutes à J+7 avec toutes les directions.
- Trois questions : qu’est-ce qui a bien marché, qu’est-ce qui a failli, qu’est-ce qu’on change.
- Chaque incident devient, si utile, un nouveau risque type dans la bibliothèque.
- Les indicateurs réels sont comparés aux cibles du cahier des charges (chapitre 10).


---
*Sporting 241 – Event Sport – Risques et jour J – v1.0 – 2 décembre 2026*
