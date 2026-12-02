# P03 : Événements, back-office de création (épopée 3)

**Lire** : doc 01 module M03, RG-01, RG-06, RG-07, section 6, parcours P6 (créer et publier un événement) ; écran S20 (création en 3 étapes, aperçu en direct) ; doc 03 (écrans staff) ; doc 02 section 4 ; annexes B (catégories d'âge) et C (règlement type) du doc 01.
**Contrôles visés** : SEC-04, SEC-05, SEC-07, SEC-13.

### Objectif
Un gestionnaire crée, configure, publie, ouvre et clôt un événement sans développeur ; tout ce qui peut changer d'un événement à l'autre est un paramètre.

### Tâches
1. Migrations : `events` (nom, slug unique, sport, description, lieu texte et lien d'itinéraire, visuel, statut `draft|public|private|closed|cancelled`, `age_reference_mode` `first_match|jan_1`, `age_calculation` `completed_years|birth_year`, politique de remboursement par défaut du doc 01 RG-10, ouverture et clôture automatiques, fuseau Africa/Libreville), `event_sessions`, `categories` (âge min/max, sexe, niveau, quota, prix en entier FCFA, date limite, tarif équipe prévu mais inactif), `required_documents` (types par catégorie), `event_rules` (versions du règlement, texte, version), `members` d'événement pour l'équipe organisatrice. RLS + pgTAP : un gestionnaire n'écrit que sur ses événements ; le public lit seulement les événements `public` et leurs catégories ; brouillons invisibles.
2. Contraintes en base : prix ≥ 0 entier, `age_min ≤ age_max`, quota ≥ 0, dates cohérentes, unicité du slug, une seule version de règlement active.
3. **Écran S20** : assistant en 3 étapes (informations ; catégories et tarifs ; documents et règlement) avec aperçu de la page publique en direct, validation Zod côté client **et** serveur, enregistrement de brouillon automatique, messages d'erreur utiles. Catégories préremplies depuis l'annexe B (proposition modifiable). Prévisualisation avant publication.
4. Publication : liste de contrôle (au moins une catégorie, règlement, dates, lieu) bloquante ; passage `draft → public` journalisé. Ouverture et clôture : calculées par comparaison de dates dans les requêtes (pas de dépendance à une tâche planifiée) ; dérogation de clôture par un gestionnaire, avec motif, tracée dans `audit_log` (RG-06).
5. Équipe organisatrice : un gestionnaire affecte les rôles Opérations, Finance, Vérificateur, Communication, Accueil à des profils pour cet événement (limités à l'événement et à une durée, SEC-07). Seul `platform_admin` crée les comptes à rôle de personnel.
6. Annulation d'événement : change le statut et déclenche l'intention de remboursement et de message (RG-20) ; l'exécution complète est livrée en P07 et P10, ici seulement l'état et l'événement interne.
7. Liste des événements du back-office avec filtres (statut, dates), duplication d'un événement (copie des catégories et du règlement, dates à saisir).
8. Seed : 2 événements fictifs clairement marqués (« Exemple »), dont un ouvert et un complet.

### Critères d'acceptation
- [ ] Un gestionnaire crée un événement de bout en bout en moins de 10 minutes (test e2e chronométré indicatif).
- [ ] Un gestionnaire d'un autre événement ne peut ni lire ni modifier celui-ci (pgTAP + API).
- [ ] Publication impossible sans liste de contrôle complète ; brouillon invisible au public.
- [ ] Le calcul de catégorie d'un participant (tests unitaires de `age.ts` + fonction SQL) respecte les deux modes de date de référence et les deux définitions d'âge.
- [ ] Tous les montants sont des entiers ; affichage « 5 000 FCFA » conforme.
- [ ] S20 : axe sans violation critique ; utilisable à 360 px de large.
