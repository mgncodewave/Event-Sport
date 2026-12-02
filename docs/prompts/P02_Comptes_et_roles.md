# P02 : Comptes, authentification et rôles (épopée 2)

**Lire** : doc 01 module M01, section 2 (rôles et matrice), RG-02, RG-19 ; doc 02 section 9 ; doc 09 sections 3, 6 et SEC-01, SEC-02, SEC-03, SEC-07, SEC-21 ; écrans S04, S05 (maquette) ; doc 08 section 3.
**Contrôles visés** : SEC-01, SEC-02, SEC-03, SEC-04, SEC-07, SEC-21 ; tests T01 à T04, T09.

### Objectif
Connexion par téléphone pour le public, accès renforcé pour le personnel, rôles appliqués côté serveur **et** en base, comptes parents liés à des enfants.

### Décisions d'architecture à appliquer
- **Participants et parents** : authentification Supabase par numéro de téléphone avec code à usage unique. Le **choix du fournisseur SMS n'est pas fait** : utiliser le mécanisme d'envoi personnalisé de Supabase Auth (crochet d'envoi de SMS, à vérifier dans la documentation actuelle) qui appelle l'interface `SmsProvider` ; implémentations `console` (développement) et `mock` (tests, avec boîte de réception consultable par les tests). Aucune dépendance à un opérateur.
- **Personnel** (gestionnaire, vérificateur, finance, communication, admin) : e-mail + mot de passe **et** second facteur TOTP (application d'authentification), niveau d'assurance `aal2` exigé par les politiques RLS et les routes du back-office. Le SMS ne compte pas comme second facteur (doc 09 section 6.2).
- **Agents d'accueil** : comptes nominatifs créés par un gestionnaire pour un événement, avec date d'expiration automatique (SEC-21), connexion par code SMS, PIN d'appareil géré en P09.
- **Rôles** : table `members` (profil, organisation, rôle, événement facultatif, expire_le). Seul `platform_admin` attribue un rôle (doc 09 SEC-07) ; chaque changement écrit dans `audit_log` et crée une notification.

### Tâches
1. Migrations : `profiles` (lié à `auth.users`, téléphone, e-mail facultatif, nom, prénom, date de naissance, sexe, ville, contact d'urgence), `members`, `participants` (adulte ou mineur, `account_id`), `guardian_links` (lien, `consent_at`, statut de vérification), triggers de création de profil. RLS complète + pgTAP par rôle (lecture, écriture, suppression) : un participant ne voit que son profil et ses enfants liés ; le personnel ne voit que son périmètre.
2. Interface `SmsProvider` (`send(to, message)`), implémentations `console` et `mock`, sélection par `SMS_PROVIDER`. Gabarit du SMS de code selon la charte (nom de l'organisation, rappel « ne communiquez jamais ce code », pas de lien).
3. Limites de débit (doc 09 section 6.1) : 3 envois / 15 min et 10 / 24 h par numéro, 20 / h par IP, 60 s entre deux envois, 5 essais par code puis pause de 15 min, liste de préfixes pays autorisés (Gabon +241 et liste de diaspora en configuration), plafond de budget SMS quotidien configurable avec blocage. Réponses neutres : ne jamais révéler si un numéro a un compte.
4. Routes `POST /api/auth/otp` et `POST /api/auth/verify` (Zod, limitées, journalisées sans donnée personnelle). Code haché si stocké côté application.
5. Écrans **S04** (connexion par téléphone : saisie à 8 chiffres avec indicatif +241 fixe, code à 6 chiffres, renvoi après 60 s, messages d'erreur utiles) et **S05** (profil adulte, ajout d'un enfant par un parent, contact d'urgence). Parcours mineur : un mineur n'a pas de connexion propre (RG-02) ; calcul de minorité côté serveur.
6. Connexion du personnel : page dédiée `/staff/connexion`, enrôlement TOTP, codes de secours (affichés une fois), réauthentification pour les actions critiques, sessions selon doc 09 section 6.3 (durées et inactivité par rôle), déconnexion de tous les appareils.
7. Liaison parent-enfant : création par le parent, statut « à vérifier » tant qu'un document de filiation n'est pas validé (finalisé en P06) ; rupture ou changement soumis à vérification.
8. Garde de routes : middleware + helpers serveur `requireRole(...)`, `requireAal2()`. Les routes ne se fient jamais à l'interface seule.
9. Changement de numéro : vérification de l'ancien et du nouveau, notification sur l'ancien ; différé de 24 h pour les rôles à pouvoir.

### Critères d'acceptation
- [ ] T01 : code faux, expiré ou réutilisé refusé ; blocage après 5 essais.
- [ ] T02 : un rôle à pouvoir sans TOTP ne peut accéder à aucune route ni table sensible.
- [ ] T03 : rafale de demandes de code bloquée par numéro et par IP ; plafond de budget testé.
- [ ] T04 : révocation de session fonctionnelle ; session du personnel expirée selon le rôle.
- [ ] T09 : un utilisateur ne peut pas s'attribuer ni modifier un rôle (test base et test API).
- [ ] Matrice pgTAP rôle × table conforme au document 01 section 2.
- [ ] Parcours e2e : inscription par téléphone, création du profil, ajout d'un enfant, déconnexion.
- [ ] axe sans violation critique sur S04 et S05 ; saisie utilisable au clavier et au lecteur d'écran.

### ARRÊT
Demander à Richard : le fournisseur SMS candidat (couverture Gabon, identifiant d'expéditeur) pour préparer l'adaptateur réel ; la liste des préfixes de diaspora ; confirmation du parcours du personnel.
