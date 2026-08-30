"""Cahier des charges §15/§25 + refonte Incidents & Interventions.

RBAC : un locataire ne voit/ne commente que SES incidents ; un propriétaire
ne voit/ne gère que ceux des locataires de SES biens — jamais par simple ID
(toujours 404, jamais 403, pour ne pas confirmer l'existence d'une ressource)."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import extract
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_locataire, require_proprietaire, require_proprietaire_ou_locataire
from app.models.chambre import Chambre
from app.models.document import Document
from app.models.depense import Depense
from app.models.incident import Incident, Intervention
from app.models.user import User
from app.schemas.incident import (
    CommentaireCreate,
    CommentaireOut,
    EvenementOut,
    IncidentCreate,
    IncidentDetailOut,
    IncidentOut,
    InterventionCreate,
    InterventionOut,
    PrioriteIncidentUpdate,
    StatutIncidentUpdate,
)
from app.services import incident_service, intervention_service

router = APIRouter(prefix="/incidents", tags=["incidents"])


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


def _vers_incident_out(db: Session, incident: Incident) -> IncidentOut:
    nb_photos = db.query(Document).filter(Document.incident_id == incident.id).count()
    return IncidentOut(
        id=incident.id,
        categorie=incident.categorie,
        priorite=incident.priorite,
        titre=incident.titre,
        description=incident.description,
        statut=incident.statut,
        locataire_id=incident.locataire_id,
        locataire_nom=incident.locataire.nom,
        locataire_prenom=incident.locataire.prenom,
        bien_id=incident.chambre.bien_id,
        bien_nom=incident.chambre.bien.nom,
        chambre_id=incident.chambre_id,
        chambre_numero=incident.chambre.numero,
        date_creation=incident.date_creation,
        date_maj=incident.date_maj,
        archive_le=incident.archive_le,
        nb_commentaires=len(incident.commentaires),
        nb_photos=nb_photos,
        nb_interventions=len(incident.interventions),
    )


def _vers_incident_detail_out(db: Session, incident: Incident) -> IncidentDetailOut:
    base = _vers_incident_out(db, incident)
    commentaires = [
        CommentaireOut(
            id=c.id,
            auteur_id=c.auteur_id,
            auteur_nom=f"{c.auteur.prenom} {c.auteur.nom}",
            auteur_role=c.auteur.role.value,
            message=c.message,
            date_creation=c.date_creation,
        )
        for c in incident.commentaires
    ]
    interventions = [_vers_intervention_out(db, i) for i in incident.interventions]
    evenements = [
        EvenementOut(id=e.id, type=e.type, libelle=e.libelle, date_creation=e.date_creation)
        for e in incident.evenements
    ]
    return IncidentDetailOut(
        **base.model_dump(), commentaires=commentaires, interventions=interventions, evenements=evenements
    )


@router.post("", response_model=IncidentOut, status_code=201)
def signaler_incident(
    payload: IncidentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_locataire),
):
    if current_user.chambre is None:
        raise HTTPException(status_code=400, detail="Aucun logement n'est associé à votre compte.")
    incident = incident_service.signaler_incident(
        db,
        locataire=current_user,
        categorie=payload.categorie,
        priorite=payload.priorite,
        titre=payload.titre,
        description=payload.description,
    )
    return _vers_incident_out(db, incident)


@router.get("/moi", response_model=list[IncidentOut])
def mes_incidents(db: Session = Depends(get_db), current_user: User = Depends(require_locataire)):
    incidents = (
        db.query(Incident)
        .filter(Incident.locataire_id == current_user.id)
        .order_by(Incident.date_creation.desc())
        .all()
    )
    return [_vers_incident_out(db, i) for i in incidents]


def _appliquer_filtres(query, statut, priorite, locataire_id, bien_id, chambre_id, annee, mois, recherche):
    if statut:
        query = query.filter(Incident.statut == statut)
    if priorite:
        query = query.filter(Incident.priorite == priorite)
    if locataire_id:
        query = query.filter(Incident.locataire_id == locataire_id)
    if chambre_id:
        query = query.filter(Incident.chambre_id == chambre_id)
    if bien_id:
        query = query.join(Chambre, Incident.chambre_id == Chambre.id).filter(Chambre.bien_id == bien_id)
    if annee is not None:
        query = query.filter(extract("year", Incident.date_creation) == annee)
    if mois is not None:
        query = query.filter(extract("month", Incident.date_creation) == mois)
    if recherche:
        query = query.filter(Incident.titre.ilike(f"%{recherche}%"))
    return query


@router.get("", response_model=list[IncidentOut])
def lister_incidents(
    statut: str | None = None,
    priorite: str | None = None,
    locataire_id: int | None = None,
    bien_id: int | None = None,
    chambre_id: int | None = None,
    annee: int | None = None,
    mois: int | None = None,
    recherche: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§16/§17 : vue propriétaire, incidents actifs (non archivés) uniquement
    — voir /incidents/archives pour les incidents archivés."""
    query = db.query(Incident).filter(Incident.proprietaire_id == current_user.id, Incident.archive_le.is_(None))
    query = _appliquer_filtres(query, statut, priorite, locataire_id, bien_id, chambre_id, annee, mois, recherche)
    incidents = query.order_by(Incident.date_creation.desc()).all()
    return [_vers_incident_out(db, i) for i in incidents]


