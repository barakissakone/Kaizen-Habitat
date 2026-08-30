"""Cahier des charges §16-17 : consultation/téléchargement/renvoi des reçus
PDF côté propriétaire. La génération elle-même est automatique (voir
paiement_service.enregistrer_paiement) — aucune route « générer » ici."""
import io

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import extract
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.chambre import Chambre
from app.models.echeance_loyer import EcheanceLoyer
from app.models.recu import Recu
from app.models.user import User
from app.schemas.recu import RecuOut
from app.services import recu_service
from app.services.locataire_service import get_locataire_du_proprietaire
from app.services.storage_service import download_bytes

router = APIRouter(prefix="/recus", tags=["recus"])


def _vers_recu_out(recu: Recu) -> RecuOut:
    return RecuOut(
        id=recu.id,
        numero_unique=recu.numero_unique,
        paiement_id=recu.paiement_id,
        locataire_id=recu.locataire_id,
        locataire_nom=recu.locataire.nom,
        locataire_prenom=recu.locataire.prenom,
        bien_nom=recu.echeance.chambre.bien.nom,
        chambre_numero=recu.echeance.chambre.numero,
        periode=recu.periode,
        montant_loyer=recu.montant_loyer,
        montant_charges=recu.montant_charges,
        montant_paye=recu.montant_paye,
        montant_restant=recu.montant_restant,
        date_paiement=recu.paiement.date_paiement,
        mode_paiement=recu.paiement.mode_paiement.value,
        statut_envoi=recu.statut_envoi,
        date_generation=recu.date_generation,
        date_envoi=recu.date_envoi,
    )


def _get_recu_du_proprietaire(db: Session, recu_id: int, proprietaire_id: int) -> Recu:
    recu = db.query(Recu).filter(Recu.id == recu_id, Recu.proprietaire_id == proprietaire_id).first()
    if not recu:
        raise HTTPException(status_code=404, detail="Reçu introuvable.")
    return recu


@router.get("", response_model=list[RecuOut])
def lister_mes_recus(
    annee: int | None = None,
    mois: int | None = None,
    bien_id: int | None = None,
    chambre_id: int | None = None,
    locataire_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§11 : tous les reçus du propriétaire, filtrables par année/mois/bien/chambre/locataire."""
    query = db.query(Recu).filter(Recu.proprietaire_id == current_user.id)
    if annee is not None:
        query = query.filter(extract("year", Recu.periode) == annee)
    if mois is not None:
        query = query.filter(extract("month", Recu.periode) == mois)
    if locataire_id is not None:
        query = query.filter(Recu.locataire_id == locataire_id)
    if chambre_id is not None or bien_id is not None:
        query = query.join(EcheanceLoyer, Recu.echeance_id == EcheanceLoyer.id)
        if chambre_id is not None:
            query = query.filter(EcheanceLoyer.chambre_id == chambre_id)
        if bien_id is not None:
            query = query.join(Chambre, EcheanceLoyer.chambre_id == Chambre.id).filter(Chambre.bien_id == bien_id)
    recus = query.order_by(Recu.periode.desc()).all()
    return [_vers_recu_out(r) for r in recus]


@router.get("/locataires/{locataire_id}", response_model=list[RecuOut])
def lister_recus_locataire(
    locataire_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§17 : Propriétaire → Locataire → Reçus."""
    get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    recus = (
        db.query(Recu)
        .filter(Recu.locataire_id == locataire_id, Recu.proprietaire_id == current_user.id)
        .order_by(Recu.periode.desc())
        .all()
    )
    return [_vers_recu_out(r) for r in recus]


@router.get("/{recu_id}/telecharger")
def telecharger_recu(
    recu_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    recu = _get_recu_du_proprietaire(db, recu_id, current_user.id)
    if not recu.chemin_pdf:
        raise HTTPException(status_code=404, detail="Reçu introuvable.")

    data = download_bytes(recu.chemin_pdf)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disposition}; filename="{recu.numero_unique}.pdf"'},
    )


@router.post("/{recu_id}/renvoyer", response_model=RecuOut)
def renvoyer_recu(
    recu_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§16 : renvoi manuel — notamment après un statut FAILED, mais possible
    à tout moment (ex. le locataire dit ne pas avoir reçu l'e-mail)."""
    recu = _get_recu_du_proprietaire(db, recu_id, current_user.id)
    recu = recu_service.renvoyer_recu(db, recu)
    return _vers_recu_out(recu)
