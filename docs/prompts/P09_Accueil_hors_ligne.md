# P09 : Accueil hors ligne, application d'accueil (épopée 9)

**Lire** : doc 01 module M08, RG-12, RG-13, RG-24, parcours P7 (accueillir le jour J) ; écrans S21, S22 ; **doc 02 section 8 en entier** ; **doc 09 sections 9.2, 9.3, 13 et SEC-19, SEC-20, SEC-21** ; doc 05 section 5 (plan du jour J) ; doc 06 (cas hors ligne).
**Contrôles visés** : SEC-18, SEC-19, SEC-20, SEC-21 ; tests T24, T25, T26.

### Objectif
Scanner 500 billets sans réseau avec 0 perte, sur des téléphones Android d'entrée de gamme, puis synchroniser sans doublon ni conflit non traité.

### Tâches
1. **PWA d'accueil** : route group `(accueil)` avec son propre périmètre de service worker (Serwist), installable, utilisable hors ligne après préchargement. Seules les ressources statiques sont mises en cache ; aucune réponse d'API privée n'est conservée en cache partagé.
2. **Préchargement** : `GET /api/checkin/manifeste` (agent d'accueil, événement et session de son compte temporaire) renvoie : billets valides (identifiant, nom, catégorie, âge, drapeau mineur, état documents et consentement, statut), liste de révocations, clés publiques, heure du serveur. Réponse `no-store`. **Stockage chiffré** dans IndexedDB (Dexie) : clé AES-GCM dérivée du **PIN de l'agent** (PBKDF2, nombreuses itérations, sel aléatoire, clé jamais stockée) ; verrouillage automatique à 1 minute ; effacement de la liste après N échecs de PIN ; purge à la fin de la session d'accueil.
3. **S21 Scan** : lecture par caméra (bibliothèque avec Web Worker, repli par saisie manuelle de la référence), à chaque scan dans l'ordre : **signature valide → présent dans la liste → non révoqué → non déjà utilisé → bonne session** ; résultat plein écran très lisible (accepté, déjà utilisé avec heure et porte du premier passage, refusé, en attente), vibration et son facultatif, nom, catégorie et âge pour comparaison avec la personne. Billet de **mineur** : état des documents et du consentement ; sans validation, **« en attente » : jamais d'accès automatique** (RG-12). Billet authentique **absent de la liste** : orientation vers S22.
4. **S22 Recherche et régularisation** : recherche locale par nom ou téléphone (masqué), accès à la fiche, régularisation : en ligne, ouverture du parcours d'encaissement ou de vérification ; hors ligne, **entrée sur dérogation** réservée à un responsable (PIN superviseur), motif obligatoire, marquée pour revue. Consigner le choix dans `docs/DECISIONS.md`.
5. **File de scans locale** : chaque scan a un identifiant client (UUID), un horodatage local, l'appareil, la porte, l'agent. Mesure du **décalage d'horloge** à la première connexion avec le serveur ; alerte si important. **Synchronisation** `POST /api/checkin/sync` : envoi par lots, idempotent par identifiant de scan, traitement **dans l'ordre d'horodatage** ; en cas de conflit (même billet sur deux appareils), le plus ancien gagne et un **incident** est créé (RG-13) ; renvoi automatique avec reprise ; indicateur d'état (hors ligne, en attente de synchronisation, à jour).
6. **Comptes temporaires** (SEC-21) : un gestionnaire crée des comptes d'agents nominatifs pour l'événement, expiration automatique (événement + 4 heures) ; session liée à l'appareil, révocable à distance ; aucun compte partagé. Écran de gestion dans le back-office.
7. **Plan papier** : bouton d'impression de la feuille d'émargement par catégorie (liste du manifeste) et rappel du seuil de bascule (RG-24 : plateforme indisponible plus de 15 minutes).
8. **Tests** : scénario Playwright avec coupure réseau (500 billets, 0 perte, synchronisation) ; deux appareils simulés scannant le même billet ; décalage d'horloge ; PIN erroné ; compte expiré. Documenter la procédure de test sur vrais appareils.

### Critères d'acceptation
- [ ] 500 scans hors ligne puis synchronisation : 0 perte, 0 doublon, ordre respecté.
- [ ] T24 : même billet sur deux appareils hors ligne → incident créé, le plus ancien gagne.
- [ ] T25 : stockage de l'appareil illisible sans le PIN ; blocage et effacement après les essais autorisés.
- [ ] T26 : compte temporaire désactivé après la fin de l'événement.
- [ ] Temps de décision à l'écran ≤ 1 s après scan sur un téléphone d'entrée de gamme (mesure à documenter).
- [ ] S21 et S22 : axe sans violation critique ; contrastes élevés ; utilisables d'une main.

### ARRÊT (obligatoire)
Test sur **vrais téléphones** (Android 8 ou 9 d'entrée de gamme, un iPhone si disponible) : lecture du QR au soleil, hors ligne, batterie ; vérifier le comportement du stockage hors ligne sur iOS (purge possible par le système, doc 02 section 8.3). Richard consigne les résultats ; sans ce test, ne pas poursuivre vers le pilote.
