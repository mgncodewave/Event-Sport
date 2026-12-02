# P06 : Documents et vérification d'âge (épopée 6)

**Lire** : doc 01 module M06, RG-14, RG-15, parcours P5 ; écrans S11, S13, S14 ; doc 02 section 9 ; doc 08 sections 3, 4, 5 ; **doc 09 sections 7.3 et 10 en entier** ; SEC-10, SEC-11, SEC-31.
**Contrôles visés** : SEC-10, SEC-11, SEC-12, SEC-31 ; tests T13, T14, T36.

### Objectif
Un parent dépose les pièces de son enfant depuis un téléphone, un vérificateur traite un dossier en moins de 2 minutes, et aucun document ne peut fuir ni survivre au-delà de 30 jours après l'événement.

### Tâches
1. Migrations : `documents` (inscription, type, `storage_path`, statut `pending|approved|rejected`, `rejection_reason`, `verified_by`, `verified_at`, `delete_after`), `document_access_log`, quotas de consultation. Bucket **privé** `documents` avec chemin `account/registration/random-name`. Politiques de stockage (propriétaire en lecture de son dossier ; vérificateurs uniquement par adresse signée générée côté serveur). RLS + pgTAP.
2. **Dépôt (S11)** : route `POST /api/documents/upload-url` (adresse signée de dépôt, durée courte). Côté téléphone : compression d'image avant envoi, capture directe par la caméra, limite 8 Mo, 10 fichiers par inscription, 30 dépôts/heure/compte. Reprise automatique en cas de coupure.
3. **Traitement serveur** après dépôt (route ou fonction) : type réel vérifié par signature de fichier (jamais par l'extension), **ré-encodage des images** (métadonnées GPS et appareil retirées), nom généré, refus des PDF non conformes (taille, pages, scripts) avec demande de photo à la place. Antivirus : interface `ScanProvider` avec implémentation `noop` signalée en V1 (SEC-34).
4. **Consentements (S11)** : consentement parental, droit à l'image séparé, non précochés, horodatés, versionnés (textes provisoires marqués « à relire par un juriste »).
5. **File de vérification (S13)** et **détail du dossier (S14)** : accessibles aux seuls vérificateurs de l'événement, avec second facteur. Affichage du document par adresse signée de 5 minutes, `Cache-Control: no-store`, **filigrane nominatif** (nom du vérificateur, date et heure) superposé, **aucun bouton de téléchargement**. Comparaison côté à côté avec les données saisies (nom, date de naissance, catégorie) et alerte d'écart. Décision « valider » ou « refuser » (motif obligatoire, RG-14) ; après 3 refus, escalade à un gestionnaire. Raccourcis clavier et traitement rapide (cible : moins de 2 minutes par dossier).
6. **Quota et alertes** : nombre maximal de documents consultés par heure et par vérificateur ; alerte en cas de dépassement ou hors horaires de service ; journal de consultation (qui, quoi, quand, appareil).
7. **Lien de filiation** : validation d'un document de filiation passe `guardian_links` à « vérifié » (complète P02).
8. **Suppression programmée** : tâche planifiée supprimant les fichiers à J+30 après l'événement (`delete_after`), avec rapport de suppression ; protégée par secret ; test d'exécution.
9. **Statuts** : `paid → documents_review → validated | rejected` via la machine d'états de P05 ; le billet est activé à la validation (P08).
10. **Exports** : aucun export de documents ; export des listes filtré par rôle et journalisé (SEC-12).

### Critères d'acceptation
- [ ] T13 : faux fichiers (extension trompeuse, polyglotte, 50 Mo) refusés ou neutralisés ; EXIF supprimé (test sur image avec GPS).
- [ ] T14 : adresse expirée, vérificateur d'un autre événement ou sans second facteur : accès refusé et journalisé.
- [ ] T36 : la suppression à J+30 supprime les fichiers et génère le rapport.
- [ ] Aucune URL permanente publique de document ; aucun document dans le cache du navigateur ni du service worker.
- [ ] Parcours e2e : dépôt → file → validation ; refus avec motif → nouveau dépôt ; 3 refus → escalade.
- [ ] S11, S13, S14 : axe sans violation critique ; traitement d'un dossier chronométré.

### ARRÊT (fin de la release R1)
Lancer `docs/prompts/X1_Revue_securite.md` (périmètre R1). Présenter à Richard : démonstration du parcours complet (parent → inscription → documents → validation), état de la recette interne. **Les textes juridiques provisoires doivent être relus par un juriste avant tout usage réel.**
