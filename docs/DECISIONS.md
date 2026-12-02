# Journal des décisions

Format : date, contexte, décision, raison. Une décision métier devient un **paramètre** avec la valeur par défaut du cahier des charges. Statut : *Prise* (technique, appliquée), *Proposée* (attend la validation de Richard ou d'une direction).

Hiérarchie en cas de conflit : 09 (sécurité) > 08 (conformité) > 01 (fonctionnel) > 02 (technique) > 03 (design).

---

### D-001 · 02/12/2026 · Identifiants en anglais · Prise
- **Contexte** : les documents de conception nomment tables, colonnes et statuts en français (`inscriptions`, `reservee_jusqu_a`, `en_attente_paiement`).
- **Décision** : tout le code, les tables, colonnes, types énumérés et fonctions SQL sont en anglais (`registrations`, `reserved_until`, `pending_payment`), selon la table de correspondance de `CLAUDE.md`. Les libellés affichés restent ceux du cahier des charges, centralisés dans `src/messages/fr.ts`.
- **Raison** : cohérence avec l'écosystème (Supabase, types générés, bibliothèques), lisibilité pour un renfort externe. Les extraits SQL du document 02 sont illustratifs et seront traduits.

### D-002 · 02/12/2026 · Fournisseurs externes derrière des interfaces avec `mock` · Prise
- **Contexte** : ni l'agrégateur de paiement (pawaPay, E-Billing, API directes) ni la passerelle SMS ni l'e-mail ne sont choisis ; la société n'a pas encore de RCCM.
- **Décision** : interfaces `PaymentProvider`, `SmsProvider`, `EmailProvider`, `ScanProvider` dans `src/server/`. Chacune a une implémentation `mock` complète (scénarios déterministes, boîte de réception consultable), utilisée en local, en test et en préproduction. Sélection par variable d'environnement validée par Zod (`PAYMENT_PROVIDER=mock`, etc.). Aucun appel à une API réelle, aucune spécification de fournisseur devinée.
- **Raison** : débloquer tout le développement sans contrat ; brancher le fournisseur réel sans toucher au code métier.

### D-003 · 02/12/2026 · Expiration des réservations calculée à la lecture · Prise
- **Contexte** : RG-04 et RG-09 (15 minutes). Une tâche planifiée peut tomber en panne ou être en retard.
- **Décision** : une place est occupée si l'inscription est `paid`, `documents_review`, `validated`, `present`, **ou** si `reserved_until > now()` pour `pending_payment` et `reserved_cash`. Le calcul se fait dans `reserve_place()` sous verrou `for update` de la catégorie et dans toutes les requêtes de places restantes. La tâche périodique ne fait que du nettoyage (passage effectif à `expired`, `abandoned`).
- **Raison** : aucune sur-réservation ni place « fantôme » même si le planificateur est arrêté ; même logique pour l'ouverture et la clôture des inscriptions (comparaison de dates, RG-06).

### D-004 · 02/12/2026 · Montants entiers en FCFA, dates en UTC · Prise
- **Décision** : colonnes `integer` (ou `bigint` pour les cumuls) nommées `*_fcfa`, jamais `numeric` à décimales ni `float` ; affichage « 5 000 FCFA » avec espace insécable fine (U+202F). Dates `timestamptz` en UTC, affichées en `Africa/Libreville` via `Intl.DateTimeFormat` avec `timeZone` explicite, jamais le fuseau du navigateur.
- **Raison** : RG-07 ; le Gabon est en UTC+1 sans heure d'été, mais le code ne doit pas le supposer.

### D-005 · 02/12/2026 · Âge : deux paramètres par événement · Proposée (Q1)
- **Contexte** : RG-01 laisse ouverte la définition exacte (âge révolu ou année de naissance) ; M03-04 laisse le choix de la date de référence.
- **Décision** : `events.age_calculation` (`completed_years` | `birth_year`) et `events.age_reference_mode` (`first_match` | `jan_1`). Valeurs par défaut proposées : `completed_years` + `first_match`. Fonction pure `age.ts` et fonction SQL équivalente, testées des deux côtés avec les mêmes jeux de cas.
- **Raison** : décision métier non tranchée, donc paramètre. À valider par la Direction des opérations.

### D-006 · 02/12/2026 · Minorité à la date d'inscription, catégorie à la date de référence · Proposée (Q2)
- **Contexte** : RG-02 (minorité appréciée à la date d'inscription) et RG-01 (catégorie appréciée à la date de référence) peuvent diverger : un joueur de 17 ans qui aura 18 ans avant le match.
- **Décision** : la minorité, donc l'obligation d'un parent lié et des consentements, se calcule **à la date d'inscription et en âge révolu**, quel que soit le mode de l'événement (protection juridique). La catégorie suit RG-01. Une personne majeure à la date de l'événement mais mineure à l'inscription reste sur le parcours mineur.
- **Raison** : hiérarchie 08 > 01 ; le consentement parental doit exister au moment de la collecte des données.

### D-007 · 02/12/2026 · Remboursement : cas minimal du MVP · Prise
- **Décision** : en MVP, uniquement les demandes de remboursement manuelles (`refund_requests`) pour le paiement tardif sans place (RG-09), l'annulation par l'organisateur (RG-20) et les cas traités par Finance. Approbation par `finance`, double validation au-delà d'un seuil paramétrable, exécution manuelle sur le portail de l'opérateur. Remboursements automatisés et politique RG-10 complète en V1. La politique RG-10 est stockée par événement (texte et paramètres) pour affichage dans le règlement.
- **Raison** : périmètre du cahier des charges (M05-08 en V1) et absence d'agrégateur.

### D-008 · 02/12/2026 · Connexion du personnel · Prise
- **Décision** : personnel à pouvoir (`platform_admin`, `finance`, `event_manager`, `document_verifier`, `communication`) : e-mail + mot de passe + TOTP (`aal2` exigé par les politiques RLS et les routes). Le code SMS ne compte jamais comme second facteur. Agents d'accueil (`door_agent`) : comptes temporaires nominatifs créés par un gestionnaire, connexion par code SMS, PIN d'appareil (P09), expiration à fin d'événement + 4 h.
- **Raison** : doc 09 SEC-01 et 6.2 (qui inclut le Vérificateur, absent de M01-06 du doc 01 : la sécurité prévaut). `communication` ajouté par le prompt P02 ; durées de session selon doc 09 section 6.3.

### D-009 · 02/12/2026 · Multi-organisation dès le MVP · Prise
- **Décision** : toute table métier porte `organization_id` (non nul) et les politiques RLS filtrent dessus, même si une seule organisation (Sporting 241) existe en MVP. Les tests pgTAP par paires d'organisations (SEC-36) sont préparés dès P01 et complétés en V2.
- **Raison** : doc 02 principe 4 ; éviter une migration risquée à l'ouverture aux tiers.

### D-010 · 02/12/2026 · Registre de risques minimal (S17) · Proposée (Q6)
- **Contexte** : S17 est marqué « V1 » dans le catalogue des écrans (doc 03), alors que M11-01 et M11-02 sont MVP (doc 01, doc 07 épopée 12).
- **Décision** : S17 en version minimale dans le MVP : bibliothèque initialisée depuis les 58 risques du document 05 (seed), instanciation par événement, cotation P × I, statut, responsable, échéance, matrice 5 × 5 en SVG (couleur + score), journal d'incidents simple (création depuis l'accueil et le back-office). Plans B activables, alertes automatiques, revue Go/No-go et retour d'expérience restent en V1.
- **Raison** : le registre est l'objectif n° 2 du projet (« réduire les imprévus ») ; une version minimale coûte peu (effort S).

### D-011 · 02/12/2026 · Seuils de sécurité retenus quand les documents divergent · Prise
- **Décision** : on applique la valeur du document 09 quand il est plus strict : dépôt de fichier 8 Mo (et non 10 Mo, M06-01), formats JPEG, PNG, WebP, PDF ; envois de code 3 / 15 min et 10 / 24 h (et non 3 / heure, M01-07) ; renvoi de code après 60 s (et non 30 s, doc 03) ; TOTP pour le Vérificateur. Budget JavaScript initial : 150 Ko compressés (`CLAUDE.md`) plutôt que 170 Ko (doc 01 section 8).
- **Raison** : hiérarchie 09 > 01 > 03 ; la règle la plus stricte satisfait aussi la plus souple.

### D-012 · 02/12/2026 · Unicité d'une inscription active · Prise
- **Contexte** : doc 02 propose un index unique `(participant_id, categorie_id)`, RG-03 exige l'unicité par participant, **événement et session**.
- **Décision** : `event_id` dénormalisé dans `registrations` (cohérence garantie par contrainte) et index unique partiel `(participant_id, event_id, event_session_id)` hors statuts `expired`, `abandoned`, `cancelled`, `refunded` (`rejected` reste actif : le participant redépose). Quand l'événement n'a qu'une session, `event_session_id` pointe sur la session unique créée automatiquement.
- **Raison** : RG-03 prévaut ; l'index du doc 02 laisserait un participant s'inscrire deux fois au même événement dans deux catégories.
