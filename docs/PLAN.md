# Plan de réalisation du MVP Event Sport

Version 1.0 · 2 décembre 2026 · produit par la phase 00, à valider par Richard NGOUBADJAMBO.

Sommaire : 1. Vue d'ensemble · 2. Découpage par phase · 3. Incohérences, ambiguïtés et questions · 4. Risques techniques transverses · 5. Prérequis à fournir.

---

## 1. Vue d'ensemble

| Release | Phases | Effort estimé (1 personne + Claude Code) | Sortie |
|---|---|---|---|
| R0 | Plan B manuel (hors dépôt) | Déjà en cours | Weekend Cup du 5 décembre 2026 |
| R1 | P01 à P06 | 5 à 6 semaines | Recette interne |
| R2 | P07 à P11 | 4 à 5 semaines | Pilote restreint (100 à 150 inscrits) |
| Clôture | P12 | 1 à 2 semaines | `v1.0.0-rc.1`, Go/No-go sécurité |

Chemin critique : P01 → P02 → P05 → P07 → P08 → P09. P03 et P04 peuvent avancer en parallèle de P02 ; P10 dépend de P05 ; P11 dépend de P05 et P07.

Claude Code accélère l'écriture, pas les validations (âge, remboursement, agrégateur, juriste) ni les essais terrain. Le calendrier réel dépend surtout des réponses aux questions de la section 3.

---

## 2. Découpage par phase

Chaque tâche est un incrément de 1 à 3 heures, terminé par un commit conventionnel et ses tests. « Dép. » = dépendance.

### P01 Fondations (≈ 5 jours) · Dép. : aucune
| # | Incrément | Durée |
|---|---|---|
| 1.1 | `create-next-app` (App Router, TS strict, Tailwind, ESLint), pnpm, alias `@/`, Prettier, scripts `package.json` | 2 h |
| 1.2 | Arborescence `CLAUDE.md`, `src/messages/fr.ts` typé, `src/lib/errors.ts` (format `{code,message,action}`) + gestionnaire de route typé | 2 h |
| 1.3 | `src/lib/env.ts` (Zod, public/serveur séparés), `.env.example` factice, échec explicite au démarrage | 1 h |
| 1.4 | Jetons Tailwind (charte), Poppins auto-hébergée via `next/font/local` (3 graisses + Bold Italic titres) | 2 h |
| 1.5 | Composants Button, Input, FormField, Select, Checkbox, RadioGroup (Radix) | 3 h |
| 1.6 | Dialog, Toast, StatusBadge (couleur + icône + texte), Card, Table, Tabs, Skeleton, EmptyState, TricolorRule | 3 h |
| 1.7 | Page `/styleguide` (non indexée, 404 en production) + test axe | 1 h |
| 1.8 | Supabase local, migration 0001 : extensions, enums (rôles, statuts inscription et paiement), `organizations`, `profiles` | 2 h |
| 1.9 | `audit_log` écriture seule + `write_audit()` `security definer` (`search_path` figé), `current_roles()`, `is_event_staff()` | 2 h |
| 1.10 | Patron RLS documenté (D-013 à écrire), politiques `profiles` et `organizations` ; pgTAP : RLS partout (annexe C doc 09), audit immuable | 3 h |
| 1.11 | Utilitaires purs + tests : `money.ts`, `dates.ts`, `age.ts` (2 modes, bissextiles, veille des 18 ans), `rate-limit.ts` (interface + implémentation base) | 3 h |
| 1.12 | Middleware/proxy : en-têtes doc 09 §7.2, CSP avec nonce en rapport seul | 2 h |
| 1.13 | Vitest, Playwright (Pixel 5 émulé + réseau lent), axe ; test e2e des en-têtes | 2 h |
| 1.14 | GitHub Actions : typecheck, lint, test, pgTAP, build, gitleaks, audit des dépendances | 2 h |
| 1.15 | Page d'accueil provisoire avec logo, `docs/DEPLOIEMENT.md`, procédure de protection de branche | 1 h |

