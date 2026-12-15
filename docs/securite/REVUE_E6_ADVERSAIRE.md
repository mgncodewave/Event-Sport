# Revue de sécurité adverse, lot E1 (E6)

Périmètre : migrations `20261215090000` (notifications), `20261216090000` (paiements manuels), `20261217090000` (e-mail du personnel) et leurs routes. Lecture du code et des droits, sans attaque en conditions réelles. Aucune faille élevée ou moyenne trouvée.

## Vérifié

- **Droits SQL** : chaque fonction `public` exposée révoque `public` et `anon`, puis ne donne `execute` qu'au rôle utile (`authenticated` pour les actions de l'utilisateur, `service_role` pour les tâches planifiées, `notify_profile`, l'enregistrement d'une preuve et `verify_receipt`). Les fonctions `private.*` ne sont pas exposées. Toutes les fonctions `security definer` fixent `search_path = ''`.
- **RLS** activée sur `notification_channel_preferences`, `payment_methods`, `payment_proofs`, `staff_email_grace` ; lecture limitée au propriétaire ou au personnel de l'événement.
- **Validation d'un organisateur** : réservée à l'administrateur de la plateforme, refus de sa propre demande, refus si l'adresse n'est pas vérifiée, motif obligatoire au refus.
- **Preuves de paiement** : type reconnu par les octets (JPEG, PNG, WebP, pas par l'extension), 1 Mo maximum, nom aléatoire, seau privé, propriété du paiement vérifiée par la RLS avant l'envoi.
- **Tâches planifiées** : les 5 routes comparent `Bearer CRON_SECRET` en temps constant ; 401 sinon.
- **E-mails** : tous les textes variables passent par `escapeHtml`, y compris le lien et le bouton.

## Points faibles (faibles)

1. (Corrigé en E6) La comparaison du secret des tâches planifiées était recopiée dans 3 routes ; elles utilisent maintenant `isCronAuthorized`.
2. Les migrations E1 à E3 ne sont pas encore appliquées à la base hébergée ; les réglages Supabase (confirmation d'e-mail, crochet d'e-mail) sont à faire par Richard (D-140). Tant que ce n'est pas fait, la vérification d'e-mail n'est pas imposée en ligne.
3. Une clé service_role a transité par le chat (consigné en mémoire du projet) : à régénérer.

## Non couvert

Test d'intrusion réel, limitation de débit sous charge, revue des dépendances au-delà de `pnpm audit` en CI.
