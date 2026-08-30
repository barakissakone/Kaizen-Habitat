from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.bien import Bien
from app.models.chambre import Chambre
from app.models.user import User
from app.schemas.chambre import ChambreCreate, ChambreOut
from app.services import loyer_service

router = APIRouter(prefix="/biens/{bien_id}/chambres", tags=["chambres"])


def _get_bien_du_proprietaire(db: Session, bien_id: int, proprietaire_id: int) -> Bien:
    bien = db.query(Bien).filter(Bien.id == bien_id, Bien.proprietaire_id == proprietaire_id).first()
    if not bien:
        raise HTTPException(status_code=404, detail="Bien introuvable.")
    return bien


@router.get("", response_model=list[ChambreOut])
def lister_chambres(
    bien_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§4 : chaque chambre affiche aussi la date d'entrée et le statut du
    paiement en cours du locataire actuel, pour comprendre le bien d'un coup d'œil."""
    _get_bien_du_proprietaire(db, bien_id, current_user.id)
    chambres = db.query(Chambre).filter(Chambre.bien_id == bien_id).order_by(Chambre.numero).all()
    aujourdhui = datetime.now(timezone.utc).date()

    result = []
    for ch in chambres:
        out = ChambreOut.model_validate(ch)
        if ch.locataire:
            out.locataire_nom = ch.locataire.nom
            out.locataire_prenom = ch.locataire.prenom
            out.locataire_date_entree = ch.locataire.date_entree
            echeance = loyer_service.obtenir_ou_creer_echeance(db, ch, aujourdhui.year, aujourdhui.month)
            if echeance:
                out.statut_paiement_actuel = echeance.statut.value
        result.append(out)
    return result


@router.post("", response_model=ChambreOut, status_code=201)
def ajouter_chambre(
    bien_id: int,
    payload: ChambreCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    _get_bien_du_proprietaire(db, bien_id, current_user.id)
    chambre = Chambre(**payload.model_dump(), bien_id=bien_id)
    db.add(chambre)
    db.commit()
    db.refresh(chambre)
    return chambre


@router.delete("/{chambre_id}", status_code=204)
def supprimer_chambre(
    bien_id: int,
    chambre_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    _get_bien_du_proprietaire(db, bien_id, current_user.id)
    chambre = db.query(Chambre).filter(Chambre.id == chambre_id, Chambre.bien_id == bien_id).first()
    if not chambre:
        raise HTTPException(status_code=404, detail="Chambre introuvable.")
    db.delete(chambre)
    db.commit()


# TODO : PATCH /{chambre_id} (édition, changement de statut manuel Libre <-> En travaux/Indisponible)
