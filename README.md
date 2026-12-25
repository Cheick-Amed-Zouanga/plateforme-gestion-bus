# TERRASO — Plateforme de gestion de transport par bus

Plateforme **multi-compagnies (multi-tenant)** pour les compagnies de bus (Burkina Faso / Sénégal) :

| Qui | Quoi | Où |
|---|---|---|
| **Voyageurs** | Rechercher un trajet, réserver, payer, afficher son billet (QR code), contacter le SAV | App mobile Flutter |
| **Personnel des compagnies** (admin, chef de gare, réceptionniste, contrôleur, SAV, comptable…) | Gérer bus, lignes, trajets, tarifs, billets, employés, paiements, réclamations | Web React |
| **Super Admin plateforme** | Créer/gérer les compagnies, utilisateurs, rôles, permissions, journal d'audit | Web React |

Les trois parties parlent à une seule **API Django REST**.

---

## Architecture

```
 mobile/app_mobile (Flutter)        web/app_web (React + Vite)
          │                                   │
          └──────────── HTTP / JSON ──────────┘
                            │   JWT dans des cookies HttpOnly
                            ▼
                 backend (Django + DRF)  ──►  SQLite (db.sqlite3)
```

### Backend — `backend/`

- Django 6, Django REST Framework, SimpleJWT, django-cors-headers, OpenRouteService (calcul d'itinéraires), qrcode / python-barcode.
- Config : `backend/config/settings.py` et `backend/config/urls.py`.
- Apps (`backend/apps/`) :

| App | Rôle | Préfixe d'URL |
|---|---|---|
| `iam` | **Nouveau système** : utilisateurs (`CustomUser`), compagnies, gares, rôles, permissions, audit, auth JWT | `/api/iam/` |
| `accounts` | Ancien système de comptes (`ProfilEmploye`) + classe d'auth JWT par cookie | `/api/accounts/` |
| `transport` | Bus, lignes, trajets, tarifs | `/api/transport/` |
| `reservation_billets` | Réservations et billets (staff + client) | `/api/billets/`, `/api/client/` |
| `sav_aavis` | Service après-vente et avis | `/api/sav/`, `/api/client/sav/` |
| `paiements` | Paiements | *pas encore branché dans `urls.py`* |
| `suivis_temps_reel` | Suivi GPS temps réel | *pas encore branché* |
| `notification` | Notifications | *pas encore branché* |

Endpoints d'auth : `POST /api/iam/auth/login/`, `POST /api/iam/auth/refresh/`, `GET /api/iam/auth/me/`.

### Web — `web/app_web/`

- React 19, Vite 7, React Router 7, Tailwind CSS 4, composants shadcn/ui, Recharts. Mélange JSX / TSX.
- Routes : `src/app/router.jsx`. Client API : `src/services/api.ts`.
- Code par domaine dans `src/features/` (`iam`, `transport`, `rh`, `finances`, `support`, `settings`, et les anciens espaces `admin`, `chef`, `receptionniste`, `controleur`).

### Mobile — `mobile/app_mobile/`

- Flutter (Dart ≥ 3.9), Dio, flutter_secure_storage, shared_preferences, qr_flutter, Google Fonts.
- `lib/core/` (réseau, routeur, stockage, thème), `lib/features/` (auth, onboarding, home, search, booking, tickets, sav, profile, settings, help), `lib/shared/components/`.
- Client HTTP : `lib/core/network/api_client.dart`.

---

## Démarrage rapide

Prérequis : Python 3.12+, Node 20+, Flutter 3.9+.

### 1. Backend (http://localhost:8000)

```bash
cd backend
python -m venv venv
venv\Scripts\activate            # Windows  (Linux/macOS : source venv/bin/activate)
pip install -r requirements.txt

cp .env.example .env              # OBLIGATOIRE : sans SECRET_KEY, Django refuse de démarrer
python manage.py migrate

# Données de test — dans CET ORDRE :
python manage.py seed_iam         # 1) permissions + rôles globaux
python manage.py seed_users       # 2) super admin, compagnies, gares, utilisateurs

python manage.py runserver
```

Variables de `backend/.env` :

| Variable | Rôle |
|---|---|
| `SECRET_KEY` | Obligatoire |
| `DEBUG` | `True` en dev (sert aussi les fichiers `media/`) |
| `ORS_API_KEY` | Clé OpenRouteService (calcul de distance/durée des lignes), optionnelle en dev |

### 2. Web (http://localhost:5173)

```bash
cd web/app_web
npm install
npm run dev
```

L'URL de l'API vient de `VITE_API_URL` (défaut : `http://localhost:8000/api`). Pour la changer, créer `web/app_web/.env` avec `VITE_API_URL=...`.

### 3. Mobile

```bash
cd mobile/app_mobile
flutter pub get
flutter run                                   # émulateur / appareil
flutter run -d chrome --web-port 5000         # version web (le port 5000 est autorisé par CORS)
```

L'hôte de l'API est choisi automatiquement : `10.0.2.2` sur émulateur Android, `127.0.0.1` ailleurs (`lib/core/network/api_client.dart`). **Sur un vrai téléphone**, il faut mettre l'IP locale du PC à cet endroit et l'ajouter à `ALLOWED_HOSTS` dans `settings.py`.

---

## Comptes de test (après `seed_users`)

> Comptes de **développement uniquement**, définis dans `backend/apps/iam/management/commands/seed_users.py`.

| Rôle | E-mail | Mot de passe |
|---|---|---|
| Super Admin plateforme (aucune compagnie) | `superadmin@platform.com` | `superadmin@2024` |
| Administrateur (compagnie) | `admin@<slug>.com` | `admin@2024` |
| Manager | `manager@<slug>.com` | `manager@2024` |
| Chef de gare | `chefgare@<slug>.com` | `chefgare@2024` |
| SAV | `sav@<slug>.com` | `sav@2024` |
| Contrôleur | `controleur@<slug>.com` | `controleur@2024` |
| Réceptionniste | `receptionniste@<slug>.com` | `reception@2024` |
| Comptable | `comptable@<slug>.com` | `comptable@2024` |

`<slug>` vaut : `dakar-transport`, `senegal-express`, `ndiaye-voyages`, `rakieta`, `tsr-voyageurs`, `staf-express`.
Exemple : `chefgare@rakieta.com` / `chefgare@2024`.

---

## À savoir avant de modifier le code

1. **Deux systèmes d'utilisateurs cohabitent.**
   - **Nouveau** : `apps.iam` (`AUTH_USER_MODEL = 'iam.CustomUser'`), rôles + permissions fines (`bus.read`, `iam.read`…), pages web `/dashboard/...` protégées par permission.
   - **Ancien** : `apps.accounts.ProfilEmploye` (champ `role`), utilisé par `reservation_billets`, `sav_aavis` et les pages web `/admin`, `/chef`, `/controleur`…
   - Le pont entre les deux est `_sync_profil_employe()` dans `seed_users.py`, qui crée le `ProfilEmploye` à partir du rôle IAM. Un utilisateur créé autrement n'a pas forcément de `ProfilEmploye`.
   - L'objectif est de tout migrer vers l'IAM.

2. **Multi-tenant** : `Company` → plusieurs `Gare` → utilisateurs. Les données d'une compagnie doivent être filtrées par `company` (middleware et filtres dans `apps/iam/middleware.py`, `filters.py`, `permissions.py`, `decorators.py`). Seul le Super Admin (sans compagnie) voit tout.

3. **L'auth JWT passe par des cookies**, pas par un header `Authorization`. La classe utilisée est `apps.accounts.authentication.JWTCookieAuthentication`. D'où `CORS_ALLOW_CREDENTIALS = True` et `CSRF_TRUSTED_ORIGINS` : un nouveau front sur un autre port doit être ajouté à `CORS_ALLOWED_ORIGINS` **et** `CSRF_TRUSTED_ORIGINS`. Access token : 15 min.

4. **Base de données** : SQLite en dev (`backend/db.sqlite3`). Penser à `makemigrations` + `migrate` après toute modification d'un `models.py`.

5. **Divers** : fuseau `Africa/Ouagadougou`, langue `fr-fr`, e-mails affichés dans la console en dev (codes de réinitialisation de mot de passe), cache en mémoire.

---

## Commandes utiles

```bash
# Backend
python manage.py test                 # tests (apps/*/tests.py, apps/iam/tests_api.py)
python manage.py createsuperuser      # accès à /admin Django

# Web
npm run lint
npm run build                         # sortie dans dist/

# Mobile
flutter analyze
flutter build apk
```

---

## Arborescence

```
backend/            API Django (config/, apps/, media/)
web/app_web/        Interface web React
mobile/app_mobile/  Application mobile Flutter
docs/               Documentation fonctionnelle (cas d'utilisation, diagrammes…)
shared/             Réservé aux contrats d'API / schémas communs (vide)
output/             Maquettes de design générées (auth, home)
```

---

## État du projet

**Fonctionnel** : IAM complet côté web (utilisateurs, rôles, permissions, audit, compagnies, gares), gestion transport (bus, lignes, trajets, tarifs, billets), employés, paiements et rapports côté web, parcours client mobile (inscription/connexion, recherche, réservation avec plan de sièges, billets QR, SAV).

**À faire** :
- brancher `paiements`, `suivis_temps_reel` et `notification` dans `config/urls.py` (suivi GPS, notifications, vrais paiements) ;
- page « Équipes » RH (actuellement « Coming soon ») ;
- finir la migration de l'ancien système (`ProfilEmploye`, pages `/admin`, `/chef`…) vers l'IAM ;
- passer à PostgreSQL et sortir les réglages de prod (`ALLOWED_HOSTS`, CORS) dans `.env`.

### Autres documents à la racine

Ce sont des **comptes rendus historiques** écrits pendant le développement. Ils peuvent être en retard sur le code : **le code fait foi**.

- `ARCHITECTURE.md`, `README_MULTITENANT_SAAS.md` : conception multi-tenant / RBAC
- `DEPLOYMENT_GUIDE.md` : pistes de déploiement
- `IMPLEMENTATION_PLAN.md`, `NEXT_STEPS.md`, `PHASE*_*.md` : journal des phases (en partie obsolète)
- `design-qa.md` : revue du design de l'écran d'authentification mobile
- `CLAUDE.md` : consignes pour l'assistant de code
