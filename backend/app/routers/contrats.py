"""Cahier des charges §10 : génération/consultation/téléchargement/envoi des contrats PDF.

Génération et envoi sont deux actions strictement séparées : générer un
contrat n'envoie jamais rien au locataire. L'envoi est une action manuelle
et explicite du propriétaire (POST /contrats/{id}/envoyer).
"""
import io
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_locataire, require_proprietaire
from app.models.bien import Bien
from app.models.chambre import Chambre
from app.models.contrat import Contrat, StatutContratEnum
from app.models.user import User
from app.schemas.contrat import ContratCreate, ContratOut, MonContratOut
from app.services import contrat_service, email_service, notification_service
from app.services.storage_service import download_bytes, upload_bytes

router = APIRouter(prefix="/contrats", tags=["contrats"])


def _get_chambre_occupee(db: Session, chambre_id: int, proprietaire_id: int) -> Chambre:
    chambre = (
        db.query(Chambre)
        .join(Bien, Chambre.bien_id == Bien.id)
        .filter(Chambre.id == chambre_id, Bien.proprietaire_id == proprietaire_id)
        .first()
    )
    if not chambre:
        raise HTTPException(status_code=404, detail="Chambre introuvable.")
    if chambre.locataire is None:
        raise HTTPException(status_code=400, detail="Aucun locataire n'occupe cette chambre.")
    return chambre


def _get_contrat_du_proprietaire(db: Session, contrat_id: int, proprietaire_id: int) -> Contrat:
    contrat = (
        db.query(Contrat)
        .filter(Contrat.id == contrat_id, Contrat.proprietaire_id == proprietaire_id)
        .first()
    )
    if not contrat:
        raise HTTPException(status_code=404, detail="Contrat introuvable.")
    return contrat


