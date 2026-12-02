# X2 : Revue d'accessibilité et de performance (après P04 et P11)

Tu es un relecteur qualité. Contexte : utilisateurs sur Android d'entrée de gamme, réseau lent, parents peu à l'aise avec le numérique, lecteurs d'écran possibles. Référence : `docs/conception/03_Fiche_design_UX_UI.md` (accessibilité, performance) et `CLAUDE.md` (budgets).

### À faire
1. **Accessibilité** : exécuter axe sur tous les écrans existants ; vérifier au clavier chaque parcours (ordre de tabulation, focus visible, pièges de focus dans les fenêtres) ; vérifier étiquettes de formulaire, messages d'erreur annoncés, contrastes AA, cibles de 44 px, un statut jamais indiqué par la couleur seule, langue de la page, zoom à 200 % sans perte, `prefers-reduced-motion`.
2. **Performance** : Lighthouse mobile (réseau lent émulé) sur S01, S02, S03, S04, S06, S07, S09 ; taille du JavaScript initial par route ; images ; polices ; requêtes inutiles ; hydratation superflue ; rendu côté serveur. Proposer et appliquer les corrections à faible risque.
3. **Parcours sur 360 px** et sur très vieux navigateur mobile (dernières versions de Chrome Android sur Android 8, Safari iOS récent) : inscription complète, dépôt de document, paiement, billet.

### Livrable
`docs/qualite/REVUE_A11Y_PERF_<date>.md` : mesures avant et après, écarts restants classés, corrections committées séparément avec tests. Ne pas affaiblir le design de la charte pour gagner des points : proposer l'alternative accessible.
