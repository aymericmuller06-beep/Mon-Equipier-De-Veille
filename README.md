# Mon équipier de veille

Application de veille : créez des espaces de veille, branchez-y des sources (Google Alerts, Google News, YouTube, Reddit, n'importe quel flux RSS), puis triez les articles collectés. Chaque article est un ticket que l'on valide ou refuse, avec des tags et une note pour garder la raison du choix. Le dashboard résume la veille en un coup d'œil.

- **Frontend** : React + Vite ([Frontend/](Frontend/README.md))
- **Backend** : API Flask + SQLite ([Backend/](Backend/README.md))

## Démarrer avec Docker

```bash
docker compose up --build -d
```

- Interface : <http://localhost:3000>
- API : <http://localhost:3000/api> (relayée par le nginx du frontend), ou <http://localhost:8000> depuis la machine elle-même

Aucune configuration n'est nécessaire en local. Pour changer un réglage, copiez `.env.example` en `.env` et adaptez-le.

Arrêter : `docker compose down`. Les données sont conservées dans `data/veille.db` (avec ses fichiers `veille.db-wal` et `veille.db-shm`), et les sauvegardes dans `data/backups/`.

Le frontend Docker est une version compilée : après une modification du code, reconstruisez-le avec `docker compose up --build -d frontend`. Pour un rechargement automatique pendant le développement, gardez le backend dans Docker et lancez le frontend avec `npm run dev` (voir ci-dessous).

## Démarrer en local (développement)

Backend (Python 3.12+) :

```bash
cd Backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
FLASK_DEBUG=1 python main.py
```

Frontend (Node 20+), dans un autre terminal :

```bash
cd Frontend
npm ci
npm run dev
```

L'interface est sur <http://localhost:5173>.

## Tests

Backend, depuis `Backend/` (avec le venv activé) :

```bash
pip install -r requirements-dev.txt
python -m pytest
```

Les tests utilisent une base jetable et n'accèdent jamais à Internet : les flux et les sites sont simulés.

Frontend, depuis `Frontend/` : `npm run lint` et `npm run build`.

La CI GitHub (`.github/workflows/ci.yml`) lance tout cela à chaque push sur `main` et à chaque pull request.

## Configuration du backend

| Variable | Par défaut | Rôle |
|---|---|---|
| `SYNC_INTERVAL_MINUTES` | `60` | Fréquence de synchronisation automatique des sources (`0` pour désactiver) |
| `REDDIT_MIN_INTERVAL_SECONDS` | `60` | Délai entre deux requêtes vers Reddit pendant la synchro automatique (Reddit refuse les requêtes trop rapprochées) |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Adresses autorisées à appeler l'API depuis un navigateur |
| `DATABASE_PATH` | `data/veille.db` | Emplacement de la base SQLite |
| `TRASH_RETENTION_DAYS` | `30` | Jours avant qu'un article de la corbeille soit supprimé définitivement (`0` pour désactiver) |
| `BACKUP_INTERVAL_HOURS` | `24` | Fréquence des sauvegardes automatiques de la base (`0` pour désactiver) |
| `BACKUP_KEEP` | `7` | Nombre de sauvegardes conservées (les plus anciennes sont supprimées) |
| `BACKUP_DIR` | `data/backups` | Dossier des sauvegardes (à côté de la base par défaut) |
| `FLASK_DEBUG` | désactivé | `1` pour le mode debug (uniquement en local) |

En Docker, ces variables se règlent dans le fichier `.env` à la racine (voir `.env.example`).

Côté frontend, l'interface appelle l'API sur sa propre adresse, sous `/api`. En Docker, le nginx du frontend relaie ces appels vers le backend ; avec `npm run dev`, c'est Vite qui le fait (vers `http://localhost:8000`). `VITE_API_URL` ne sert qu'à viser un backend à une autre adresse (voir `Frontend/.env.example`).

## Mise en production

Sur le serveur, il faut Docker et son plugin Compose, et un nginx installé sur la machine. Ce nginx reçoit les visiteurs en HTTPS et les relaie vers l'application :

```
Navigateur --HTTPS--> nginx de la VM --> conteneur frontend (127.0.0.1:3000) --/api--> conteneur backend
```

1. Faites pointer un nom de domaine vers l'IP publique du serveur. Ouvrez les ports 80 et 443 : Let's Encrypt a besoin du port 80 pour délivrer le certificat.
2. Lancez l'application (copiez d'abord `.env.example` en `.env` si vous voulez changer un réglage) :

   ```bash
   docker compose up -d --build
   ```

3. Installez nginx et certbot, puis activez la config fournie (remplacez d'abord `veille.example.com` par votre domaine dans le fichier) :

   ```bash
   sudo apt install nginx certbot python3-certbot-nginx
   sudo cp deploy/nginx-veille.conf /etc/nginx/sites-available/veille
   sudo ln -s /etc/nginx/sites-available/veille /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```

4. Activez le HTTPS. Certbot obtient le certificat, ajoute le port 443 et la redirection http → https dans la config, puis renouvelle le certificat automatiquement :

   ```bash
   sudo certbot --nginx -d veille.example.com
   ```

Les conteneurs n'écoutent que sur `127.0.0.1` : depuis l'extérieur, on passe forcément par le nginx de la VM.

**L'application n'a pas de comptes utilisateurs.** Toute personne qui atteint l'adresse peut tout faire, y compris vider la base. Avant la mise en ligne, activez le mot de passe partagé (`auth_basic`) prévu dans `deploy/nginx-veille.conf`.

Les conteneurs ont un healthcheck (`docker compose ps` affiche `healthy`), et leurs logs sont limités à 3 fichiers de 10 Mo chacun.

Mettre à jour l'application : `git pull && docker compose up -d --build`.

## Maintenance automatique

Au démarrage puis toutes les heures, le backend :

- supprime les articles restés dans la corbeille plus de `TRASH_RETENTION_DAYS` jours (comme « Vider la corbeille », ils ne seront pas réimportés) ;
- sauvegarde la base si la dernière sauvegarde date de plus de `BACKUP_INTERVAL_HOURS` heures. Les fichiers s'appellent `veille-AAAAMMJJ-HHMMSS.db` (heure UTC).

Les sauvegardes restent sur la même machine que la base : pensez à les copier ailleurs régulièrement.

### Restaurer une sauvegarde

```bash
docker compose stop backend
cp data/backups/veille-AAAAMMJJ-HHMMSS.db data/veille.db
rm -f data/veille.db-wal data/veille.db-shm   # indispensable : ces fichiers appartiennent à l'ancienne base
docker compose start backend
```

## Évolutions de la base

Le schéma est versionné (`PRAGMA user_version`). Pour le faire évoluer, ajoutez une fonction à la fin de la liste `MIGRATIONS` dans `Backend/database.py`. Elle s'appliquera une seule fois, au prochain démarrage. Ne modifiez jamais une migration déjà livrée.
