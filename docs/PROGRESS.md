# Avancement du MVP Event Sport

Dernière mise à jour : 3 décembre 2026 (fin de P04).
Phase en cours : **P04 terminée, en attente de validation de Richard (ARRÊT P04)**. Prochaine phase : P05 Inscription adulte et mineur, réservation.

## Tableau des phases

| Phase | Contenu | Release | Statut | Date | Points ouverts |
|---|---|---|---|---|---|
| 00 | Lancement : lecture, plan, décisions | — | Validé | 02/12/2026 | Propositions appliquées (D-014) |
| P01 | Fondations (projet, design system, base, audit, en-têtes, CI) | R1 | Validé | 02/12/2026 | Dépôt GitHub mgncodewave/Event-Sport, CI verte |
| P02 | Comptes, authentification, rôles | R1 | Validé | 02/12/2026 | PR #5 fusionnée. Fournisseur SMS (Q13) : comparaison livrée, rien de branché ; préfixes diaspora (Q12) |
| P03 | Événements, back-office de création (S20) | R1 | Validé | 02/12/2026 | PR #7 fusionnée. Grille d'âge (Q7), multi-sessions (Q3), chronomètre humain des 10 minutes restent ouverts |
| P04 | Vitrine publique (S01 à S03) | R1 | Terminé (ARRÊT) | 03/12/2026 | Validation visuelle, photos et logos partenaires, textes réels « comment ça marche », décisions D-060 et D-064 |
| P05 | Inscription adulte et mineur, réservation | R1 | À faire | | Définition de l'âge (Q1), ordre documents / paiement (Q4) |
| P06 | Documents et vérification d'âge (S11, S13, S14) | R1 | À faire | | Textes juridiques à relire ; X1 périmètre R1 |
| P07 | Paiement Mobile Money (mock), espèces, rapprochement | R2 | À faire | | Agrégateur non choisi, société non formalisée (bloquant pour le réel, pas pour le mock) |
| P08 | Billets QR et espace participant (S09, S10) | R2 | À faire | | |
| P09 | Accueil hors ligne (S21, S22) | R2 | À faire | | Test sur vrais téléphones (ARRÊT obligatoire) |
| P10 | Notifications SMS et e-mail | R2 | À faire | | Nom d'expéditeur SMS, adresse d'envoi |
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

## Reste à faire

P05 à P12. Écran de régénération des codes de secours : avec la console du personnel (P11). Image de couverture d'un événement : toujours reportée (D-039) ; la vitrine fonctionne sans.

## Points bloquants

- Pas de Docker dans l'environnement de développement : les parcours avec Supabase sont vérifiés par la CI GitHub (D-022, D-024). Vérifié le 02/12/2026 : le job `e2e-supabase` est vert (SMS par crochet signé, profil, ajout d'un enfant, refus d'un majeur).
- Paiement réel bloqué tant que la société n'est pas formalisée et l'agrégateur non choisi : le MVP se construit sur le `MockProvider`.
- Canaux de contact officiels provisoires (Gmail) à remplacer avant production.

## Questions pour Richard

Voir `docs/PLAN.md`, section 3. Questions de l'ARRÊT P04 : validation visuelle (maquette et modèle de site), photos et logos des partenaires, textes réels du « comment ça marche », événements clos visibles par lien (D-060), budget de JavaScript (D-064). Restent ouvertes de l'ARRÊT P03 : Q7 (grille d'âge de l'annexe B validée par la Direction des opérations ?), Q3 (Weekend Cup : un billet par session, inscription à l'événement ?), chronomètre humain du critère « moins de 10 minutes ». Toujours ouvertes : Q12 (préfixes de la diaspora), Q13 (fournisseur SMS).

## Commandes pour reprendre

```
claude
> Lis docs/prompts/X3_Reprise_de_session.md et exécute-le.
```
Après validation de l'ARRÊT P04 : `> Lis docs/prompts/P05_Inscription.md et exécute-le.`
