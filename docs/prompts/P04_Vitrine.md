# P04 : Vitrine publique (épopée 4)

**Lire** : doc 01 module M02 (M02-01 à M02-07), RG-05 ; doc 03 (tokens, hero, compteurs, partage, performances) ; maquette écrans S01, S02, S03 (la page d'accueil reprend le modèle de site fourni : navigation, hero avec visuel dans un anneau néon, grand titre en capitales italiques, bouton d'appel à l'action unique, motifs de points) ; doc 02 section 10.
**Contrôles visés** : SEC-08 (CSP imposée à la fin de la phase), T10.

### Objectif
Un visiteur sur Android d'entrée de gamme comprend l'offre, trouve un événement et clique sur « S'inscrire » en moins de 30 secondes.

### Tâches
1. **S01 Accueil** : navigation, hero (titre, CTA unique), compteurs (inscrits, clubs, événements) **alimentés par la base** (jamais de chiffres inventés ; si 0, afficher un état honnête), « comment ça marche » en 3 étapes, prochains événements, partenaires (liste vide gérée proprement tant qu'aucun logo n'est fourni), contact officiel de la charte. Visuel du hero : emplacement `public/hero/` avec un visuel de remplacement neutre généré (aucune photo de stock, aucun visage) et une documentation indiquant où déposer les vraies photos.
2. **S02 Liste des événements** : filtres sport, date, catégorie d'âge, ville, statut (ouvert, complet, bientôt, clos), recherche par nom ; rendu serveur ; pagination ; état vide utile.
3. **S03 Page événement** : description, sessions, lieu avec lien d'itinéraire, catégories et tarifs, places restantes (calculées en base, M02-05 : aucune fausse rareté), compte à rebours de la date limite, règlement, documents requis, FAQ de base, bouton « S'inscrire » (mène à S04 puis au parcours P05), états complet (liste d'attente annoncée, active en V1) et clos (message et prochain événement).
4. **Partage** : lien court `/e/{slug}`, métadonnées Open Graph et image de partage générée, bouton « Partager sur WhatsApp » (lien `wa.me` avec texte préparé, sans bibliothèque).
5. **Performance** : rendu serveur, composants chargés à la demande, images `next/image` en WebP redimensionnées, polices limitées, aucune vidéo automatique, squelettes, cache des pages publiques avec revalidation courte, texte lisible avant les images. Vérifier le budget de `CLAUDE.md` (150 Ko de JavaScript initial compressé, LCP ≤ 2,5 s en 3G rapide).
6. **Imposer la CSP** (passer du mode « rapport seul » au mode imposé) après vérification qu'aucune ressource légitime n'est bloquée.
7. Pied de page : mentions légales et politique de confidentialité (pages avec texte **provisoire explicitement signalé « à relire par un juriste »**), liens de contact officiels.

### Critères d'acceptation
- [ ] Lighthouse mobile : Performance ≥ 90, Accessibilité ≥ 95 sur S01, S02, S03 (émulation réseau lent).
- [ ] Aucune donnée affichée n'est codée en dur : tout vient de la base ou des fichiers de configuration.
- [ ] Aperçu de partage correct (balises vérifiées par test).
- [ ] Toutes les pages utilisables à 360 px, au clavier, avec un lecteur d'écran (axe sans violation critique).
- [ ] T10 : charges XSS dans les noms et descriptions d'événements échappées.

### ARRÊT
Demander à Richard : validation visuelle contre la maquette et le modèle de site ; fourniture des photos et logos de partenaires ; textes réels du « comment ça marche ».
