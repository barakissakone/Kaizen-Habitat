"""Refonte Incidents & Interventions §7 : gestion d'une intervention par son
propre id (modification, changement de statut) — la création reste sous
/incidents/{id}/interventions (voir app/routers/incidents.py)."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.depense import Depense
from app.models.incident import Intervention
from app.models.user import User
from app.schemas.incident import InterventionOut, InterventionUpdate
from app.services import intervention_service

router = APIRouter(prefix="/interventions", tags=["interventions"])


def _vers_intervention_out(db: Session, intervention: Intervention) -> InterventionOut:
    nb_depenses = db.query(Depense).filter(Depense.intervention_id == intervention.id).count()
    return InterventionOut(
        id=intervention.id,
        incident_id=intervention.incident_id,
        prestataire=intervention.prestataire,
        date_prevue=intervention.date_prevue,
        description=intervention.description,
        statut=intervention.statut,
        date_creation=intervention.date_creation,
        date_maj=intervention.date_maj,
        nb_depenses=nb_depenses,
    )


@router.patch("/{intervention_id}", response_model=InterventionOut)
def modifier_intervention(
    intervention_id: int,
    payload: InterventionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    intervention = intervention_service.get_intervention_accessible(db, intervention_id, current_user.id)
    data = payload.model_dump(exclude_unset=True)
    intervention = intervention_service.modifier_intervention(
        db,
        intervention,
        prestataire=data.get("prestataire"),
        date_prevue=data.get("date_prevue"),
        description=data.get("description"),
        statut=data.get("statut"),
        champs_fournis=set(data.keys()),
    )
    return _vers_intervention_out(db, intervention)
