"""Cahier des charges §13 : suivi des dépenses liées aux biens du
propriétaire — jamais mêlées aux loyers/paiements des locataires."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import extract
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.bien import Bien
from app.models.chambre import Chambre
from app.models.depense import Depense
from app.models.document import Document
from app.models.user import User
from app.schemas.depense import DepenseCreate, DepenseOut
from app.services import incident_service, intervention_service

router = APIRouter(prefix="/depenses", tags=["depenses"])


def _vers_depense_out(db: Session, depense: Depense) -> DepenseOut:
    nb_justificatifs = db.query(Document).filter(Document.depense_id == depense.id).count()
    return DepenseOut(
        id=depense.id,
        bien_id=depense.bien_id,
        bien_nom=depense.bien.nom,
        chambre_id=depense.chambre_id,
        chambre_numero=depense.chambre.numero if depense.chambre else None,
        categorie=depense.categorie,
        montant=depense.montant,
        date_depense=depense.date_depense,
        description=depense.description,
        date_creation=depense.date_creation,
        nb_justificatifs=nb_justificatifs,
        incident_id=depense.incident_id,
        incident_titre=depense.incident.titre if depense.incident else None,
        intervention_id=depense.intervention_id,
    )


def _get_bien_du_proprietaire(db: Session, bien_id: int, proprietaire_id: int) -> Bien:
    bien = db.query(Bien).filter(Bien.id == bien_id, Bien.proprietaire_id == proprietaire_id).first()
    if not bien:
        raise HTTPException(status_code=404, detail="Bien introuvable.")
    return bien


def get_depense_accessible(db: Session, depense_id: int, proprietaire_id: int) -> Depense:
    depense = db.query(Depense).filter(Depense.id == depense_id, Depense.proprietaire_id == proprietaire_id).first()
    if not depense:
        raise HTTPException(status_code=404, detail="Dépense introuvable.")
    return depense


@router.post("", response_model=DepenseOut, status_code=201)
def creer_depense(
    payload: DepenseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    bien = _get_bien_du_proprietaire(db, payload.bien_id, current_user.id)
    if payload.chambre_id is not None:
        chambre = db.query(Chambre).filter(Chambre.id == payload.chambre_id, Chambre.bien_id == bien.id).first()
        if not chambre:
            raise HTTPException(status_code=404, detail="Chambre introuvable pour ce bien.")

    incident = None
    if payload.incident_id is not None:
        incident = incident_service.get_incident_accessible(db, payload.incident_id, current_user)
    if payload.intervention_id is not None:
        intervention = intervention_service.get_intervention_accessible(db, payload.intervention_id, current_user.id)
        if incident is not None and intervention.incident_id != incident.id:
            raise HTTPException(status_code=400, detail="Cette intervention n'appartient pas à cet incident.")

    depense = Depense(
        bien_id=bien.id,
        chambre_id=payload.chambre_id,
        proprietaire_id=current_user.id,
        categorie=payload.categorie,
        montant=payload.montant,
        date_depense=payload.date_depense,
        description=payload.description,
        incident_id=payload.incident_id,
        intervention_id=payload.intervention_id,
    )
    db.add(depense)
    db.commit()
    db.refresh(depense)

    if incident is not None:
        incident_service.log_evenement(db, incident, "depense", f"Dépense ajoutée — {payload.montant} €")

    return _vers_depense_out(db, depense)


@router.get("", response_model=list[DepenseOut])
def lister_mes_depenses(
    annee: int | None = None,
    mois: int | None = None,
    bien_id: int | None = None,
    categorie: str | None = None,
    incident_id: int | None = None,
    intervention_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    query = db.query(Depense).filter(Depense.proprietaire_id == current_user.id)
    if annee is not None:
        query = query.filter(extract("year", Depense.date_depense) == annee)
    if mois is not None:
        query = query.filter(extract("month", Depense.date_depense) == mois)
    if bien_id is not None:
        query = query.filter(Depense.bien_id == bien_id)
    if categorie:
        query = query.filter(Depense.categorie == categorie)
    if incident_id is not None:
        query = query.filter(Depense.incident_id == incident_id)
    if intervention_id is not None:
        query = query.filter(Depense.intervention_id == intervention_id)
    depenses = query.order_by(Depense.date_depense.desc()).all()
    return [_vers_depense_out(db, d) for d in depenses]


@router.delete("/{depense_id}", status_code=204)
def supprimer_depense(
    depense_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    depense = get_depense_accessible(db, depense_id, current_user.id)
    db.delete(depense)
    db.commit()
