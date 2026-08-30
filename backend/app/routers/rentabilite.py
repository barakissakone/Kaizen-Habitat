"""Refonte espace propriétaire — Rentabilité & pilotage financier.

Toute la logique de calcul vit dans app/services/rentabilite_service.py :
ce routeur ne fait que vérifier les permissions et orchestrer les appels.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.bien import Bien
from app.models.user import User
from app.schemas.rentabilite import EvolutionPeriodeOut, RentabiliteBienOut, RentabiliteGlobaleOut
from app.services import rentabilite_service

router = APIRouter(prefix="/rentabilite", tags=["rentabilite"])


def _get_bien_du_proprietaire(db: Session, bien_id: int, proprietaire_id: int) -> Bien:
    """Pas de filtre archive_le : la fiche détail d'un bien archivé doit
    rester consultable pour l'historique (§12)."""
    bien = db.query(Bien).filter(Bien.id == bien_id, Bien.proprietaire_id == proprietaire_id).first()
    if not bien:
        raise HTTPException(status_code=404, detail="Bien introuvable.")
    return bien


@router.get("", response_model=RentabiliteGlobaleOut)
def rentabilite_globale(
    annee: int = Query(default_factory=lambda: datetime.now(timezone.utc).year),
    mois: int = Query(default_factory=lambda: datetime.now(timezone.utc).month, ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§2 : vue globale du patrimoine — biens actifs uniquement (un bien
    archivé n'a plus vocation à apparaître dans une vue "actuelle", mais
    reste consultable via /rentabilite/biens/{id} et /rentabilite/evolution)."""
    biens = (
        db.query(Bien)
        .filter(Bien.proprietaire_id == current_user.id, Bien.archive_le.is_(None))
        .order_by(Bien.nom)
        .all()
    )
    return rentabilite_service.rentabilite_globale(db, biens, annee, mois)


@router.get("/biens/{bien_id}", response_model=RentabiliteBienOut)
def rentabilite_bien(
    bien_id: int,
    annee: int = Query(default_factory=lambda: datetime.now(timezone.utc).year),
    mois: int = Query(default_factory=lambda: datetime.now(timezone.utc).month, ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§10 : détail financier d'un bien."""
    bien = _get_bien_du_proprietaire(db, bien_id, current_user.id)
    return rentabilite_service.rentabilite_bien(db, bien, annee, mois)


@router.get("/evolution", response_model=list[EvolutionPeriodeOut])
def evolution(
    periode: str = Query("6mois", pattern="^(6mois|12mois|annee)$"),
    annee: int | None = None,
    bien_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§4/§5 : évolution mensuelle — l'historique inclut les biens archivés
    (§12 : un bien archivé continue de participer à l'historique de la
    période où il était actif)."""
    if bien_id is not None:
        _get_bien_du_proprietaire(db, bien_id, current_user.id)
        bien_ids = [bien_id]
    else:
        bien_ids = [b.id for b in db.query(Bien.id).filter(Bien.proprietaire_id == current_user.id).all()]

    if periode == "annee":
        annee_cible = annee or datetime.now(timezone.utc).year
        periodes = [(annee_cible, m) for m in range(1, 13)]
    else:
        n = 6 if periode == "6mois" else 12
        periodes = rentabilite_service.mois_precedents(n)

    return rentabilite_service.evolution(db, current_user.id, bien_ids, periodes)