@router.post("", response_model=ContratOut, status_code=201)
def creer_contrat(
    payload: ContratCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    chambre = _get_chambre_occupee(db, payload.chambre_id, current_user.id)
    bien = chambre.bien
    locataire = chambre.locataire
    date_debut = date.today()

    contrat = Contrat(
        chambre_id=chambre.id,
        locataire_id=locataire.id,
        proprietaire_id=current_user.id,
        date_debut=date_debut,
        montant_loyer=chambre.loyer_mensuel,
        montant_caution=chambre.caution,
        statut=StatutContratEnum.brouillon,
    )
    db.add(contrat)
    db.commit()
    db.refresh(contrat)

    pdf_bytes = contrat_service.generer_contrat_pdf(
        proprietaire=current_user, locataire=locataire, bien=bien, chambre=chambre, date_debut=date_debut
    )
    key = f"contrats/{contrat.id}.pdf"
    upload_bytes(key, pdf_bytes, "application/pdf")
    contrat.chemin_pdf = key
    contrat.statut = StatutContratEnum.genere
    db.commit()
    db.refresh(contrat)

    notification_service.notifier(
        db,
        user_id=current_user.id,
        type="contrat",
        titre=f"Contrat prêt à envoyer — {locataire.prenom} {locataire.nom}",
        message="Le contrat a été généré et est prêt à être envoyé au locataire.",
        lien="/proprietaire/locataires",
        cle_dedup=f"contrat_genere:{contrat.id}",
    )
    return contrat


@router.get("", response_model=list[ContratOut])
def lister_contrats(
    chambre_id: int | None = None,
    locataire_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§15 : locataire_id permet de retrouver les contrats d'un locataire
    archivé, dont chambre_id a été libéré (donc plus utilisable comme filtre)."""
    query = db.query(Contrat).filter(Contrat.proprietaire_id == current_user.id)
    if chambre_id is not None:
        query = query.filter(Contrat.chambre_id == chambre_id)
    if locataire_id is not None:
        query = query.filter(Contrat.locataire_id == locataire_id)
    return query.order_by(Contrat.date_creation.desc()).all()


@router.get("/{contrat_id}/telecharger")
def telecharger_contrat(
    contrat_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    contrat = _get_contrat_du_proprietaire(db, contrat_id, current_user.id)
    if not contrat.chemin_pdf:
        raise HTTPException(status_code=404, detail="Contrat introuvable.")

    data = download_bytes(contrat.chemin_pdf)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disposition}; filename="contrat-{contrat.id}.pdf"'},
    )


@router.post("/{contrat_id}/envoyer", response_model=ContratOut)
def envoyer_contrat(
    contrat_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Action manuelle et distincte de la génération : envoie le PDF déjà
    généré au locataire par e-mail. Ne régénère rien."""
    contrat = _get_contrat_du_proprietaire(db, contrat_id, current_user.id)
    if not contrat.chemin_pdf:
        raise HTTPException(status_code=400, detail="Le contrat doit d'abord être généré.")

    locataire = contrat.locataire
    pdf_bytes = download_bytes(contrat.chemin_pdf)
    email_service.send_contrat_email(
        to_email=locataire.email,
        to_name=f"{locataire.prenom} {locataire.nom}",
        proprietaire_name=f"{current_user.prenom} {current_user.nom}",
        pdf_bytes=pdf_bytes,
        filename=f"contrat-{contrat.id}.pdf",
    )

    contrat.date_envoi = datetime.now(timezone.utc)
    contrat.statut = StatutContratEnum.envoye
    db.commit()
    db.refresh(contrat)

    notification_service.notifier(
        db,
        user_id=locataire.id,
        type="contrat",
        titre="Votre contrat de bail a été transmis",
        message=f"{current_user.prenom} {current_user.nom} vous a envoyé votre contrat de bail.",
        lien="/locataire/contrat",
        cle_dedup=f"contrat_envoye:{contrat.id}",
    )
    return contrat


@router.post("/{contrat_id}/archiver", response_model=ContratOut)
def archiver_contrat(
    contrat_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§14 : archive une ancienne version — le PDF et l'historique restent conservés."""
    contrat = _get_contrat_du_proprietaire(db, contrat_id, current_user.id)
    contrat.statut = StatutContratEnum.archive
    db.commit()
    db.refresh(contrat)
    return contrat


_STATUTS_VISIBLES_LOCATAIRE = [StatutContratEnum.envoye, StatutContratEnum.archive]


@router.get("/moi", response_model=list[MonContratOut])
def mes_contrats(db: Session = Depends(get_db), current_user: User = Depends(require_locataire)):
    """Refonte espace locataire §10 : Mon contrat — le locataire consulte SES
    contrats, jamais ceux d'un autre, et jamais un brouillon non transmis
    (générer et envoyer restent deux actions distinctes côté propriétaire ;
    tant que ce n'est pas envoyé, le locataire ne doit rien voir)."""
    contrats = (
        db.query(Contrat)
        .filter(Contrat.locataire_id == current_user.id, Contrat.statut.in_(_STATUTS_VISIBLES_LOCATAIRE))
        .order_by(Contrat.date_creation.desc())
        .all()
    )
    return [
        MonContratOut(
            id=c.id,
            bien_nom=c.chambre.bien.nom,
            chambre_numero=c.chambre.numero,
            date_debut=c.date_debut,
            montant_loyer=c.montant_loyer,
            montant_charges=c.chambre.charges or 0,
            montant_caution=c.montant_caution,
            statut=c.statut,
            date_creation=c.date_creation,
            date_envoi=c.date_envoi,
        )
        for c in contrats
    ]


@router.get("/moi/{contrat_id}/telecharger")
def telecharger_mon_contrat(
    contrat_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_locataire),
):
    contrat = (
        db.query(Contrat)
        .filter(
            Contrat.id == contrat_id,
            Contrat.locataire_id == current_user.id,
            Contrat.statut.in_(_STATUTS_VISIBLES_LOCATAIRE),
        )
        .first()
    )
    if not contrat or not contrat.chemin_pdf:
        raise HTTPException(status_code=404, detail="Contrat introuvable.")

    data = download_bytes(contrat.chemin_pdf)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disposition}; filename="contrat-{contrat.id}.pdf"'},
    )
