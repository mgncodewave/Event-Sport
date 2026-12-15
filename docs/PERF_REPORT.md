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
