# Visuel d'accueil

La page d'accueil affiche aujourd'hui une illustration dessinée en SVG (piste d'athlétisme et dossard) : rien à
télécharger, c'est le visuel provisoire.

Pour y mettre une vraie photo :

1. Déposer le fichier dans ce dossier (`public/hero/`), de préférence en `.webp` ou `.jpg`, 1600 px de large au plus,
   moins de 200 Ko (compresser avec Squoosh ou TinyPNG). Cadrage horizontal, sujet au centre.
2. Renseigner `heroPhoto` dans `src/config/site.ts` (chemin, largeur, hauteur, description pour les lecteurs d'écran).
3. Vérifier la page sur un téléphone : la photo est chargée en priorité (`next/image`), elle ne doit pas ralentir
   l'affichage (objectif : image principale visible en moins de 2,5 s sur une connexion 3G rapide).

Droit à l'image : n'utiliser que des photos dont Sporting 241 détient les droits, avec l'accord des personnes
reconnaissables (les mineurs exigent l'accord écrit d'un parent).
