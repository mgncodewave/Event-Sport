# Mesure de référence des performances (E0)

Date : 14 décembre 2026. Commit mesuré : `main` a1c08f6. Les chiffres de E5 se comparent à ce document.

## Conditions (à reproduire à l'identique)

- Build de production (`next build` puis `next start`) sur la pile Supabase locale (Docker), dans un conteneur cloud (CPU partagé). Les temps serveur y sont donc **plus bas que la réalité** (pas de latence Paris–Libreville, base locale) et le CPU est bruité : lire ces chiffres en relatif, pas en absolu.
- Réseau et CPU simulés : Slow 4G (1,6 Mb/s descendant, 750 kb/s montant, 150 ms d'aller-retour) et CPU 4x plus lent.
- Deux méthodes complémentaires :
  1. **Lighthouse 12.8.2** mobile (simulation), 5 passages par page, médiane des passages valides : `scripts/perf/lighthouse.sh` puis `node scripts/perf/lighthouse-summary.mjs`. Données brutes : `docs/perf/lighthouse-e0/`.
  2. **Playwright** (`pnpm perf:baseline`, e2e `perf-baseline.spec.ts`) : profil Android 360 px, cache HTTP désactivé, médiane de 3 visites, y compris les pages connectées (que Lighthouse ne sait pas ouvrir). Mesure FCP/LCP/CLS par observateurs de performance, octets JS réellement transférés, nombre de requêtes réseau, et **appels SQL** (variation de `pg_stat_statements` sur la page ; chiffre majorant : il inclut les contrôles de session). Données : `docs/perf/baseline-e0-playwright.json`.
- Limite connue : dans la méthode Playwright, LCP = FCP presque partout (le plus grand élément peint est le premier texte), et ses temps sont plus optimistes que ceux de Lighthouse. Les deux ne se comparent pas entre eux.

## Budgets du projet (CLAUDE.md règle 6 et prompt E5)

JS initial ≤ 150 Ko compressé par route publique ; LCP ≤ 2,5 s ; INP ≤ 200 ms ; CLS ≤ 0,1.

## Résultats Lighthouse (pages publiques, médiane)

| Page | Perf. | LCP | FCP | TBT | CLS | JS transféré | Requêtes | Poids total | Accessibilité |
|---|---|---|---|---|---|---|---|---|---|
| Accueil `/` | 76 | 3,73 s | 1,12 s | 366 ms | **0,124** | **205 Ko** | 23 | 372 Ko | 100 |
| Liste `/evenements` | 93 | 3,10 s | 0,96 s | 96 ms | 0 | **205 Ko** | 25 | 370 Ko | 100 |
| Fiche événement | 93 | 3,22 s | 0,91 s | 79 ms | 0 | **214 Ko** | 25 | 378 Ko | 100 |
| Connexion participant | 96 | 2,83 s | 0,91 s | 78 ms | 0 | **215 Ko** | 26 | 376 Ko | 100 |
| Connexion personnel | 97 | 2,53 s | 0,91 s | 89 ms | 0 | **215 Ko** | 26 | 376 Ko | 100 |

TTFB local (2 à 6 ms) non représentatif. Meilleures pratiques : 100 partout. INP non mesuré (nécessite une interaction : à ajouter en E5 avec un scénario).

## Résultats Playwright (téléphone 360 px, Slow 4G, CPU 4x, sans cache)

| Parcours | FCP (ms) | CLS | JS transféré (Ko) | Requêtes | Appels SQL |
|---|---|---|---|---|---|
| Accueil | 1 004 | **0,41** | 205 | 20 | 1 |
| Liste des événements | 972 | 0 | 205 | 19 | 2 |
| Fiche événement | 2 272 | 0,045 | 214 | 22 | 1 |
| Connexion participant | 944 | 0 | 206 | 19 | 2 |
| Tunnel d'inscription | 948 | 0 | 213 | 25 | 13 |
| Mes inscriptions | 960 | 0 | 211 | 23 | 7 |
| Profil | 972 | 0 | 228 | 24 | 9 |
| Espace du personnel | 972 | 0 | 229 | 31 | 48 |
| Tableau de bord événement | 968 | 0 | 218 | 36 | 51 |
| Participants | 956 | 0 | 203 | 31 | 46 |
| Documents à vérifier | 976 | 0 | 202 | 31 | 47 |
| Paiements | 984 | 0 | 268 | 34 | 39 |
| Accueil (scan) | 960 | 0 | 204 | 31 | 46 |

## Lecture

1. **Le budget de 150 Ko de JS est dépassé partout** (+37 % à +80 %) : même une page de connexion charge 215 Ko. Le socle commun pèse environ 200 Ko compressés (les cinq plus gros fichiers du build font 72, 70, 46, 44 et 39 Ko compressés). C'est le premier chantier de E5 (analyse du contenu des gros fichiers, `'use client'` à réduire, composants chargés à la demande).
2. **CLS de l'accueil** : 0,12 (Lighthouse) à 0,41 (Playwright), au-dessus du budget de 0,1 : un décalage de mise en page se produit au chargement de la page d'accueil (cause à identifier en E5 ; les autres pages sont à 0).
3. **LCP** : au-dessus du budget de 2,5 s sur 4 pages sur 5 en Lighthouse (2,5 à 3,7 s), l'essentiel venant du poids JS et du rendu à la demande (pas de page publique statique : la CSP à nonce impose le rendu par requête, D-059).
4. **Base de données** : les pages du personnel exécutent 39 à 51 appels SQL par affichage (contre 1 à 2 pour les pages publiques) ; une partie est le contrôle de session (utilisateur, rôles, TOTP), le reste des lectures en cascade. Pistes E5 : regrouper, paralléliser, mettre en cache la résolution des rôles dans la requête.
5. La page **Paiements** transfère 268 Ko de JS (la plus lourde), à examiner en priorité côté personnel.
6. Non mesuré ici (à compléter en E5 avec un vrai projet distant) : latence Paris–Libreville, temps de réponse Supabase hébergé, INP.

## Rejouer la mesure

```
pnpm build && pnpm exec next start -p 3000        # avec la pile Supabase locale
scripts/perf/lighthouse.sh tmp/lighthouse          # puis node scripts/perf/lighthouse-summary.mjs tmp/lighthouse accueil liste fiche connexion staffconn
E2E_SUPABASE=1 E2E_PORT=3000 pnpm perf:baseline    # écrit test-results/perf-baseline.json
```

Lighthouse CI avec seuils d'échec sera branché en E5 (les budgets ne peuvent pas être imposés tant que la ligne de base les dépasse).
