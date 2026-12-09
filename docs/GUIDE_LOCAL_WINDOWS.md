# Lancer Event Sport sur votre PC Windows (avec Docker)

But : voir la plateforme dans votre navigateur, avec une vraie base de données locale. Tout reste sur votre PC : aucun SMS réel, aucun paiement réel, aucune donnée en ligne.

Durée : 30 à 45 minutes la première fois (surtout des téléchargements), 1 minute ensuite.

> Cette procédure reproduit ce que la CI GitHub fait à chaque livraison (job « E2E with local Supabase », vert). Elle n'a pas pu être exécutée sur Windows depuis l'environnement de Claude (pas de Docker). Si une étape échoue, copiez le message d'erreur et envoyez-le : la correction est rapide.

## 1. Prérequis (une seule fois)

| Outil | Pourquoi | Installation |
|---|---|---|
| **Docker Desktop** (moteur WSL 2) | fait tourner Supabase en local | https://www.docker.com/products/docker-desktop. Gratuit pour une petite entreprise. Au premier lancement, acceptez l'installation de WSL 2 et redémarrez si demandé. Activez la virtualisation dans le BIOS si Docker s'en plaint. |
| **Node.js 22 LTS** | exécute l'application | https://nodejs.org (version 22.x) |
| **Git pour Windows** | récupère le code | https://git-scm.com/download/win |
| **pnpm 10.28** | gestionnaire de paquets du projet | Dans un terminal : `corepack enable` (terminal « en tant qu'administrateur »), ou `npm install -g pnpm@10.28.0` |

Vérifiez dans un terminal (PowerShell ou Invite de commandes) :

```
docker --version
node --version     (v22 ou plus)
git --version
pnpm --version     (10.28.0)
```

Mémoire : prévoyez 8 Go de RAM au minimum. Dans Docker Desktop, Settings, Resources, limitez la mémoire à 4 Go si le PC ralentit. Aucune carte graphique n'est nécessaire.

Connexion : le premier `pnpm db:start` télécharge environ 1,5 à 2 Go d'images Docker. Faites-le une fois, sur une bonne connexion. Ensuite tout fonctionne hors ligne.

Si PowerShell refuse d'exécuter `pnpm` (« l'exécution de scripts est désactivée ») : utilisez l'Invite de commandes, ou exécutez une fois `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## 2. Récupérer le code (une seule fois)

```
git clone https://github.com/mgncodewave/Event-Sport.git
cd Event-Sport
pnpm install
```

`git clone` demande votre connexion GitHub (dépôt privé). La branche `main` contient le travail déjà fusionné (comptes, connexion, événements). Pour mettre à jour plus tard : `git pull`. Pour essayer une branche en cours de revue : `git fetch` puis `git checkout nom-de-la-branche`.

## 3. Démarrer (chaque fois)

Lancez **Docker Desktop** et attendez que l'icône soit verte (« Engine running »). Puis, dans le dossier `Event-Sport` :

```
pnpm db:start        (1re fois : téléchargements, patience)
pnpm db:reset        (crée les tables et les événements d'exemple)
pnpm dev:env         (écrit le fichier .env.local avec les clés locales)
pnpm dev             (démarre le site)
```

Ouvrez **http://127.0.0.1:3000** dans Chrome.

Windows affiche peut-être une fenêtre du pare-feu pour « Node.js » : cochez **Réseaux privés** puis « Autoriser ». C'est nécessaire pour que Supabase (dans Docker) puisse appeler le site afin d'envoyer les codes SMS fictifs.

Pour arrêter : `Ctrl+C` dans le terminal du site, puis `pnpm db:stop`. Les fois suivantes, seuls `pnpm db:start` et `pnpm dev` sont nécessaires (`db:reset` efface et recrée les données : à faire seulement pour repartir de zéro).

## 4. Se connecter comme participant (code SMS fictif)

1. Ouvrez http://127.0.0.1:3000/connexion
2. Saisissez un numéro à 8 chiffres inventé, par exemple `62 00 00 01`, puis « Recevoir mon code ».
3. Aucun SMS n'est envoyé. Le code se lit ici : **http://127.0.0.1:3000/api/dev/sms?phone=62000001** (remplacez par votre numéro). Copiez le code à 6 chiffres de la page JSON.
4. Saisissez le code : vous arrivez sur le profil (S05).

## 5. Se connecter comme personnel (gestionnaire d'événement)

1. Dans un second terminal, dossier `Event-Sport` : `pnpm dev:staff`
   Il crée le compte `gestionnaire@exemple.test` (rôle gestionnaire de l'organisation « Exemple : Organisation Events Sporting ») et affiche un mot de passe aléatoire. Notez-le : il n'est affiché qu'une fois (relancer la commande ne le change pas).
   Autres rôles : `pnpm dev:staff --role platform_admin --email admin@exemple.test`
2. Ouvrez http://127.0.0.1:3000/staff/connexion, saisissez l'e-mail et le mot de passe.
3. Au premier passage, un **QR code** apparaît : scannez-le avec Google Authenticator ou Microsoft Authenticator sur votre téléphone, puis saisissez le code à 6 chiffres.
   Sans application : copiez la clé affichée sous le QR code et exécutez `pnpm dev:totp VOTRE_CLE` pour obtenir le code (valable 30 secondes).
4. Notez les **codes de secours** affichés (inutiles en local, mais c'est le comportement réel).
5. Vous arrivez sur l'espace du personnel : http://127.0.0.1:3000/staff. La gestion des événements est sur http://127.0.0.1:3000/staff/evenements (livrée avec P03).

## 6. Voir les données : Supabase Studio

http://127.0.0.1:54323 : tables, utilisateurs, requêtes SQL. Les événements d'exemple y sont (table `events`). Ne modifiez pas la base d'un projet en ligne depuis ici : cette adresse est la base locale uniquement.

## 7. Problèmes fréquents

| Symptôme | Cause probable | Solution |
|---|---|---|
| `Cannot connect to the Docker daemon` / « Supabase ne répond pas » | Docker Desktop n'est pas lancé | Lancez Docker Desktop, attendez l'icône verte, recommencez |
| `port is already allocated` | une autre base utilise 54321 ou 54322 | `pnpm db:stop`, fermez l'autre outil, relancez |
| Le code SMS n'arrive jamais sur la page `/api/dev/sms` | Supabase n'arrive pas à appeler le site | Pare-feu : autorisez Node.js sur les réseaux privés ; le site doit tourner sur le port 3000 ; `pnpm db:stop` puis `pnpm db:start` |
| « Variable d'environnement manquante » au démarrage | `.env.local` absent | `pnpm dev:env` (Supabase doit tourner) ; `pnpm dev:env --force` pour le réécrire |
| Port 3000 occupé | autre programme | Fermez-le : le port 3000 est imposé par la configuration locale de Supabase |
| `pnpm db:reset` échoue au milieu | base en cours de démarrage | attendez 30 s et relancez |
| Messages avec « CRLF » ou fichiers modifiés sans raison | conversion de fin de ligne par Git | Le dépôt impose déjà LF (`.gitattributes`) ; sinon `git config core.autocrlf false` |

## 8. Ce qui est factice, par conception

- Les codes SMS, e-mails et paiements sont en mode `mock` : rien ne sort de votre PC.
- Les clés de `.env.local` sont celles de la base locale. Le fichier est ignoré par Git. Ne le copiez jamais en ligne.
- Les événements « Exemple » sont des données de démonstration (`supabase/seed.sql`), jamais appliquées en production.
