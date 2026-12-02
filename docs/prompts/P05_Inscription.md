# P05 : Inscription adulte et mineur, réservation de place (épopée 5)

**Lire** : doc 01 module M04, RG-01 à RG-06, RG-21 (liste d'attente : V1), section 6 (statuts), parcours P1 et P2, annexe A (champs) ; écrans S06 ; doc 02 sections 4.2 et 6 ; doc 08 sections 3 et 4 ; doc 09 SEC-05, SEC-06.
**Contrôles visés** : SEC-04, SEC-05, SEC-06 ; tests T05 à T08.

### Objectif
Un parent inscrit son enfant, un adulte s'inscrit : la catégorie est calculée par le serveur, la place est réservée sans risque de sur-réservation, le dossier avance de statut en statut sans état impossible.

### Tâches
1. Migrations : `registrations` (participant, catégorie, session, statut énuméré, `reserved_until`, version de règlement acceptée avec horodatage, consentements), contraintes d'unicité (une inscription active par participant, événement et session, RG-03), table d'historique des statuts. **Fonction SQL transactionnelle** `reserve_place(registration_id)` : verrouille la catégorie (`for update`), compte les places occupées = inscriptions `paid`, `documents_review`, `validated`, `present` + réservations non expirées (`reserved_until > now()`), refuse si le quota est atteint (code `PLACE_INDISPONIBLE`, action `liste_attente`). L'expiration est donc **calculée à la lecture** ; une tâche périodique ne fait que du nettoyage.
2. **Machine d'états** : transitions autorisées uniquement selon le diagramme du doc 01 section 6, implémentées en base (fonction `transition_registration`) et testées exhaustivement (transitions valides et invalides). Chaque transition écrit l'historique.
3. **Calcul de catégorie** côté serveur à partir de la date de naissance et des paramètres de l'événement (P03) ; alerte si la catégorie choisie diffère de la catégorie calculée ; aucune valeur de catégorie, de prix ou d'âge du client n'est crue (SEC-05).
4. **Parcours adulte (P1)** : S03 → S04 (connexion) → S05 (profil) → **S06** (catégorie, récapitulatif, acceptation du règlement avec case non précochée, horodatée) → paiement (P07). **Parcours mineur (P2)** : parent connecté → choix de l'enfant (ou création, S05) → catégorie calculée → consentements séparés (participation, santé facultative, droit à l'image, tous non précochés, horodatés) → récapitulatif.
5. **Réservation** : bouton « Réserver ma place » → compte à rebours de 15 minutes visible, expiration propre (message et reprise possible, état `expired` → `pending_payment`), plafond de réservations en attente par compte (10/heure, doc 09 section 7.4), abandon à 24 h (`draft → abandoned` via nettoyage).
6. **Réservation avec paiement au guichet** (`reserved_cash`) : place retenue avec une durée plus longue paramétrable par événement ; l'encaissement par un agent est livré en P07.
7. Brouillon de dossier : reprise du parcours, enregistrement à chaque étape, résistance à la perte de réseau (reprise automatique des envois).
8. **Espace du dossier** : liste « Mes inscriptions » et détail avec badge de statut (couleur + icône + texte) et action attendue (doc 01 section 6) ; ébauche de **S10** (espace participant), complétée en P08.
9. Données de santé : champ facultatif et consentement explicite ; restreint par RLS au rôle prévu (doc 09 section 10.3).

### Critères d'acceptation
- [ ] T08 : 200 réservations simultanées pour 20 places donnent exactement 20 (test base ET test API, avec concurrence réelle).
- [ ] T07 : requête modifiée (prix, catégorie, statut) ignorée ou rejetée.
- [ ] T05 : un participant ne peut lire ni modifier l'inscription d'un autre (pgTAP + API) ; un parent ne voit que ses enfants.
- [ ] Machine d'états : toutes les transitions invalides échouent ; tests exhaustifs.
- [ ] Un mineur ne peut pas s'inscrire sans parent lié ; un parent ne peut pas inscrire un enfant non lié.
- [ ] Parcours e2e : adulte de bout en bout (jusqu'à l'écran de paiement) ; parent + enfant ; expiration de la réservation ; catégorie complète.
- [ ] S06 : axe sans violation critique ; utilisable à 360 px et en réseau lent.

### ARRÊT
Demander à Richard et à la Direction des opérations : validation de la définition de l'âge (RG-01), des catégories proposées (annexe B), de la durée de réservation pour le guichet. Consigner les réponses dans `docs/DECISIONS.md`.