@router.get("/archives", response_model=list[IncidentOut])
def lister_incidents_archives(
    priorite: str | None = None,
    locataire_id: int | None = None,
    bien_id: int | None = None,
    chambre_id: int | None = None,
    annee: int | None = None,
    mois: int | None = None,
    recherche: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    query = db.query(Incident).filter(Incident.proprietaire_id == current_user.id, Incident.archive_le.isnot(None))
    query = _appliquer_filtres(query, None, priorite, locataire_id, bien_id, chambre_id, annee, mois, recherche)
    incidents = query.order_by(Incident.archive_le.desc()).all()
    return [_vers_incident_out(db, i) for i in incidents]


@router.get("/{incident_id}", response_model=IncidentDetailOut)
def voir_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire_ou_locataire),
):
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)
    return _vers_incident_detail_out(db, incident)


@router.post("/{incident_id}/statut", response_model=IncidentOut)
def changer_statut(
    incident_id: int,
    payload: StatutIncidentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)
    incident = incident_service.changer_statut(db, incident, payload.statut)
    return _vers_incident_out(db, incident)


@router.post("/{incident_id}/priorite", response_model=IncidentOut)
def changer_priorite(
    incident_id: int,
    payload: PrioriteIncidentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)
    incident = incident_service.changer_priorite(db, incident, payload.priorite)
    return _vers_incident_out(db, incident)


@router.post("/{incident_id}/archiver", response_model=IncidentOut)
def archiver_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)
    incident = incident_service.archiver_incident(db, incident)
    return _vers_incident_out(db, incident)


@router.post("/{incident_id}/restaurer", response_model=IncidentOut)
def restaurer_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)
    incident = incident_service.restaurer_incident(db, incident)
    return _vers_incident_out(db, incident)


@router.post("/{incident_id}/commentaires", response_model=CommentaireOut, status_code=201)
def ajouter_commentaire(
    incident_id: int,
    payload: CommentaireCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire_ou_locataire),
):
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)
    commentaire = incident_service.ajouter_commentaire(db, incident, current_user, payload.message)
    return CommentaireOut(
        id=commentaire.id,
        auteur_id=commentaire.auteur_id,
        auteur_nom=f"{current_user.prenom} {current_user.nom}",
        auteur_role=current_user.role.value,
        message=commentaire.message,
        date_creation=commentaire.date_creation,
    )


@router.post("/{incident_id}/interventions", response_model=InterventionOut, status_code=201)
def creer_intervention(
    incident_id: int,
    payload: InterventionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§7 : le propriétaire programme une intervention pour traiter l'incident."""
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)
    intervention = intervention_service.creer_intervention(
        db,
        incident=incident,
        prestataire=payload.prestataire,
        date_prevue=payload.date_prevue,
        description=payload.description,
    )
    return _vers_intervention_out(db, intervention)


@router.get("/{incident_id}/interventions", response_model=list[InterventionOut])
def lister_interventions(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire_ou_locataire),
):
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)
    return [_vers_intervention_out(db, i) for i in incident.interventions]
