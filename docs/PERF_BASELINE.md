# Mesure de référence (E0) : performance et tests

Date : 14/12/2026. Code : `main` au commit `e6c871e`. Machine : poste de Richard (Windows 11, i5-1155G7, 16 Go), à Libreville.
Ces chiffres sont le point de comparaison de la phase E5 (`docs/PERF_REPORT.md`).

## 1. Méthode

Deux cibles :

- **Local** : build de production (`next build` puis `next start`) contre la pile Supabase locale (Docker). Toutes les pages, y compris celles qui demandent une session (comptes de test créés pour l'occasion). Le TTFB y est sans réseau : il ne mesure que le serveur.
- **Démo hébergée** (`https://event-sport-demo.vercel.app`, Vercel Paris + Supabase) : pages publiques seulement (je ne saisis aucun mot de passe sur un site hébergé). Le TTFB y inclut le vrai trajet Libreville → Europe.

Outils :

- **Lighthouse 13.8** (`scripts/perf/lighthouse.mjs`) : profil mobile, **Slow 4G simulé (150 ms RTT, 1,6 Mbit/s) et CPU ralenti 4x** (réglages mobiles par défaut de Lighthouse), **5 passages par page, médiane** retenue. Rapports bruts hors dépôt.
- **Chargement à froid Playwright** (`scripts/audit/e0.audit.ts`) : téléphone 390 px, cache désactivé, une page à la fois. Relève le JavaScript compressé réellement transféré, le nombre de requêtes du navigateur et le nombre de requêtes reçues par Supabase pendant le chargement (journal d'accès Kong local : serveur et navigateur confondus).
- **Analyseur de bundle Next** (`next analyze -o`) : JavaScript de premier chargement par route, recompressé en gzip niveau 9.

Limites honnêtes :

- **INP n'est pas mesurable en laboratoire** lors d'un chargement : Lighthouse en navigation ne le donne pas. Le **TBT** (temps de blocage total) est relevé comme indicateur. Une mesure d'INP réelle demandera un parcours scripté avec interactions (E5) ou des données terrain.
- Lighthouse en mode « simulé » recalcule les temps à partir d'une trace : les valeurs absolues dépendent du modèle, les **écarts** entre avant et après sont ce qui compte. La même commande sera rejouée en E5.
- Les données locales contiennent des événements créés par les tests ; le volume reste petit (moins de 100 événements).

## 2. Résultats

### 2.1 Parcours clés, Lighthouse mobile (médiane de 5)

Local (build de production, Supabase local) :

| Parcours | Route | Score | LCP | FCP | TBT | CLS | TTFB | JS (transféré) | Poids total | Requêtes |
|---|---|---|---|---|---|---|---|---|---|---|
| Accueil | `/` | 80 | 1,07 s | 1,07 s | 159 ms | **0,364** | 6 ms | 205 Ko | 399 Ko | 23 |
| Liste d'événements | `/evenements` | 98 | 0,99 s | 0,99 s | 149 ms | 0 | 4 ms | 205 Ko | 398 Ko | 24 |
| Fiche événement | `/evenements/[slug]` | 99 | 0,87 s | 0,87 s | 116 ms | 0 | 4 ms | 224 Ko | 412 Ko | 29 |
| Tunnel d'inscription (début) | `/evenements/[slug]/inscription` | 99 | 0,94 s | 0,94 s | 132 ms | 0 | 7 ms | 213 Ko | 394 Ko | 30 |
| Tableau de bord organisateur | `/staff` | 99 | 0,99 s | 0,99 s | 117 ms | 0 | 3 ms | 215 Ko | 391 Ko | 27 |
| Accueil / scan | `/accueil/[eventId]` | 91 | **3,39 s** | 0,78 s | 130 ms | 0 | 4 ms | 207 Ko | 363 Ko | 39 |

Démo hébergée (réseau réel depuis Libreville + simulation Slow 4G) :

| Parcours | Score | LCP | FCP | TBT | CLS (médiane / max) | TTFB | JS | Poids total | Requêtes |
|---|---|---|---|---|---|---|---|---|---|
| Accueil `/` | 89 | 1,55 s | 1,55 s | 173 ms | 0 / **0,208** | **607 ms** | 198 Ko | 347 Ko | 23 |
| Liste `/evenements` | 93 | 1,50 s | 1,50 s | **309 ms** | 0 | 505 ms | 209 Ko | 353 Ko | 24 |
| Fiche `/evenements/exemple-open-basketball` | 93 | 1,42 s | 1,42 s | **285 ms** | 0 | 400 ms | 228 Ko | 385 Ko | 29 |
| Accueil / scan `/accueil/[eventId]` | 89 | **2,87 s** | 1,35 s | 178 ms | 0 | 510 ms | 211 Ko | 324 Ko | 21 |

### 2.2 Chargement à froid de chaque écran (390 px, cache désactivé, local)

JS = JavaScript compressé transféré ; Supabase = requêtes reçues par l'API Supabase pendant le chargement.

| Écran | Route | Session | JS (Ko) | Fichiers JS | Requêtes | Poids total (Ko) | Requêtes Supabase |
|---|---|---|---|---|---|---|---|
| S01 accueil | `/` | aucune | 200,7 | 11 | 21 | 381 | 5 |
| S02 liste | `/evenements` | aucune | 200,7 | 11 | 22 | 378 | 0 (cache 60 s) |
| S03 fiche | `/evenements/[slug]` | aucune | 218,4 | 13 | 27 | 390 | 2 |
| S04 connexion | `/connexion` | aucune | 201,2 | 11 | 20 | 354 | 0 |
| Messages officiels | `/messages-officiels` | aucune | 209,3 | 12 | 23 | 376 | 0 |
| S06 début d'inscription | `/evenements/[slug]/inscription` | participant | 208,5 | 12 | 28 | 370 | 6 |
| S10 mes inscriptions | `/inscriptions` | participant | 196,3 | 11 | 24 | 351 | 3 |
| S06 dossier (paiement) | `/inscriptions/[id]` | participant | **334,3** | 16 | 32 | 499 | 6 |
| S11 documents | `/inscriptions/[id]/documents` | participant | **299,3** | 13 | 24 | 453 | 3 |
| S09 billet | `/inscriptions/[id]/billet` | participant | 222,3 | 12 | 23 | 375 | 5 |
| Reçu | `/inscriptions/[id]/recu` | participant | 196,7 | 11 | 22 | 349 | 3 |
| S05 profil | `/profil` | participant | 223,0 | 13 | 24 | 378 | 4 |
| S16 tableau de bord | `/staff` | personnel | 224,3 | 13 | 34 | 403 | **24** |
| Événements (personnel) | `/staff/evenements` | personnel | 199,2 | 11 | 32 | 425 | 17 |
| Fiche événement (personnel) | `/staff/evenements/[id]` | personnel | 213,2 | 12 | 43 | 393 | **31** |
| S20 modifier | `/staff/evenements/[id]/modifier` | personnel | 264,6 | 15 | 38 | 434 | 23 |
| S17 participants | `…/participants` | personnel | 199,2 | 11 | 34 | 368 | 24 |
| S13 file des documents | `…/documents` | personnel | 197,8 | 11 | 36 | 367 | 26 |
| S14 dossier à vérifier | `…/documents/[registrationId]` | personnel | 230,5 | 13 | 38 | 456 | 24 |
| Paiements | `…/paiements` | personnel | 262,2 | 14 | 37 | 435 | 22 |
| S15 guichet | `…/guichet` | personnel | 215,3 | 12 | 35 | 380 | 19 |
| Équipe | `…/equipe` | personnel | 200,3 | 11 | 34 | 367 | 24 |
| Risques | `…/risques` | personnel | 200,3 | 11 | 34 | 365 | 25 |
| Accueil (gestion) | `…/accueil` | personnel | 200,1 | 11 | 34 | 366 | 24 |
| Administration | `/staff/administration` | personnel | 199,2 | 11 | 32 | 378 | 17 |
| S21 accueil / scan | `/accueil/[eventId]` | aucune | 202,7 | 25 | 37 | 345 | 0 |

### 2.3 Bundle par route (analyseur Next, gzip -9)

Toutes les routes chargent un socle commun d'environ **175 Ko gzip**. Plus gros morceaux partagés : React DOM (70 Ko), **client Supabase + runtime Next (68 Ko)**, un morceau de 43 Ko non identifié par nom, **Zod (30 Ko)**, **Lucide (30 Ko)**, génération de QR (18 Ko). Routes les plus lourdes : `/inscriptions/[id]` 321 Ko, `/inscriptions/[id]/documents` 284 Ko, `/staff/evenements/[id]/modifier` 260 Ko, `/staff/evenements/[id]/paiements` 258 Ko. Pages publiques : 186 à 196 Ko.

### 2.4 Lecture des chiffres (causes probables, à confirmer en E5)

1. **Budget JS dépassé partout** : 196 à 228 Ko transférés sur les pages publiques pour un budget de 150 Ko (CLAUDE.md, prompt E5). Le client Supabase et Zod sont dans le socle commun, donc chargés même sur l'accueil où aucun appel Supabase ne part du navigateur.
2. **CLS de 0,36 sur l'accueil en local, jusqu'à 0,21 sur la démo** : le décor animé `.stadium-lanes` (fond du hero, `aria-hidden`) déplace la mise en page. Seule page publique hors budget CLS.
3. **Accueil / scan : LCP 2,9 à 3,4 s** pour un écran qui doit s'ouvrir vite à l'entrée ; 25 fichiers JS (le plus fragmenté).
4. **TTFB de la démo 400 à 600 ms** depuis Libreville (local : moins de 10 ms) : trajet réseau, rendu à chaque requête (D-059) et région ; à comparer en E5 avec la région Supabase.
5. **Pages du personnel : 17 à 31 requêtes Supabase par page** (pages publiques : 0 à 6). Le contrôle des rôles (`my_roles`, `has_staff_grant`) semble refait plusieurs fois par rendu : à confirmer en E5 avant toute correction.
6. **TBT de la démo 285 à 309 ms** sur liste et fiche (local : 116 à 149 ms) : à surveiller, hors budget INP indirectement.

## 3. État des tests

Chiffres de la CI GitHub sur `main` (`e6c871e`, run 49379525011, vert) et d'une exécution locale le même jour.

| Suite | Résultat | Remarques |
|---|---|---|
| Unitaires (Vitest) | 42 fichiers, **622 réussis**, 0 ignoré, 0 `.skip`/`.todo` | Couverture (périmètre `src/lib` et `src/server`) : lignes 64,6 %, instructions 62,1 %, fonctions 55,5 %, branches 50,8 %. Les composants et `src/features` ne sont pas dans le périmètre mesuré |
| pgTAP (`supabase test db`) | 24 fichiers, **1 109 assertions, PASS** | Joué en CI ; non rejoué ici (règle : pas de CLI Supabase dans ce dossier) |
| E2E sans base (CI) | **73 réussis, 1 ignoré** sur 74 | L'ignoré est conditionnel (projet de navigateur) |
| E2E avec Supabase (CI, Android 360) | **38 réussis, 2 ignorés** | Connexion par SMS |
| E2E complets en local (2 projets, avec Supabase) | 156 tests : **114 réussis, 38 ignorés, 4 échoués** ; relancés seuls : **3 réussis, 1 échoue toujours** | Voir ci-dessous |
| Accessibilité | axe intégré aux e2e (`e2e/a11y.ts`) + contrôle de débordement (`e2e/layout.ts`) | Pas de rapport axe global par page |
| Lighthouse | **absent avant E0** ; ajouté (`scripts/perf/lighthouse.mjs`) | Seuils prêts (`scripts/perf/budgets.json`), branchés en CI en E5 |

Les 4 échecs locaux, non corrigés en E0 (état des lieux seulement) :

- **Reproductible** : `e2e/layout.spec.ts`, « back-office screens @supabase », profil ordinateur : `/staff/evenements/<seed>/modifier` à 360 px déborde (contenu de 328 px dans une boîte de 312 px). Ce test n'est **jamais joué par la CI** (le job avec Supabase ne lance que le profil téléphone) : un défaut de mise en page réel est donc passé inaperçu. À corriger en E4 et à ajouter à la CI.
- **Instables sous charge** (réussis quand on les relance seuls) : `payments.spec.ts` « 03 expiry » (le rapprochement n'a rien expiré au premier passage : base locale chargée de milliers de paiements de tests précédents), `door-offline.spec.ts` « T25 » et « RG-12 at the door » sur le profil ordinateur (délais dépassés pendant le test des 500 passages joué en parallèle). La CI les passe.

Les tests ignorés sont tous **conditionnels et assumés** : 10 suites ne jouent leurs parcours complets qu'une fois, sur le profil téléphone ; 1 test de limitation réseau ne tourne que sous Chromium ; 1 test de mise en page ne tourne que sur le profil ordinateur. Aucun test désactivé sans raison.

## 4. Rejouer la mesure

```powershell
pnpm db:start
pnpm build
pnpm start -p 3000
```

Puis, dans un second terminal (variables Supabase locales chargées) :

```powershell
$env:E2E_SUPABASE="1"; $env:E2E_PORT="3000"; $env:AUDIT_OUT="$env:TEMP\audit-out"; pnpm exec playwright test -c scripts/audit/playwright.audit.config.ts
```

```powershell
node scripts/perf/lighthouse.mjs --base http://127.0.0.1:3000 --urls "$env:TEMP\audit-out\urls.json" --runs 5 --out "$env:TEMP\audit-out\lh"
```

Avec `--budgets scripts/perf/budgets.json`, la commande échoue (code 1) si un budget est dépassé : c'est ce qui sera branché en CI en E5.
