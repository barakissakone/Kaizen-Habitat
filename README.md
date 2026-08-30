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

## Tests

```bash
# Backend (pytest)
docker compose exec backend python -m pytest -q

# Frontend (TypeScript)
docker compose exec frontend npx tsc --noEmit

# Frontend (build de production)
docker compose exec frontend npm run build
```

> ⚠️ Ne jamais lancer `npm run build` dans le conteneur `frontend` sans le
> recréer juste après (`docker compose rm -fs frontend && docker compose up -d frontend`) :
> le build pollue le volume `.next` partagé avec `next dev` et casse le
> rendu en développement.

## État d'avancement

Implémenté :
- Authentification par rôle (JWT), invitations par code unique (admin → propriétaire, propriétaire → locataire)
- Espace propriétaire : biens, chambres, locataires (dossier d'entrée locative), archives
- Contrats de bail (génération et envoi PDF)
- Loyers, échéances, paiements (complets/partiels), reçus PDF — avec date de
  début de loyer par locataire (jamais d'impayé avant le début réel de facturation)
- Charges & Factures (récurrence, statuts, archivage)
- Dépenses
- Incidents & Interventions (workflow de statuts, priorités, historique)
- Espace locataire : loyers, reçus, contrat, documents, incidents, profil
- Notifications in-app + email (préférences par catégorie) et automatisations planifiées (rappels, retards)
- Pilotage & Rentabilité (indicateurs financiers, comparaison des biens, évolution, export CSV)

À venir :
- Calendrier & Échéances
- Recherche globale
- Journal d'activité / audit
- Assistant data en langage naturel (hors périmètre pour l'instant — voir cahier des charges §37)
