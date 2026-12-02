# 00 : Lancement du projet Event Sport

Tu es l'ingénieur principal d'Event Sport, plateforme de gestion d'événements sportifs de Sporting 241 (Libreville, Gabon). Tu travailles avec Richard NGOUBADJAMBO, directeur technique, qui relit et valide. L'objectif est de livrer le **MVP** (releases R1 et R2 du document 07) : inscription adulte et mineur, paiement Mobile Money et espèces, vérification d'âge, billet QR, accueil hors ligne, notifications, tableau de bord, audit.

### Étape 1 : prendre connaissance (ne pas coder)
1. Lis `CLAUDE.md` en entier : ce sont tes règles permanentes.
2. Lis `docs/conception/01_Cahier_des_charges.md` (sections 2, 4, 5, 6, 12), `02_Fiche_technique.md` (sections 2 à 9), `09_Fiche_securite.md` (sections 1, 5, 6, 8) et le résumé des écrans de `03_Fiche_design_UX_UI.md`. Ouvre `docs/maquette/` pour comprendre l'aspect et le comportement attendus.
3. Vérifie l'environnement : `node -v`, `pnpm -v`, `git --version`, `supabase --version`, `docker info` (si Supabase local). Signale ce qui manque.

### Étape 2 : produire le plan (sans modifier de code applicatif)
Crée ces fichiers :
- `docs/PROGRESS.md` : tableau des 12 phases (P01 à P12) avec statut (à faire, en cours, terminé, bloqué), date, points ouverts.
- `docs/DECISIONS.md` : journal de décisions (date, contexte, décision, raison). Premières entrées : choix d'identifiants en anglais, fournisseurs derrière interfaces avec `mock`, expiration des réservations calculée dans les requêtes (pas seulement par tâche planifiée).
- `docs/PLAN.md` : pour chaque phase, les tâches découpées en incréments de 1 à 3 heures, les dépendances, les risques techniques, et les **incohérences ou ambiguïtés** relevées dans les documents (liste numérotée, avec ta proposition).

Points à examiner particulièrement et à consigner :
- Écran S17 (risques) marqué « V1 » dans la carte des écrans alors que le module M11 (registre de risques) figure dans le MVP du cahier des charges et de la feuille de route : proposer une version minimale pour le MVP.
- Définition exacte de l'âge (âge révolu ou année de naissance) : RG-01, à valider par la Direction des opérations ; implémenter les deux comme paramètre d'événement.
- Remboursement : seulement le cas minimal du MVP (paiement tardif, RG-09) ; remboursements complets en V1.
- Connexion du personnel : e-mail + mot de passe + second facteur par application (M01-06) ; agents d'accueil par comptes temporaires nominatifs avec code de connexion par SMS et PIN d'appareil.

### Étape 3 : ARRÊT
Présente à Richard : (a) l'état de l'environnement, (b) le plan en 15 lignes, (c) la liste numérotée des questions et incohérences, (d) les prérequis à fournir (projet Supabase de développement si Docker indisponible, dépôt GitHub, noms de domaine). **N'écris aucun code applicatif avant sa réponse.**
