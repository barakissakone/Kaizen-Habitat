"""Refonte Incidents & Interventions §7 : intervention d'un prestataire créée
par le propriétaire pour traiter un incident."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.incident import Incident, Intervention, StatutInterventionEnum
from app.services import incident_service, notification_service


def get_intervention_accessible(db: Session, intervention_id: int, proprietaire_id: int) -> Intervention:
    intervention = (
        db.query(Intervention)
        .filter(Intervention.id == intervention_id, Intervention.proprietaire_id == proprietaire_id)
        .first()
    )
    if not intervention:
        raise HTTPException(status_code=404, detail="Intervention introuvable.")
    return intervention


def creer_intervention(
    db: Session, *, incident: Incident, prestataire: str, date_prevue, description: str | None
) -> Intervention:
    intervention = Intervention(
        incident_id=incident.id,
        proprietaire_id=incident.proprietaire_id,
        prestataire=prestataire,
        date_prevue=date_prevue,
        description=description,
        statut=StatutInterventionEnum.planifiee if date_prevue else StatutInterventionEnum.a_planifier,
    )
    db.add(intervention)
    db.commit()
    db.refresh(intervention)

    libelle_date = f" — prévue le {date_prevue.strftime('%d/%m/%Y')}" if date_prevue else ""
    incident_service.log_evenement(
        db, incident, "intervention", f"Intervention programmée — {prestataire}{libelle_date}"
    )

    notification_service.notifier(
        db,
        user_id=incident.locataire_id,
        type="incident",
        titre=f"Intervention programmée — {incident.titre}",
        message=f"{prestataire}{libelle_date}.",
        lien="/locataire/incidents",
        cle_dedup=f"intervention_creee:{intervention.id}",
    )
    return intervention


def modifier_intervention(
    db: Session,
    intervention: Intervention,
    *,
    prestataire: str | None,
    date_prevue,
    description: str | None,
    statut: StatutInterventionEnum | None,
    champs_fournis: set[str],
) -> Intervention:
    if "prestataire" in champs_fournis and prestataire is not None:
        intervention.prestataire = prestataire
    if "date_prevue" in champs_fournis:
        intervention.date_prevue = date_prevue
    if "description" in champs_fournis:
        intervention.description = description
    if "statut" in champs_fournis and statut is not None:
        intervention.statut = statut
        db.commit()
        db.refresh(intervention)
        incident_service.log_evenement(
            db, intervention.incident, "intervention", f"Intervention — statut : {statut.value}"
        )
    db.commit()
    db.refresh(intervention)
    return intervention
