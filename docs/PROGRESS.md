# Avancement du MVP Event Sport

Dernière mise à jour : 15 décembre 2026 (lot E1 terminé : E4, E5, E6).
Phase en cours : **lot d'évolutions E1, terminé (E4 design en deux passes, E5 performance, E6 retest). ARRÊT final : recette manuelle `docs/RECETTE_E1.md` et réglages de mise en ligne par Richard**. Phases du lot : E0 audit, E1 notifications, E2 paiement manuel, E3 vérification e-mail, E4 design, E5 performance, E6 retest.

## Tableau des phases

| Phase | Contenu | Release | Statut | Date | Points ouverts |
|---|---|---|---|---|---|
| 00 | Lancement : lecture, plan, décisions | — | Validé | 02/12/2026 | Propositions appliquées (D-014) |
| P01 | Fondations (projet, design system, base, audit, en-têtes, CI) | R1 | Validé | 02/12/2026 | Dépôt GitHub mgncodewave/Event-Sport, CI verte |
| P02 | Comptes, authentification, rôles | R1 | Validé | 02/12/2026 | PR #5 fusionnée. Fournisseur SMS (Q13) : comparaison livrée, rien de branché ; préfixes diaspora (Q12) |
| P03 | Événements, back-office de création (S20) | R1 | Validé | 02/12/2026 | PR #7 fusionnée. Grille d'âge (Q7), multi-sessions (Q3), chronomètre humain des 10 minutes restent ouverts |
| P04 | Vitrine publique (S01 à S03) | R1 | Terminé (ARRÊT) | 03/12/2026 | Validation visuelle, photos et logos partenaires, textes réels « comment ça marche », décisions D-060 et D-064 |
| P05 | Inscription adulte et mineur, réservation | R1 | Terminé (ARRÊT) | 04/12/2026 | Définition de l'âge (RG-01), catégories de l'annexe B, durée de tenue au guichet (D-068, D-072) ; ordre documents / paiement (Q4) |
| P06 | Documents et vérification d'âge (S11, S13, S14) | R1 | Terminé (ARRÊT) | 04/12/2026 | Textes juridiques à relire ; X1 périmètre R1 faite : 2 failles élevées et 4 moyennes corrigées, 7 faibles ouvertes (`docs/securite/REVUE_2026-12-04_R1.md`) |
| P07 | Paiement Mobile Money (mock), espèces, rapprochement | R2 | Terminé (ARRÊT) | 07/12/2026 | Agrégateur non choisi, société non formalisée (bloquant pour le réel) ; politique de remboursement RG-10 ; plafonds D-085 ; e2e et k6 non exécutés |
| P08 | Billets QR et espace participant (S09, S10) | R2 | Codé (ARRÊT) | 07/12/2026 | e2e `@supabase` non exécutés ici ; rotation à répéter en préproduction ; écran de scan avec P09 |
| P09 | Accueil hors ligne (S21, S22) | R2 | Codé (ARRÊT) | 08/12/2026 | Test sur vrais téléphones Android à faire par Richard (procédure dans `docs/EXPLOITATION.md` §2) ; e2e sans base exécutés ici, caméra non testable ici |
| P10 | Notifications SMS et e-mail | R2 | Codé (ARRÊT) | 08/12/2026 | Textes à valider par la communication ; expéditeur SMS et adresse e-mail (D-109) ; planificateur par minute externe (D-111) ; e2e non écrit (mocks vérifiés en unitaire et pgTAP) |
| P10 | Notifications SMS et e-mail | R2 | À faire | | Nom d'expéditeur SMS, adresse d'envoi |
| E4 | Refonte design (deux passes : PR #55 puis `feat/e4-design`) | R2 | Fait (D-141 à D-146, `docs/DESIGN.md`) | 15/12/2026 | Validation visuelle de Richard ; mode sombre non traité |
| E5 | Performance | R2 | Fait (D-145, `docs/PERF_REPORT.md`) | 15/12/2026 | JS public 171 à 201 Ko pour 150 visés (noyau React/Next 113 Ko) ; LCP de l'accueil de porte 3,0 s à froid |
| E6 | Retest, revue adverse, recette | R2 | Fait (`docs/TEST_REPORT.md`, `docs/RECETTE_E1.md`) | 15/12/2026 | Recette manuelle sur téléphones et paiements réels à jouer |
| P11 | Tableau de bord, participants, exports, risques, admin, audit | R2 | À faire | | X1 et X2 périmètre R2 |
| P12 | Qualité, sécurité, mise en production | — | À faire | | Test d'intrusion externe, relecture juridique |

## Fait

### Phase 00
- Dépôt initialisé, documents de conception, maquette et prompts dans `docs/`. `DECISIONS.md` et `PLAN.md`.

### Phase P01
- Next.js 16.4, React 19.3, TypeScript strict, Tailwind 4.3, pnpm 10 (versions exactes, `.npmrc` `save-exact`).
- Environnement validé par Zod au démarrage (`src/lib/env.ts`), erreurs d'API uniformes (`src/lib/errors.ts`, `src/lib/api/handler.ts`), journal structuré qui masque les données personnelles (`src/lib/log.ts`), textes dans `src/messages/fr.ts`.
- Utilitaires `money` (FCFA entiers), `dates` (Africa/Libreville), `age` (deux modes, 29 février), `rate-limit` (mémoire et base) : 51 tests Vitest.
- Design system : jetons Tailwind, Poppins locale, composants (bouton, champ, cases, radio, liste, badge de statut, tableau en cartes sur mobile, fenêtre, onglets, notification, squelette, état vide). Page `/styleguide`.
- Base : migration `20261202150000_foundations.sql` (organisations, profils, membres, `audit_log` en écriture seule, limitation de débit, `age_at`) avec le patron RLS D-013 : 46 assertions pgTAP.
- En-têtes de sécurité et CSP à nonce (`src/proxy.ts`), CSP en rapport seulement (D-015).
- Playwright (Android 360 px, ordinateur, 3G ralentie) + axe : 14 tests verts.
- CI GitHub Actions (`.github/workflows/ci.yml`) : format, typecheck, lint, tests, build, e2e, migrations + pgTAP, gitleaks, audit des dépendances. Dependabot.
- `docs/DEPLOIEMENT.md` et `vercel.json` (région Paris). Aucun déploiement exécuté.
- Page d'accueil provisoire avec le logo Sporting 241.

### Phase P02
- Migration `20261203090000_accounts.sql` : profil complet, création automatique du profil, participants (soi-même ou enfant mineur), liens parent-enfant « à vérifier », notifications de rôle, agents d'accueil, codes de secours, changements de numéro, codes applicatifs. pgTAP : 89 assertions (T09, RG-02, matrice des rôles pour les tables existantes).
- Connexion par code SMS : crochet d'envoi Supabase signé → `SmsProvider` (`console`, `mock`), gabarit charte, budget quotidien, limites doc 09 §6.1, réponses neutres, validité de 10 min.
- Écrans S04 (`/connexion`) et S05 (`/profil` : identité, contact d'urgence, enfants, déconnexion d'un appareil ou de tous), changement de numéro (`/profil/telephone`).
- Personnel : `/staff/connexion` (e-mail + mot de passe, TOTP avec enrôlement, codes de secours), `/staff` protégé par le proxy et `requireRole`, durées de session et inactivité par rôle, réauthentification pour les actions critiques (API).
- Tests : 93 tests unitaires (T01, T03, T04 côté logique), 15 e2e sans base + 3 parcours complets avec Supabase dans la CI (job `e2e-supabase`).

### Phase P03
- Migration `20261204090000_events.sql` : `events`, `event_sessions`, `categories`, `required_documents`, `event_rules` (versions, une seule active), boîte d'envoi interne `private.outbox`, clé étrangère `members.event_id`, prédicats RLS (D-013), liste de contrôle de publication `event_publish_blockers` (complétée par la migration `20261204110000` : règlement contenant « [À compléter] »), état des inscriptions `event_registration_state`, `compute_category` (jumeau SQL de `age.ts`), `change_event_status`, `extend_registration`, `cancel_event`, `duplicate_event`, enregistrement atomique du brouillon (`replace_event_sessions`, `replace_event_categories`, `save_event_rules`), équipe (`grant_event_role`, `revoke_event_role`, `event_team`). pgTAP : 231 assertions au total sur 9 fichiers (0008 : 123, 0009 : 19), dont l'isolation entre gestionnaires de deux événements et le brouillon invisible au public.
- Écrans (`/staff/evenements`) : liste filtrable (statut, dates), création en deux champs, **S20** en 3 étapes (informations ; catégories et tarifs ; documents et règlement) avec aperçu de la page publique en direct, enregistrement automatique, fiche avec liste de contrôle de publication et actions (publier, publier en privé, clôturer, rouvrir, prolonger, annuler, dupliquer), équipe organisatrice, aperçu avant publication.
- Seed : 2 événements « Exemple » (ouvert, complet).
- Outillage local sous Windows avec Docker : `docs/GUIDE_LOCAL_WINDOWS.md`, scripts `pnpm db:start`, `dev:env`, `dev:staff`, `dev:totp`.
- Tests : 145 tests unitaires (catégories des deux modes d'âge et des deux définitions, schémas, montants entiers, heures de Libreville) ; e2e avec Supabase : parcours de création complet à 360 px (axe, sans défilement horizontal), brouillon invisible au public, accès croisé refusé (404) ; captures des vrais écrans en artefact CI `connected-screens`.
- Défaut trouvé et corrigé en passant : `parseFcfa` lisait « 5000.50 » comme 500 050 FCFA (D-042). Décisions D-032 à D-045.

### Phase P04
- Migration `20261205090000_public_catalog.sql` : vue `category_places` (places restantes par catégorie, `SECURITY INVOKER`) et `public_stats()` (compteurs de l'accueil, jamais inventés) ; 13 assertions pgTAP (0010). D-058.
- Écrans : S01 accueil (hero à CTA unique, compteurs honnêtes, « comment ça marche » en 3 étapes, prochains événements, partenaires, contact officiel), S02 liste filtrable (sport, disponibilité, lieu, dates, âge, recherche, pagination ; formulaire GET, adresse partageable), S03 fiche événement (sessions, itinéraire, catégories et tarifs, places restantes, compte à rebours, règlement, documents, FAQ, états complet et clos, bouton S'inscrire), pages légales provisoires, pied de page, 404 et erreurs en français.
- Partage : lien court `/e/{slug}` (307), balises Open Graph et Twitter, image de partage générée, bouton WhatsApp. `sitemap.xml` et `robots.txt` (le personnel et l'API ne sont pas indexés). D-062.
- **CSP imposée** (SEC-08), zéro violation sur les pages publiques ; tous les écrans sont rendus à chaque requête. D-059.
- Lecture publique en cache partagé de 60 s, invalidé par chaque action d'organisateur ; panne de base : message immédiat, jamais d'attente de 7 s. D-061.
- Tests : 203 unitaires (dont rendu XSS T10 sur noms, descriptions et lieux), 47 e2e sans base (accueil, CSP, axe, filtres, lien court, 404, robots, mise en page à 5 largeurs), parcours `@supabase` (fiche et balises de partage, compteurs, mise en page de la vitrine et du back-office) joués par la CI.
- Correctifs de mise en page du back-office (débordement de la carte « Répartition » signalé par Richard, panneau de l'assistant, pastilles, tuiles) et contrôle automatique de débordement `e2e/layout.ts`. D-063.
- Images de couverture : toujours reportées (D-039). Le visuel du hero est un visuel de remplacement dessiné ; les vraies photos se déposent dans `public/hero/` (voir son `README.md`).

### Phase P05
- Migration `20261205120000_registrations.sql` : `registrations`, `registration_health` (santé, lisible par le seul propriétaire), `registration_status_history` ; machine d'états à un seul chemin (`private.transition_registration`, déclencheur de garde), décompte des places (`category_taken`), réservation atomique `reserve_place`, `create_registration`, `save_registration_draft`, `change_registration_category`, `eligible_categories`, `my_registrations`, `abandon_registration`, rangement horaire `registrations_cleanup` ; `events.cash_hold_hours`. D-065 à D-070.
- Écrans (S06) : démarrage (`/evenements/{slug}/inscription` : qui participe, quelle catégorie, parent et enfants), dossier (`/inscriptions/{id}` : règlement, autorisation parentale, photo, santé, réservation en ligne ou au guichet, compte à rebours, délai dépassé), liste (`/inscriptions`). Appel de réservation relancé jusqu'à trois fois et répétable de bout en bout ; message « Connexion lente, nouvel essai… ».
- Tâche horaire `/api/cron/registrations` (Bearer `CRON_SECRET`, `vercel.json`) ; champ « durée de tenue au guichet » dans l'assistant de création d'événement.
- Tests : pgTAP 125 assertions pour P05 (matrice complète des statuts, T05, T07, RG-02, RG-03, RG-04, limitation, rangement, nouvelle version du règlement, changement de catégorie) ; **200 connexions simultanées pour 20 places** (`scripts/db/concurrency-test.sh`, aussi dans la CI : exactement 20, contrôle négatif sans verrou : 53) ; 235 unitaires ; e2e `@supabase` à 360 px : adulte, parent et enfant, accès croisé refusé, délai dépassé (deux voies), catégorie qui se remplit pendant que le formulaire est ouvert, réponse perdue, **200 comptes réels via l'API HTTP** et refus T05/T07 côté API. Audit visuel de huit états à cinq largeurs, axe et contrôle de débordement sans défaut.
- Limites (D-071) : paiement, événements gratuits et documents arrivent avec P07 et P06 ; événements privés non ouverts ; lecture par le personnel avec P06 et P11.

### Phase P06
- Migrations `20261206090000_documents.sql` (table `documents`, bucket privé sans politique, journal de consultation en ajout seul, rapports de suppression, `start_document_upload`, `finalize_document_upload`, `review_document`, file et dossier de vérification, accord de lecture avec quota, suppression à J+30, escalade à trois refus) et `20261206100000_consent_texts_version.sql` (version des textes de consentement). D-074 à D-082.
- Serveur : `/api/documents/upload-url`, `/finalize`, `/{id}/view`, tâche quotidienne `/api/cron/documents` ; contrôle du fichier (type réel, JPEG réencodé sans métadonnées, PDF reconstruit), filigrane nominatif, liens signés de 5 minutes.
- Écrans : **S11** dépôt (photo directe ou fichier, compression, reprise après coupure, états, motif de refus) et ligne « Documents » du dossier d'inscription ; **S13** file de vérification (filtres, escalade, choix de l'événement) ; **S14** dossier (document avec zoom et rotation, données saisies à côté, contrôles à cocher, comparaison de la date lue, valider, refuser avec motif, raccourcis clavier). Audit visuel aux cinq largeurs, axe et débordement sans défaut.
- Tests : pgTAP 123 assertions pour P06 (492 sur 12 fichiers) ; 314 unitaires dont la matrice des règles de vérification ; e2e `@supabase` en 5 scénarios (dépôt, file, validation chronométrée ; refus, nouveau dépôt, escalade ; T14 six refus journalisés ; T13 faux fichiers et métadonnées ; T36 suppression et rapport). **Ces e2e n'ont pas encore tourné** : la CI est leur première exécution.
- Revue de sécurité X1 (périmètre R1, `docs/securite/REVUE_2026-12-04_R1.md`) : 0 critique, 2 élevées et 4 moyennes corrigées avec leur test (migrations `20261207090000`, `20261207100000`, `20261208090000` ; pgTAP `0013` à `0015`), 7 faibles ouvertes (X1-07 à X1-13). Après correctifs : pgTAP 528 assertions sur 15 fichiers, 323 tests unitaires.
- Reste pour clore P06 : première exécution CI (les e2e `@supabase` n'ont pas encore tourné), démonstration à Richard. Textes juridiques provisoires (D-081).

### Phase P07
- Migrations `20261209090000_payments.sql`, `20261209100000_cash_refunds.sql`, `20261210090000_payments_export.sql` : paiements, journaux bruts, notifications idempotentes, règlement unique (`settle_core`), reçus sans trou, caisses, remboursements à double validation, réglages financiers, export audité. D-084 à D-093.
- Serveur : `PaymentProvider` + `MockProvider` (dix cas), `/api/paiements/*`, `/api/webhooks/paiement` (HMAC, 300 s), `/api/cron/reconcile` (10 min), `/api/guichet/encaisser`, `/api/finance/export`, `/api/dev/paiements`.
- Écrans : choix et attente de paiement (S07, S08) avec compte à rebours, reçu imprimable, guichet (S15), côté Finance : paiements, vérifications, remboursements, clôture de caisse, plafonds. D-082 appliquée (le paiement fait avancer le dossier).
- Tests : pgTAP 769 assertions sur 17 fichiers + 200 requêtes simultanées ; 415 tests unitaires ; e2e `@supabase` (11 paiement, 1 guichet/clôture) et script k6 de 100 paiements simultanés **écrits, non exécutés ici**.
- Reste pour clore P07 : première exécution CI des e2e, passage du k6 en préproduction, validation de Richard. **Aucun paiement réel avant** test d'intrusion, revue du gérant, société formalisée et agrégateur choisi.

### Phase P08
- Migration `20261211090000_tickets.sql` : billets (`pending`→`active`→`used`/`revoked`) qui suivent le dossier, une seule vie par participant et séance, réémission (3 par jour), annulation motivée, vérification pour la porte (`ticket_check`), RLS propriétaire et personnel ; pgTAP `0018` (85 assertions, 854 sur 18 fichiers).
- Signature Ed25519 (`src/lib/crypto/ticket.ts`), clés (`TICKET_*`, `pnpm tickets:keys`), rotation à deux clés, `docs/EXPLOITATION.md` (D-098, D-099).
- Écrans : S09 billet (QR, nom, catégorie, séance, lieu, état, luminosité, impression, PNG, « dernière mise à jour »), affichage hors ligne (IndexedDB + `public/sw-billet.js`, D-100), S10 enrichi (prochaine action, billet, reçu, filtre par personne, D-101) ; API `GET /api/billets/{id}` et `POST …/reemettre`.
- Tests : vitest (jetons, clés, rotation, secret absent du navigateur), e2e sans base (hors ligne, purge, billet falsifié) ; `scripts/check-bundle-secrets.sh` après build.
- Reste pour clore P08 : première exécution CI des e2e `@supabase`, mesure manuelle de la lisibilité du QR sur écran peu lumineux, validation de Richard.

### Phase P10

- Boîte d'envoi + déclencheurs (migration `20261213090000`), 68 tests pgTAP, 130 tests de textes, 9 tests du worker, route `/api/cron/notifications`, route `/api/account/promotions`, page `/messages-officiels`.
- Décisions D-107 à D-111. Reste : validation des textes, expéditeur, planificateur externe, lien de pied de page et écran du journal (périmètre design).

### Phase P09
- Migration `20261212090000_checkin.sql` : téléphones déclarés et retirables à distance, passages (jamais supprimés, un seul premier passage par billet), incidents, code responsable (hash PBKDF2), liste pour la porte (`checkin_manifest`), synchronisation idempotente (`checkin_sync`, le plus ancien gagne), vues du gestionnaire (`checkin_overview`, `checkin_attendance_sheet`), plafond du compte d'agent (SEC-21) ; pgTAP `0019` (73 assertions, 919+ au total).
- Serveur : `/api/checkin/{appareils,manifeste,sync,superviseur}`, retrait d'un téléphone, résolution d'un incident (D-102, D-104).
- Application d'accueil `/accueil/<événement>` : PIN et liste chiffrée (D-103), scan caméra ou saisie (S21), recherche et exception d'un responsable (S22, D-105), état et envoi, verrouillage automatique ; service worker `public/sw-accueil.js` (D-106). Back-office : téléphones, exceptions à revoir, code responsable, feuille de présence imprimable.
- Tests : 18 tests vitest (décision, PIN, 500 passages, conflits, horloge, compte expiré), e2e sans base `e2e/door-offline.spec.ts` (réseau coupé, 500 passages sans perte ni doublon, deux téléphones, PIN faux, compte expiré, horloge, axe).
- Reste pour clore P09 : test sur au moins 2 vrais téléphones Android (caméra, faible luminosité, réseau coupé réellement, 500 passages), première exécution CI ; validation de Richard.

### Lot E1, phase E0 (14/12/2026)
- Audit et cartographie : `docs/AUDIT_E0.md` (routes, composants, 46 tables, statuts réels, fournisseurs, écarts entre le prompt E1 et l'existant, audit design, découpage et risques par phase).
- Mesure de référence : `docs/PERF_BASELINE.md` (Lighthouse mobile Slow 4G + CPU 4x en local et sur la démo, chargement à froid des 26 écrans, bundle par route, état des tests). Constats principaux : JavaScript initial 186 à 228 Ko sur les pages publiques (budget 150 Ko), CLS 0,36 sur l'accueil (décor du hero), accueil/scan LCP 2,9 à 3,4 s, 17 à 31 requêtes Supabase par page du personnel.
- Captures « avant » : `docs/design/avant/` (27 écrans, 390 et 1280 px, WebP).
- Outillage : `scripts/perf/lighthouse.mjs` + `budgets.json`, `scripts/audit/` (D-113). Aucun code applicatif modifié.

### Lot E1, phase E1 Notifications (15/12/2026)
- Base : migration `20261215090000_notifications_e1.sql` (préférences par catégorie, point d'entrée unique `private.notify`, déclencheurs du catalogue, regroupement 15 min, seuils 80 % / 100 %, dossiers en attente > 48 h, audit des envois abandonnés, publication Realtime). pgTAP `0024` : 44 assertions.
- E-mails : adaptateur Brevo (D-115), gabarit HTML unique < 30 Ko avec version texte et lien vers l'écran, aperçu local `/api/dev/email/apercu`.
- Interface : cloche dans l'en-tête (participant et personnel), tiroir groupé par jour, « tout marquer comme lu », annonce `aria-live`, page `/notifications` (20 par page), page `/notifications/preferences`.
- Tests : unitaires 654 verts, pgTAP 25 fichiers verts, e2e `notifications.spec.ts` (action → cloche → lu, temps réel, préférences, axe) vert en 360 px et desktop.
- Décisions D-115 à D-123.

### Lot E1, phase E2 Paiement manuel Airtel / Moov (16/12/2026)
- Base : migrations `20261216085000_manual_payment_enums.sql` et `20261216090000_manual_payments.sql` (numéros de l'organisateur, déclaration, preuves, file de vérification, décisions confirmer / refuser / demander un complément, paiement partiel, reçus annulables et vérifiables, rappels 24 h et expiration). pgTAP `0025` : 63 assertions ; `0016` ajusté (D-131).
- Participant : instructions (montant, référence ES-AAAA-XXXXXX, numéro, bénéficiaire, échéance, 4 étapes), « Déclarer mon paiement » reprenable hors ligne, capture compressée ≤ 1 Mo.
- Organisateur : `/staff/paiements/a-verifier` (filtres événement, opérateur, attente > 24 h ; documents, même expéditeur, preuve en URL signée), numéros Airtel / Moov dans les réglages finance de l'événement.
- Reçus : `/recus/[id]` imprimable A4 noir et blanc avec QR, hors ligne une fois ouvert ; `/verifier-recu/[code]` public et limité.
- Tests : unitaires 662 verts, pgTAP 26 fichiers verts, e2e `manual-payments.spec.ts` (20 confirmations simultanées sans trou, Moov refus puis redéclaration, complément, partiel, transaction réutilisée, organisateur tiers refusé, Airtel par les écrans, impression, vérification publique valide puis annulée, axe) vert.
- Décisions D-124 à D-132.

### Lot E1, phase E3 Vérification e-mail de l'espace organisateur (17/12/2026)
- Base : un compte du personnel (hors agent d'accueil) n'a aucun droit tant que son adresse n'est pas confirmée (RLS, fonctions, application) ; grâce de 14 jours et e-mail pour les comptes existants ; demandes d'organisateur validées par l'administrateur.
- Parcours : `/organisateur/inscription`, `/staff/connexion/verifier-email` (adresse affichée, renvoi avec compte à rebours, correction ou changement d'adresse), lien `/auth/confirm` valable sur un autre appareil, étape e-mail avant le TOTP, écran admin `/staff/administration/organisateurs`.
- E-mails en français (lien de confirmation, changement d'adresse ancienne et nouvelle), même mise en page que les notifications ; 4 nouveaux types de notification.
- Tests : unitaires 670 verts, pgTAP 27 fichiers verts (dont `0026`, 29 assertions), e2e `email-verification.spec.ts` 5/5 (inscription, blocage, lien sur un autre appareil, lien réutilisé, renvoi limité, énumération, API directe 403).
- Décisions D-133 à D-140. Réglages du projet hébergé : `docs/EXPLOITATION.md` §4.

### Lot E1, phase E4 Refonte du design (15/12/2026)

- Direction artistique : `docs/DESIGN.md` (charte Events Sporting conservée et rendue plate, D-141 à D-144).
- Jetons : 3 rayons, 2 profondeurs, `line-strong` pour les bords de champ, titres en casse de phrase, `.scoreboard`, `.bib-label`, motif de couloirs fixe peint en CSS.
- Retirés : cadre vert, halos, traînées et scènes animées, verre dépoli, dégradés, bandes diagonales, bandeau défilant, tuiles à icône, sections vides de l'accueil, dossard décoratif.
- Écrans : accueil, connexion, 404, erreur, cartes d'événement (public et personnel) en souche de billet, billet QR, tableau de bord, accueil (app de porte) sans cadre ; le reste suit par les jetons et les coques.
- Corrigés en route : logo des écrans de connexion (contraste axe), barre d'enregistrement de l'éditeur et en-tête de l'aperçu illisibles en thème nuit, valeur du graphique qui couvrait « Aujourd'hui ».
- Vérifications : typecheck, lint, 670 tests unitaires, e2e local complet sur build de production (axe inclus) vert ; captures après dans `docs/design/apres/` (390 et 1280 px, base locale débarrassée des événements de test).

## Reste à faire

P10 à P12. Écran de régénération des codes de secours : avec la console du personnel (P11). Image de couverture d'un événement : toujours reportée (D-039) ; la vitrine fonctionne sans.

## Points bloquants

- Pas de Docker dans l'environnement de développement : les parcours avec Supabase sont vérifiés par la CI GitHub (D-022, D-024). Vérifié le 02/12/2026 : le job `e2e-supabase` est vert (SMS par crochet signé, profil, ajout d'un enfant, refus d'un majeur).
- Paiement réel bloqué tant que la société n'est pas formalisée et l'agrégateur non choisi : le MVP se construit sur le `MockProvider`.
- Canaux de contact officiels provisoires (Gmail) à remplacer avant production.

## Questions pour Richard

Voir `docs/PLAN.md`, section 3. Questions de l'ARRÊT P05 : définition de l'âge (RG-01), catégories de l'annexe B, durée de tenue des places payées au guichet, `rejected` garde sa place (D-072). Questions de l'ARRÊT P04 : validation visuelle (maquette et modèle de site), photos et logos des partenaires, textes réels du « comment ça marche », événements clos visibles par lien (D-060), budget de JavaScript (D-064). Restent ouvertes de l'ARRÊT P03 : Q7 (grille d'âge de l'annexe B validée par la Direction des opérations ?), Q3 (Weekend Cup : un billet par session, inscription à l'événement ?), chronomètre humain du critère « moins de 10 minutes ». Toujours ouvertes : Q12 (préfixes de la diaspora), Q13 (fournisseur SMS).

Questions de l'ARRÊT P07 : choix de l'agrégateur et contrat (société non formalisée) ; politique de remboursement RG-10 (qui annule un dossier validé, jusqu'à quand, quel pourcentage ; D-089) ; seuils de double validation et plafonds (D-085) ; couverture Moov ; tâche de rapprochement toutes les 10 minutes impossible sur Vercel Hobby (D-091).

## Commandes pour reprendre

```
claude
> Lis docs/prompts/X3_Reprise_de_session.md et exécute-le.
```
Après validation de l'ARRÊT P07 : `> Lis docs/prompts/P08_Billets.md et exécute-le.`
