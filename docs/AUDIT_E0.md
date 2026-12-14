# Audit E0 : état de départ du lot E1

Date : 14/12/2026. Base : `main` au commit `e6c871e` (PR #47 fusionnée). Aucune ligne de code applicatif n'a été modifiée pendant cette phase : seuls l'outillage de mesure (`scripts/audit/`, `scripts/perf/`) et la documentation ont été ajoutés.

Documents liés : mesures dans [`PERF_BASELINE.md`](PERF_BASELINE.md), captures dans [`design/avant/`](design/avant/).

## 1. Cartographie

### 1.1 Écrans (41 pages)

| Espace | Routes |
|---|---|
| Public `(public)` | `/` (S01), `/evenements` (S02), `/evenements/[slug]` (S03), `/messages-officiels`, `/merci`, `/mentions-legales`, `/confidentialite`, `/e/[slug]` (lien court), `/styleguide` |
| Participant `(participant)` | `/connexion` (S04), `/profil` (S05), `/profil/telephone`, `/evenements/[slug]/inscription` (S06 début), `/inscriptions` (S10), `/inscriptions/[id]` (dossier, S07/S08 paiement), `/inscriptions/[id]/documents` (S11), `/inscriptions/[id]/billet` (S09), `/inscriptions/[id]/recu`, `/billet-hors-ligne` |
| Personnel `(staff)` | `/staff/connexion`, `/staff` (S16), `/staff/evenements`, `/staff/evenements/nouveau`, `/staff/evenements/[id]` (+ `modifier` S20, `apercu`, `participants` S17, `documents` S13, `documents/[registrationId]` S14, `paiements`, `guichet` S15, `guichet/recu/[paymentId]`, `equipe`, `risques`, `accueil`, `accueil/feuille`), `/staff/documents`, `/staff/guichet`, `/staff/paiements`, `/staff/administration`, `/staff/administration/comptes` (S24) |
| Accueil `(accueil)` | `/accueil`, `/accueil/[eventId]` (S21/S22, hors ligne, sans session) |

API : 46 routes (`src/app/api/**/route.ts`) : authentification (OTP, MFA, mot de passe du personnel), comptes, billets, accueil (`checkin/*`), documents, paiements (`initier`, `[id]`, `verifier`, `gratuit`), guichet, webhook de paiement, exports, risques et incidents, tâches planifiées (`cron/*`, 5 tâches dans `vercel.json`), crochets Supabase (`hooks/send-sms`, `hooks/send-email`), routes de développement (`dev/*`).

### 1.2 Composants partagés

- `src/components/ui/` (design system) : `button`, `form-field`, `choice` (cases, radios), `overlays` (fenêtre, menu), `data-table` (tableau qui passe en cartes sur mobile), `status-badge`, `stat-tile`, `layout` (`EmptyState`, en-têtes), graphiques SVG maison (`area-chart`, `donut`), visuels (`sport-scene`, `stadium`, `track-scene`).
- `src/components/app/` : coquilles (`public-shell`, `staff-shell`, `auth-shell`, `page-shell`), en-têtes, navigation, menu mobile, transitions (`page-enter`, `elastic-root`, `interactions`).
- `src/components/site/` : sections de l'accueil, formulaire de contact WhatsApp, barre d'action mobile, téléphone de démonstration, consentement de mesure d'audience (`analytics.tsx`).
- 45 fichiers `"use client"` dans `src/`.

### 1.3 Tables (46, toutes sous RLS)

`public` : `organizations`, `profiles`, `members`, `suspended_members`, `participants`, `guardian_links`, `events`, `event_sessions`, `categories`, `required_documents`, `event_rules`, `registrations`, `registration_health`, `registration_status_history`, `documents`, `document_access_log`, `document_purge_reports`, `document_storage_tombstones`, `payments`, `payment_journal`, `payment_settings`, `webhook_events`, `receipts`, `receipt_counters`, `cash_sessions`, `refund_requests`, `tickets`, `ticket_revocations`, `checkin_devices`, `checkin_scans`, `checkin_settings`, `checkin_incidents`, `notifications`, `notification_preferences`, `notification_outbox`, `event_risks`, `event_incidents`, `risk_library`, `audit_log`.
`private` (hors API) : `app_otps`, `mfa_recovery_codes`, `otp_sends`, `outbox`, `phone_change_requests`, `rate_limits`.
23 migrations, 24 fichiers pgTAP.

### 1.4 Statuts réels

| Objet | Valeurs (enum PostgreSQL) |
|---|---|
| Inscription `registration_status` | `draft`, `pending_payment`, `reserved_cash`, `paid`, `documents_review`, `rejected`, `validated`, `present`, `expired`, `abandoned`, `cancelled`, `refunded` |
| Paiement `payment_status` | `pending`, `confirmed`, `failed`, `expired`, `mismatch` ; mode `payment_mode` : `mobile_money`, `cash`, `free` |
| Remboursement | `requested`, `awaiting_second`, `approved`, `rejected`, `refunded` |
| Document | `uploading`, `pending`, `approved`, `rejected` |
| Billet | `pending`, `active`, `used`, `revoked` |
| Événement | `draft`, `public`, `private`, `closed`, `cancelled` |
| Notification sortante | canal `sms` / `email` ; statut `queued`, `sent`, `failed`, `skipped` |
| Rôles `app_role` | `participant`, `door_agent`, `event_manager`, `document_verifier`, `finance`, `communication`, `platform_admin` |

Règle en place (D-082) : le paiement confirmé fait avancer le dossier ; un dossier sans document à fournir passe à `validated`, sinon `paid` puis `documents_review` au dépôt.

### 1.5 Fournisseurs et mocks

| Interface | Implémentations | Sélection |
|---|---|---|
| `PaymentProvider` (`src/server/payments/provider.ts`) | `MockProvider` (`mock-provider.ts`, dix cas pilotés par la fin du numéro), `sandbox.ts` ; dossier `providers/` vide : aucun agrégateur réel | `PAYMENT_PROVIDER` |
| `SmsProvider` (`src/server/sms/`) | `ConsoleSmsProvider`, `MockSmsProvider` ; aucun fournisseur réel | `SMS_PROVIDER` |
| `EmailProvider` (`src/server/email/`) | `ConsoleEmailProvider`, `MockEmailProvider` ; aucun adaptateur réel (ni Resend ni SMTP) | `EMAIL_PROVIDER` |

Les e-mails d'authentification de la démo partent par le SMTP Brevo configuré dans le tableau de bord Supabase (hors code). Les notifications applicatives passent par `notification_outbox` et le worker `src/server/notifications/worker.ts` (tâche `/api/cron/notifications`, quotidienne sur Vercel Hobby).

### 1.6 Écarts entre le prompt du lot E1 et l'existant (à reporter dans `DECISIONS.md` au fil des phases)

| Prompt E1 | Existant | Conséquence pour la phase |
|---|---|---|
| `notifications(user_id, type, title, body, data, read_at)` | `notifications(profile_id, kind, payload, read_at)` : table P02, utilisée pour les changements de rôle ; **aucune interface** (pas de cloche, pas de page) | E1 : faire évoluer cette table plutôt que d'en créer une seconde |
| `notification_preferences(user_id, catégorie, in_app, email)` | `notification_preferences(profile_id, promotional_consent_at, promotional_withdrawn_at)` : consentement promotionnel seulement | E1 : nouvelle structure par catégorie, en gardant le consentement RG-16 |
| `email_outbox` dédiée | `notification_outbox` (SMS + e-mail, idempotence `kind + object_key + recipient + channel`, essais, `next_attempt_at`, 12 types) | E1 : réutiliser et compléter (statut `dead`, essais max 5, journal), pas de seconde file |
| `payments` : `awaiting_payment → declared → confirmed / rejected / needs_info` | `pending / confirmed / failed / expired / mismatch`, paiement initié par le fournisseur puis confirmé par webhook | E2 : mode manuel = nouveaux statuts ou nouvelle table de déclarations ; à trancher en début de E2 sans casser le flux `mock` |
| Reçus numérotés sans trou par organisateur et par année | `receipts` + `receipt_counters` : numérotation sans trou **par événement** (« reçu n° 00001 ») | E2 : changer la portée du compteur est une décision visible par les clients |
| Expiration du paiement calculée en requête | P07 : tâche de rapprochement `cron/reconcile` qui expire les paiements | E2 : à aligner |
| Charte Sporting 241 (bleu, vert, jaune), Poppins | Thème « nuit » vert, lime et corail (D-107, D-108), polices Inter et Sora ; CLAUDE.md parle encore de Poppins | E4 : à trancher avec Richard (la marque a changé : « Events Sporting », D-097) |
| Serwist + Dexie | Service workers écrits à la main (`public/sw-accueil.js`, `public/sw-billet.js`), IndexedDB direct ; ni Serwist ni Dexie installés | E5 : stratégie PWA à revoir sur cette base |
| Rappels J-3 / J-1, e-mail obligatoire sécurité | Types existants : inscription reçue/validée, place réservée, paiement confirmé/échoué/expiré, documents refusés, événement modifié/annulé ; rappels absents ; comptes créés par e-mail sans numéro → notifications SMS sautées (`no_phone`, D-112) | E1 : bascule e-mail par défaut |

## 2. Audit design (captures `docs/design/avant/`, 390 px et 1280 px, 27 écrans)

Rendu actuel : thème sombre vert nuit avec accents lime et corail sur le public et le back-office ; espace participant en cartes blanches sur fond clair, en-tête sombre.

Symptômes « générique / généré » observés :

1. **Mêmes cartes partout** : rectangles arrondis, bord fin, fond « verre » translucide, ombre douce, sur l'accueil, le tableau de bord et les pages du personnel. Aucune hiérarchie entre une donnée clé et un bloc secondaire.
2. **Grilles de tuiles identiques avec icône dans un carré** : trois compteurs de l'accueil, trois étapes « comment ça marche » (gros chiffre en filigrane), quatre indicateurs et quatre compteurs du tableau de bord. C'est le motif de la liste noire du prompt.
3. **Bande décorative en diagonale lime et corail** répétée (hero, cartes d'événements, en-tête du tableau de bord, barre sous le logo) et bandeau défilant « AIRTEL MONEY · MOOV MONEY · BILLET QR… » : décor sans fonction.
4. **Dégradés et halos** en fond de sections et de cartes ; titres tout en capitales grasses partout (Sora), ce qui écrase la hiérarchie.
5. **Sections vides ou d'attente sur l'accueil** : « Avis des participants » sans avis, « Partenaires » sans partenaire, « Études de cas » qui annonce des résultats futurs. Honnêtes (rien d'inventé) mais elles occupent la page.
6. **Tableau de bord rempli de zéros** sans état vide explicite (« 0 inscrit », « — Encaissé », courbe plate) ; étiquette « 0 inscrit » qui recouvre « Aujourd'hui » sur la courbe à 1280 px.
7. **Cadre vert autour de chaque page** (arrondi, marge colorée) visible à toutes les largeurs : l'application semble posée dans un gabarit.
8. **Deux univers visuels** : public et personnel sombres, espace participant clair. Les écrans où l'on paie et où l'on dépose ses papiers (les plus importants) sont les plus neutres.
9. **Icônes** : une seule famille (Lucide), épaisseur constante : conforme. Pas d'emoji. Point positif.
10. **Textes** : globalement concrets et en français naturel ; quelques formules génériques (« Ton événement. Ton dossard. », « Le sport au service de la jeunesse gabonaise ») et des sur-titres numérotés « 01 — COMMENT ÇA MARCHE » sur chaque section.
11. **Données de démonstration** : en local, les événements créés par les tests (« Exemple : Tournoi e2e 1796829917325 ») apparaissent sur l'accueil et le tableau de bord. Les captures « après » devront partir d'une base propre (seed seul) pour une comparaison juste.
12. **États** : états vides présents sur les listes (composant `EmptyState`), squelettes présents ; pas d'écran d'erreur réseau dédié vu dans le parcours.

## 3. État des tests

Résumé : 622 tests unitaires verts (couverture lignes 64,6 % sur `src/lib` et `src/server`), 1 109 assertions pgTAP vertes en CI, e2e verts en CI (73 sans base, 38 avec Supabase). En local, suite complète sur les deux profils : 1 échec reproductible (débordement de `/staff/evenements/[id]/modifier` à 360 px, test jamais joué par la CI) et 3 tests instables sous charge. Aucun test désactivé sans raison. Détails et commandes en section 3 de [`PERF_BASELINE.md`](PERF_BASELINE.md#3-état-des-tests) (mesurés le même jour sur la même machine).

## 4. Découpage proposé et risques par phase

| Phase | Commits prévus (Conventional Commits) | Risque de régression | Pourquoi |
|---|---|---|---|
| E0 | `chore(perf)`: outillage Lighthouse et capture ; `docs`: audit, mesures, captures | Nul | Aucun code applicatif |
| E1 Notifications | `feat(db)`: évolution `notifications`, préférences, file e-mail (statut `dead`) + pgTAP ; `feat(notifications)`: `notify()` unique ; `feat(email)`: adaptateur Resend + repli SMTP ; `feat(ui)`: cloche, tiroir, page, préférences ; `feat(notifications)`: Realtime + repli 60 s ; `test` | Moyen | Touche les déclencheurs P10 existants et la table `notifications` utilisée par les changements de rôle ; Realtime ajoute une connexion WebSocket et du JS client |
| E2 Paiement manuel | `feat(db)`: moyens de paiement, déclarations, preuves, machine d'états, reçus annulables ; `feat(payments)`: parcours participant ; `feat(staff)`: file « Paiements à vérifier » ; `feat(receipts)`: reçu imprimable et vérification publique ; `test` | **Élevé** | Change le parcours par défaut et la numérotation des reçus ; le flux `mock` et ses 12 e2e doivent rester verts ; argent réel en jeu côté terrain |
| E3 Vérification e-mail | `feat(auth)`: confirmation d'e-mail, écran « Vérifiez votre e-mail » ; `feat(db)`: garde RLS ; `chore`: migration des comptes existants | Élevé | Peut verrouiller des organisateurs existants ; dépend d'un réglage Supabase hébergé que je ne peux pas vérifier seul |
| E4 Design | `docs(design)`: DESIGN.md ; `refactor(ui)`: jetons et composants ; un commit par groupe d'écrans | Élevé (visuel), faible (logique) | Beaucoup de fichiers ; les tests axe et de débordement attrapent les régressions d'accessibilité, pas les régressions de goût |
| E5 Performance | Un commit par cause mesurée | Moyen | Cache des pages publiques et service worker : risque de données périmées |
| E6 Retest | `test`, `docs` | Faible | Mesure et correctifs ciblés |
