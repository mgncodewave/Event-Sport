# P08 : Billets QR et espace participant (épopée 8)

**Lire** : doc 01 module M07, RG-05, RG-11 ; écrans S09, S10 ; doc 02 section 8.1 ; **doc 09 section 9 et SEC-18** ; doc 03 (billet, impression).
**Contrôles visés** : SEC-18, SEC-22 ; tests T22, T23.

### Objectif
Un billet infalsifiable, activé seulement quand le dossier est complet, consultable même sans réseau, imprimable au guichet.

### Tâches
1. **Signature** (`src/lib/crypto/ticket.ts`, `@noble/curves`) : jeton court `v1.<ticketId>.<sessionId>.<kid>.<signature>` (base64url), signature Ed25519, **aucune donnée personnelle** dans le jeton. Clé privée dans une variable secrète serveur (`TICKET_SIGNING_KEY`), identifiant de clé `kid`, **liste de clés publiques** acceptées (`TICKET_PUBLIC_KEYS`) pour la rotation. Script `scripts/gen-ticket-keys.ts` générant une paire pour développement (jamais committée). Vérification isomorphe (serveur et navigateur) avec tests : jeton valide, modifié, signé par une autre clé, `kid` inconnu, deux clés actives pendant une rotation.
2. Migrations : `tickets` (inscription, session, `token_hash` unique — on stocke le hash, pas le jeton —, statut `pending|active|revoked|used`, émission, révocation avec motif), `ticket_revocations`. RLS + pgTAP.
3. **Règle d'activation** (RG-05, RG-11) : billet créé à l'inscription `paid`, **actif seulement quand l'inscription est `validated`** (paiement confirmé, documents validés, règlement accepté). Réémission : invalide l'ancien (révocation) ; un billet par participant et par session ; non transférable.
4. **S09 Billet** : grand QR contrasté, nom, catégorie, session, lieu, statut, consignes ; conseil de luminosité ; billet **imprimable** (feuille HTML avec CSS d'impression, QR + référence lisible) ; téléchargement en image. **Affichage hors ligne** : le jeton (sans donnée personnelle) est conservé dans IndexedDB sur l'appareil du participant et **purgé à la déconnexion** (doc 09 section 7.5) ; le reste de la page affiche l'état connu avec la mention « dernière mise à jour à… ».
5. **S10 Espace participant** : liste des inscriptions et des billets, statut avec action attendue, rappel des documents manquants, accès aux reçus ; compte parent : onglets par enfant.
6. Route `GET /api/billets/{id}` (propriétaire ou parent lié uniquement) ; jamais d'énumération d'identifiants (UUID aléatoires, réponses identiques pour « inexistant » et « interdit »).
7. Rotation de clé : procédure documentée dans `docs/EXPLOITATION.md` (générer, publier la clé publique, ajouter au manifeste, réémettre si nécessaire) et testée à blanc.

### Critères d'acceptation
- [ ] T22 : QR fabriqué, modifié ou signé avec une autre clé rejeté en ligne et hors ligne.
- [ ] T23 : billet révoqué refusé après synchronisation ; rotation avec deux clés actives valide anciens et nouveaux billets.
- [ ] Un billet d'inscription non validée n'est jamais actif (test de la machine d'états).
- [ ] La clé privée n'apparaît ni dans le dépôt ni dans le paquet livré au navigateur (recherche automatisée).
- [ ] Parcours e2e : inscription validée → billet affiché → coupure réseau → billet toujours affiché → déconnexion → jeton purgé.
- [ ] S09 et S10 : axe sans violation critique ; QR lisible sur écran de faible luminosité (vérification manuelle à noter).
