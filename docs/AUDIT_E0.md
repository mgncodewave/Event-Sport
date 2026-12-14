# Audit E0 (lot d'évolutions E1)

Date : 14 décembre 2026. Base : `main` au commit a1c08f6 (PR #47 fusionnée). Aucun code applicatif modifié dans cette phase : seuls des outils de mesure ont été ajoutés (`e2e/perf-baseline.spec.ts`, `e2e/design-capture.spec.ts`, `scripts/perf/`).

## 1. Écarts entre le prompt du lot et l'existant (à lire d'abord)

Le prompt décrit un MVP « existant » ; sur plusieurs points, l'existant est plus avancé ou différent. Chaque écart est repris dans `docs/DECISIONS.md` (D-113 et suivants) ; ceux marqués ► demandent une décision de Richard avant la phase indiquée.

| # | Prompt | Existant | Conséquence |
|---|---|---|---|
| 1 | E1 crée `notifications`, `notification_preferences`, `email_outbox` | `notifications` (profile_id, kind, payload, read_at) existe depuis P02 mais **n'a aucune interface** (ni cloche, ni page). `notification_preferences` existe mais ne porte que le consentement promotionnel. L'outbox existe sous le nom `notification_outbox` (SMS + e-mail, clé d'idempotence `kind, object_key, recipient, channel`, reprises, `locked_until`) avec un worker (`src/server/notifications/worker.ts`) et un cron **quotidien** (limite du plan Hobby) | E1 **étend** l'existant (colonnes `title/body/data`, préférences par catégorie, interface, Realtime) au lieu de créer des doublons. Aucune migration destructive. |
| 2 | « Resend par défaut avec repli SMTP » | `EmailProvider` : seulement `console` et `mock` ; aucun adaptateur réel côté application. Les e-mails d'authentification passent par Supabase (SMTP Brevo configuré sur la démo, expéditeur d'un compte Gmail) | E1 ajoute les adaptateurs réels derrière l'interface ; l'env Zod interdit `console` en production. Expéditeur d'un vrai domaine : à fournir par Richard (►). |
| 3 | E2 « ajoute un mode manuel » au fournisseur mock | Le paiement est un `PaymentProvider` `mock` avec webhook signé, statuts `pending, confirmed, failed, expired, mismatch`, modes `mobile_money, cash, free`, remboursements à double validation, reçus numérotés par événement (`receipt_counters`), caisses guichet | Le mode manuel devient un second fournisseur ; la machine à états actuelle n'a ni `declared` ni `needs_info` ni `rejected` : migration d'enum nécessaire. Les reçus existent déjà (par événement ; le prompt demande par organisateur et par année) : à arbitrer (►). |
| 4 | E3 « vérification e-mail pour l'organisateur » | Le personnel se connecte par e-mail + mot de passe + TOTP ; `email_confirm` n'est pas contrôlé par l'application. La démo avait la confirmation d’e-mail coupée jusqu’au 9 décembre (SMTP Brevo ensuite) | E3 ajoute la garde serveur (claim) et les politiques RLS ; migration des comptes existants à prévoir. |
| 5 | E4 « charte Sporting 241 (bleu, vert, jaune) » | La charte active est **Events Sporting** (D-094) : fond vert-noir `#0B1714`, accent lime, accent corail, Inter + Sora. D-094 interdit de réintroduire « Sporting 241 ». Le doc 03 décrit encore l'ancienne charte (bleu nuit `#000C30`, Poppins) | ► **Décision requise avant E4** : refonte dans la charte Events Sporting actuelle (recommandé) ou retour à l'ancienne ? |
| 6 | E5 « stratégie Serwist » | Il n'y a **ni Serwist ni Dexie** (CLAUDE.md les annonce mais les dépendances sont absentes). Deux service workers écrits à la main (`public/sw-accueil.js`, `public/sw-billet.js`), IndexedDB natif | E5 révise ces deux workers ; ajouter Serwist n'est pas justifié sans mesure. |
| 7 | E5 « région Europe la plus proche » | `vercel.json` : `cdg1` (Paris). Démo : Supabase `eu-west-3` (Paris) | Déjà aligné ; le vrai gain est ailleurs (voir PERF_BASELINE). |
| 8 | « docs/PLAN.md, doc 02/03/04 » | Il n'y a pas de doc 04 « écrans » : `04_Benchmark_et_positionnement.md` | Écrans : doc 03 + maquette `docs/maquette/`. |

## 2. Routes

42 pages et 47 routes d'API.

- **Public** : `/`, `/evenements`, `/evenements/[slug]`, `/confidentialite`, `/mentions-legales`, `/messages-officiels`, `/merci`, `/styleguide`, `/manifest.webmanifest`, `/sitemap.xml`, `/robots.txt`.
- **Participant** : `/connexion`, `/profil`, `/profil/telephone`, `/inscriptions`, `/inscriptions/[id]` (+ `/documents`, `/billet`, `/recu`), `/evenements/[slug]/inscription`, `/billet-hors-ligne`.
- **Accueil (porte)** : `/accueil`, `/accueil/[eventId]` (service worker propre, hors ligne).
- **Personnel** : `/staff`, `/staff/connexion`, `/staff/evenements` (+ `nouveau`), `/staff/evenements/[id]` avec `modifier`, `apercu`, `equipe`, `participants`, `documents` (+ `[registrationId]`), `paiements`, `guichet` (+ reçu), `accueil` (+ `feuille`), `risques`; `/staff/documents`, `/staff/paiements`, `/staff/guichet`, `/staff/administration` (+ `comptes`).
- **API** (47) : auth (otp, verify, mfa×4, staff/password, signout), account (phone×3, promotions), documents (upload-url, finalize, view), paiements (initier, gratuit, `[id]`, verifier), webhooks/paiement, guichet/encaisser, finance/export, billets, checkin (manifeste, sync, appareils, incidents, superviseur), exports, risques, incidents, administration/comptes, hooks (send-sms, send-email), cron (5), dev (email, sms, paiements : désactivés hors dev).
- **Crons Vercel** (plan Hobby, 1/jour) : phone-changes 03:15, registrations 04:25, reconcile 05:35, documents 06:40, notifications 07:50 UTC. Conséquence directe pour E1/E2 : aucun rappel ni envoi « en continu » sans planificateur externe (D-111).

## 3. Composants partagés

`src/components/ui` (12) : button, choice, data-table (tableau en cartes sur mobile), form-field, layout (Card, EmptyState…), overlays (dialog, toast), status-badge, stat-tile, area-chart, donut, et trois scènes décoratives (stadium, track-scene, sport-scene). `src/components/app` (13) : shells public/staff/auth, en-têtes, navigation, `elastic-root`, `interactions`, `page-enter`. Icônes : lucide-react. Polices : Inter (2 fichiers) + Sora Bold, auto-hébergées. Tous les textes dans `src/messages/fr.ts`.

## 4. Modèle de données

44 tables (RLS activée sur toutes, test pgTAP `0001`). Schéma `public` : organizations, profiles, members, suspended_members, participants, guardian_links, events, event_sessions, categories, required_documents, event_rules, registrations, registration_status_history, registration_health, documents, document_access_log, document_purge_reports, document_storage_tombstones, payments, payment_settings, payment_journal, webhook_events, receipts, receipt_counters, refund_requests, cash_sessions, tickets, ticket_revocations, checkin_devices, checkin_scans, checkin_incidents, checkin_settings, event_risks, risk_library, event_incidents, notifications, notification_preferences, notification_outbox, audit_log. Schéma `private` : app_otps, otp_sends, mfa_recovery_codes, phone_change_requests, rate_limits, outbox.

Statuts réels :
- inscription : `draft, pending_payment, reserved_cash, paid, documents_review, rejected, validated, present, expired, abandoned, cancelled, refunded` ;
- paiement : `pending, confirmed, failed, expired, mismatch` (modes `mobile_money, cash, free`) ;
- remboursement : `requested, awaiting_second, approved, rejected, refunded` ;
- document : `uploading, pending, approved, rejected` ; billet : `pending, active, used, revoked` ;
- notification : canaux `sms, email`, statuts `queued, sent, failed, skipped` ;
- rôles : `participant, door_agent, event_manager, document_verifier, finance, communication, platform_admin`.

## 5. Fournisseurs et mocks

| Interface | Implémentations | Réel ? |
|---|---|---|
| `PaymentProvider` | `mock` (8 cas : succès, refus, délai, montant différent…) | Non. Agrégateur non choisi (D-002). |
| `SmsProvider` | `console`, `mock` | Non (comparaison livrée, rien de branché). |
| `EmailProvider` | `console`, `mock` | Non côté application. Auth : SMTP Brevo configuré sur le projet Supabase de la démo. |
| Billets | Ed25519 `@noble/curves` | Réel (clé à fournir en production). |

## 6. Tests (état des lieux, sans correction)

- Vitest : **622 tests, 42 fichiers, tous verts** ; couverture v8 : instructions 62,1 %, branches 50,8 %, fonctions 55,5 %, lignes 64,6 % (les pages et composants ne sont couverts que par l'e2e).
- pgTAP : **1 109 assertions annoncées dans 24 fichiers** (`supabase/tests`), joué en CI ; non rejoué dans cette phase.
- Playwright : 15 fichiers, environ 78 cas, profils `android-360` et `desktop`, axe sur chaque écran ; 13 cas `@supabase` (base locale, job CI `e2e-supabase`). Les 10 `test.skip` du dépôt sont des filtres de profil (parcours complets joués une seule fois sur le téléphone), aucun test désactivé pour « faire passer ».
- Connu : le job CI `e2e-supabase` était rouge sur `main` (OTP SMS, TOTP guichet) à l'époque de P10 ; tout est vert depuis les correctifs de la recette (38/38 en local le 9 décembre).
- Non couverts : caméra réelle, appareils Android réels (P09), paiement réel, courriels réels, charge (k6 écrit, jamais exécuté).

## 7. Audit design (captures dans `docs/design/avant/{mobile,desktop}/`, 29 écrans à 390 px et 1280 px)

Le rendu actuel (thème sombre vert-noir, accent lime, corail, grands titres Sora en capitales) a une personnalité propre et un liseré cadre chaque page. Symptômes « générique » observés :
1. **Mêmes cartes partout** : tableau de bord = rangée de tuiles identiques (icône dans un carré teinté, gros chiffre, légende) avec un dégradé diagonal en fond ; l'espace « Actions » est un nuage de boutons contour de même poids (12 actions sans hiérarchie : « Annuler l'événement » et « Modifier » se ressemblent).
2. **Étiquettes en majuscules espacées** (« PILOTAGE », « COMMENT ÇA MARCHE ») et numérotation « 01 / 02 » sur des sections qui ne forment pas une séquence.
3. **Page d'accueil longue et uniforme** (8 700 px à 390 px) : empilement de sections à structure identique ; blocs « Avis des participants » et « Partenaires » vides ou en attente de contenu réel (« Aucun partenaire encore »).
4. **Données d'exemple visibles et bruyantes** : le catalogue affiche des événements de test (« Exemple : Tournoi 01557037 ») ; ils viennent des e2e locaux, mais la démo montre aussi des « Exemple : … » partout.
5. **Rubans diagonaux vert/corail** répétés en en-tête de page de back-office : décoratifs, sans information.
6. **États vides** corrects mais interchangeables ; **pas d'état hors ligne** visible dans les écrans courants (seulement à l'accueil).
7. **Cohérence** : les icônes sont cohérentes (une seule famille) ; la hiérarchie des boutons (primaire lime, secondaire contour) est claire sur le tunnel d'inscription mais pas sur les écrans de gestion.
Les retours déjà reçus de Richard (lisibilité : texte blanc ≥ 85 %, petits textes ≥ 14 px, aucune bande décorative sous un titre) restent des contraintes de E4.

