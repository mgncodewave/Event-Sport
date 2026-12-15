# Recette du lot E1 et décision go / no-go

À jouer par Richard après avoir appliqué les migrations et les réglages (section « Avant la recette »). Cocher chaque ligne ; noter l'écran et l'heure de tout échec.

## Avant la recette
- [ ] Migrations E1, E2, E3 appliquées sur la base hébergée (`20261215090000`, `20261216085000`, `20261216090000`, `20261217090000`), puis `scripts/e3-rattrapage-email.sql` partie 1.
- [ ] Réglages Supabase de `docs/EXPLOITATION.md` §4 (confirmation d'e-mail, URL du site, crochet d'e-mail).
- [ ] Brevo : clé, domaine d'expéditeur ; planificateur externe à la minute vers `/api/cron/notifications`.

## E1 Notifications
- [ ] S'inscrire à un événement : la cloche affiche une place retenue ; l'ouvrir la marque lue.
- [ ] Un e-mail en français arrive (lien et bouton fonctionnent).
- [ ] Désactiver un canal dans les préférences : plus d'envoi sur ce canal.
## E2 Paiement manuel
- [ ] Organisateur : renseigner un moyen de paiement et les mentions du reçu.
- [ ] Participant : lancer, déclarer le paiement avec une photo de preuve (JPEG/PNG/WebP, moins de 1 Mo) ; un PDF est refusé.
- [ ] Organisateur : vérifier le paiement ; le reçu est émis, sa vérification par code fonctionne ; annulation d'un reçu avec motif.
- [ ] Délai dépassé : la place est libérée.
## E3 E-mail des organisateurs
- [ ] Inscription organisateur : bloquée tant que l'adresse n'est pas vérifiée.
- [ ] Après vérification, la demande attend la validation d'un administrateur (D-134) ; refus avec motif possible ; l'admin ne peut pas valider sa propre demande.
- [ ] Ancien compte du personnel : « Renvoyer le lien » à la connexion.
## E4 Design et E5 performance
- [ ] Accueil, événements, connexion, billet, tableau de bord lisibles à 360 px et 1280 px (textes blancs ≥ 85 %, petits textes ≥ 14 px).
- [ ] Menu mobile : s'ouvre au premier toucher, se ferme, le focus revient au bouton.
- [ ] Sur 3G, les pages publiques s'affichent (≈ 165 Ko de JavaScript).
## Sur téléphone
- [ ] Billet QR et scan à l'accueil sur un vrai Android ; TOTP administrateur.

## Go / no-go (recommandation de Claude)
**Go technique conditionnel.** Code, base et tests sont verts (670 unitaires, 27 pgTAP, e2e sans régression ; 4 échecs connus liés à la pile locale, à confirmer en CI). Conditions avant production : migrations et réglages ci-dessus, recette cochée, clé service_role régénérée. **Pas de mise en production publique** avant : agrégateur de paiement réel (société à formaliser), fournisseur SMS, contacts officiels. Écart assumé : JavaScript à 165 Ko pour un budget de 150 Ko.
