import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app import scheduler
from app import models  # noqa: F401 (enregistre les modèles sur Base.metadata pour Alembic)
from app.routers import (
    auth,
    admin,
    proprietaires,
    biens,
    chambres,
    locataires,
    contrats,
    paiements,
    recus,
    incidents,
    interventions,
    depenses,
    factures,
    rentabilite,
    notifications,
    documents,
)

app = FastAPI(title="Kaizen Habitat API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(proprietaires.router)
app.include_router(biens.router)
app.include_router(chambres.router)
app.include_router(locataires.router)
app.include_router(contrats.router)
app.include_router(paiements.router)
app.include_router(recus.router)
app.include_router(incidents.router)
app.include_router(interventions.router)
app.include_router(depenses.router)
app.include_router(factures.router)
app.include_router(rentabilite.router)
app.include_router(notifications.router)
app.include_router(documents.router)


@app.on_event("startup")
def _demarrer_scheduler() -> None:
    # Jamais pendant les tests (TestClient déclenche startup/shutdown à
    # chaque test — 200+ fois par run de suite) : PYTEST_CURRENT_TEST est
    # posée par pytest lui-même dans l'environnement pendant toute
    # l'exécution des tests, aucune config supplémentaire nécessaire.
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    scheduler.start()


@app.on_event("shutdown")
def _arreter_scheduler() -> None:
    scheduler.stop()


@app.get("/health")
def health():
    return {"status": "ok"}
