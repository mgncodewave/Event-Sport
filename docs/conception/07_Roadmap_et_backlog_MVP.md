<p align="center"><img src="assets/logo_sporting241.png" alt="Sporting 241" width="120"></p>

# Roadmap et backlog MVP

**Releases, jalons et priorités**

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

- [1. Principes de planification](#1-principes-de-planification)
- [2. Releases](#2-releases)
- [3. Jalons et critères de passage](#3-jalons-et-critères-de-passage)
- [4. Backlog MVP priorisé (épopées)](#4-backlog-mvp-priorisé-épopées)
- [5. Équipe et rôles](#5-équipe-et-rôles)
- [6. Cérémonies et pilotage](#6-cérémonies-et-pilotage)
- [7. Décisions à prendre en priorité](#7-décisions-à-prendre-en-priorité)


---

## 1. Principes de planification

Le calendrier ci-dessous est exprimé en **semaines relatives** à une date de démarrage à décider, et non en dates fixes. Il suppose une seule personne à la Direction technique, avec un renfort ponctuel. Il doit être revu après la validation du périmètre et la réponse de l’agrégateur de paiement.

> **Réalisme**
> Le Weekend Cup du 5 décembre 2026 est trop proche pour une plateforme de paiement. La release R0 ci-dessous est un plan B manuel, pas un développement de la plateforme.
> Un MVP sûr demande environ 10 à 14 semaines à plein temps ; moins si le périmètre est réduit ou si un renfort est engagé. Ces durées sont des estimations à confirmer après découpage détaillé.


---

## 2. Releases

| Release | Contenu | Durée estimée | Sortie |
|---|---|---|---|
| R0 : plan B immédiat | Formulaire en ligne simple, paiement hors plateforme, tableur de suivi, feuille d’émargement papier, modèle de messages | 1 semaine | Pour les événements immédiats |
| R1 : socle | Comptes par téléphone, vitrine, page événement, création d’événement, inscription adulte et mineur, documents, vérification | 5 à 6 semaines | Recette interne |
| R2 : MVP complet | Paiement Mobile Money et espèces, billets QR, accueil hors ligne, notifications, tableau de bord, exports, registre de risques, audit | 4 à 5 semaines | Pilote restreint |
| R3 : V1 | Équipes, liste d’attente, remboursements, planning, logistique, plans B, envois groupés, rapports | 6 à 8 semaines | Événement complet |
| R4 : V2 | Organisateurs tiers, commissions, reversements, carte bancaire, résultats avancés | 8 à 10 semaines | Ouverture aux tiers |

![Chronologie indicative (semaines)](diagrammes/road_gantt.png)

*Chronologie indicative (semaines)*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
gantt
  dateFormat  X
  axisFormat  S%s
  section Préparation
  Validation du périmètre et agrégateur : 0, 2
  Maquette et tests utilisateurs : 0, 3
  section R1 Socle
  Données, comptes, vitrine : 2, 5
  Inscription et documents : 4, 8
  section R2 MVP
  Paiement et billets : 7, 11
  Accueil hors ligne : 9, 13
  Recette et répétition : 12, 14
  section Pilote
  Pilote restreint : 14, 16
  section V1
  Équipes, planning, risques avancés : 16, 24
```

</details>


---

## 3. Jalons et critères de passage

| Jalon | Critère | Décideur |
|---|---|---|
| J1 : périmètre validé | Cahier des charges signé, agrégateur choisi, entité légale clarifiée | Gérant |
| J2 : maquette validée | Tests avec 10 utilisateurs, ajustements faits | Opérations, Marketing |
| J3 : recette interne | Cas Critique et Élevé réussis | Opérations, Technique |
| J4 : prêt pour le pilote | Critères du document 06 atteints, conformité signée | Gérant |
| J5 : bilan du pilote | Indicateurs du cahier des charges (chapitre 10) atteints | Gérant |
| J6 : ouverture aux tiers | Contrat, commission, reversements validés | Gérant et conseil juridique |


---

## 4. Backlog MVP priorisé (épopées)

| Ordre | Épopée | Contenu | Effort | Dépendance |
|---|---|---|---|---|
| 1 | Fondations | Projet, CI, base de données, rôles, RLS, journal d’audit, identité visuelle | M | Aucune |
| 2 | Comptes | Création par téléphone, code SMS, profils, lien parent | M | 1 |
| 3 | Événements | Création, catégories, quotas, règlement, publication | M | 1 |
| 4 | Vitrine | Accueil, liste, page événement, partage | M | 3 |
| 5 | Inscription | Parcours adulte et mineur, brouillon, réservation de place | L | 2, 3 |
| 6 | Documents | Téléversement, stockage privé, file de vérification | L | 5 |
| 7 | Paiement | Agrégateur, webhooks, rapprochement, espèces, reçus | L | 5, T1 |
| 8 | Billets | QR signé, activation conditionnelle, billet imprimé | M | 6, 7 |
| 9 | Accueil hors ligne | PWA d’accueil, préchargement, scan, synchronisation | L | 8 |
| 10 | Notifications | SMS, e-mail, modèles, rappels | M | 5 |
| 11 | Tableau de bord | Indicateurs, À traiter, exports, émargement | M | 5, 7 |
| 12 | Risques | Bibliothèque, cotation, matrice | S | 3 |
| 13 | Qualité et mise en production | Tests, performance, accessibilité, sauvegarde, formation | M | Tout |

Effort : S (petit, moins d’une semaine), M (1 à 2 semaines), L (2 à 3 semaines). Estimations à affiner avec le découpage en tâches.


---

## 5. Équipe et rôles

| Rôle | Personne ou besoin | Charge |
|---|---|---|
| Direction technique et développement | Richard NGOUBADJAMBO | Pleine charge pendant le MVP |
| Référent métier | Direction des opérations | Validation hebdomadaire, tests |
| Référent finance | Direction administrative et financière | Agrégateur, politique de remboursement, rapprochement |
| Design et contenus | Direction marketing et communication | Photos, textes, validation des écrans |
| Renfort ponctuel (recommandé) | Développeur ou testeur indépendant | Quelques semaines, pendant R2 |
| Conseil juridique | Externe | Revue ponctuelle (données, contrats, commissions) |


---

## 6. Cérémonies et pilotage

- Point hebdomadaire de 30 minutes avec le gérant et les directions (avancement, décisions, risques).
- Démonstration toutes les deux semaines sur la préproduction.
- Tableau de suivi du backlog (Linear, GitHub Projects ou tableur).
- Compte rendu écrit après chaque point, décisions numérotées.


---

## 7. Décisions à prendre en priorité

| N° | Décision | Échéance | Si retard |
|---|---|---|---|
| D1 | Valider le périmètre du MVP | Semaine 1 | Tout le planning glisse |
| D2 | Choisir l’agrégateur et lancer les formalités | Semaine 2 | Paiement en espèces uniquement au pilote |
| D3 | Valider règles de gestion et politique de remboursement | Semaine 3 | Blocage de R2 |
| D4 | Fournir photos réelles, logo vectoriel, textes légaux | Semaine 4 | Maquette avec images de remplacement |
| D5 | Choisir la passerelle SMS | Semaine 5 | Codes de connexion non envoyables |
| D6 | Désigner le premier événement du pilote et sa jauge | Semaine 6 | Pilote retardé |


---
*Sporting 241 – Event Sport – Roadmap et backlog – v1.0 – 2 décembre 2026*
