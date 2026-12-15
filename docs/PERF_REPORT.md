# Rapport de performance E5

Mesures locales, build de production, mobile 390 px. Taille = gzip niveau 9 des fichiers JavaScript décodés (légèrement pessimiste par rapport au transfert réel). Référence : `docs/PERF_BASELINE.md` (E0).

## Résultat en une phrase

Le JavaScript des pages publiques baisse de 20 à 35 % (de 195–280 Ko à 164–165 Ko), mais **le critère de 150 Ko n'est pas atteint** : le noyau React DOM + Next représente à lui seul 113 Ko, il reste environ 15 Ko au-dessus du budget.

## Ce qui a changé

| Page | Avant (E0/E4) | Après E5 | Budget |
|---|---|---|---|
| `/` | ≈ 195 Ko + modules Supabase préchargés | 164 Ko | 150 Ko |
| `/evenements` | 280 Ko | 164 Ko | 150 Ko |
| `/connexion` | 204 Ko | 165 Ko | 150 Ko |

Trois causes traitées :

1. **Tous les textes du site dans le JavaScript de chaque page** (`src/messages/fr.ts`, 137 Ko, un seul objet). Turbopack ne retire pas les propriétés inutilisées d'un objet : chaque composant client embarquait tout. Le fichier est découpé en 31 sections (`src/messages/sections/`) ; chaque composant n'importe que les siennes. `messages` reste exporté pour le code serveur et les tests.
2. **La cloche de notifications** (client Supabase navigateur + Realtime + zod ≈ 115 Ko) était chargée sur toutes les pages utilisant la coque, visiteurs compris. Elle se charge maintenant à la demande (`bell-loader.tsx`, `next/dynamic` côté client) ; un cadre de 44 px réserve sa place (pas de saut de mise en page).
3. **Le menu mobile** (Radix Dialog : piège de focus, blocage du défilement, portail) n'est chargé qu'au premier survol, focus ou toucher du bouton (`mobile-menu-panel.tsx`). Le focus revient au bouton à la fermeture.

## Ce qui reste (honnêteté)

- Noyau incompressible : React DOM 70 Ko + exécution cliente Next 43 Ko.
- Reste ≈ 50 Ko : icônes lucide (91 icônes utilisées), Radix Slot/Label, composants partagés. Pistes non faites : sous-ensemble d'icônes en SVG en ligne, remplacement de Radix par des éléments natifs.
- Non mesurés cette fois, à reprendre : `/inscriptions/[id]` (334 Ko en E0), page d'accueil guichet `/accueil/[eventId]` (LCP ≈ 3 s), et les requêtes répétées des pages staff (17 à 31 requêtes Supabase par page, rôle relu à chaque composant).
- LCP et CLS : le CLS de 0,2 à 0,36 venait de `.stadium-lanes`, supprimé en E4. Les mesures Lighthouse complètes (`scripts/perf/lighthouse.mjs`) n'ont pas été rejouées en E5 : voir « À vérifier ».

## Garde-fou

`e2e/js-budget.spec.ts` (job `quality` de la CI) échoue si une page publique dépasse 175 Ko de JavaScript : plafond de non-régression, **pas** le budget cible. Le budget cible reste 150 Ko dans `scripts/perf/budgets.json`.

## Mesures Lighthouse rejouées (E6, 15/12/2026)

`node scripts/perf/lighthouse.mjs`, build de production local, mobile simulé (Slow 4G, CPU 4x), médiane de 5 passages, après la seconde passe E4 et deux correctifs :

- **Accueil** : le tableau des compteurs arrive en flux après la première peinture et poussait la suite de la page (CLS 0,17 à 0,19 sur 2 passages sur 3). Il est maintenant remplacé pendant le chargement par le même tableau vide (`StatsFallback`).
- **Cloche** : un lien simple vers `/notifications` (compteur venu du serveur) s'affiche d'abord ; la cloche en direct (client Supabase, Realtime, panneau) se charge quand le navigateur est inactif (TBT de la page d'inscription 218 à 197 ms).

| Parcours | E0 (LCP / CLS / TBT / JS) | E6 (LCP / CLS / TBT / JS) | Budget |
|---|---|---|---|
| Accueil `/` | 1,07 s / **0,364** / 159 ms / 205 Ko | 0,89 s / 0 / 44 ms / 171 Ko | 2,5 s / 0,1 / 200 ms / 150 Ko |
| Liste `/evenements` | 0,99 s / 0 / 149 ms / 205 Ko | 0,85 s / 0 / 41 ms / 184 Ko | idem |
| Fiche événement | 0,87 s / 0 / 116 ms / 224 Ko | 0,84 s / 0 / 42 ms / 201 Ko | idem |
| Début d'inscription (connecté) | 0,94 s / 0 / 132 ms / 213 Ko | 0,94 s / 0 / 197 ms / 382 Ko | idem |
| Accueil de porte `/accueil/[id]` | **3,39 s** / 0 / 130 ms / 207 Ko | **3,03 s** / 0 / 106 ms / 181 Ko | idem |

Écarts restants, justifiés :

- **JavaScript au-dessus de 150 Ko** : le noyau React DOM + Next pèse 113 Ko à lui seul ; voir plus haut. Sur la page d'inscription, le total compte aussi la cloche chargée après coup et le client Supabase : ils ne retardent plus l'affichage (LCP 0,94 s), mais restent téléchargés.
- **Accueil de porte, LCP 3,0 s à froid** : l'écran dépend de la liste chiffrée du téléphone (IndexedDB) ; rien d'utile ne peut s'afficher avant que le JavaScript l'ait lue. En usage réel, l'application est installée et servie par le service worker : le chargement à froid sur réseau lent est le cas le moins fréquent. Meilleure valeur atteignable sans réécrire l'écran : environ 3 s.
- Le tableau de bord n'a pas été mesuré connecté cette fois (session de test expirée : la mesure a porté sur la page de connexion).

## Lighthouse en CI

Le job `e2e-supabase` lance `scripts/perf/lighthouse.mjs` sur `/` et `/evenements` avec `scripts/perf/budgets.ci.json` : LCP 2,5 s, CLS 0,1, TBT 200 ms, JS 190 Ko (meilleure valeur atteinte plus une petite marge, pas la cible). Un dépassement fait échouer la CI.
