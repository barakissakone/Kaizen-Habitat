"""Cahier des charges §15/§25 + refonte Incidents & Interventions : signalement
d'incident par le locataire, suivi par le propriétaire, notifications liées
aux changements de statut/priorité, historique append-only, archivage."""
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.incident import (
    CategorieIncidentEnum,
    Incident,
    IncidentCommentaire,
    IncidentEvenement,
    PrioriteIncidentEnum,
    StatutIncidentEnum,
)
from app.models.user import RoleEnum, User
from app.services import email_service, notification_service


def get_incident_accessible(db: Session, incident_id: int, current_user: User) -> Incident:
    """Un locataire ne voit que SES incidents, un propriétaire que ceux de
    SES biens — jamais 403 (qui confirmerait l'existence de la ressource
    pour un tiers), toujours 404. Fonctionne aussi pour un incident archivé
    (§16 : reste consultable, seule la liste active le masque)."""
    query = db.query(Incident).filter(Incident.id == incident_id)
    if current_user.role == RoleEnum.proprietaire:
        query = query.filter(Incident.proprietaire_id == current_user.id)
    else:
        query = query.filter(Incident.locataire_id == current_user.id)
    incident = query.first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident introuvable.")
    return incident


def log_evenement(db: Session, incident: Incident, type_: str, libelle: str) -> None:
    db.add(IncidentEvenement(incident_id=incident.id, type=type_, libelle=libelle))
    db.commit()


_MESSAGES_STATUT = {
    StatutIncidentEnum.pris_en_charge: "a été pris en charge",
    StatutIncidentEnum.en_cours: "est en cours de traitement",
    StatutIncidentEnum.resolu: "a été résolu",
}


def signaler_incident(
    db: Session,
    *,
    locataire: User,
    categorie: CategorieIncidentEnum,
    priorite: PrioriteIncidentEnum,
    titre: str,
    description: str | None,
) -> Incident:
    chambre = locataire.chambre
    incident = Incident(
        chambre_id=chambre.id,
        locataire_id=locataire.id,
        proprietaire_id=chambre.bien.proprietaire_id,
        categorie=categorie,
        priorite=priorite,
        titre=titre,
        description=description,
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)

    log_evenement(db, incident, "creation", f"Incident signalé — {titre} ({priorite.value})")

    notification_service.notifier(
        db,
        user_id=incident.proprietaire_id,
        type="incident",
        titre=f"Nouveau problème signalé — {chambre.bien.nom}",
        message=f"{locataire.prenom} {locataire.nom} (chambre {chambre.numero}) : {titre}",
        lien="/proprietaire/incidents",
        cle_dedup=f"incident_nouveau:{incident.id}",
    )

    if priorite == PrioriteIncidentEnum.urgente:
        # §9 : un incident URGENTE prévient le propriétaire immédiatement,
        # in-app ET par e-mail — distinct de la notification "nouveau
        # problème" ci-dessus (deux clés de déduplication différentes, donc
        # les deux lignes coexistent volontairement).
        proprietaire = incident.proprietaire
        notification_service.notifier(
            db,
            user_id=incident.proprietaire_id,
            type="incident_urgent",
            titre="🔴 Incident urgent",
            message=f"{titre} signalé — {chambre.bien.nom}, chambre {chambre.numero}.",
            lien="/proprietaire/incidents",
            cle_dedup=f"incident_urgent:{incident.id}",
            categorie="incidents",
            email_fn=lambda: email_service.send_incident_urgent_email(
                to_email=proprietaire.email,
                to_name=f"{proprietaire.prenom} {proprietaire.nom}",
                titre_incident=titre,
                bien_nom=chambre.bien.nom,
                chambre_numero=chambre.numero,
            ),
        )

    return incident


def changer_statut(db: Session, incident: Incident, nouveau_statut: StatutIncidentEnum) -> Incident:
    incident.statut = nouveau_statut
    db.commit()
    db.refresh(incident)

    log_evenement(db, incident, "statut", f"Statut changé — {nouveau_statut.value}")

    libelle = _MESSAGES_STATUT.get(nouveau_statut)
    if libelle:
        notification_service.notifier(
            db,
            user_id=incident.locataire_id,
            type="incident",
            titre=f"Votre signalement « {incident.titre} » {libelle}",
            message=f"Statut actuel : {nouveau_statut.value}.",
            lien="/locataire/incidents",
            cle_dedup=f"incident_statut:{incident.id}:{nouveau_statut.value}",
        )
    return incident


def changer_priorite(db: Session, incident: Incident, nouvelle_priorite: PrioriteIncidentEnum) -> Incident:
    incident.priorite = nouvelle_priorite
    db.commit()
    db.refresh(incident)
    log_evenement(db, incident, "priorite", f"Priorité changée — {nouvelle_priorite.value}")
    return incident


def archiver_incident(db: Session, incident: Incident) -> Incident:
    """§16 : seul un incident résolu peut être archivé — archiver un incident
    encore actif masquerait un problème non traité."""
    if incident.statut != StatutIncidentEnum.resolu:
        raise HTTPException(status_code=400, detail="Seul un incident résolu peut être archivé.")
    if incident.archive_le is None:
        incident.archive_le = datetime.now(timezone.utc)
        db.commit()
        db.refresh(incident)
        log_evenement(db, incident, "archivage", "Incident archivé")
    return incident


def restaurer_incident(db: Session, incident: Incident) -> Incident:
    incident.archive_le = None
    db.commit()
    db.refresh(incident)
    log_evenement(db, incident, "archivage", "Incident restauré")
    return incident


def ajouter_commentaire(db: Session, incident: Incident, auteur: User, message: str) -> IncidentCommentaire:
    commentaire = IncidentCommentaire(incident_id=incident.id, auteur_id=auteur.id, message=message)
    db.add(commentaire)
    db.commit()
    db.refresh(commentaire)
    return commentaire