## 8. Performance (résumé ; détail dans `docs/PERF_BASELINE.md`)

JS initial **205 à 229 Ko transférés par route** contre un budget de 150 Ko (CLAUDE.md règle 6) : le budget est **dépassé sur toutes les routes**. LCP Lighthouse mobile 2,5 à 3,7 s (budget 2,5 s), CLS de l'accueil 0,12 à 0,41 (budget 0,1). Les pages du personnel font 39 à 51 appels SQL, un chiffre à ramener (E5).

## 9. Découpage proposé et risques de régression

| Phase | Commits atomiques prévus | Risque de régression | Points de vigilance |
|---|---|---|---|
| E1 notifications | 1) migration `notifications` étendue + préférences + pgTAP ; 2) `notify()` + idempotence + tests ; 3) adaptateurs e-mail réels ; 4) cloche, panneau, page, préférences ; 5) Realtime + repli ; 6) catalogue d'événements | Moyen : le worker et les déclencheurs P10 existants (SMS/e-mail participants) ne doivent pas changer de comportement ; le cron quotidien limite les rappels | Realtime désactivé en local (`-x realtime` dans nos tests) : prévoir un test ciblé ; RLS des tables étendues |
| E2 paiement manuel | 1) migration enum + tables `payment_methods`, `payment_proofs` ; 2) machine à états + fonction de transition + audit ; 3) écrans participant (instructions, déclaration, file hors ligne) ; 4) file organisateur ; 5) reçu imprimable et vérification publique | **Élevé** : touche le cœur argent (P07), les e2e paiement et guichet, les remboursements, la numérotation des reçus | Garder le mock comme fournisseur de test ; migrer sans toucher aux paiements existants ; ordre documents/paiement (Q4) |
| E3 e-mail vérifié | 1) claim + garde serveur + RLS ; 2) parcours et écrans ; 3) migration des comptes existants + e-mail d'information | Moyen : peut verrouiller des comptes réels (la démo n'en a que de test) | TOTP inchangé ; limitation de débit ; anti-énumération |
| E4 design | Fondations (tokens, composants) puis écrans par lots de valeur | Moyen : e2e et axe très liés aux libellés et rôles ARIA ; effet sur le CLS | Décision n° 5 ci-dessus à lever avant ; ne pas alourdir |
| E5 performance | Un commit par cause mesurée | Moyen : cache de pages publiques (CSP à nonce impose le rendu par requête, D-059) | Next 16.4 : vérifier la doc des primitives de cache avant usage |
| E6 retest | Rapports et corrections | Faible | Exécuter réellement toutes les suites |

## 10. Questions pour Richard (non bloquantes pour E1)

1. Charte pour E4 : Events Sporting actuelle (recommandé) ou ancienne charte bleue ? (écart n° 5)
2. Reçus : numérotation par événement (actuel) ou par organisateur et par année (prompt) ? Hypothèse : on garde l'existant en E2 sauf avis contraire, car le prompt exige « sans trou » et le compteur actuel l'assure déjà.
3. Adresse d'expéditeur sur un domaine à toi pour E1/E3 (Gmail provoque du spam) et choix Resend ou Brevo (déjà ouvert pour l'authentification).
4. Un planificateur par minute externe est-il acceptable pour E1 (rappels, regroupements 15 min, relance 24 h) ? Sans lui, le plan Hobby limite ces rappels à un passage par jour.
