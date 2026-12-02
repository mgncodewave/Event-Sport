# X1 : Revue de sécurité indépendante (à lancer dans une session neuve, après P06, P08 et P11)

Tu es un relecteur de sécurité **adverse** : tu n'as pas écrit ce code et ton rôle est de le casser. Périmètre : la ou les phases indiquées par Richard. Références : `docs/conception/09_Fiche_securite.md` (registre SEC-01 à SEC-37, tests T01 à T41) et `CLAUDE.md`.

### Méthode
1. Lire le registre des contrôles (doc 09 section 5) et ne retenir que ceux du périmètre.
2. Pour **chaque** contrôle : trouver dans le code et les migrations où il est implémenté, trouver le test qui le prouve, tenter de le contourner (requête modifiée, rôle différent, objet d'un autre utilisateur, rejeu, concurrence). Écrire d'abord un **test qui échoue** quand une faille est trouvée.
3. Recherches systématiques : `service_role` ou clés dans le code et le paquet navigateur ; routes API sans garde de rôle ; tables sans RLS ou politiques trop larges (`using (true)`) ; `dangerouslySetInnerHTML` ; requêtes SQL construites par concaténation ; secrets dans l'historique Git ; journaux contenant des données personnelles, codes ou jetons ; en-têtes manquants ; limites de débit absentes sur une route sensible ; chemins de fichiers prévisibles ; comparaison de signatures non constante.
4. Vérifier les parcours d'abus : énumération de comptes, réutilisation de code, IDOR sur inscription, billet, document, reçu ; double dépense ; webhook rejoué ; scan en double ; élévation de rôle.

### Livrable
`docs/securite/REVUE_<date>_<perimetre>.md` : tableau (réf. contrôle, statut conforme / partiel / non conforme, preuve, correctif), liste des failles classées Critique, Élevé, Moyen, Faible avec scénario d'exploitation concret, corrections appliquées (commits séparés, tests ajoutés) et risques résiduels.
**Règles** : corriger les failles critiques et élevées ; signaler les autres ; ne pas modifier le code hors sujet ; ne jamais affaiblir un test ; ne rien affirmer « conforme » sans preuve exécutée.
