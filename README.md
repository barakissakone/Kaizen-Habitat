# Kaizen Habitat

Plateforme de gestion locative multi-biens (colocation par chambre), conforme
au cahier des charges (voir `docs/cahier-des-charges.md`).

## Stack

- **Frontend** : Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui
- **Backend** : FastAPI + Python
- **Base de données** : PostgreSQL
- **Cache / tâches** : Redis
- **Stockage documents** : S3 / MinIO
- **PDF** : Jinja2 + WeasyPrint
- **Conteneurisation** : Docker / docker-compose

## Démarrage rapide

```bash
docker compose up --build
```

- Frontend : http://localhost:3000
- Backend (API + docs Swagger) : http://localhost:8000/docs
- Console MinIO : http://localhost:9001

## Rôles

| Rôle | Création du compte | Accès |
|---|---|---|
| Administrateur | Compte de démarrage créé par script (`backend/app/scripts/seed_admin.py`) | Invite les propriétaires |
| Propriétaire | Créé par l'administrateur (code unique envoyé par e-mail) | Gère ses biens, chambres, locataires, contrats, paiements |
| Locataire | S'inscrit avec un code reçu du propriétaire | Consulte son contrat, ses paiements, ses reçus ; signale des incidents |

## État d'avancement

Implémenté dans ce scaffold initial :
- Authentification par rôle (JWT), inscription locataire par code
- Modèles Bien / Chambre + endpoints CRUD de base
- Système de génération de code unique (admin → propriétaire, propriétaire → locataire)
- Structure Next.js avec le design system Kaizen (palette, typographie)

À compléter (stubs présents, voir commentaires `# TODO cahier des charges §X`) :
- Contrats de bail (génération PDF)
- Paiements, paiements partiels, détection des retards
- Reçus PDF
- Incidents (workflow de statuts)
- Dépenses
- Notifications (email + in-app)
- Archivage mensuel/annuel
- Recherche globale
- Journal d'activité / audit
- Assistant data en langage naturel (section 36)
