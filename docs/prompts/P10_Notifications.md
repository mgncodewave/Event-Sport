# P10 : Notifications SMS et e-mail (épopée 10)

**Lire** : doc 01 module M12, RG-15 à RG-17, section 7 (messages et exemples conformes à la charte) ; doc 02 section 11 ; doc 08 sections 4 et 5 ; doc 09 SEC-27 (marque et hameçonnage).
**Contrôles visés** : SEC-27, SEC-02 (budget SMS) ; protection de la marque.

### Objectif
Chaque étape du parcours déclenche le bon message, au bon destinataire, une seule fois, dans la voix de la marque, sans jamais envoyer de promotion sans consentement.

### Tâches
1. **Outbox** : table `notifications` utilisée comme file (destinataire, canal, modèle, variables, statut `queued|sent|failed|skipped`, tentatives, prochaine tentative, clé d'idempotence unique `(type, objet, destinataire)`). Insertion **dans la même transaction** que l'événement métier (confirmation de paiement, validation, refus…). Worker `POST /api/cron/notifications` (protégé par secret, appelé chaque minute) : envoi par lots, reprise avec attente croissante, abandon après N tentatives avec alerte.
2. **Interfaces** `SmsProvider` (déjà créée en P02) et `EmailProvider`, implémentations `mock` complètes (boîte de réception consultable en test et en développement) ; un adaptateur e-mail réel peut être ajouté plus tard sans toucher au métier. WhatsApp : hors périmètre MVP (V1), prévoir seulement le type de canal.
3. **Modèles** (typés, en français, dans `src/messages/`) : inscription reçue ; place réservée (avec décompte) ; paiement reçu / échoué / expiré ; documents refusés **avec le motif** ; inscription validée + lien du billet ; rappel J-1 (lieu, heure, pièces à apporter) ; changement important ; annulation d'événement ; code de connexion (P02). Voix : tutoiement pour les jeunes, **vouvoiement** pour les parents, phrases courtes, **aucun emoji**, aucun lieu, date ou tarif codé en dur (variables `{lieu}`, `{date}`…). SMS à 160 caractères quand c'est possible ; signature fixe (nom d'expéditeur unique, doc 09 SEC-27).
4. **Règles de destinataire** : messages concernant un mineur envoyés **au parent ou tuteur** (RG-17) ; messages de service toujours envoyés (RG-16) ; messages promotionnels uniquement avec **consentement** enregistré et désinscription en un geste ; aucun usage commercial des données de mineurs (RG-15).
5. **Rappels planifiés** : J-7 dossiers incomplets, J-3, J-1 ; calculés par requête (pas de dépendance à un minuteur par message).
6. **Repli** : si le SMS échoue après les tentatives, repli par e-mail s'il existe, et message visible dans l'espace participant.
7. **Contrôle des coûts** : respect du plafond de budget SMS (P02), compteur journalier, alerte à 50 %.
8. **Journal** : modèle, statut, horodatage ; **jamais** le contenu ni le numéro en clair ; consultation réservée au rôle Communication et Admin.
9. **Page publique « Comment reconnaître nos messages »** (texte de l'annexe E du doc 09, canaux officiels en configuration, aucun contact inventé).

### Critères d'acceptation
- [ ] Idempotence : un même événement métier rejoué n'envoie qu'un message (test).
- [ ] Mineur : le message part vers le parent, jamais vers un numéro d'enfant ; test dédié.
- [ ] Promotion sans consentement : jamais envoyée (test) ; message de service : toujours envoyé.
- [ ] Panne simulée du fournisseur : reprises puis repli, aucune perte, aucune duplication.
- [ ] Tous les modèles passent un test de lisibilité : longueur, absence d'emoji, variables toutes résolues.
- [ ] Parcours e2e : de l'inscription à la validation, la boîte de réception du mock contient les messages attendus dans l'ordre.

### ARRÊT
Soumettre à la Direction marketing et communication les textes des modèles pour validation de ton ; faire valider le nom d'expéditeur SMS et l'adresse d'envoi des e-mails.
