# P11 : Tableau de bord, participants, exports, risques, administration et audit (épopées 11 et 12 + M15)

**Lire** : doc 01 modules M11, M13, M15 ; écrans S12, S16, S17, S24 ; doc 05 (registre des 58 risques et cotation) ; doc 09 SEC-12, SEC-13 et section 14.
**Contrôles visés** : SEC-12, SEC-13, SEC-29 ; tests T15, T16.

### Objectif
La Direction des opérations pilote un événement en un coup d'œil, exporte ce qu'elle a le droit d'exporter, suit les risques et retrouve qui a fait quoi.

### Tâches
1. **S12 Tableau de bord** : indicateurs (inscrits, payés, en attente de paiement, documents à valider, validés, présents, places restantes par catégorie, recettes), liste **« À traiter »** (dossiers bloqués, paiements en écart, documents en attente, incidents), évolution dans le temps en SVG léger ; mise à jour quasi temps réel avec repli par interrogation ; vue adaptée selon le rôle (Finance voit les montants, Vérificateur la file, Gestionnaire tout l'événement).
2. **S16 Participants** : liste filtrable (catégorie, statut, club), recherche, détail, numéros de téléphone **masqués** sauf rôle justifié, actions autorisées par rôle. **Feuille d'émargement** imprimable par catégorie (plan papier du jour J).
3. **Exports** `GET /api/exports/{type}` : CSV et impression PDF (HTML), **colonnes limitées au rôle**, pseudonymisation pour les statistiques, **jamais de documents**, chaque export écrit dans `audit_log` ; alerte au-delà d'un volume ou d'une fréquence (T15).
4. **Risques (version minimale du MVP)** : tables `risks` et `incidents` ; **bibliothèque** initialisée à partir du registre du document 05 (catégorie, risque, probabilité, impact, prévention, plan B) ; instanciation par événement, cotation P×I, matrice de chaleur simple, statut, responsable ; journal d'incidents du jour J (création depuis l'application d'accueil et le back-office). **S17** en version simple ; la version complète reste en V1.
5. **S24 Administration et audit** : gestion des utilisateurs et des rôles (réservée à `platform_admin`, réauthentification, double confirmation, chaque changement dans `audit_log` et notifié), visionneuse du **journal d'audit** en lecture seule (filtres par acteur, action, objet, période ; aucune modification possible), accès d'urgence aux documents sur motif écrit (journalisé, alerte).
6. **Tableau de santé technique** (page staff) : webhooks reçus et rejetés, paiements en attente depuis plus de 30 minutes, file de notifications, échecs de synchronisation d'accueil, dernière sauvegarde.
7. **Journal d'audit** : vérifier que toutes les actions sensibles listées dans le doc 09 section 14.1 écrivent bien une entrée (changements de rôle, consultations de documents, exports, remboursements, dérogations, clôtures de caisse) ; compléter les manquantes.

### Critères d'acceptation
- [ ] T15 : chaque rôle n'obtient que les colonnes autorisées ; export journalisé ; alerte sur gros volume.
- [ ] T16 : toute tentative de modifier ou supprimer une ligne d'audit échoue au niveau de la base.
- [ ] Un gestionnaire ne voit pas les montants globaux de la plateforme ; Finance ne voit pas les documents (pgTAP + e2e).
- [ ] La feuille d'émargement imprimée correspond exactement à la liste du manifeste d'accueil.
- [ ] S12, S16, S17, S24 : axe sans violation critique ; utilisables sur tablette et mobile.
- [ ] Parcours e2e : le gestionnaire suit un événement de l'ouverture à la clôture avec les compteurs corrects.

### ARRÊT (fin de la release R2)
Lancer `docs/prompts/X1_Revue_securite.md` (périmètre R2) et `docs/prompts/X2_Revue_accessibilite_performance.md`. Présenter à Richard l'état de la recette interne et la liste des écarts connus.
