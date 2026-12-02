# Mode d'emploi du kit

Ce kit transforme les documents de conception (01 à 09) en un plan d'exécution pour Claude Code. Il contient : `CLAUDE.md` (règles permanentes), `prompts/00_Lancement.md` (premier prompt), `prompts/P01` à `P12` (un prompt par phase) et trois prompts transverses (`X1`, `X2`, `X3`).

### Mise en place (une fois, environ 30 minutes)
1. Créer le dépôt : `mkdir event-sport && cd event-sport && git init`.
2. Copier dans le dépôt : `CLAUDE.md` (racine), le dossier `prompts/` (dans `docs/prompts/`), les documents Markdown du dossier `Event_Sport/Markdown` (dans `docs/conception/`, avec `diagrammes/` et `assets/`) et la maquette (dans `docs/maquette/`).
3. Prérequis machine : Node.js LTS, pnpm, Git, GitHub CLI, CLI Supabase. **Windows** : Docker Desktop (avec WSL2, environ 4 Go de mémoire libre) pour Supabase local ; si la machine est trop juste, créer un projet Supabase de **développement** (jamais la production) et le dire à Claude Code au lancement.
4. Créer un compte Supabase et Vercel (offres de départ), un dépôt GitHub privé. Ne pas communiquer de clés à Claude Code : il travaille avec `.env.example` et les valeurs locales.
5. Lancer `claude` à la racine du dépôt.

### Déroulement
- **Une phase = une ou deux sessions.** Coller le contenu du prompt de la phase (ou écrire « Lis docs/prompts/P03_Evenements.md et exécute-le »). Faire `/clear` entre deux phases : l'état est dans `docs/PROGRESS.md`.
- **Ordre** : 00, puis P01 à P12 dans l'ordre. P01 à P06 forment la release R1 (recette interne) ; P07 à P11 la release R2 (pilote restreint) ; P12 clôt le MVP.
- **Validation humaine aux ARRÊTS** : les prompts indiquent où vous devez vérifier avant de continuer (choix du SMS, règle d'âge, agrégateur de paiement, tests sur vrai téléphone, test d'intrusion).
- **Reprise après interruption** : utiliser `prompts/X3_Reprise_de_session.md`.
- **Revues transverses** : `X1` (sécurité) à lancer après P06, P08 et P11 ; `X2` (accessibilité et performance) après P04 et P11.

### Ce que Claude Code ne fait pas à votre place
- Il ne choisit pas l'agrégateur de paiement ni le fournisseur SMS : le MVP est construit avec des **mock** complets ; l'intégration réelle se fait quand les contrats existent (blocage : société non formalisée).
- Il ne remplace ni la revue de conformité par un juriste, ni le test d'intrusion externe, ni les essais sur de vrais téléphones d'accueil.
- Il peut se tromper sur les versions récentes des bibliothèques : le prompt lui impose de lire la documentation de la version installée. Relisez vous-même le code de paiement, de signature et les politiques RLS avant tout usage réel.

### Réalisme
La feuille de route (document 07) estime 9 à 11 semaines pour R1 et R2 avec une personne. Claude Code accélère l'écriture, pas les validations (métier, finance, juridique) ni les essais terrain ; ne comptez pas diviser le calendrier par deux. Le Weekend Cup du 5 décembre 2026 reste couvert par le plan B manuel (release R0).
