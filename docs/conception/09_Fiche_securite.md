<p align="center"><img src="assets/logo_sporting241.png" alt="Sporting 241" width="120"></p>

# Fiche sécurité : prévention du piratage et réponse aux incidents

**Menaces, contrôles, détection et gestion de crise**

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

- [1. Objectifs, périmètre et principes](#1-objectifs-périmètre-et-principes)
- [2. Actifs à protéger et classification des données](#2-actifs-à-protéger-et-classification-des-données)
- [3. Qui peut nous attaquer, et comment](#3-qui-peut-nous-attaquer-et-comment)
- [4. Modélisation des menaces par composant (STRIDE)](#4-modélisation-des-menaces-par-composant-stride)
- [5. Registre des contrôles de sécurité](#5-registre-des-contrôles-de-sécurité)
- [6. Identité, accès et sessions](#6-identité-accès-et-sessions)
- [7. Sécurité applicative](#7-sécurité-applicative)
- [8. Sécurité des paiements et lutte contre la fraude](#8-sécurité-des-paiements-et-lutte-contre-la-fraude)
- [9. Sécurité des billets QR et du contrôle d’accès](#9-sécurité-des-billets-qr-et-du-contrôle-daccès)
- [10. Protection des documents et des données de mineurs](#10-protection-des-documents-et-des-données-de-mineurs)
- [11. Infrastructure, domaine et marque](#11-infrastructure-domaine-et-marque)
- [12. L’équipe et les postes de travail](#12-léquipe-et-les-postes-de-travail)
- [13. Sécurité le jour de l’événement](#13-sécurité-le-jour-de-lévénement)
- [14. Détection, journalisation et alertes](#14-détection-journalisation-et-alertes)
- [15. Réponse aux incidents](#15-réponse-aux-incidents)
- [16. Continuité et reprise](#16-continuité-et-reprise)
- [17. Tests de sécurité et assurance](#17-tests-de-sécurité-et-assurance)
- [18. Feuille de route de la sécurité](#18-feuille-de-route-de-la-sécurité)
- [19. Check-list de mise en production (avant l’ouverture du paiement)](#19-check-list-de-mise-en-production-avant-louverture-du-paiement)
- [20. Hypothèses, limites et points à confirmer](#20-hypothèses-limites-et-points-à-confirmer)
- [Annexe A : exemple de configuration des en-têtes et de la CSP](#annexe-a-exemple-de-configuration-des-en-têtes-et-de-la-csp)
- [Annexe B : vérification d’un webhook et idempotence](#annexe-b-vérification-dun-webhook-et-idempotence)
- [Annexe C : contrôles SQL (journal d’audit, stockage, RLS)](#annexe-c-contrôles-sql-journal-daudit-stockage-rls)
- [Annexe D : fichier security.txt](#annexe-d-fichier-securitytxt)
- [Annexe E : textes courts à publier](#annexe-e-textes-courts-à-publier)

> **À lire d’abord : ce que ce document promet, et ce qu’il ne promet pas**
> Aucun système n’est inviolable. Ce document ne promet pas « zéro piratage » : il vise à **rendre une attaque coûteuse, visible et limitée dans ses effets**, et à garantir qu’un incident se règle vite et proprement.
> Les risques réels d’une plateforme comme Event Sport au Gabon sont d’abord **humains et opérationnels** (compte volé par ingénierie sociale, échange de carte SIM, faux justificatif de paiement, bénévole qui partage un accès) avant d’être techniques. Les mesures ci-dessous traitent les deux.
> Les données de **mineurs** et les **paiements Mobile Money** sont les deux actifs qui justifient le niveau d’exigence le plus élevé.
> Un test d’intrusion par un tiers indépendant avant l’ouverture du paiement (release R2) est recommandé : un auteur ne peut pas auditer seul son propre travail. Le budget est « à confirmer ».


---

## 1. Objectifs, périmètre et principes


### 1.1 Objectifs de sécurité

| Objectif | Formulation | Mesure de réussite |
|---|---|---|
| **Confidentialité** | Seules les personnes autorisées voient les données personnelles, en particulier les documents de mineurs | Zéro fuite ; tout accès aux documents est journalisé et justifié |
| **Intégrité** | Un paiement, une inscription, un billet ou un montant ne peuvent pas être falsifiés | Aucune inscription validée sans paiement confirmé par l’agrégateur (ou encaissement tracé) |
| **Disponibilité** | L’inscription reste possible et l’accueil du jour J fonctionne, y compris sans réseau | Disponibilité de 99,5 % pendant les fenêtres d’ouverture (objectif à valider) ; accueil hors ligne testé |
| **Traçabilité** | Toute action sensible est attribuée à une personne identifiée | Journal d’audit complet et non modifiable |
| **Réversibilité** | Un incident est contenu et la situation restaurée | Restauration testée ; délais cibles de la section 15 |


### 1.2 Périmètre

- **Inclus** : site public et espace participant (PWA), console d’administration, application d’accueil hors ligne, API et fonctions serveur, base de données, stockage de documents, intégration de paiement, SMS et e-mail, DNS et domaine, dépôts de code, comptes d’administration des services tiers, postes de travail de l’équipe, appareils d’accueil du jour J.
- **Hors périmètre du document** : sécurité physique des lieux d’événement (traitée dans le registre de risques, document 05), sécurité interne des opérateurs Mobile Money et de l’agrégateur (on vérifie leurs garanties, on ne les audite pas).


### 1.3 Principes directeurs

| Principe | Application concrète |
|---|---|
| **Défense en profondeur** | Aucune mesure ne repose sur une seule barrière : navigateur, API, base (RLS) et stockage vérifient chacun les droits |
| **Moindre privilège** | Chaque rôle, clé et compte de service n’a que les droits nécessaires, limités à un événement et à une durée quand c’est possible |
| **Ne jamais faire confiance au client** | Prix, âge, catégorie, statut de paiement et droits sont recalculés côté serveur |
| **Sûr par défaut** | Un nouvel utilisateur n’a aucun droit ; une nouvelle table est protégée (RLS activée) avant tout accès ; un refus est la réponse par défaut |
| **Échec fermé** | En cas de doute ou d’erreur de vérification (signature de webhook, droit), l’action est refusée et alertée, jamais acceptée |
| **Minimisation** | Ce qu’on ne collecte pas ne peut pas être volé : pas de données de carte, pas de pièces conservées au-delà de 30 jours |
| **Dégradation maîtrisée** | Si la plateforme tombe, un plan papier prend le relais (document 05) ; la sécurité ne doit pas bloquer l’accueil d’un enfant, elle doit l’encadrer |
| **Auditabilité** | Tout ce qui est sensible laisse une trace exploitable, sans y mettre de données personnelles inutiles |


---

## 2. Actifs à protéger et classification des données

| Actif | Niveau | Impact si compromis | Protection principale |
|---|---|---|---|
| **Documents d’identité et actes de naissance (mineurs)** | Critique | Atteinte grave à des enfants, sanction légale, perte de confiance définitive | Stockage privé, adresses signées de 5 minutes, accès journalisé, suppression à J+30 |
| **Comptes administrateur, Finance, Gestionnaire** | Critique | Prise de contrôle de la plateforme, remboursements frauduleux, exports massifs | Second facteur fort obligatoire, sessions courtes, alertes de connexion |
| **Clés et secrets (clé privée de signature des billets, clés de service, secret de webhook)** | Critique | Faux billets, faux paiements, accès total à la base | Coffre de secrets, rotation, jamais dans le code ni dans le navigateur |
| **Données de paiement (références, montants, numéros de téléphone Mobile Money)** | Élevé | Fraude, atteinte à la vie privée | Aucune donnée de carte ou de code secret ; numéros masqués à l’affichage |
| **Base des participants (identité, contacts, contacts d’urgence, santé facultative)** | Élevé | Fuite de données personnelles, harcèlement, démarchage | RLS, exports limités et journalisés, pseudonymisation |
| **Données de santé facultatives (allergies, aptitude)** | Élevé | Donnée sensible : sanction légale, discrimination | Consentement explicite, accès restreint, suppression à J+30 |
| **Billets et jetons QR** | Moyen | Entrées frauduleuses, revente, files perturbées | Signature Ed25519, usage unique, révocation, contrôle d’identité en cas de doute |
| **Journal d’audit** | Élevé | Perte de preuve, dissimulation d’une attaque | Écriture seule, sauvegarde séparée, accès restreint |
| **Marque, domaine, réseaux sociaux, messagerie** | Moyen | Hameçonnage au nom de Sporting 241, atteinte à la réputation | Verrou du registrar, second facteur, SPF, DKIM et DMARC |
| **Pages publiques et catalogue** | Faible | Défiguration, désinformation (date ou lieu erroné) | Déploiement par revue, restauration en un clic |

Niveaux : Critique, Élevé, Moyen, Faible. Ils pilotent la priorité de traitement des menaces (section 4) et les délais de réaction (section 15).


---

## 3. Qui peut nous attaquer, et comment

La liste ci-dessous part du contexte réel : événements sportifs de jeunes, argent mobile, équipe réduite, réseau instable, forte présence de réseaux sociaux. Elle ne cherche pas à être exhaustive, elle cherche à être **réaliste**.

| Profil | Motivation | Vecteurs probables | Vraisemblance |
|---|---|---|---|
| **Opportuniste (scripts, robots)** | Détourner des ressources, trouver une faille évidente | Analyse automatique de failles connues, formulaires inondés, envoi massif de codes SMS à des numéros surtaxés | Élevé |
| **Fraudeur à l’inscription ou au paiement** | Obtenir une entrée ou un remboursement sans payer | Fausse capture d’écran de confirmation Mobile Money, faux appel « du support », billet copié | Élevé |
| **Usurpateur d’identité (ingénierie sociale)** | Prendre un compte, obtenir un code | Appel ou message se faisant passer pour Sporting 241 ; demande d’un code SMS ; échange de carte SIM | Élevé |
| **Revendeur de billets** | Revendre ou dupliquer des billets | Capture d’écran de QR, partage de billet, faux billets | Moyen |
| **Initié (bénévole, agent, prestataire)** | Curiosité, revente de données, favoritisme, arrangement personnel | Compte partagé, export de liste, photographie de documents, remboursement complice | Moyen |
| **Parent ou participant mécontent** | Contester une décision, nuire à la réputation | Pression sur le personnel, diffusion de captures d’écran, fausses accusations | Moyen |
| **Hameçonneur de marque** | Escroquer le public au nom de l’organisation | Faux site, faux compte social, faux lien de paiement (voir section 11) | Moyen |
| **Concurrent ou activiste** | Perturber un événement, nuire à l’image | Déni de service, publication de fausses informations, défiguration | Faible à moyen |
| **Criminel opportuniste ciblant des appareils** | Vol d’appareil, accès aux comptes | Ordinateur ou téléphone d’accueil volé ou perdu | Moyen |
| **Attaquant sur la chaîne d’approvisionnement** | Compromettre un paquet ou un service tiers | Dépendance npm piégée, compte GitHub ou Vercel volé | Faible à moyen |

> **Le point faible n° 1 : le téléphone**
> La connexion par code SMS est adaptée à l’usage local, mais elle repose sur le numéro de téléphone. L’**échange de carte SIM**, la perte du téléphone et l’ingénierie sociale sont des vecteurs réels. Pour les rôles à fort pouvoir (Admin, Finance, Gestionnaire), le code SMS ne suffit donc **pas** : un second facteur indépendant du SMS (application d’authentification ou clé d’accès) est obligatoire. La fiche technique (document 02, section 9) est alignée sur ce point.


---

## 4. Modélisation des menaces par composant (STRIDE)

STRIDE classe les menaces en six familles : usurpation (S), falsification (T), répudiation (R), divulgation d’information (I), déni de service (D), élévation de privilèges (E).

| Composant | Menace | Famille | Scénario | Mesure principale | Réf. |
|---|---|---|---|---|---|
| **Connexion par SMS** | Usurpation de compte | S | SIM échangée ou code obtenu par ruse | Limites de débit, alertes de nouvel appareil, second facteur pour les rôles à pouvoir | SEC-01 |
| **Connexion par SMS** | Facture SMS gonflée | D | Robot qui déclenche des milliers d’envois | Plafonds par numéro, IP, préfixe pays ; captcha discret ; alerte de budget | SEC-02 |
| **API inscription** | Accès à l’inscription d’autrui | I, E | Modification d’un identifiant dans l’URL (IDOR) | RLS, contrôle d’appartenance côté serveur, identifiants non devinables | SEC-04 |
| **API inscription** | Prix ou catégorie falsifiés | T | Requête modifiée avec un autre tarif | Calcul serveur, valeurs du client ignorées | SEC-05 |
| **Réservation de places** | Sur-réservation ou blocage de places | T, D | Rafale de réservations simultanées ou réservations non payées | Réservation atomique, expiration 15 minutes, plafond par compte | SEC-06 |
| **Dépôt de documents** | Fichier piégé ou énorme | T, D | Faux PDF contenant du code, fichier de plusieurs Go | Contrôle du type réel, taille maximale, ré-encodage, stockage hors du domaine applicatif | SEC-10 |
| **Consultation de documents** | Fuite de documents de mineurs | I | Lien partagé, vérificateur malveillant, compte volé | Adresse signée courte, filigrane, journal, alerte d’accès hors service | SEC-11 |
| **Webhook de paiement** | Faux paiement | S, T | Appel falsifié « paiement confirmé » vers notre URL | Signature vérifiée, anti-rejeu, montant et référence contrôlés, rapprochement | SEC-14 |
| **Écran « paiement réussi »** | Fausse confirmation | T | Retour navigateur forgé ou capture d’écran | Confirmation uniquement par webhook ou rapprochement, jamais par le navigateur | SEC-15 |
| **Remboursement** | Remboursement frauduleux | T, R | Compte Finance volé ou complice | Double validation au-delà d’un seuil, notification, journal | SEC-16 |
| **Billet QR** | Faux billet, copie | S, T | QR fabriqué ou capturé et partagé | Signature Ed25519, usage unique, liste de révocation | SEC-18 |
| **Accueil hors ligne** | Double passage entre appareils | T | Même billet scanné sur deux appareils sans réseau | Limite connue et assumée : détection à la synchronisation, incident créé | SEC-19 |
| **Appareil d’accueil** | Appareil perdu ou volé | I | Liste des participants dans un téléphone volé | Liste chiffrée, code PIN, effacement à distance de la session, comptes temporaires | SEC-20 |
| **Console d’administration** | Élévation de privilèges | E | Utilisateur qui s’attribue un rôle | Rôles modifiables seulement par l’Admin, contrôles en base, journal des changements | SEC-07 |
| **Exports et rapports** | Fuite par export | I | Export complet envoyé par messagerie | Exports filtrés par rôle, pseudonymisés, journalisés, alerte sur gros volume | SEC-12 |
| **Base de données** | Perte ou corruption | T, D | Erreur humaine, panne, rançongiciel | Sauvegardes, restauration testée, export hors plateforme | SEC-30 |
| **Dépôts de code et déploiement** | Code piégé en production | T | Compte GitHub volé, dépendance malveillante | Second facteur, branche protégée, revue, audit des dépendances | SEC-24 |
| **Messagerie et notifications** | Hameçonnage au nom de la marque | S | E-mail ou SMS imitant Sporting 241 | SPF, DKIM, DMARC, nom d’expéditeur SMS fixe, consigne publique | SEC-27 |
| **Journal d’audit** | Effacement de traces | R | Administrateur qui efface son action | Écriture seule, copie hors base, accès restreint | SEC-13 |
| **Service worker et cache** | Données sensibles en cache | I | Documents ou réponses privées stockés sur un appareil partagé | Aucune réponse privée dans le cache partagé, purge à la déconnexion | SEC-09 |


---

## 5. Registre des contrôles de sécurité

Chaque menace de la section 4 est rattachée à un contrôle numéroté, une preuve de test (section 17) et une phase de mise en œuvre : **MVP** (releases R1 et R2), **V1** (R3), **V2** (organisateurs tiers). Un contrôle « MVP » conditionne l’ouverture du paiement.

| Réf. | Contrôle | Détail | Preuve | Phase |
|---|---|---|---|---|
| **SEC-01** | Authentification par téléphone | Code à 6 chiffres, haché en base, usage unique, valable 10 minutes, 5 essais ; nouvel appareil notifié ; second facteur (application d’authentification) obligatoire pour Admin, Finance, Gestionnaire, Vérificateur | T01, T02 | MVP |
| **SEC-02** | Anti-abus des envois SMS | Plafonds par numéro, par IP et par préfixe pays ; délai de 60 s entre deux envois ; captcha discret avant envoi ; alerte de budget SMS | T03 | MVP |
| **SEC-03** | Sessions | Jeton d’accès court, rotation du jeton de renouvellement avec détection de réutilisation, expiration par inactivité, déconnexion partout possible | T04 | MVP |
| **SEC-04** | Contrôle d’accès aux objets | RLS sur toutes les tables, contrôle d’appartenance côté serveur, identifiants aléatoires (UUID), aucune confiance dans l’identifiant reçu | T05, T06 | MVP |
| **SEC-05** | Valeurs calculées côté serveur | Prix, catégorie, âge, quota, statut de paiement : toute valeur du client est ignorée ou revérifiée | T07 | MVP |
| **SEC-06** | Réservation atomique | Verrou en base, expiration à 15 minutes, plafond de réservations en attente par compte | T08 | MVP |
| **SEC-07** | Gestion des rôles | Seul l’Admin attribue un rôle ; rôles limités à un événement et à une durée ; changement journalisé et notifié | T09 | MVP |
| **SEC-08** | Protections applicatives | Validation Zod de toute entrée, requêtes paramétrées, échappement, CSP, HSTS, anti-CSRF, CORS restreint | T10, T11 | MVP |
| **SEC-09** | Cache et stockage local | Aucune réponse privée dans le cache partagé ; purge à la déconnexion ; liste d’accueil chiffrée | T12 | MVP |
| **SEC-10** | Dépôt de fichiers | Type réel vérifié (signature du fichier), taille maximale, ré-encodage des images (métadonnées retirées), nom de fichier généré, stockage privé | T13 | MVP |
| **SEC-11** | Consultation de documents | Adresse signée de 5 minutes, filigrane nominatif, journal, quota horaire, alerte hors service | T14 | MVP |
| **SEC-12** | Exports | Filtrés par rôle, colonnes minimales, journalisés, alerte au-delà d’un volume ; pas d’export des documents | T15 | MVP |
| **SEC-13** | Journal d’audit | Écriture seule (aucune mise à jour ni suppression), copie quotidienne hors base, conservation 12 mois | T16 | MVP |
| **SEC-14** | Webhooks de paiement | Signature vérifiée, anti-rejeu par horodatage et identifiant d’événement, montant et référence contrôlés, idempotence | T17, T18 | MVP |
| **SEC-15** | Confirmation de paiement | Seuls le webhook signé et le rapprochement confirment ; le retour navigateur et les captures ne valent rien | T19 | MVP |
| **SEC-16** | Remboursements | Droit réservé à Finance ; double validation au-delà d’un seuil ; notification au gérant ; plafond journalier | T20 | MVP |
| **SEC-17** | Caisse au guichet | Reçus numérotés, session de caisse par agent, clôture contrôlée par une autre personne, écarts tracés | T21 | MVP |
| **SEC-18** | Billets QR | Jeton signé Ed25519 avec identifiant de clé, usage unique, liste de révocation, aucun renseignement personnel dans le QR | T22, T23 | MVP |
| **SEC-19** | Double passage hors ligne | Limite assumée : détection à la synchronisation, incident créé, le plus ancien passage fait foi | T24 | MVP |
| **SEC-20** | Appareils d’accueil | Code PIN, verrouillage automatique, liste chiffrée, session révocable à distance, liste purgée après l’événement | T25 | MVP |
| **SEC-21** | Comptes temporaires du jour J | Comptes nominatifs créés pour l’événement, expiration automatique, aucun compte partagé | T26 | MVP |
| **SEC-22** | Secrets | Coffre de secrets, jamais dans le code ni dans le navigateur, rotation planifiée, détection de secrets dans les commits | T27 | MVP |
| **SEC-23** | Durcissement des services | Configuration de Supabase, Vercel et du DNS selon la section 11 ; environnements séparés | T28 | MVP |
| **SEC-24** | Chaîne de développement | Second facteur sur GitHub, branche protégée, revue obligatoire, audit des dépendances, versions verrouillées | T29 | MVP |
| **SEC-25** | Postes et comptes de l’équipe | Second facteur partout, gestionnaire de mots de passe, disque chiffré, comptes administrateur distincts des comptes courants | T30 | MVP |
| **SEC-26** | Domaine et DNS | Verrou du registrar, second facteur, DNSSEC si disponible, enregistrement CAA, surveillance de l’expiration | T31 | MVP |
| **SEC-27** | Protection de la marque | SPF, DKIM, DMARC progressif, identifiant d’expéditeur SMS fixe, page « Comment reconnaître nos messages » | T32 | MVP |
| **SEC-28** | Résistance aux abus et à la charge | Limitation de débit par route, pare-feu applicatif, mode défi en cas d’attaque, test de charge à 100 simultanés | T33 | MVP |
| **SEC-29** | Surveillance et alertes | Journaux centralisés, alertes de la section 14, astreinte pendant les ouvertures et le jour J | T34 | MVP |
| **SEC-30** | Sauvegarde et restauration | Sauvegarde quotidienne, export hebdomadaire chiffré hors plateforme, restauration testée avant production puis chaque trimestre | T35 | MVP |
| **SEC-31** | Conservation et suppression | Tâche planifiée de suppression des documents à J+30 avec rapport de contrôle ; purge des appareils | T36 | MVP |
| **SEC-32** | Revue des accès | Revue mensuelle des rôles et comptes ; départ d’un membre = retrait le jour même | T37 | V1 |
| **SEC-33** | Chiffrement applicatif des documents | Chiffrement par enveloppe avant stockage, clés séparées par événement | T38 | V1 |
| **SEC-34** | Analyse antivirus des fichiers | Analyse asynchrone des dépôts avant mise à disposition du vérificateur | T13 | V1 |
| **SEC-35** | Test d’intrusion externe | Avant l’ouverture du paiement (R2), puis chaque année et avant l’ouverture aux tiers | T39 | MVP |
| **SEC-36** | Isolation multi-organisation | Organisation_id sur chaque ligne, RLS testée par paires d’organisations, aucune requête sans filtre | T40 | V2 |
| **SEC-37** | Sécurité des reversements | Changement de numéro bénéficiaire : délai de 24 h, double validation, notification | T41 | V2 |


---

## 6. Identité, accès et sessions


### 6.1 Connexion par téléphone

- **Code à usage unique** : 6 chiffres générés par un générateur cryptographique, **stockés sous forme hachée**, valables 10 minutes, 5 essais, puis blocage temporaire du numéro.
- **Message SMS** : mentionne le nom de l’événement ou de l’organisation, rappelle de ne jamais communiquer le code, n’inclut aucun lien cliquable de connexion.
- **Numéro de confiance** : le numéro est vérifié à la création. Changer de numéro exige la vérification de l’ancien **et** du nouveau, avec notification sur l’ancien. Pour les rôles à pouvoir, le changement est différé de 24 h.
- **Réponses neutres** : l’écran ne révèle pas si un numéro possède un compte (pas d’énumération des comptes).

| Limite | Valeur proposée | Raison |
|---|---|---|
| **Envois de code par numéro** | 3 par 15 minutes, 10 par 24 heures | Empêche de harceler un numéro et de gonfler la facture |
| **Envois de code par adresse IP** | 20 par heure | Limite les robots ; ajustable pour une salle où tout le monde partage une IP (jour d’ouverture) |
| **Essais de code** | 5 par code, puis 15 minutes de pause | Rend la devinette impraticable (1 chance sur 200 000 par code) |
| **Délai entre deux envois** | 60 secondes | Évite les rafales |
| **Préfixes pays autorisés** | Gabon (+241) et une liste explicite de pays de la diaspora | Réduit l’exposition aux numéros surtaxés à l’étranger |
| **Budget SMS** | Plafond quotidien avec alerte à 50 % et blocage à 100 % | Une attaque de type « inondation de SMS » coûte de l’argent : le blocage limite la perte |

Les valeurs sont des propositions de départ à calibrer lors des tests de charge. Le plafond de budget SMS est une protection financière autant que technique.


### 6.2 Second facteur pour les rôles à pouvoir

- Obligatoire pour Admin, Finance, Gestionnaire d’événement et Vérificateur de documents : **application d’authentification (code temporaire)** ; clé d’accès (passkey) si le service d’authentification retenu la prend en charge (à vérifier à l’implémentation).
- Le code SMS **ne compte pas** comme second facteur pour ces rôles, à cause du risque d’échange de carte SIM.
- **Codes de secours** générés à l’activation, imprimés ou conservés hors ligne ; leur utilisation déclenche une alerte.
- Les comptes Admin et Finance utilisent un **poste identifié** et un navigateur à jour ; pas d’opération administrative depuis un cybercafé ou un Wi-Fi public.


### 6.3 Sessions

| Type de session | Durée de vie maximale | Inactivité | Règles |
|---|---|---|---|
| **Participant et parent** | 30 jours (renouvelable) | — | Déconnexion à distance depuis le profil ; alerte lors d’un nouvel appareil |
| **Coach** | 14 jours | — | Mêmes règles |
| **Gestionnaire, Vérificateur, Communication** | 12 heures | 30 minutes | Second facteur à chaque nouvelle session |
| **Finance, Admin** | 8 heures | 15 minutes | Second facteur à chaque nouvelle session ; réauthentification avant remboursement ou changement de rôle |
| **Agent d’accueil (jour J)** | Durée de l’événement + 4 heures | — | Liée à l’appareil ; compte temporaire ; révocable à distance |

- Jetons de renouvellement à usage unique avec **détection de réutilisation** : une réutilisation révoque toute la famille de sessions.
- Cookies marqués Secure et SameSite ; HttpOnly lorsque la bibliothèque d’authentification le permet (à vérifier à l’implémentation, car certains clients doivent lire le jeton).
- Aucune session n’est conservée dans le stockage local pour la console d’administration.


### 6.4 Rôles, permissions et séparation des tâches

- Les permissions sont celles de la matrice du cahier des charges (document 01, section 2). **Aucun contrôle n’est réalisé uniquement dans l’interface** : chaque route et chaque ligne de base de données revérifie le droit.
- **Séparation des tâches** : celui qui crée un remboursement n’est pas celui qui l’approuve au-delà du seuil ; celui qui encaisse au guichet n’est pas celui qui clôture la caisse ; l’Admin gère les rôles mais ne voit pas les documents (accès exceptionnel journalisé avec motif).
- **Accès d’urgence (« bris de glace »)** : un accès administrateur exceptionnel à des documents exige un motif écrit, une validation du gérant, une durée limitée et une alerte automatique.
- **Liaison parent-enfant** : un lien de filiation est confirmé par un vérificateur à partir d’un document ; la rupture ou la modification d’un lien est vérifiée de la même manière. Cela empêche de « s’attribuer » un enfant.
- **Cycle de vie** : création sur demande validée, revue mensuelle, retrait le jour du départ, comptes temporaires à expiration automatique.


---

## 7. Sécurité applicative


### 7.1 Couverture des risques courants du web et des API

La grille suit les catégories des référentiels OWASP Top 10 et OWASP API Security Top 10. Les numéros de version de ces référentiels évoluant, la recette s’appuie sur la version en vigueur et sur le niveau 2 du référentiel ASVS.

| Risque | Application dans Event Sport | Mesure |
|---|---|---|
| **Contrôle d’accès défaillant (IDOR, accès à l’objet d’autrui)** | Billet, inscription, document, reçu, enfant d’une autre famille | RLS, contrôle d’appartenance côté serveur, tests de matrice rôle par ressource, identifiants aléatoires |
| **Autorisation au niveau des champs** | Un rôle voit un champ qu’il ne devrait pas (santé, numéro) | Vues et fonctions limitées par rôle ; réponses API construites champ par champ, jamais de renvoi brut d’une ligne |
| **Affectation de masse** | Un client envoie « role », « statut », « prix » dans un formulaire | Schémas Zod en liste blanche : tout champ non prévu est rejeté |
| **Injection (SQL, commandes)** | Recherche, filtres, exports | Requêtes paramétrées uniquement, pas de SQL construit par concaténation, droits minimaux du compte applicatif |
| **Script intersite (XSS)** | Noms, messages, notes de vérification, libellés | Échappement par défaut du framework, interdiction du rendu HTML brut, CSP avec nonce, assainissement des contenus riches |
| **Requête intersite (CSRF)** | Actions de la console (remboursement, rôle) | Cookies SameSite, jeton anti-CSRF, vérification de l’origine, réauthentification pour les actions critiques |
| **Falsification de requête côté serveur (SSRF)** | Récupération d’une image ou d’une URL fournie | Aucune récupération d’URL arbitraire ; liste blanche de domaines |
| **Configuration de sécurité incorrecte** | Tables sans RLS, buckets publics, messages d’erreur détaillés | Contrôles automatisés en intégration continue, revue de la section 11 |
| **Composants vulnérables** | Dépendances npm, images, plugins | Audit à chaque fusion, mises à jour hebdomadaires, nombre de dépendances réduit |
| **Journalisation insuffisante** | Attaque non détectée | Section 14 |
| **Consommation de ressources sans limite** | Rafales d’inscriptions, téléversements, exports lourds | Limitation de débit, tailles maximales, pagination obligatoire, délais d’exécution |
| **Exposition de données par erreur** | Messages d’erreur, traces, source maps | Erreurs génériques côté client, détail uniquement dans les journaux, source maps non publiques |


### 7.2 En-têtes de sécurité

| En-tête | Valeur proposée | Rôle |
|---|---|---|
| **Content-Security-Policy** | default-src 'self' ; script-src avec nonce et strict-dynamic ; frame-ancestors 'none' ; object-src 'none' ; base-uri 'self' ; form-action 'self' | Limite les scripts exécutables et l’intégration dans un cadre tiers |
| **Strict-Transport-Security** | max-age=63072000 ; includeSubDomains ; preload (après validation) | Impose HTTPS |
| **X-Content-Type-Options** | nosniff | Empêche la devinette de type de fichier |
| **Referrer-Policy** | strict-origin-when-cross-origin | Évite de divulguer des URL internes |
| **Permissions-Policy** | camera=(self), microphone=(), geolocation=(), payment=() | Seule la caméra est autorisée (scan du QR) |
| **Cross-Origin-Opener-Policy** | same-origin | Isole la fenêtre de la page |
| **Cache-Control (réponses privées)** | no-store | Aucun stockage de documents ou de données privées |

Un exemple de configuration figure en annexe A. La CSP se déploie d’abord en mode « rapport seul » avant d’être imposée, pour éviter de casser l’application.


### 7.3 Dépôt de fichiers

- **Formats** : JPEG, PNG, WebP et, au besoin, PDF. Le type est déterminé par le **contenu du fichier** (signature), pas par l’extension ni par l’en-tête fourni.
- **Taille** : 8 Mo maximum ; compression côté téléphone avant envoi pour économiser les données mobiles.
- **Traitement** : les images sont ré-encodées côté serveur, ce qui supprime les métadonnées (position GPS, appareil) et neutralise les contenus piégés. Un PDF n’est accepté que s’il passe un contrôle de taille, de pages et d’absence de scripts ; sinon une photo est demandée.
- **Stockage** : bucket privé, nom de fichier aléatoire, chemin `compte/inscription/fichier`, jamais d’adresse publique permanente.
- **Antivirus** : analyse asynchrone avant mise à disposition du vérificateur (V1).
- **Limites** : 10 fichiers par inscription, 30 dépôts par heure et par compte.


### 7.4 Limitation de débit par route

| Route | Limite proposée | Clé de comptage | Dépassement |
|---|---|---|---|
| **Envoi de code de connexion** | Voir section 6.1 | Numéro, IP | Blocage temporaire, alerte |
| **Vérification du code** | 5 essais par code | Numéro | Invalidation du code |
| **Création d’inscription et réservation** | 10 par heure et par compte | Compte | Message d’attente |
| **Déclenchement d’un paiement mobile** | 3 par heure et par numéro payeur ; 10 par compte et par jour | Numéro payeur, compte | Refus et alerte (évite d’inonder un tiers de demandes de paiement) |
| **Dépôt de document** | 30 par heure | Compte | Refus |
| **Recherche et listes (console)** | 120 par minute | Compte | Ralentissement |
| **Exports** | 5 par heure | Compte | Refus et alerte |
| **Pages publiques** | Cache et limites par IP | IP | Défi automatique (voir section 11) |


### 7.5 PWA, service worker et stockage local

- Le service worker ne met en cache que des **ressources publiques et statiques** ; les réponses d’API privées et les documents ne sont jamais conservés.
- À la déconnexion, le cache applicatif et les bases locales du participant sont **purgés**.
- La liste d’accueil hors ligne est **chiffrée** avec une clé dérivée du PIN de l’agent et d’un secret de session ; elle est effacée à la fin de la session d’accueil.
- Le stockage des navigateurs mobiles peut être purgé par le système : la liste papier reste le secours, et rien d’essentiel n’est conservé uniquement en local.


---

## 8. Sécurité des paiements et lutte contre la fraude


### 8.1 Règles de base

- **Aucune donnée de carte ni code secret** de Mobile Money ne transite ni n’est stockée par la plateforme. Le client valide le paiement sur son téléphone, chez l’opérateur.
- **Source de vérité** : le serveur et l’agrégateur. Une page « paiement réussi » affichée dans le navigateur n’a aucune valeur de preuve.
- **Machine d’états** : une inscription n’avance que dans un sens (en attente, payée, validée…). Un retour en arrière exige une action Finance journalisée.
- **Montants** : calculés et comparés côté serveur à la réponse de l’agrégateur ; tout écart place le dossier en état « écart » avec alerte.
- **Journal brut** : chaque notification de l’agrégateur est conservée telle quelle, avec la décision prise.


### 8.2 Webhooks : signature, rejeu et idempotence

1. Lire le **corps brut** de la requête avant tout traitement (une re-sérialisation casserait la signature).
2. Vérifier la **signature** selon la méthode documentée par l’agrégateur, avec une comparaison à temps constant.
3. Contrôler l’**horodatage** (tolérance de 5 minutes) et l’**identifiant d’événement** pour refuser les rejeux.
4. Vérifier que la **référence** existe, que le **montant** et la **devise** correspondent, et que l’état est compatible.
5. Enregistrer l’événement dans une table à **clé unique** ; si l’insertion échoue parce qu’il existe déjà, ignorer sans effet.
6. Répondre rapidement ; déléguer les traitements longs à une tâche asynchrone.
7. En cas d’échec de vérification : **refuser**, journaliser, et alerter après un seuil de tentatives.

Le schéma exact de signature dépend de l’agrégateur retenu (certains utilisent un HMAC, d’autres une signature asymétrique de la requête). L’exemple de l’annexe B est illustratif : suivre la documentation officielle du fournisseur choisi.


### 8.3 Fraudes spécifiques et parades

| Fraude | Comment elle se passe | Parade |
|---|---|---|
| **Fausse capture de paiement** | Le participant montre une image de confirmation Mobile Money à l’agent | L’agent ne valide jamais sur capture : il consulte l’état dans l’outil ou régularise par encaissement tracé |
| **Faux support** | Un faux « conseiller » demande le code SMS ou le PIN | Message permanent : « Nous ne demandons jamais votre code ni votre PIN » ; formation de l’équipe |
| **Inondation de demandes de paiement** | Un attaquant déclenche des demandes de paiement vers le numéro d’un tiers | Plafond par numéro payeur, confirmation du numéro affiché masqué, alerte |
| **Double paiement** | Le client paie deux fois par impatience | Idempotence, écran « en attente » explicite, crédit ou remboursement tracé |
| **Remboursement complice** | Un compte Finance rembourse un proche | Double validation au-delà d’un seuil, notification au gérant, plafond journalier, revue hebdomadaire |
| **Détournement de reversement (V2)** | Un organisateur tiers change son numéro de réception | Délai de 24 h, double validation, notification sur l’ancien numéro, reversement test |
| **Détournement de caisse** | Un agent encaisse sans enregistrer | Reçus numérotés, rapprochement entre carnet et système, clôture contrôlée, comptage contradictoire |
| **Prix ou promotion falsifiés** | Un client modifie la requête | Calcul serveur, codes promotionnels à usage et à plafond limités |


### 8.4 Contrôles de rapprochement

- Rapprochement automatique toutes les 10 minutes avec l’agrégateur pour les paiements en attente.
- Rapprochement **quotidien** Finance : total plateforme, total agrégateur, total caisse.
- Seuil d’alerte sur les écarts (montant et nombre) à fixer par la Direction administrative et financière.
- Rapport de clôture signé après chaque événement.


---

## 9. Sécurité des billets QR et du contrôle d’accès


### 9.1 Ce que le billet garantit, et ce qu’il ne garantit pas

| Question | Réponse honnête |
|---|---|
| **Un faux QR peut-il être fabriqué ?** | Non, tant que la clé privée de signature reste secrète : sans elle, une signature Ed25519 valide est hors de portée |
| **Un QR capturé peut-il être partagé ?** | Oui, techniquement. La parade est l’**usage unique** : le second passage est refusé et signalé. Le premier à scanner gagne, d’où le contrôle d’identité en cas de doute |
| **Deux appareils hors ligne peuvent-ils accepter le même billet ?** | Oui, tant qu’ils ne sont pas synchronisés. C’est une **limite assumée** : un incident est créé à la synchronisation ; la répartition des participants par porte et la synchronisation fréquente en zone couverte réduisent le risque |
| **Un QR change-t-il à chaque affichage ?** | Non. Un QR dynamique exigerait un secret par billet dans la liste préchargée, ce qui rendrait un appareil volé plus dangereux. Non retenu pour le MVP ; réévaluation en V1 |
| **Le QR contient-il des données personnelles ?** | Non : uniquement des identifiants opaques et une signature |


### 9.2 Contrôles à la porte

- Le scan vérifie, dans l’ordre : **signature valide**, **billet présent dans la liste**, **non révoqué**, **non déjà utilisé**, **bonne session**. Le résultat affiche nom, catégorie et âge afin que l’agent compare à la personne présente.
- Un billet de **mineur** affiche l’état des documents et du consentement ; sans validation, il est mis en attente (régularisation, jamais d’accès automatique).
- Un billet authentique **absent de la liste** (émis après le dernier préchargement) conduit à la recherche manuelle et à la régularisation.
- Une **révocation** (remboursement, fraude, correction) est incluse dans le manifeste à chaque synchronisation.
- Tous les scans (acceptés, refusés, doubles) sont horodatés et rattachés à l’agent et à l’appareil.


### 9.3 Gestion des clés de signature

- La **clé privée** n’existe que dans le coffre de secrets du serveur ; elle n’est ni dans le dépôt de code, ni dans le navigateur, ni dans l’application d’accueil.
- Chaque jeton porte un **identifiant de clé** (`kid`) : pendant une rotation, deux clés publiques sont acceptées.
- **Rotation** : annuelle, ou immédiate en cas de doute ; procédure testée avant la mise en production (section 15, scénario « clé compromise »).
- La **clé publique** est embarquée dans l’application d’accueil et rafraîchie à la synchronisation.


---

## 10. Protection des documents et des données de mineurs


### 10.1 Chaîne de protection du document

![Cycle de vie d’un document d’identité](diagrammes/sec_docs.png)

*Cycle de vie d’un document d’identité*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
flowchart LR
  A["Dépôt par le parent<br/>(HTTPS, taille et type contrôlés)"] --> B["Ré-encodage serveur<br/>métadonnées retirées"]
  B --> C[("Stockage privé<br/>nom aléatoire")]
  C --> D{"Vérificateur<br/>autorisé ?"}
  D -->|"Oui"| E["Adresse signée 5 min<br/>filigrane nominatif"]
  D -->|"Non"| X["Refus + alerte"]
  E --> F["Journal : qui, quand, quel dossier"]
  F --> G["Décision : validé ou refusé"]
  G --> H["Suppression à J+30<br/>avec rapport de contrôle"]
```

</details>


### 10.2 Mesures

| Mesure | Détail |
|---|---|
| **Accès strictement nécessaire** | Seul le vérificateur de l’événement concerné peut ouvrir un document, pour la durée de l’événement |
| **Adresse signée courte** | Valable 5 minutes, usage dans le navigateur, réponses sans mise en cache |
| **Filigrane nominatif** | Nom du vérificateur, date et heure superposés à l’image. Il ne bloque pas une capture d’écran, mais il **dissuade** et **identifie la source** d’une fuite |
| **Pas de téléchargement** | Affichage en ligne uniquement ; aucun bouton d’export pour les documents |
| **Quota et alerte** | Nombre maximal de documents consultés par heure ; alerte en cas de dépassement ou de consultation hors des horaires de service |
| **Journal de consultation** | Qui, quel document, quand, depuis quel appareil ; conservé 12 mois |
| **Engagement de confidentialité** | Chaque vérificateur et agent signe un engagement avant d’obtenir un accès ; la violation entraîne le retrait des droits et les suites prévues par la loi |
| **Suppression programmée** | Fichiers supprimés 30 jours après l’événement ; rapport de suppression conservé ; les fichiers du stockage n’étant pas inclus dans les sauvegardes de la base (à vérifier selon l’offre), aucune copie ne subsiste |
| **Chiffrement** | En transit (TLS) et au repos chez le fournisseur ; chiffrement applicatif par enveloppe en V1 pour que même un accès au stockage ne suffise pas |
| **Pas de données réelles hors production** | Aucun document de mineur en test, en démonstration ni dans les captures d’écran des documents |
| **Photos sur téléphones personnels** | Interdiction de photographier un document ou un écran ; rappelée dans l’engagement et à chaque briefing |

> **Limite à connaître**
> Aucune technique n’empêche un vérificateur de photographier l’écran de son ordinateur. La réponse est **organisationnelle** : peu de vérificateurs, nominatifs, formés, engagés par écrit, avec filigrane et journal qui permettent de remonter à la source. Cette limite est inscrite au registre des risques.


### 10.3 Autres données sensibles

- **Santé** : champ facultatif, visible seulement du staff médical ou du responsable sécurité de l’événement, supprimé 30 jours après.
- **Contacts d’urgence** : visibles de l’agent uniquement en situation d’incident, avec journal.
- **Numéros de téléphone** : masqués dans les listes (sauf rôle justifié), non utilisés pour la promotion sans consentement.
- **Exports** : pseudonymisés quand ils servent à des statistiques ; jamais d’export de documents.
- **Mineurs** : aucune photo ni résultat nominatif publié sans consentement spécifique du représentant légal (document 08).


---

## 11. Infrastructure, domaine et marque


### 11.1 Durcissement des services (SEC-23)

| Service | Mesure | Contrôle |
|---|---|---|
| **Environnements** | Développement, préproduction et production **séparés** (projets, clés, bases distincts) ; aucune donnée réelle hors production | Revue de configuration |
| **Base de données (Supabase)** | RLS activée sur **toutes** les tables du schéma exposé ; clé de service uniquement côté serveur ; API et extensions inutilisées désactivées ; connexion chiffrée obligatoire ; mot de passe de base long et renouvelé ; accès réseau restreint si l’offre le permet | Requête de contrôle en intégration continue (annexe C) et outil de conseils de sécurité du fournisseur |
| **Authentification (Supabase)** | Limites de débit réglées, durée des jetons raccourcie, rotation des jetons de renouvellement, second facteur activé, expéditeur d’e-mail personnalisé | Revue de configuration |
| **Stockage** | Buckets privés ; politiques d’accès par dossier ; aucune liste publique de fichiers | Test T13, T14 |
| **Hébergement (Vercel)** | Variables d’environnement classées sensibles ; aucune clé secrète dans une variable exposée au navigateur (préfixe public) ; protection des déploiements de prévisualisation ; second facteur et rôles minimaux dans l’équipe | Revue de configuration |
| **Pare-feu applicatif et protection contre les attaques** | Règles de limitation de débit, blocage de robots connus, mode défi activable en cas d’attaque (selon l’offre retenue, à vérifier) | Test T33 |
| **Passerelle SMS** | Compte protégé par second facteur, plafond de dépense, identifiant d’expéditeur fixe, liste des pays autorisés | Revue de configuration |
| **Messagerie transactionnelle** | Domaine d’envoi dédié, SPF, DKIM, DMARC | Test T32 |
| **Suivi d’erreurs et journaux** | Aucune donnée personnelle ni jeton dans les erreurs ; accès restreint | Revue de journaux |
| **Réseau et chiffrement** | TLS 1.2 minimum ; redirection HTTP vers HTTPS ; HSTS | Analyse automatique |

Plusieurs options (récupération à un instant précis, pare-feu avancé, restrictions réseau) dépendent de l’offre tarifaire choisie auprès des fournisseurs. Leur coût et leur disponibilité sont à vérifier avant décision.


### 11.2 Domaine, DNS et protection de la marque (SEC-26, SEC-27)

- **Registrar** : second facteur, verrou de transfert, contact de récupération contrôlé, renouvellement automatique et alerte d’expiration à 60 et 30 jours.
- **DNS** : DNSSEC si disponible, enregistrement CAA limitant les autorités de certificats, accès au DNS réservé à deux personnes.
- **E-mail** : SPF et DKIM actifs, DMARC introduit progressivement (surveillance, puis quarantaine, puis rejet) pour empêcher l’usurpation du domaine.
- **SMS** : un seul identifiant d’expéditeur, toujours le même (sa disponibilité auprès des opérateurs locaux est à confirmer).
- **Noms proches** : envisager d’enregistrer les variantes évidentes du domaine (autres extensions, fautes de frappe courantes) selon budget.
- **Page « Comment reconnaître nos messages »** : liste des canaux officiels, rappel que l’organisation ne demande jamais un code reçu par SMS ni un code PIN Mobile Money, et lien de signalement (texte en annexe E).
- **Veille** : surveillance régulière des faux comptes et faux sites ; procédure de signalement aux plateformes (section 15).
- **Divulgation responsable** : fichier `security.txt` et page de contact pour recevoir un signalement de faille sans polémique (annexe D).


---

## 12. L’équipe et les postes de travail

La plupart des compromissions réelles commencent par un compte volé, pas par une faille de code. Cette section est donc aussi importante que les précédentes, et c’est la plus facile à négliger.


### 12.1 Comptes à protéger

| Compte | Protection minimale |
|---|---|
| **GitHub (code, secrets d’intégration continue)** | Second facteur, clés d’accès, protection de branche, aucun jeton personnel inutile |
| **Vercel, Supabase** | Second facteur, rôles minimaux, accès nominatifs (pas de compte partagé) |
| **Registrar du domaine et DNS** | Second facteur, verrou, contact de récupération |
| **Portail marchand de l’agrégateur et comptes Mobile Money de l’organisation** | Second facteur, droits limités, validation à deux pour les retraits, alertes de transaction |
| **Messagerie professionnelle (Google ou autre)** | Second facteur, alertes de connexion ; c’est la porte de récupération de tous les autres comptes |
| **Passerelle SMS, Sentry, outils d’analyse** | Second facteur, plafonds de dépense, accès nominatifs |
| **Réseaux sociaux de Sporting 241** | Second facteur, deux administrateurs au minimum, pas de mot de passe partagé par messagerie |
| **Gestionnaire de mots de passe** | Mot de passe maître long, second facteur, codes de secours imprimés et conservés hors ligne |


### 12.2 Postes de travail

- Disque **chiffré** (BitLocker sous Windows), verrouillage automatique, mises à jour du système et du navigateur appliquées, antivirus actif (Microsoft Defender convient).
- **Compte courant sans droits d’administrateur** du système pour le travail quotidien ; un profil de navigateur dédié à l’administration, sans extensions superflues.
- Aucun accès administrateur depuis un cybercafé, un ordinateur prêté ou un Wi-Fi public ; en déplacement, partage de connexion du téléphone.
- **Sauvegarde chiffrée** du dépôt et des documents de travail sur un support distinct.
- Clés et secrets : **jamais** dans un message, une capture d’écran, un document partagé ou un groupe de discussion.


### 12.3 Pratiques humaines

| Règle | Pourquoi |
|---|---|
| **Aucune pièce d’identité ni liste de participants envoyée par WhatsApp ou par e-mail en clair** | Les groupes de discussion sont la première source de fuite de données de mineurs |
| **Aucune capture d’écran de listes ou de documents** | Une capture échappe à tout contrôle |
| **Ne jamais communiquer un code reçu par SMS, quelle que soit la personne qui le demande** | C’est la technique d’arnaque la plus répandue |
| **Une action sensible (remboursement, changement de rôle, export) est confirmée par un second canal en cas de doute** | Les faux ordres « du gérant » sont courants |
| **Un compte = une personne ; aucun partage de compte, même pour dépanner** | Sans compte nominatif, aucune responsabilité ne peut être établie |
| **Départ d’une personne : retrait de tous les accès le jour même** | Les anciens comptes sont une porte ouverte classique |
| **Tout comportement étrange (code non demandé, demande inhabituelle) est signalé immédiatement et sans blâme** | Plus le signalement est rapide, plus le dégât est faible |

> **Risque de dépendance à une seule personne**
> Une équipe technique d’une personne est un risque de sécurité : si le titulaire est indisponible ou son compte compromis, personne ne peut réagir. Désigner un **suppléant** avec un accès d’urgence (coffre de mots de passe partagé, codes de secours scellés remis au gérant) et documenter les procédures (section 15). Le nom du suppléant est à confirmer.


---

## 13. Sécurité le jour de l’événement

| Sujet | Règle |
|---|---|
| **Appareils d’accueil** | Dédiés à l’accueil, code PIN, verrouillage à 1 minute, application installée par le service technique, aucune autre application sensible, batterie externe |
| **Comptes d’accueil** | Comptes **nominatifs et temporaires** créés pour l’événement, expirant automatiquement ; aucun compte partagé entre agents |
| **Réseau** | Mode hors ligne par défaut ; si une connexion est nécessaire, partage de connexion protégé par un mot de passe robuste ; jamais de Wi-Fi public ouvert pour la synchronisation |
| **Listes papier** | Numérotées, remises contre signature à un responsable de poste, jamais photographiées, restituées en fin d’événement, **détruites** (déchiquetage) sous 7 jours après rapprochement |
| **Caisse** | Carnet de reçus numérotés, une session de caisse par agent, comptage contradictoire à la clôture, remise sécurisée |
| **Bénévoles et prestataires** | Briefing de sécurité de 10 minutes, engagement de confidentialité signé, accès limité à leur poste |
| **Appareil perdu ou volé** | Signalement immédiat, révocation de la session à distance, remplacement par l’appareil de secours, incident enregistré |
| **Fin de l’événement** | Synchronisation finale, purge des listes sur les appareils, désactivation des comptes temporaires, rapport de clôture |


---

## 14. Détection, journalisation et alertes


### 14.1 Ce que l’on journalise

- **Authentification** : envois de code, réussites, échecs, nouveaux appareils, changements de numéro, utilisation de codes de secours.
- **Autorisations** : changements de rôle, accès refusés (403), tentatives d’accès à l’objet d’autrui.
- **Données sensibles** : consultation de documents, exports, accès d’urgence.
- **Paiements** : notifications reçues (brutes), décisions, écarts, remboursements, clôtures de caisse.
- **Accueil** : scans acceptés, refusés, doubles, appareils et agents.
- **Administration** : configuration, secrets (rotation), déploiements.

**Règles** : horodatage au fuseau Africa/Libreville et en UTC, identifiant de l’acteur et de l’appareil, **jamais** de mot de passe, de code, de jeton ni de document dans un journal, numéros de téléphone masqués. Le journal d’audit est en **écriture seule** et copié chaque jour hors de la base.


### 14.2 Alertes

| Signal | Seuil proposé | Gravité | Qui est alerté |
|---|---|---|---|
| **Signature de webhook invalide** | 3 en 10 minutes | Critique | Direction technique (immédiat), gérant |
| **Secret détecté dans le code** | Une occurrence | Critique | Direction technique (immédiat) |
| **Connexion Admin ou Finance depuis un nouvel appareil ou un pays inhabituel** | Une occurrence | Élevé | Direction technique, gérant |
| **Utilisation d’un code de secours du second facteur** | Une occurrence | Élevé | Direction technique |
| **Changement de rôle ou de permission** | Une occurrence | Élevé | Direction technique, gérant |
| **Consultation de documents au-delà du quota ou hors horaires de service** | Quota horaire dépassé | Élevé | Direction technique, direction des opérations |
| **Export volumineux ou répété** | Volume ou fréquence anormaux | Élevé | Direction technique |
| **Remboursement au-dessus du seuil ou plusieurs en peu de temps** | À fixer par la Direction financière | Élevé | Gérant, Finance |
| **Écart de montant entre paiement et attendu** | Une occurrence | Moyen | Finance |
| **Envois de code SMS anormaux** | 3 fois le niveau habituel sur 15 minutes, ou 50 % du budget quotidien | Élevé | Direction technique |
| **Échecs de connexion en série sur un numéro** | 10 en une heure | Moyen | Direction technique |
| **Paiements « en attente » anciens** | Plus de 30 minutes | Moyen | Finance (rapprochement) |
| **Taux d’erreurs 401 ou 403** | Plus de 5 fois la moyenne | Moyen | Direction technique |
| **Taux d’erreurs serveur (5xx)** | Plus de 2 % sur 5 minutes | Élevé | Direction technique |
| **Échec de sauvegarde ou de suppression à J+30** | Une occurrence | Élevé | Direction technique |
| **Certificat ou domaine proche de l’expiration** | 30 jours | Moyen | Direction technique |
| **Scans refusés en série ou même billet scanné plusieurs fois (accueil)** | Selon l’événement | Moyen | Responsable d’accueil |

Un système d’alerte trop bavard est ignoré. Les seuils sont des points de départ à calibrer pendant la recette et le pilote ; une alerte critique doit toujours aboutir à une action.


### 14.3 Astreinte

- Pendant les **ouvertures d’inscription**, les **jours d’événement** et les **48 heures** qui précèdent : une personne d’astreinte nommée, joignable par téléphone, avec un suppléant.
- Les alertes critiques arrivent sur le téléphone ; les autres dans une boîte consultée quotidiennement.
- Un **tableau de bord de santé** (disponibilité, erreurs, paiements en attente, files de vérification) est ouvert pendant les événements.


---

## 15. Réponse aux incidents


### 15.1 Niveaux de gravité et délais cibles

| Niveau | Exemples | Prise en charge | Confinement | Information du gérant |
|---|---|---|---|---|
| **Critique** | Fuite ou suspicion de fuite de données de mineurs ; compte Admin ou Finance compromis ; fraude de paiement en cours ; clé de signature exposée | Immédiate | Moins de 1 heure | Moins de 2 heures |
| **Élevé** | Attaque en cours sans compromission avérée (inondation de SMS, déni de service) ; faux site ou faux compte au nom de la marque ; plateforme indisponible plus de 15 minutes un jour d’événement | Moins de 1 heure | Moins de 4 heures | Le jour même |
| **Moyen** | Tentatives répétées bloquées ; vulnérabilité sans exploitation connue | Moins de 1 jour ouvré | Moins de 5 jours ouvrés | Au point hebdomadaire |
| **Faible** | Amélioration de configuration, constat d’audit mineur | Au prochain sprint | — | Au bilan |

Les délais sont des objectifs internes proposés, à valider par le gérant. Ils ne remplacent pas les délais légaux de notification, à confirmer avec un juriste (document 08).


### 15.2 Déroulement

![Cycle de traitement d’un incident de sécurité](diagrammes/sec_incident.png)

*Cycle de traitement d’un incident de sécurité*

<details><summary>Source Mermaid du diagramme</summary>

```mermaid
flowchart TD
  A["Détection<br/>alerte, signalement, constat"] --> B{"Gravité"}
  B -->|"Critique ou élevée"| C["Ouvrir un incident<br/>désigner un responsable"]
  B -->|"Moyenne ou faible"| N["Ticket de sécurité"]
  C --> D["Contenir<br/>couper l'accès, révoquer, isoler"]
  D --> E["Préserver les preuves<br/>journaux, copies, horodatage"]
  E --> F["Éradiquer<br/>corriger, renouveler les secrets"]
  F --> G["Restaurer<br/>retour au service, surveillance renforcée"]
  G --> H{"Données personnelles<br/>concernées ?"}
  H -->|"Oui"| I["Notifier selon la procédure<br/>juriste, autorité, personnes concernées"]
  H -->|"Non"| J["Communication interne"]
  I --> K["Retour d'expérience<br/>sous 7 jours, sans blâme"]
  J --> K
  N --> K
```

</details>


### 15.3 Fiches réflexes

| Scénario | Les 30 premières minutes | Ensuite |
|---|---|---|
| **Compte Admin ou Finance compromis** | Révoquer toutes les sessions ; désactiver le compte ; changer les secrets accessibles par ce compte ; suspendre les remboursements | Examiner le journal d’audit sur la période ; annuler les actions frauduleuses ; réactiver avec nouveau second facteur ; informer le gérant |
| **Fuite ou consultation anormale de documents de mineurs** | Suspendre l’accès aux documents ; identifier le compte et la période ; préserver les journaux | Évaluer l’étendue ; informer le gérant ; préparer la notification avec le juriste ; informer les familles selon la procédure ; renouveler les accès |
| **Webhooks falsifiés ou fraude de paiement** | Passer la confirmation en mode « rapprochement seul » ; bloquer les notifications non signées ; geler les remboursements | Comparer avec le relevé de l’agrégateur ; corriger les statuts ; signaler à l’agrégateur ; renouveler le secret de signature |
| **Secret exposé (dépôt public, message, capture)** | Révoquer et **renouveler immédiatement** le secret ; retirer l’exposition ; contrôler les usages récents | Examiner les journaux du service concerné ; purger l’historique du dépôt si nécessaire ; revoir la cause |
| **Clé de signature des billets compromise** | Générer une nouvelle clé avec un nouvel identifiant ; émettre la nouvelle clé publique aux appareils ; révoquer les billets suspects | Réémettre les billets concernés ; contrôler les scans de la période ; information des participants |
| **Inondation de SMS ou de requêtes (robots)** | Abaisser les plafonds ; activer le mode défi ; bloquer les préfixes et IP en cause | Analyser la source ; demander un avoir à la passerelle si possible ; ajuster les règles |
| **Déni de service au moment d’une ouverture** | Activer la protection du fournisseur ; limiter aux routes essentielles ; page d’information | Rouvrir par vagues ; communiquer ; plan papier si l’événement approche |
| **Faux site, faux compte ou faux message au nom de la marque** | Capturer les preuves ; signaler à la plateforme et à l’hébergeur ; publier un avertissement sur les canaux officiels | Suivre la suppression ; informer les victimes éventuelles ; renforcer la page de reconnaissance des messages |
| **Appareil d’accueil perdu ou volé** | Révoquer la session et le compte temporaire ; basculer sur l’appareil de secours | Estimer les données exposées (liste chiffrée) ; consigner l’incident ; renforcer la consigne de garde |
| **Code piégé ou défiguration déployés** | Retour arrière vers la dernière version saine ; verrouiller les déploiements | Auditer les commits et les accès ; renouveler les secrets ; revoir la protection de branche |
| **Ordinateur de travail infecté ou volé** | Isoler l’appareil ; changer tous les mots de passe et révoquer les sessions depuis un autre appareil | Réinstaller ; restaurer depuis la sauvegarde ; examiner les accès du compte |


### 15.4 Notification et communication

- **Obligations légales** : la notification d’une violation de données à l’autorité et aux personnes concernées dépend de la loi applicable et de l’autorité compétente. Les conditions et les délais sont **à confirmer par un juriste** (document 08) ; le modèle de notification est préparé à l’avance.
- **Message aux personnes concernées** : factuel, rédigé en français simple, il dit ce qui s’est passé, quelles données sont concernées, ce qui a été fait, ce que la personne doit faire (par exemple ne jamais communiquer un code reçu par SMS), et un contact.
- **Un seul porte-parole** : le gérant ou la personne qu’il désigne. Les équipes ne commentent pas sur les réseaux.
- **Preuves** : conserver journaux, captures et chronologie ; ne rien supprimer avant d’avoir pris une copie.
- **Retour d’expérience** : sous 7 jours, sans recherche de coupable ; les actions correctives entrent dans le backlog avec une échéance.


---

## 16. Continuité et reprise

| Sujet | Objectif ou mesure | Statut |
|---|---|---|
| **Sauvegarde de la base** | Sauvegarde quotidienne du fournisseur ; **récupération à un instant précis** si l’offre le permet pour descendre à moins d’une heure de données perdues | Offre et coût à confirmer |
| **Export hors plateforme** | Export hebdomadaire chiffré, conservé sur un support distinct sous le contrôle du gérant | MVP |
| **Objectif de perte de données (RPO)** | Au plus 24 heures sans option de récupération précise ; au plus 1 heure avec | À valider |
| **Objectif de délai de reprise (RTO)** | Au plus 4 heures hors jour d’événement ; au jour J, bascule sur le plan papier en moins de 15 minutes | À valider |
| **Test de restauration** | Avant la mise en production, puis chaque trimestre, avec rapport | MVP |
| **Secrets et clés** | Procédure de renouvellement documentée et essayée à blanc | MVP |
| **Documents** | Non inclus dans les sauvegardes de la base (à vérifier) ; en cas de perte, le parent redépose le document | Accepté |
| **Plan papier du jour J** | Listes imprimées par catégorie, appareils de secours (document 05) | MVP |


---

## 17. Tests de sécurité et assurance


### 17.1 Outils et cadence

| Activité | Outil ou méthode | Quand |
|---|---|---|
| **Détection de secrets** | Analyse du dépôt et de l’historique, blocage des envois contenant un secret | À chaque commit et à chaque fusion |
| **Analyse statique du code** | Règles de sécurité du linter et analyse de motifs de vulnérabilités | À chaque fusion |
| **Audit des dépendances** | Audit des paquets et des licences, mises à jour automatiques | À chaque fusion, puis chaque semaine |
| **Tests d’autorisation** | Scénarios automatisés rôle par ressource (Playwright et SQL) | À chaque fusion |
| **Tests de la base (RLS)** | Scripts SQL par rôle (pgTAP ou équivalent) | À chaque migration |
| **Analyse dynamique** | Scan automatisé de la préproduction (outil OWASP ZAP en mode de base) | Chaque nuit et avant chaque release |
| **Test de charge et d’abus** | Scénarios de rafale d’inscriptions et de requêtes abusives | Avant R2 et avant chaque événement important |
| **Revue de configuration** | Liste de contrôle de la section 11 | Avant chaque release |
| **Test d’intrusion externe** | Prestataire indépendant, périmètre complet | Avant R2, puis annuel, puis avant l’ouverture aux tiers |
| **Exercice d’incident** | Simulation de l’une des fiches réflexes (section 15.3) | Avant R2, puis deux fois par an |


### 17.2 Cas de test de sécurité

| Réf. | Cas | Résultat attendu | Contrôle |
|---|---|---|---|
| **T01** | Code SMS erroné, expiré ou déjà utilisé | Refus ; après 5 essais, blocage temporaire ; code haché en base | SEC-01 |
| **T02** | Connexion d’un rôle à pouvoir sans second facteur | Accès refusé aux fonctions sensibles tant que le second facteur n’est pas validé | SEC-01 |
| **T03** | Rafale de demandes de code vers un numéro, puis depuis une IP | Plafonds atteints, refus propres, alerte, budget SMS protégé | SEC-02 |
| **T04** | Réutilisation d’un jeton de renouvellement ; déconnexion à distance | Famille de sessions révoquée ; session fermée immédiatement | SEC-03 |
| **T05** | Un participant tente de lire l’inscription, le billet, le reçu ou l’enfant d’un autre en changeant l’identifiant | Aucune donnée renvoyée (refus ou résultat vide), tentative journalisée | SEC-04 |
| **T06** | Matrice complète rôle par ressource (lecture, écriture, suppression) sur toutes les tables | Conforme à la matrice des permissions, sans exception | SEC-04 |
| **T07** | Requête modifiée : prix, catégorie, statut, rôle envoyés par le client | Valeurs ignorées ou rejetées ; calcul serveur seul | SEC-05 |
| **T08** | 200 réservations simultanées pour 20 places | Exactement 20 réservations ; aucune sur-réservation | SEC-06 |
| **T09** | Un utilisateur tente de s’attribuer un rôle ou de modifier un rôle | Refus ; alerte | SEC-07 |
| **T10** | Charges XSS dans nom, message, motif de refus, libellé d’équipe | Aucun script exécuté ; contenu échappé | SEC-08 |
| **T11** | Injection SQL, requête intersite sans jeton, origine non autorisée | Refus ; aucune modification de données | SEC-08 |
| **T12** | Après déconnexion, inspection du cache et du stockage du navigateur | Aucune donnée privée ni document | SEC-09 |
| **T13** | Dépôt de faux fichiers (extension trompeuse, fichier polyglotte, 50 Mo, fichier de test antivirus) | Refus ou neutralisation ; métadonnées retirées | SEC-10, SEC-34 |
| **T14** | Ouvrir un document avec une adresse expirée, ou hors de son événement, ou sans rôle | Refus ; accès journalisé ; alerte au-delà du quota | SEC-11 |
| **T15** | Export par chaque rôle | Colonnes conformes au rôle ; export journalisé ; alerte sur volume | SEC-12 |
| **T16** | Tentative de modifier ou supprimer une ligne du journal d’audit | Refus au niveau de la base | SEC-13 |
| **T17** | Webhook avec signature fausse, absente ou horodatage trop ancien | Rejeté ; alerte après le seuil | SEC-14 |
| **T18** | Même notification reçue plusieurs fois | Effet unique (idempotence) | SEC-14 |
| **T19** | Retour navigateur forgé « paiement réussi » ; capture de confirmation | Aucune validation ; dossier reste « en attente » | SEC-15 |
| **T20** | Remboursement au-dessus du seuil par un seul compte Finance | Bloqué en attente de seconde validation ; notification | SEC-16 |
| **T21** | Clôture de caisse par l’agent qui a encaissé | Refusée ; clôture par une autre personne ; écarts tracés | SEC-17 |
| **T22** | QR fabriqué, modifié ou signé avec une autre clé | Rejeté hors ligne et en ligne | SEC-18 |
| **T23** | Billet révoqué ; rotation de clé avec deux clés actives | Billet refusé après synchronisation ; anciens et nouveaux billets valides pendant la transition | SEC-18 |
| **T24** | Même billet scanné sur deux appareils hors ligne, puis synchronisation | Incident créé ; le plus ancien passage fait foi | SEC-19 |
| **T25** | Inspection du stockage d’un appareil d’accueil ; saisie d’un mauvais PIN | Liste illisible sans PIN ; blocage après essais | SEC-20 |
| **T26** | Compte temporaire après la fin de l’événement | Désactivé automatiquement | SEC-21 |
| **T27** | Recherche de secrets dans le code, l’historique et le paquet livré au navigateur | Aucun secret | SEC-22 |
| **T28** | Audit de configuration : tables sans RLS, buckets publics, en-têtes de sécurité | Aucune anomalie bloquante | SEC-23 |
| **T29** | Audit des dépendances, protection de branche, second facteur sur le dépôt | Aucune vulnérabilité haute ou critique non traitée ; règles actives | SEC-24 |
| **T30** | Revue des postes : chiffrement, mises à jour, second facteur sur tous les comptes | Liste de contrôle complète | SEC-25 |
| **T31** | Contrôle DNS : verrou du registrar, CAA, expiration | Conforme | SEC-26 |
| **T32** | Envoi d’un e-mail usurpant le domaine | Rejeté ou mis en quarantaine par la politique DMARC | SEC-27 |
| **T33** | Test de charge à 100 simultanés et scénario d’abus | Service stable ; limites efficaces | SEC-28 |
| **T34** | Exercice d’alerte : déclencher chaque alerte critique | Alerte reçue par la bonne personne dans le délai | SEC-29 |
| **T35** | Restauration complète de la base dans un environnement vide | Données cohérentes ; durée mesurée | SEC-30 |
| **T36** | Exécution de la suppression à J+30 | Fichiers supprimés ; rapport généré | SEC-31 |
| **T37** | Revue des accès mensuelle | Comptes inutiles retirés ; rapport signé | SEC-32 |
| **T38** | Accès direct au stockage chiffré par enveloppe, sans la clé | Contenu illisible | SEC-33 |
| **T39** | Test d’intrusion externe | Aucune vulnérabilité critique ouverte ; plan de correction des autres | SEC-35 |
| **T40** | Deux organisations : l’une tente de lire les données de l’autre | Aucune donnée visible | SEC-36 |
| **T41** | Changement du numéro de reversement d’un organisateur tiers | Délai de 24 h, double validation, notification | SEC-37 |


---

## 18. Feuille de route de la sécurité

| Release | Sécurité à livrer | Condition de sortie |
|---|---|---|
| **R0 : plan B immédiat** | Formulaire en ligne protégé par un compte à second facteur ; réponses visibles de deux personnes seulement ; **aucune pièce d’identité par WhatsApp** ; tableur en accès restreint ; reçus numérotés ; listes papier sous responsabilité nominative et détruites après l’événement | Règles de la section 12.3 appliquées et expliquées à l’équipe |
| **R1 : socle** | Authentification par téléphone, second facteur des rôles à pouvoir, rôles et RLS, sessions, en-têtes, validation des entrées, dépôt et stockage privés de documents, journal d’audit, détection de secrets et audit des dépendances en intégration continue, environnements séparés | Tests T01 à T16, T27 à T31 réussis |
| **R2 : MVP complet** | Webhooks et rapprochement sécurisés, remboursements à double validation, caisse, billets signés, accueil hors ligne chiffré, comptes temporaires, alertes, sauvegardes et restauration testée, **test d’intrusion externe**, exercice d’incident, page « Comment reconnaître nos messages » | Tests T17 à T26, T32 à T36, T39 réussis ; check-list de mise en production (section 19) signée |
| **R3 : V1** | Chiffrement applicatif des documents, analyse antivirus, revue mensuelle des accès, réévaluation du billet dynamique, exercices d’incident semestriels | Tests T37, T38 réussis |
| **V2 : organisateurs tiers** | Isolation multi-organisation testée, contrôles de reversement, nouveau test d’intrusion, contrat de sécurité et de sous-traitance avec chaque organisateur | Tests T40, T41 et T39 renouvelé |

> **Pour le Weekend Cup du 5 décembre 2026**
> La plateforme n’y sera pas disponible (document 07). La sécurité pertinente est celle de la release R0 ci-dessus : comptes protégés, aucune pièce d’identité ni liste échangée dans des groupes de discussion, reçus numérotés, listes papier tracées.


---

## 19. Check-list de mise en production (avant l’ouverture du paiement)

| Contrôle | Preuve attendue | Responsable | Statut |
|---|---|---|---|
| **Second facteur actif sur tous les comptes de la section 12.1** | Capture de contrôle ou rapport des fournisseurs | Direction technique | À faire |
| **RLS activée sur toutes les tables ; tests de rôles réussis** | Rapport T05, T06, T28 | Direction technique | À faire |
| **Rôles à pouvoir protégés par second facteur indépendant du SMS** | Rapport T02 | Direction technique | À faire |
| **Plafonds SMS et limites de débit actifs ; budget SMS configuré** | Rapport T03, T33 | Direction technique | À faire |
| **Webhooks signés, rejeu et idempotence testés** | Rapport T17, T18, T19 | Direction technique | À faire |
| **Remboursements à double validation ; seuils fixés** | Rapport T20 ; décision écrite | Direction financière | À faire |
| **Clé de signature des billets en coffre ; rotation essayée** | Rapport T22, T23 | Direction technique | À faire |
| **Documents : stockage privé, filigrane, journal, quota, suppression programmée** | Rapport T13, T14, T36 | Direction technique | À faire |
| **Journal d’audit en écriture seule, copie hors base** | Rapport T16 | Direction technique | À faire |
| **Aucun secret dans le code ni le paquet livré** | Rapport T27 | Direction technique | À faire |
| **En-têtes de sécurité et CSP en mode imposé** | Analyse automatique | Direction technique | À faire |
| **Alertes essayées ; astreinte nommée avec suppléant** | Rapport T34 ; liste signée | Direction technique, gérant | À faire |
| **Sauvegarde et restauration testées** | Rapport T35 | Direction technique | À faire |
| **Test d’intrusion externe réalisé ; aucune vulnérabilité critique ouverte** | Rapport du prestataire | Gérant, Direction technique | À faire |
| **Exercice d’incident réalisé** | Compte rendu | Direction technique, gérant | À faire |
| **SPF, DKIM, DMARC et page de reconnaissance des messages publiés** | Rapport T32 ; page en ligne | Direction technique, Communication | À faire |
| **Engagements de confidentialité signés par les vérificateurs et agents** | Documents signés | Direction des opérations | À faire |
| **Procédure de notification de violation rédigée avec le juriste** | Document validé | Gérant, juriste | À faire |
| **Contrats de sous-traitance et conditions de sécurité des fournisseurs examinés** | Dossier | Gérant, Direction technique | À faire |
| **Décision Go ou No-go de sécurité signée par le gérant** | Signature | Gérant | À faire |


---

## 20. Hypothèses, limites et points à confirmer

| Réf. | Point | Pourquoi | Qui décide |
|---|---|---|---|
| **S1** | Autorité compétente, formalités et délais de notification d’une violation de données | Textes et noms d’autorité à confirmer (document 08) | Gérant et juriste |
| **S2** | Offres tarifaires de Supabase, Vercel et d’un éventuel service de protection (récupération précise, pare-feu avancé, restrictions réseau) | Certaines protections dépendent de l’offre ; leur coût n’est pas chiffré ici | Direction technique et gérant |
| **S3** | Agrégateur de paiement : méthode de signature des webhooks, adresses IP fixes, délais de reversement | Détermine le code d’intégration et le niveau de contrôle possible | Direction technique, Finance |
| **S4** | Identifiant d’expéditeur SMS et couverture des opérateurs locaux | Conditions d’enregistrement à vérifier avec les opérateurs et la passerelle | Direction technique |
| **S5** | Seuils de remboursement et de double validation | Décision financière, à adapter au volume réel | Direction financière |
| **S6** | Suppléant technique et accès d’urgence | Réduire la dépendance à une seule personne | Gérant |
| **S7** | Budget du test d’intrusion externe et choix du prestataire | Non chiffré ; à demander à plusieurs prestataires | Gérant |
| **S8** | Durées de conservation des journaux et des pièces comptables | À aligner avec les obligations légales et comptables | Gérant, juriste |
| **S9** | Hébergement hors du Gabon | Conditions de transfert de données à valider (document 08) | Gérant, juriste |
| **S10** | Hypothèse de menace | Ce document protège contre des attaquants opportunistes, des fraudeurs et des initiés. Une attaque ciblée par un acteur disposant de gros moyens n’est pas couverte à un niveau absolu | Information |


---

## Annexe A : exemple de configuration des en-têtes et de la CSP

Exemple illustratif pour une application Next.js (le fichier s’appelle `middleware` ou `proxy` selon la version du framework). La politique est d’abord déployée en mode « rapport seul ».

```ts
// middleware.ts (extrait illustratif)
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(req: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'",
    "style-src 'self' 'unsafe-inline'",   // à resserrer quand possible
    "img-src 'self' data: blob: https://*.supabase.co",
    "font-src 'self'",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join('; ');

  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy-Report-Only', csp); // puis Content-Security-Policy
  res.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
  res.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  return res;
}
```


---

## Annexe B : vérification d’un webhook et idempotence

Schéma générique à adapter à la méthode de l’agrégateur retenu.

```ts
// lib/webhook.ts (extrait illustratif)
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyWebhook(raw: string, signatureHex: string, timestamp: string,
                              secret: string, toleranceSec = 300): boolean {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Date.now() / 1000 - ts) > toleranceSec) return false;      // anti-rejeu

  const expected = createHmac('sha256', secret).update(timestamp + '.' + raw).digest();
  let given: Buffer;
  try { given = Buffer.from(signatureHex, 'hex'); } catch { return false; }
  return given.length === expected.length && timingSafeEqual(given, expected); // temps constant
}
```

```sql
-- Idempotence : un événement ne peut être traité qu'une fois
create table webhook_events (
  provider    text not null,
  event_id    text not null,
  received_at timestamptz not null default now(),
  payload     jsonb not null,
  primary key (provider, event_id)
);
-- insert ... on conflict do nothing ; si aucune ligne n'est insérée, ignorer l'événement
```


---

## Annexe C : contrôles SQL (journal d’audit, stockage, RLS)

```sql
-- 1) Journal d'audit en écriture seule
create table audit_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  uuid,
  role   text,
  action text not null,
  target text,
  ip     inet,
  meta   jsonb
);
alter table audit_log enable row level security;
revoke update, delete, truncate on audit_log from public, anon, authenticated;
-- l'écriture passe par une fonction security definer ; aucune politique d'update ni de delete

-- 2) Stockage : un participant ne lit que son dossier ; le vérificateur passe par une adresse signée serveur
create policy documents_proprietaire on storage.objects for select to authenticated
using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3) Contrôle d'intégration continue : liste les tables du schéma public sans RLS (doit être vide)
select c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
```


---

## Annexe D : fichier security.txt

```
# /.well-known/security.txt
Contact: mailto:<adresse de contact officielle à renseigner>
Expires: 2027-12-02T00:00:00.000Z
Preferred-Languages: fr, en
Canonical: https://<domaine officiel>/.well-known/security.txt
Policy: https://<domaine officiel>/securite
```

L’adresse et le domaine sont à renseigner une fois les canaux officiels validés. Aucun nom ni adresse n’est inventé dans ce document.


---

## Annexe E : textes courts à publier


#### Page « Comment reconnaître nos messages »

- Nos messages proviennent uniquement de l’identifiant d’expéditeur et des adresses indiqués sur cette page.
- **Nous ne vous demanderons jamais** votre code PIN Mobile Money, ni le code de connexion reçu par SMS, ni un paiement par un autre moyen que ceux proposés dans l’application.
- Un message vous presse de payer ou de communiquer un code : ne répondez pas, et signalez-le à l’adresse de contact officielle.
- Les remboursements ne se négocient jamais par messagerie privée.


#### Règles d’or de l’équipe (à afficher et à faire signer)

1. Un compte, une personne : pas de partage de compte.
2. Second facteur sur tout ce qui le permet.
3. Aucun code SMS communiqué, à personne.
4. Aucune pièce d’identité ni liste de participants dans un groupe de discussion.
5. Aucune capture d’écran de documents ou de listes.
6. Je valide un paiement uniquement dans l’outil, jamais sur une capture.
7. Je signale immédiatement tout fait étrange, sans craindre de reproche.
8. Appareil perdu ou volé : je préviens tout de suite.
9. Je détruis ou restitue les listes papier à la fin de l’événement.
10. En cas de doute sur un ordre, je confirme par un second canal.


---
*Sporting 241 – Event Sport – Fiche sécurité – v1.0 – 2 décembre 2026*
