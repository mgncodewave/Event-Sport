<p align="center"><img src="assets/logo_sporting241.png" alt="Sporting 241" width="120"></p>

# Plan de tests et de recette

**Stratégie de test, cas, critères d’acceptation**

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

- [1. Objet et stratégie](#1-objet-et-stratégie)
- [2. Environnements de test](#2-environnements-de-test)
- [3. Cas de test principaux](#3-cas-de-test-principaux)
- [4. Critères d’acceptation de la recette](#4-critères-dacceptation-de-la-recette)
- [5. Test de charge et d’endurance](#5-test-de-charge-et-dendurance)
- [6. Répétition générale (J-7)](#6-répétition-générale-j-7)
- [7. Rapport de recette (modèle)](#7-rapport-de-recette-modèle)


---

## 1. Objet et stratégie

Ce plan vérifie que le MVP respecte le cahier des charges et qu’il tient le jour J. Il distingue les tests faits par l’équipe de développement, la recette fonctionnelle faite par les équipes métiers, et la répétition générale terrain.

| Niveau | Qui | Quand | Objectif |
|---|---|---|---|
| Tests automatisés | Direction technique | À chaque modification | Éviter les régressions sur les règles métier, la sécurité et les parcours |
| Recette fonctionnelle | Opérations, Finance, Vérificateurs | Avant le pilote | Valider que la plateforme fait ce qui a été demandé |
| Tests utilisateurs | 5 parents, 5 jeunes, 3 agents d’accueil | Sur maquette puis sur préproduction | Vérifier la compréhension et la facilité |
| Répétition générale | Toute l’équipe | J-7 | Simuler le jour J, réseau coupé compris |
| Pilote | Équipe + participants réels | Premier événement | Valider en vraie grandeur avec jauge limitée |


---

## 2. Environnements de test

- **Appareils** : au moins 3 Android (dont 1 d’entrée de gamme sous Android 8 ou 9, 2 Go de mémoire), 1 iPhone sous iOS 15 ou plus, 1 tablette.
- **Réseaux** : Wi-Fi, 4G, 3G simulée, hors ligne.
- **Navigateurs** : Chrome, Samsung Internet, Safari ; bureau : Chrome, Edge, Firefox.
- **Paiement** : environnement de test de l’agrégateur, puis paiements réels de très faible montant avant l’ouverture.
- **Données** : jeux fictifs (jamais de données réelles de mineurs en test).


---

## 3. Cas de test principaux

| ID | Domaine | Scénario | Résultat attendu | Lien | Priorité |
|---|---|---|---|---|---|
| CT-01 | Inscription | Inscrire un adulte avec un téléphone valide | Compte créé, catégorie proposée, brouillon enregistré | P1 | Critique |
| CT-02 | Inscription | Saisir un code de vérification erroné 5 fois | Verrouillage, message clair, renvoi possible après délai | US-01 | Élevé |
| CT-03 | Inscription | Naissance donnant un âge hors de toute catégorie | Blocage expliqué, alternative proposée | US-03 | Élevé |
| CT-04 | Inscription | Parent inscrit un enfant de 12 ans | Consentement exigé, documents enfant et parent demandés, SMS au parent | P2 | Critique |
| CT-05 | Inscription | Deux inscriptions identiques | Détection du doublon, alerte | RG-03 | Moyen |
| CT-06 | Inscription | Dernière place prise par deux personnes simultanément | Une seule réserve la place, l’autre est informée | RG-04 | Critique |
| CT-07 | Paiement | Paiement Mobile Money réussi | Statut payé en moins d’une minute, reçu et billet générés | US-06 | Critique |
| CT-08 | Paiement | Paiement refusé par l’opérateur | Message clair, reprise possible, place conservée | P4 | Élevé |
| CT-09 | Paiement | Notification de l’agrégateur reçue deux fois | Aucun effet supplémentaire (idempotence) | RG-08 | Critique |
| CT-10 | Paiement | Notification perdue, paiement réussi | Rattrapé par le rapprochement en moins de 10 minutes | RG-08 | Critique |
| CT-11 | Paiement | Montant reçu différent | État « écart », billet bloqué, alerte Finance | RG-08 | Élevé |
| CT-12 | Paiement | Paiement confirmé après expiration de la place | Crédité ; place rattachée ou remboursement lancé | RG-09 | Élevé |
| CT-13 | Paiement | Encaissement en espèces au guichet | Reçu numéroté, billet imprimé, trace en caisse | US-11 | Élevé |
| CT-14 | Documents | Dépôt d’une photo de 6 Mo | Compression à environ 400 Ko, aperçu affiché | US-05 | Moyen |
| CT-15 | Documents | Fichier d’un format non autorisé | Refus avec message explicite | M06 | Moyen |
| CT-16 | Documents | Refus d’un document sans motif | Impossible : motif obligatoire | RG-14 | Moyen |
| CT-17 | Documents | Troisième refus pour un même dossier | Escalade à un gestionnaire | RG-14 | Moyen |
| CT-18 | Documents | Âge du document différent de l’âge déclaré | Alerte à l’écran du vérificateur | US-15 | Élevé |
| CT-19 | Documents | Accès au document par un rôle non autorisé | Refus (politique de sécurité) et journal | RG-19 | Critique |
| CT-20 | Billets | Billet avant paiement confirmé | Statut en attente, raison affichée | RG-05 | Élevé |
| CT-21 | Billets | Deuxième scan du même billet | Refus, heure et porte du premier passage | RG-12 | Critique |
| CT-22 | Billets | QR falsifié | Refus : signature invalide | M07 | Critique |
| CT-23 | Billets | Réémission du billet | Ancien QR invalide, nouveau valide | RG-11 | Moyen |
| CT-24 | Accueil | Scan sans réseau, 500 billets | Aucun scan perdu, résultat en moins d’une seconde | US-26 | Critique |
| CT-25 | Accueil | Deux appareils hors ligne scannent le même billet | À la synchronisation, le plus ancien est retenu, incident créé | RG-13 | Élevé |
| CT-26 | Accueil | Recherche par nom d’un participant dont le QR est illisible | Résultat en moins de 2 secondes | US-27 | Élevé |
| CT-27 | Accueil | Mineur sans autorisation validée | Orange : régularisation requise | RG-12 | Élevé |
| CT-28 | Accueil | Retour du réseau après 2 heures hors ligne | Synchronisation automatique complète | M08 | Critique |
| CT-29 | Back-office | Création d’un événement complet en 3 étapes | Événement publié, visible sur le site | US-16 | Élevé |
| CT-30 | Back-office | Clôture automatique à l’heure fixée | Inscriptions fermées au fuseau Africa/Libreville | RG-06 | Élevé |
| CT-31 | Back-office | Export CSV des paiements | Totaux identiques au journal | US-19 | Élevé |
| CT-32 | Back-office | Rôle Communication tente de voir les paiements | Accès refusé | RG-19 | Élevé |
| CT-33 | Notifications | Rappel J-1 | Envoyé à 17 h aux inscrits validés, contenu conforme à la charte | M12 | Moyen |
| CT-34 | Notifications | Message concernant un mineur | Adressé au parent | RG-17 | Élevé |
| CT-35 | Sécurité | Tentatives d’injection et de requêtes forgées | Refus, aucune fuite | NFR | Critique |
| CT-36 | Performance | Page événement en 3G rapide sur téléphone d’entrée de gamme | LCP ≤ 2,5 s | NFR | Élevé |
| CT-37 | Performance | 100 inscriptions simultanées | Aucune erreur, temps de réponse < 2 s | NFR | Élevé |
| CT-38 | Accessibilité | Parcours P1 au clavier et au lecteur d’écran | Réalisable sans souris, annonces correctes | NFR | Élevé |
| CT-39 | Sauvegarde | Restauration à un instant donné | Données récupérées, paiements cohérents avec l’agrégateur | NFR | Critique |
| CT-40 | Données | Demande de suppression d’un compte | Anonymisation sous 30 jours, journal | US-31 | Moyen |


---

## 4. Critères d’acceptation de la recette

| Critère | Seuil |
|---|---|
| **Cas de priorité Critique réussis** | 100 % |
| **Cas de priorité Élevé réussis** | ≥ 95 %, aucun défaut bloquant ouvert |
| **Défauts bloquants ou majeurs ouverts** | 0 |
| **Paiements d’essai conformes** | 100 sur 100 |
| **Scans hors ligne** | 500 sur 500, 0 perte |
| **Accessibilité** | Aucune violation critique ; score Lighthouse ≥ 95 |
| **Performance** | LCP ≤ 2,5 s en 3G rapide |
| **Restauration de sauvegarde** | Réussie et documentée |


### Gravité des défauts

| Niveau | Définition | Délai de correction |
|---|---|---|
| Bloquant | Empêche un parcours critique (paiement, billet, scan) | Avant toute mise en production |
| Majeur | Parcours possible mais fortement dégradé ou risque de perte de données | Avant le pilote |
| Mineur | Gêne légère, contournement simple | Version suivante |
| Cosmétique | Aspect visuel ou texte | Selon disponibilité |


---

## 5. Test de charge et d’endurance

- **Scénario** : 100 inscriptions et 50 paiements en 5 minutes.
- **Mesures** : temps de réponse, erreurs, utilisation de la base.
- **Endurance de l’accueil** : application d’accueil utilisée 8 heures sans réseau avec 5 appareils.
- **Résultat attendu** : aucune erreur de quota, aucun scan perdu.


---

## 6. Répétition générale (J-7)

1. Installer les appareils d’accueil et précharger la liste de test.
2. Couper le réseau et scanner 100 billets de test.
3. Provoquer volontairement un doublon, un QR faux, un mineur sans autorisation.
4. Rétablir le réseau et vérifier la synchronisation et les incidents.
5. Simuler une panne de plateforme et passer à la feuille d’émargement.
6. Débriefer et corriger avant le gel de J-2.


---

## 7. Rapport de recette (modèle)

| Rubrique | Contenu |
|---|---|
| **Version testée** |  |
| **Date et testeurs** |  |
| **Cas exécutés / réussis / échoués** |  |
| **Défauts ouverts par gravité** |  |
| **Décision** | Accepté, accepté sous réserve, refusé |
| **Signatures** | Direction des opérations, Direction technique, gérant |


---
*Sporting 241 – Event Sport – Plan de tests – v1.0 – 2 décembre 2026*
