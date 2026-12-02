# P12 : Qualité, sécurité, durcissement et mise en production (épopée 13)

**Lire** : doc 06 (plan de tests et recette) ; doc 01 section 12.2 (définition de « terminé ») ; **doc 09 sections 11, 14 à 19** ; doc 02 sections 12, 14 ; doc 05 (plan du jour J).
**Contrôles visés** : SEC-23, SEC-26 à SEC-31, SEC-35 (préparation) ; tests T27 à T41 applicables au MVP.

### Objectif
Prouver que le MVP est prêt pour un pilote restreint, et rendre l'exploitation possible par une équipe de une à deux personnes.

### Tâches
1. **Matrice de couverture** : tableau dans `docs/RECETTE.md` croisant les 40 cas du doc 06 et les tests T01 à T41 du doc 09 avec le test automatisé correspondant ; **combler les trous** (tests manquants) ou les marquer « manuel » avec procédure.
2. **Sécurité** : exécuter la check-list du doc 09 section 19 ; vérifier T27 (secrets dans le dépôt, l'historique et le paquet navigateur), T28 (tables sans RLS, buckets publics, en-têtes), T29 (audit des dépendances, protection de branche), T33 (charge et abus). Corriger tout écart critique ou élevé.
3. **Alertes** (doc 09 section 14.2) : module d'alertes envoyant par SMS et e-mail à une liste d'astreinte configurable (signature de webhook invalide ×3, secret détecté, connexion du personnel depuis un nouvel appareil, utilisation d'un code de secours, changement de rôle, quota de documents, export volumineux, pic d'envois SMS, taux d'erreurs, échec de sauvegarde ou de suppression J+30). Un test par alerte critique (T34).
4. **Performance** : budgets Lighthouse CI en intégration continue (Performance ≥ 90, Accessibilité ≥ 95, LCP ≤ 2,5 s en 3G rapide) ; script k6 : **100 inscriptions simultanées** en préproduction avec le mock ; mesures dans `docs/RECETTE.md`.
5. **Accessibilité** : parcours critiques au clavier et au lecteur d'écran, axe sur tous les écrans, contrastes ; rapport des écarts.
6. **Sauvegarde et restauration** (T35) : script de restauration complète dans un environnement vide, durée mesurée, procédure dans `docs/EXPLOITATION.md` ; export hebdomadaire chiffré hors plateforme (script et procédure) ; test de la suppression J+30 (T36).
7. **Exploitation** : `docs/EXPLOITATION.md` en français : déploiement et retour arrière en un clic, **gel 48 h avant un événement**, rotation des secrets et des clés de billet, ouverture d'inscriptions (checklist), jour J (plan B et bascule papier en moins de 15 minutes), fiches réflexes d'incident (doc 09 section 15.3), calendrier d'astreinte. `docs/FORMATION.md` : guide d'une page par rôle (agent d'accueil, vérificateur, finance, gestionnaire).
8. **Production** : variables d'environnement documentées, environnements séparés, aucune donnée de test, `security.txt` et page de contact (adresse à renseigner), SPF/DKIM/DMARC et domaine (checklist pour Richard, non exécutable ici), `docs/TEST_INTRUSION.md` (périmètre et consignes pour le prestataire externe).
9. **Démonstration** : jeu de données de démonstration fictif complet et script de réinitialisation ; parcours de présentation au gérant en 15 minutes.
10. **Bilan** : tableau « définition de terminé du MVP » (doc 01 section 12.2) avec preuve ou écart pour chaque ligne ; liste des dettes techniques et des éléments V1. Étiqueter `v1.0.0-rc.1`.

### Critères d'acceptation
- [ ] Tous les tests automatisés passent en intégration continue ; aucune vulnérabilité haute ou critique ouverte.
- [ ] 100 transactions d'essai sans paiement perdu ; 500 scans hors ligne sans perte ; vérificateur sous 2 minutes par dossier.
- [ ] Restauration réelle réussie, durée consignée ; suppression J+30 vérifiée.
- [ ] `docs/RECETTE.md`, `docs/EXPLOITATION.md`, `docs/FORMATION.md`, `docs/TEST_INTRUSION.md` complets.
- [ ] Tableau de la définition de « terminé » rempli honnêtement (les écarts sont écrits, pas masqués).

### ARRÊT final
Présenter à Richard le bilan. **Avant toute ouverture du paiement réel** : test d'intrusion externe, relecture juridique (textes de consentement, règlement, mentions), contrat avec l'agrégateur, décision Go ou No-go de sécurité signée par le gérant (doc 09 section 19).