Risques : version de Next.js (`middleware` renommé `proxy` selon la version), CSP avec nonce et rendu statique incompatibles (le nonce force le rendu dynamique : à arbitrer page par page), Docker lourd sous Windows.

### P02 Comptes, authentification, rôles (≈ 6 jours) · Dép. : P01
| # | Incrément | Durée |
|---|---|---|
| 2.1 | Migrations `profiles` (champs complets), `members`, `participants`, `guardian_links`, trigger de création de profil | 3 h |
| 2.2 | RLS + pgTAP matrice rôle × table (participant, parent, personnel par périmètre) | 3 h |
| 2.3 | `SmsProvider` + `console` + `mock` (boîte consultable), gabarit du code (sans lien) | 2 h |
| 2.4 | Crochet d'envoi SMS de Supabase Auth (vérifier la doc de la version installée) branché sur `SmsProvider`, secret de signature du crochet | 3 h |
| 2.5 | Limites de débit (numéro, IP, 60 s, 5 essais, préfixes autorisés, budget quotidien), réponses neutres | 3 h |
| 2.6 | Routes `POST /api/auth/otp` et `/verify` (Zod, journal sans donnée personnelle) | 2 h |
| 2.7 | Écran S04 (+241 fixe, 8 chiffres, code 6 cases, renvoi 60 s) | 3 h |
| 2.8 | Écran S05 (profil adulte, ajout d'un enfant, contact d'urgence, information sur les données) | 3 h |
| 2.9 | `/staff/connexion` : e-mail + mot de passe, enrôlement TOTP, codes de secours, `aal2` | 3 h |
| 2.10 | Durées de session par rôle, inactivité, réauthentification, déconnexion partout | 3 h |
| 2.11 | `requireRole()`, `requireAal2()`, garde de routes ; tests T02, T09 | 2 h |
| 2.12 | Liaison parent-enfant (« à vérifier »), changement de numéro (ancien + nouveau, différé 24 h pour le personnel) | 3 h |
| 2.13 | e2e : inscription téléphone → profil → enfant → déconnexion ; axe S04, S05 | 2 h |

Risques : le crochet SMS de Supabase Auth et les codes de secours TOTP (non natifs dans Supabase, à implémenter : hachage, usage unique, alerte) ; durées de session par rôle non natives (contrôle applicatif + `auth.sessions`).

### P03 Événements (≈ 5 jours) · Dép. : P01, P02 (rôles)
| # | Incrément | Durée |
|---|---|---|
| 3.1 | Migrations `events`, `event_sessions`, `categories`, `required_documents`, `event_rules`, `event_members` + contraintes | 3 h |
| 3.2 | RLS + pgTAP (gestionnaire limité à ses événements, public limité à `public`) | 2 h |
| 3.3 | Fonction SQL `compute_category()` miroir de `age.ts`, tests croisés | 2 h |
| 3.4 | S20 étape 1 (informations) + brouillon automatique + aperçu en direct | 3 h |
| 3.5 | S20 étape 2 (catégories préremplies annexe B, tarifs, quotas, dates limites) | 3 h |
| 3.6 | S20 étape 3 (documents requis, règlement versionné) + prévisualisation | 3 h |
| 3.7 | Publication avec liste de contrôle, ouverture/clôture par comparaison de dates, dérogation tracée | 2 h |
| 3.8 | Équipe organisatrice par événement (rôles limités dans le temps) | 2 h |
| 3.9 | Liste back-office, filtres, duplication ; annulation (état + événement interne) | 2 h |
| 3.10 | Seed « Exemple » (un ouvert, un complet) ; e2e création < 10 min ; axe S20 à 360 px | 2 h |

