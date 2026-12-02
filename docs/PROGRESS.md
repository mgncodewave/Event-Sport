# Avancement du MVP Event Sport

Dernière mise à jour : 2 décembre 2026 (fin de la phase 00, lancement).
Phase en cours : **00 terminée, en attente de validation de Richard (ARRÊT 00)**. Prochaine phase : P01 Fondations.

## Tableau des phases

| Phase | Contenu | Release | Statut | Date | Points ouverts |
|---|---|---|---|---|---|
| 00 | Lancement : lecture, plan, décisions | — | Terminé (ARRÊT) | 02/12/2026 | Questions Q1 à Q20 de `PLAN.md` section 3 |
| P01 | Fondations (projet, design system, base, audit, en-têtes, CI) | R1 | À faire | | Dépôt GitHub, Supabase local ou projet de dev (Q16, Q17) |
| P02 | Comptes, authentification, rôles | R1 | À faire | | Fournisseur SMS (mock en attendant), préfixes diaspora (Q12) |
| P03 | Événements, back-office de création (S20) | R1 | À faire | | Multi-sessions Weekend Cup (Q3) |
| P04 | Vitrine publique (S01 à S03) | R1 | À faire | | Photos, logos partenaires, textes réels |
| P05 | Inscription adulte et mineur, réservation | R1 | À faire | | Définition de l'âge (Q1), ordre documents / paiement (Q4) |
| P06 | Documents et vérification d'âge (S11, S13, S14) | R1 | À faire | | Textes juridiques à relire ; X1 périmètre R1 |
| P07 | Paiement Mobile Money (mock), espèces, rapprochement | R2 | À faire | | Agrégateur non choisi, société non formalisée (bloquant pour le réel, pas pour le mock) |
| P08 | Billets QR et espace participant (S09, S10) | R2 | À faire | | |
| P09 | Accueil hors ligne (S21, S22) | R2 | À faire | | Test sur vrais téléphones (ARRÊT obligatoire) |
| P10 | Notifications SMS et e-mail | R2 | À faire | | Nom d'expéditeur SMS, adresse d'envoi |
| P11 | Tableau de bord, participants, exports, risques, admin, audit | R2 | À faire | | X1 et X2 périmètre R2 |
| P12 | Qualité, sécurité, mise en production | — | À faire | | Test d'intrusion externe, relecture juridique |

## Fait

- Dépôt initialisé : `CLAUDE.md`, documents de conception dans `docs/conception/`, maquette dans `docs/maquette/`, prompts découpés dans `docs/prompts/`.
- Lecture des documents 01, 02, 03 (design system, écrans), 05 (structure), 07, 08 (sections 2 à 6), 09 (sections 1, 5, 6, 7.3 à 8.2).
- `docs/DECISIONS.md` (12 décisions initiales) et `docs/PLAN.md` (découpage, 26 incohérences, 20 questions).

## Reste à faire

Tout le développement (P01 à P12). Aucun code applicatif n'a été écrit, conformément au prompt 00.

## Points bloquants

- Aucun bloquant pour démarrer P01 à P06 (R1).
- Paiement réel bloqué tant que la société n'est pas formalisée (RCCM, NIF) et l'agrégateur non choisi : le MVP se construit sur le `MockProvider`.

## Questions pour Richard

Voir `docs/PLAN.md`, section 3. Les cinq plus urgentes : Q1 (définition de l'âge), Q3 (multi-sessions pour la Weekend Cup), Q4 (documents avant ou après paiement), Q16 (dépôt GitHub), Q17 (Docker ou projet Supabase de développement).

## Commandes pour reprendre

```
claude
> Lis docs/prompts/X3_Reprise_de_session.md et exécute-le.
```
Après validation de l'ARRÊT 00 : `> Lis docs/prompts/P01_Fondations.md et exécute-le.`
