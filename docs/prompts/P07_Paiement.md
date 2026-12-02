# P07 : Paiement Mobile Money, espèces au guichet, rapprochement (épopée 7)

**Lire** : doc 01 module M05, RG-04, RG-07 à RG-10, parcours P4 (paiement et reprise après échec) ; écrans S07, S08, S15 ; **doc 02 section 7 en entier** ; **doc 09 sections 8 et annexe B** ; SEC-14 à SEC-17.
**Contrôles visés** : SEC-14, SEC-15, SEC-16, SEC-17, SEC-28 ; tests T17 à T21.

### Contexte important
L'agrégateur de paiement (pawaPay, E-Billing ou API directes Airtel et Moov) **n'est pas choisi** et la société n'est pas encore formalisée : aucun compte marchand n'existe. Tout le MVP est donc construit contre l'interface `PaymentProvider` et son implémentation `mock`, qui simule fidèlement les cas réels. L'adaptateur réel se branchera ensuite sans modifier le code métier. **N'écris aucun appel à une API réelle et ne devine aucune spécification de fournisseur.**

### Tâches
1. **Interface `PaymentProvider`** (`src/server/payments/`) : `initiate({ reference, amountFcfa, devise: 'XAF', msisdn, operator })`, `verifyAndParseWebhook(rawBody, headers)` (lève une erreur typée si la signature, l'horodatage ou le format est invalide), `fetchStatus(providerRef)` (pour le rapprochement). Implémentation **`MockProvider`** : scénarios déterministes pilotés par la fin du numéro de test ou par un paramètre de bac à sable : succès, échec, expiration (aucune réponse), succès tardif après expiration, notification en double, montant différent, signature invalide, lenteur. Le mock émet de vrais appels de webhook signés vers la route de l'application (avec le schéma HMAC de l'annexe B du doc 09, **illustratif**).
2. Migrations : `payments` (inscription, montant entier, mode `mobile_money|cash`, opérateur, `unique_reference` unique, statut `pending|confirmed|failed|expired|mismatch`, `provider_ref`, `raw_webhook` brut, horodatages), `webhook_events` (clé primaire `(provider, event_id)`, idempotence), `cash_sessions` (agent, ouverture, clôture, écart), `receipts` (numérotation continue par événement), `refund_requests`. Machine d'états de paiement en base (ordre autorisé uniquement). RLS + pgTAP : Finance voit tout le périmètre financier ; le propriétaire voit ses paiements ; personne d'autre.
3. **Initiation** : `POST /api/paiements/initier` (propriétaire du dossier, limite 3/heure par numéro payeur et 10/jour par compte, numéro affiché masqué pour confirmation), crée un paiement `pending` avec référence unique, appelle `initiate`. Le **montant et la catégorie viennent de la base**, jamais du client.
4. **Webhook** `POST /api/webhooks/paiement` (doc 09 section 8.2) : lecture du **corps brut**, vérification de signature avec comparaison à temps constant, tolérance d'horodatage de 5 minutes, rejet des rejeux par `webhook_events`, contrôle de la référence, du **montant** et de la devise (écart → statut `mismatch`, billet bloqué, alerte Finance, RG-08), transaction unique : paiement `confirmed` + inscription `paid` + reçu + déclenchement des notifications (événement interne ; envoi en P10). Réponse rapide, traitements longs en asynchrone. Signature invalide : refus, journal, alerte au 3e échec en 10 minutes.
5. **Rapprochement** : route protégée par secret `POST /api/cron/reconcile` appelée toutes les 10 minutes (Vercel Cron ou `pg_cron` + `pg_net`, documenter les deux) : interroge `fetchStatus` pour les paiements `pending` de plus de 5 minutes et applique les mêmes transitions que le webhook. Expiration après 15 minutes (RG-09). **Paiement tardif** : confirmé après expiration → crédité si la place est libre, sinon création d'une `refund_request` prioritaire.
6. **Écrans S07** (choix du mode, opérateur, numéro, messages clairs sur la demande de validation sur le téléphone, jamais de demande de code secret) **et S08** (suivi en temps réel : Realtime avec repli par interrogation espacée adaptative pour réseaux lents ; états : en attente, confirmé, échoué, expiré ; actions de reprise ; le navigateur n'a **jamais** valeur de preuve, SEC-15).
7. **Guichet S15** : agent ouvre une session de caisse, encaisse en espèces (`POST /api/guichet/encaisser`), reçu numéroté imprimable (HTML d'impression, carnet de numéros), clôture de caisse par **une autre personne** (T21), écart tracé. Finance : liste des paiements, états `mismatch` et en attente, rapprochement manuel avec motif, rattrapage manuel journalisé.
8. **Remboursements (cas minimal MVP)** : table `refund_requests` (motif, montant, demandeur, approbateur) ; seul `finance` peut approuver ; **double validation au-delà d'un seuil** paramétrable (valeur par défaut documentée, à fixer par la Direction financière) ; notification au gérant ; plafond journalier ; exécution du virement **manuelle** via le portail de l'opérateur (marquer « remboursé » avec référence). Les remboursements automatisés complets sont en V1.
9. **Journal** : réponses brutes conservées, aucune donnée de carte ni code secret, numéros masqués dans les journaux.
10. **Tests de charge** : script k6 de 100 inscriptions et paiements simultanés avec le mock (exécution en préproduction en P12).

### Critères d'acceptation
- [ ] T17 : signature fausse, absente ou horodatage trop ancien → rejeté ; alerte après le seuil.
- [ ] T18 : même notification reçue 5 fois → un seul effet.
- [ ] T19 : retour navigateur forgé ou capture de confirmation → aucune validation.
- [ ] T20 : remboursement au-dessus du seuil par un seul compte Finance → bloqué en attente.
- [ ] T21 : clôture de caisse par l'agent qui a encaissé → refusée.
- [ ] Les 8 scénarios du mock passent en test e2e (succès, échec, expiration, tardif avec place libre, tardif sans place → remboursement, doublon, écart de montant, signature invalide).
- [ ] 100 transactions d'essai sans paiement perdu (critère de fin du MVP, doc 01 section 12.2).
- [ ] S07, S08, S15 : axe sans violation critique ; utilisables à 360 px en réseau lent.

### ARRÊT
Demander à Richard : choix de l'agrégateur et état des contrats (blocage : société non formalisée) ; politique de remboursement (RG-10) ; seuil de double validation ; couverture Moov Money. Consigner dans `docs/DECISIONS.md`. **Aucun paiement réel avant le test d'intrusion et la revue du gérant.**