### P04 Vitrine (≈ 4 jours) · Dép. : P03
| # | Incrément | Durée |
|---|---|---|
| 4.1 | S01 : navigation, hero (anneau néon, capitales italiques), CTA unique, motifs de points | 3 h |
| 4.2 | Compteurs depuis la base (état honnête à 0), 3 étapes, prochains événements, partenaires (liste vide gérée), contact | 2 h |
| 4.3 | S02 : filtres, recherche, pagination, rendu serveur, état vide | 3 h |
| 4.4 | S03 : détail, sessions, lieu, catégories, places restantes (base), compte à rebours, règlement, documents, FAQ, états complet et clos | 3 h |
| 4.5 | Partage : `/e/{slug}`, Open Graph, image générée, lien `wa.me` | 2 h |
| 4.6 | Performance : budget 150 Ko, images, cache + revalidation, mesure Lighthouse | 3 h |
| 4.7 | CSP imposée, mentions légales et confidentialité (« à relire par un juriste »), test XSS T10 | 2 h |

### P05 Inscription (≈ 7 jours) · Dép. : P02, P03
| # | Incrément | Durée |
|---|---|---|
| 5.1 | Migrations `registrations`, `registration_status_history`, consentements, index d'unicité (D-012) | 3 h |
| 5.2 | `transition_registration()` + table des transitions + tests exhaustifs (valides et invalides) | 3 h |
| 5.3 | `reserve_place()` transactionnelle (verrou, expiration à la lecture) + test T08 (200 → 20) en base | 3 h |
| 5.4 | Route de réservation + test T08 par l'API avec concurrence réelle | 2 h |
| 5.5 | Calcul de catégorie serveur, alerte d'écart, rejet des valeurs client (T07) | 2 h |
| 5.6 | S06 : catégorie, récapitulatif, règlement non précoché horodaté | 3 h |
| 5.7 | Parcours mineur : choix de l'enfant, consentements séparés horodatés | 3 h |
| 5.8 | Décompte de 15 min, expiration et reprise, plafond 10/heure, abandon 24 h | 2 h |
| 5.9 | `reserved_cash` (durée paramétrable par événement) | 1 h |
| 5.10 | Brouillon, reprise après coupure (file d'envoi locale), « Mes inscriptions », ébauche S10 | 3 h |
| 5.11 | Données de santé (facultatif, consentement explicite, RLS restreinte) | 2 h |
| 5.12 | pgTAP T05, détection de doublons M04-06 ; e2e adulte, parent + enfant, expiration, complet | 3 h |

### P06 Documents et vérification (≈ 7 jours) · Dép. : P05
| # | Incrément | Durée |
|---|---|---|
| 6.1 | Migrations `documents`, `document_access_log`, quotas ; bucket privé, politiques de stockage | 3 h |
| 6.2 | `POST /api/documents/upload-url` (adresse signée courte, limites 8 Mo, 10 fichiers, 30/h) | 2 h |
| 6.3 | S11 : capture caméra, compression côté téléphone, aperçu, reprise | 3 h |
| 6.4 | Traitement serveur : signature réelle du fichier, ré-encodage (EXIF retiré), contrôle PDF, `ScanProvider` `noop` | 3 h |
| 6.5 | Consentements parental et droit à l'image (séparés, versionnés) | 2 h |
| 6.6 | S13 file (tri ancienneté, filtres, temps d'attente) | 2 h |
| 6.7 | S14 : adresse signée 5 min, `no-store`, filigrane nominatif, sans téléchargement, comparaison côte à côte, décision, motif, escalade après 3 refus, raccourcis clavier | 3 h |
| 6.8 | Quota horaire, alertes hors service, journal de consultation ; T14 | 2 h |
| 6.9 | Validation de filiation → `guardian_links` vérifié | 1 h |
| 6.10 | Suppression J+30 (tâche protégée, rapport) ; T36 | 2 h |
| 6.11 | Transitions `paid → documents_review → validated / rejected` ; e2e complet ; axe S11, S13, S14 ; X1 (R1) | 3 h |

Risques : ré-encodage d'images côté serveur (bibliothèque `sharp` lourde sur Vercel ; alternative : Edge Function ou ré-encodage via `OffscreenCanvas` côté client **plus** contrôle serveur) ; filigrane robuste (superposition CSS seule = contournable par capture, c'est assumé : le filigrane dissuade et trace).

### P07 Paiement (≈ 8 jours) · Dép. : P05
| # | Incrément | Durée |
|---|---|---|
| 7.1 | Interface `PaymentProvider` + `MockProvider` (8 scénarios, webhooks signés HMAC illustratifs) | 3 h |
| 7.2 | Migrations `payments`, `webhook_events`, `cash_sessions`, `receipts`, `refund_requests` + machine d'états + RLS | 3 h |
| 7.3 | `POST /api/paiements/initier` (montant de la base, limites 3/h et 10/j, numéro masqué) | 2 h |
| 7.4 | Webhook : corps brut, temps constant, 5 min, anti-rejeu, montant et devise, transaction unique ; T17, T18 | 3 h |
| 7.5 | Rapprochement `POST /api/cron/reconcile`, expiration, paiement tardif (place libre / remboursement) | 3 h |
| 7.6 | S07 (mode, opérateur, numéro, messages clairs) | 2 h |
| 7.7 | S08 (Realtime + repli par interrogation adaptative ; T19) | 3 h |
| 7.8 | S15 guichet : session de caisse, encaissement, reçu numéroté imprimable, clôture par un autre (T21) | 3 h |
| 7.9 | Finance : liste, écarts, rapprochement manuel, rattrapage | 2 h |
| 7.10 | Remboursements minimaux, double validation au seuil (T20), plafond journalier | 2 h |
| 7.11 | e2e des 8 scénarios ; script k6 100 paiements simultanés | 3 h |

### P08 Billets QR (≈ 4 jours) · Dép. : P06, P07
| # | Incrément | Durée |
|---|---|---|
| 8.1 | `ticket.ts` Ed25519 (`@noble/curves`), `kid`, liste de clés publiques, tests (modifié, autre clé, `kid` inconnu, rotation) | 3 h |
| 8.2 | Script `gen-ticket-keys.ts`, contrôle automatique d'absence de clé privée dans le paquet navigateur | 1 h |
| 8.3 | Migrations `tickets` (hash du jeton), `ticket_revocations` + RLS ; activation à `validated`, réémission | 3 h |
| 8.4 | S09 : QR, statut, impression, image, IndexedDB (jeton seul) purgé à la déconnexion | 3 h |
| 8.5 | S10 complet (onglets par enfant), `GET /api/billets/{id}` sans énumération | 3 h |
| 8.6 | `docs/EXPLOITATION.md` rotation de clé, test à blanc ; e2e hors ligne | 2 h |

### P09 Accueil hors ligne (≈ 8 jours) · Dép. : P08
| # | Incrément | Durée |
|---|---|---|
| 9.1 | Route group `(accueil)`, Serwist avec périmètre propre, manifeste installable | 3 h |
| 9.2 | `GET /api/checkin/manifeste` (`no-store`) | 2 h |
| 9.3 | Stockage Dexie chiffré (AES-GCM, PBKDF2 sur PIN + secret de session, verrouillage 1 min, effacement après N échecs) ; T25 | 3 h |
| 9.4 | Lecteur QR avec Web Worker, repli saisie manuelle ; mesure ≤ 1 s | 3 h |
| 9.5 | S21 : chaîne de contrôle, écrans plein écran, mineur « en attente », vibration, son | 3 h |
| 9.6 | S22 : recherche locale, régularisation, dérogation superviseur (PIN, motif) | 3 h |
| 9.7 | File de scans (UUID, horodatage, appareil, porte), décalage d'horloge | 2 h |
| 9.8 | `POST /api/checkin/sync` idempotent, ordre d'horodatage, conflit → incident ; T24 | 3 h |
| 9.9 | Comptes temporaires (création, expiration, révocation d'appareil) ; T26 | 3 h |
| 9.10 | Feuille d'émargement imprimable, rappel RG-24 | 1 h |
| 9.11 | e2e 500 scans hors ligne, deux appareils, horloge, PIN erroné, compte expiré ; procédure vrais téléphones | 3 h |

Risques : performance de la caméra et du décodage sur Android 8 d'entrée de gamme ; purge du stockage sur iOS ; PBKDF2 à nombreuses itérations lent sur vieux téléphones (calibrer : cible < 2 s au déverrouillage).

### P10 Notifications (≈ 4 jours) · Dép. : P05 (P07 pour les messages de paiement)
| # | Incrément | Durée |
|---|---|---|
| 10.1 | Table `notifications` (outbox, clé d'idempotence), insertion transactionnelle | 2 h |
| 10.2 | Worker `POST /api/cron/notifications` (lots, reprise exponentielle, abandon + alerte) | 3 h |
| 10.3 | `EmailProvider` + `mock` ; canal WhatsApp prévu (type seulement) | 1 h |
| 10.4 | Modèles typés (tu / vous, sans emoji, variables) + test de lisibilité | 3 h |
| 10.5 | Règles de destinataire (mineur → parent, service toujours, promotion sur consentement) | 2 h |
| 10.6 | Rappels J-7, J-3, J-1 par requête ; repli SMS → e-mail → espace participant | 2 h |
| 10.7 | Budget SMS, alerte 50 %, journal sans contenu ; page « Comment reconnaître nos messages » | 2 h |
| 10.8 | e2e boîte de réception du mock dans l'ordre | 2 h |

### P11 Tableau de bord, exports, risques, admin (≈ 7 jours) · Dép. : P05, P07, P09
| # | Incrément | Durée |
|---|---|---|
| 11.1 | Vues SQL d'indicateurs par rôle ; S12 (indicateurs, À traiter, courbe SVG) | 3 h |
| 11.2 | Mise à jour quasi temps réel avec repli | 2 h |
| 11.3 | S16 : liste, filtres, téléphones masqués, actions par rôle, émargement | 3 h |
| 11.4 | Exports CSV/HTML par rôle, pseudonymisation, journal, alerte (T15) | 3 h |
| 11.5 | `risks`, `incidents`, bibliothèque (seed des 58 risques), instanciation | 2 h |
| 11.6 | S17 minimal (D-010) : liste, matrice 5 × 5, statut, responsable | 3 h |
| 11.7 | S24 : utilisateurs et rôles (réauthentification, double confirmation), visionneuse d'audit, bris de glace | 3 h |
| 11.8 | Tableau de santé technique | 2 h |
| 11.9 | Revue de couverture du journal d'audit (doc 09 §14.1) ; T16 ; e2e ; X1 + X2 (R2) | 3 h |

### P12 Qualité et mise en production (≈ 6 jours) · Dép. : tout
Matrice de couverture `docs/RECETTE.md` (40 cas doc 06 × T01 à T41) ; check-list doc 09 §19 ; module d'alertes (T34) ; Lighthouse CI et k6 ; accessibilité ; sauvegarde/restauration (T35) ; `EXPLOITATION.md`, `FORMATION.md`, `TEST_INTRUSION.md` ; données de démonstration ; bilan « définition de terminé » ; étiquette `v1.0.0-rc.1`.

---

## 3. Incohérences, ambiguïtés et questions

Chaque point porte une **proposition** ; ceux qui demandent une décision sont repris en questions (Q) à la fin.

### 3.1 Incohérences entre documents

1. **Écran S17 « V1 » contre M11 « MVP »** (doc 03 §5 contre doc 01 M11-01/02 et doc 07 épopée 12). *Proposition* : S17 minimal en MVP (D-010). → Q6
2. **Ordre documents / paiement.** Le plan du site (doc 03 §4 : S06 → S11 → S07), le parcours P1 et doc 02 §6 placent les documents **avant** le paiement ; la machine d'états (doc 01 §6 : `Payée → Documents à valider`) et P06 les placent **après**. *Proposition* : dépôt possible à tout moment dès le brouillon (aucun blocage), mais la transition vers `documents_review` ne se fait qu'après `paid`. Le parcours affiche S11 avant S07 avec un bouton « Déposer plus tard ». → Q4
3. **Multi-sessions.** M03-10 (plusieurs sessions, billet par session) est en V1, mais la Weekend Cup (« chaque week-end du 5 au 27 décembre ») est par nature multi-sessions, et RG-03, RG-11, `event_sessions` et le jeton QR sont déjà par session dans le MVP. *Proposition* : modèle multi-sessions dès P03 (déjà prévu par les prompts), interface de création simple (liste de sessions), inscription à une session ou à « toutes les sessions » à trancher. → Q3
4. **Unicité d'inscription** : doc 02 `(participant, catégorie)` contre RG-03 `(participant, événement, session)`. *Décidé* : RG-03 (D-012).
5. **Quota** : doc 02 `quota > 0` contre P03 `quota ≥ 0`. *Proposition* : `≥ 0` (0 = catégorie fermée temporairement sans la supprimer).
6. **Statut `abandoned`** absent de l'enum du doc 02 mais présent dans `CLAUDE.md` (brouillon inactif 24 h). *Proposition* : l'ajouter (déjà dans `CLAUDE.md`).
7. **Réservation au guichet sans expiration** : le diagramme d'états n'a pas de transition `Réservée → Expirée`, alors que P05 donne une durée paramétrable. *Proposition* : ajouter `reserved_cash → expired` (et la reprise). → Q15 (durée)
8. **Événement gratuit** : RG-05 et le mode `gratuit` du doc 02 existent, mais aucune transition `draft → paid` sans paiement n'est dessinée ; P07 ne liste que `mobile_money|cash`. *Proposition* : mode de paiement `free`, transition `draft → paid` atomique quand le prix calculé est 0.
9. **Statut « écart » (RG-08)** : c'est un statut de **paiement** (`mismatch`), pas d'inscription. *Proposition* : l'inscription reste `pending_payment` (place prolongée tant que Finance n'a pas tranché, pas d'expiration automatique) et le billet n'existe pas encore ; le tableau de bord l'affiche dans « À traiter ».
10. **Taille et formats de fichier** : 10 Mo JPG/PNG/PDF (M06-01) contre 8 Mo JPEG/PNG/WebP/PDF (doc 09 §7.3, P06). *Décidé* : doc 09 (D-011).
11. **Limite d'envois de code** : 3 par heure (M01-07) contre 3 / 15 min + 10 / 24 h (doc 09 §6.1). *Décidé* : doc 09 (D-011).
12. **Délai de renvoi du code** : 30 s (doc 03 §3.4) contre 60 s (doc 09, P02). *Décidé* : 60 s.
13. **Second facteur** : M01-06 et doc 02 §9 (Admin, Finance, Gestionnaire) contre doc 09 SEC-01 (+ Vérificateur) et P02 (+ Communication). *Décidé* : les cinq rôles du personnel (D-008).
14. **Budget JavaScript** : 170 Ko (doc 01 §8) contre 150 Ko (`CLAUDE.md`). *Décidé* : 150 Ko (D-011).
15. **Clé de la liste d'accueil** : PIN seul (P09) contre PIN **et** secret de session (doc 09 §7.5). *Proposition* : PIN + secret de session reçu avec le manifeste (plus sûr : un appareil volé sans session valide ne déchiffre rien même avec le PIN).
16. **Accès d'urgence aux documents** : « motif écrit » (P11) contre « motif, validation du gérant, durée limitée, alerte » (doc 09 §6.4). *Proposition* : doc 09 ; la validation du gérant se fait par un second compte (double approbation), durée 1 h.
17. **Lecture du journal d'audit** : Finance a « L » dans la matrice du doc 01 §2, P11 réserve la visionneuse à `platform_admin`. *Proposition* : Finance voit uniquement les entrées financières (paiements, caisse, remboursements). → Q11
18. **Incidents** : journal d'incidents M08-08 et M11-05 en V1, mais RG-13, P09 et P11 créent des incidents en MVP. *Proposition* : table `incidents` minimale en MVP (type, gravité, note libre, auteur, horodatage).
19. **Liste d'attente** : M02-06 (MVP) annonce « inscription en liste d'attente » ; M04-10 et RG-21 sont en V1. *Proposition* : en MVP, l'état « complet » affiche un message honnête et un bouton « Me prévenir » qui enregistre un intérêt (sans promesse de place) ; liste d'attente réelle en V1.
20. **Préférences de communication** : M12-05 en V1, mais RG-16 et P10 exigent le consentement promotionnel dès le MVP. *Proposition* : consentement promotionnel enregistré dès S05 et désinscription en un geste en MVP ; centre de préférences complet en V1.
21. **Supervision technique** : M15-06 en V1, mais P11 tâche 6 l'inclut. *Proposition* : garder la version simple de P11 (une page de compteurs), utile au pilote.
22. **Nombre de risques** : « environ 60 » (M11-01) et « 58 » (doc 05). *Proposition* : seed des 58 risques du doc 05.
23. **Code par WhatsApp** (M01-01) : hors périmètre MVP selon P10. *Proposition* : SMS seulement en MVP.
24. **Durées de conservation des données d'inscription** : 24 mois (doc 01 §9 et doc 08) mais aucune tâche de purge n'est prévue dans les prompts. *Proposition* : ajouter en P12 une tâche d'anonymisation à 24 mois (ou la noter en dette V1).
25. **Extrait SQL `reserver_place` du doc 02** : `security definer` sans `set search_path` ni contrôle de propriétaire : à ne pas recopier tel quel. *Proposition* : `security definer set search_path = ''`, vérification `auth.uid()` propriétaire ou parent lié, plafond de réservations en attente.
26. **Données de contact officielles** : adresse Gmail et numéro personnel dans les exemples (doc 01 §7). *Proposition* : canaux officiels en configuration (jamais en dur) ; prévoir une adresse sur le domaine de l'entreprise avant la production (SPF/DKIM/DMARC impossibles sur Gmail, SEC-27).

### 3.2 Questions pour Richard (et les directions concernées)

| N° | Question | Proposition par défaut | Bloque |
|---|---|---|---|
| Q1 | Âge révolu ou année de naissance ? Date de référence : premier match ou 1er janvier ? | Âge révolu + premier match (paramètres D-005) | P05 (non bloquant : paramètre) |
| Q2 | Minorité à la date d'inscription (RG-02) même si la catégorie se calcule à une autre date ? | Oui (D-006) | P02, P05 |
| Q3 | La Weekend Cup s'inscrit-elle par week-end ou pour toute la compétition ? | Inscription à l'événement avec billet par session | P03 |
| Q4 | Documents déposables avant le paiement ? | Oui, sans blocage (point 2) | P05, P06 |
| Q5 | Le football de la Weekend Cup se joue par équipes : faut-il une saisie d'équipe minimale au MVP (inscription d'équipe en V1) ? | Champ « équipe / club » texte + saisie en lot par l'organisateur | P05 |
| Q6 | Valider S17 minimal en MVP (D-010) ? | Oui | P11 |
| Q7 | Catégories de l'annexe B validées par la Direction des opérations ? | Grille annexe B préremplie, modifiable | P03 |
| | **Réponse partielle (D-073)** : la grille annoncée par Sporting 241 (U7 à U9 = 7 à 9 ans, jusqu'à U19 à U23 = 19 à 23) remplace l'annexe B | | |
| Q8 | Durée de réservation au guichet (`reserved_cash`) ? | 48 h, sans dépasser la clôture | P05 |
| Q9 | Seuil de double validation des remboursements et plafond journalier ? | 25 000 FCFA ; plafond 250 000 FCFA/jour | P07 |
| Q10 | Frais de service inclus ou ajoutés (M05-05) ? | Inclus dans le prix | P07 |
| Q11 | Finance lit-elle le journal d'audit (matrice doc 01) ? | Oui, entrées financières seulement | P11 |
| Q12 | Préfixes de la diaspora autorisés pour les SMS ? | +241, +33, +237, +242 (à confirmer) | P02 |
| Q13 | Fournisseur SMS candidat (couverture Gabon, identifiant d'expéditeur) ? | Mock en attendant | P02 (réel), P10 |
| Q14 | Agrégateur de paiement, état du RCCM/NIF, couverture Moov ? | Mock ; espèces au guichet en repli | P07 (réel) |
| Q15 | Inscription assistée au guichet (M04-07) : l'agent d'accueil peut-il créer un participant ? | Oui, rôle `door_agent` + session de caisse, journalisé | P07, P09 |
| Q16 | Dépôt GitHub : nom et propriétaire (compte perso ou organisation Sporting 241) ? | `event-sport`, privé, dans une organisation GitHub de l'entreprise | P01 |
| Q17 | Docker Desktop disponible sur ta machine (4 Go libres) ou projet Supabase de développement ? | Projet Supabase de dev (jamais la prod) si Docker trop lourd | P01 |
| Q18 | Nom de domaine et adresse d'expédition des e-mails ? | À réserver avant la production | P10, P12 |
| Q19 | Région d'hébergement (latence Libreville, cadre juridique) ? | Supabase `eu-west` (Paris/Irlande), Vercel `cdg1` | P01 (projet de dev), P12 |
| Q20 | Premier événement pilote et sa jauge (D6 du doc 07) ? | Un week-end de la Weekend Cup avec jauge de 100 | P12 |

---

## 4. Risques techniques transverses

| Risque | Effet | Parade |
|---|---|---|
| API récentes mal connues (Next.js 15/16, Supabase Auth hooks, Serwist) | Code obsolète | Lire la doc de la version installée avant chaque intégration ; versions verrouillées |
| Docker trop lourd sous Windows sans GPU dédié | P01 bloqué | Projet Supabase de dev distant (Q17) ; tests pgTAP via `supabase test db --linked` à vérifier, sinon en CI |
| Tests de concurrence (T08) instables en CI | Faux verts | Test en base avec `dblink`/connexions parallèles + test API avec `Promise.all` sur 200 requêtes |
| CSP avec nonce et pages statiques | Perte de cache | Nonce sur les pages dynamiques ; hachages pour les pages publiques statiques |
| Ré-encodage d'images sur Vercel | Taille de fonction, temps froid | Edge Function Supabase ou bibliothèque WASM légère, à mesurer |
| Scanner QR sur Android 8 | Lenteur, échec | Bibliothèque avec Web Worker, repli manuel, essais terrain (ARRÊT P09) |
| Une seule personne | Retards, fatigue | Phases courtes, ARRÊT respectés, renfort ponctuel en R2 |

---

## 5. Prérequis à fournir

1. **Dépôt GitHub privé** (Q16) avec second facteur actif ; l'attacher à cette session ou me donner son nom pour que je pousse le squelette.
2. **Supabase** : Docker Desktop + WSL2 (≈ 4 Go libres) pour le local, **ou** un projet Supabase de **développement** (Q17). Comptes Supabase et Vercel au nom de l'entreprise (H5).
3. **Noms de domaine** (Q18) et adresse d'expédition.
4. Réponses aux questions Q1 à Q8 avant P05 ; Q9, Q10, Q14 avant P07.
5. Plus tard : photos réelles et logos partenaires (P04), textes juridiques relus (P06), téléphones d'accueil de test (P09).
