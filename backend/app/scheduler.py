"""Notifications & Automatisations §12 : architecture de tâches planifiées.

Pas de Celery/RQ dans ce projet (un seul conteneur backend, pas de flotte de
workers) — APScheduler suffit et reste la solution la plus simple pour
exécuter périodiquement les quatre vérifications de verification_service.py
dans le même processus que l'API.

Redis (déjà présent, jusqu'ici seulement utilisé par le rate-limiting) sert
ici de verrou distribué : évite que deux exécutions du même job se
chevauchent (utile si le conteneur redémarre pendant qu'un job tourne, ou en
cas de scaling horizontal futur). Ce verrou est une protection contre le
chevauchement, PAS le mécanisme anti-duplication des notifications
elles-mêmes — celui-ci reste `Notification.cle_dedup`, vérifié en base par
notification_service.notifier(), donc même un chevauchement accidentel ne
produirait jamais de notification en double."""
import logging
from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.background import BackgroundScheduler

from app.database import SessionLocal
from app.redis_client import redis_client
from app.services import verification_service

logger = logging.getLogger("kaizen_habitat.scheduler")

INTERVALLE_MINUTES = 60
VERROU_TTL_SECONDES = 55 * 60
DELAI_PREMIERE_EXECUTION_SECONDES = 30

_JOBS = {
    "verifier_loyers": verification_service.verifier_loyers,
    "verifier_factures": verification_service.verifier_factures,
    "verifier_comptes_locataires": verification_service.verifier_comptes_locataires,
    "verifier_contrats_echeance": verification_service.verifier_contrats_echeance,
}

_scheduler: BackgroundScheduler | None = None


def _executer_avec_verrou(nom: str, fonction) -> None:
    cle_verrou = f"kaizenloc:scheduler:lock:{nom}"
    try:
        acquis = redis_client.set(cle_verrou, "1", nx=True, ex=VERROU_TTL_SECONDES)
    except Exception:
        # Redis indisponible : on ne bloque jamais l'automatisation pour
        # autant (même logique « fail open » que app/services/rate_limit.py).
        acquis = True

    if not acquis:
        return

    db = SessionLocal()
    try:
        resultat = fonction(db)
        logger.info("scheduler: %s -> %s", nom, resultat)
    except Exception:
        logger.exception("scheduler: échec du job %s", nom)
    finally:
        db.close()
        try:
            redis_client.delete(cle_verrou)
        except Exception:
            pass


def start() -> None:
    global _scheduler
    if _scheduler is not None:
        return

    _scheduler = BackgroundScheduler(timezone="UTC")
    premiere_execution = datetime.now(timezone.utc) + timedelta(seconds=DELAI_PREMIERE_EXECUTION_SECONDES)
    for nom, fonction in _JOBS.items():
        _scheduler.add_job(
            _executer_avec_verrou,
            args=[nom, fonction],
            id=nom,
            trigger="interval",
            minutes=INTERVALLE_MINUTES,
            next_run_time=premiere_execution,
        )
    _scheduler.start()


def stop() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
