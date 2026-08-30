from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.bien import Bien
from app.models.chambre import Chambre, StatutChambreEnum
from app.models.user import User
from app.schemas.bien import BienCreate, BienOut, BienUpdate

router = APIRouter(prefix="/biens", tags=["biens"])


def _avec_compteurs(db: Session, bien: Bien) -> BienOut:
    nb_total = db.query(func.count(Chambre.id)).filter(Chambre.bien_id == bien.id).scalar()
    nb_libres = (
        db.query(func.count(Chambre.id))
        .filter(Chambre.bien_id == bien.id, Chambre.statut == StatutChambreEnum.libre)
        .scalar()
    )
    revenus = (
        db.query(func.coalesce(func.sum(Chambre.loyer_mensuel), 0))
        .filter(Chambre.bien_id == bien.id, Chambre.statut == StatutChambreEnum.occupee)
        .scalar()
    )
    out = BienOut.model_validate(bien)
    out.nb_chambres = nb_total or 0
    out.nb_chambres_libres = nb_libres or 0
    out.revenus_mensuels_attendus = revenus or Decimal("0")
    return out


@router.get("", response_model=list[BienOut])
def lister_mes_biens(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Cahier des charges §28 : un propriétaire ne voit que ses propres biens (actifs)."""
    biens = (
        db.query(Bien)
        .filter(Bien.proprietaire_id == current_user.id, Bien.archive_le.is_(None))
        .order_by(Bien.id.desc())
        .all()
    )
    return [_avec_compteurs(db, bien) for bien in biens]


@router.get("/archives", response_model=list[BienOut])
def lister_mes_archives(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    biens = (
        db.query(Bien)
        .filter(Bien.proprietaire_id == current_user.id, Bien.archive_le.isnot(None))
        .order_by(Bien.archive_le.desc())
        .all()
    )
    return [_avec_compteurs(db, bien) for bien in biens]


@router.post("", response_model=BienOut, status_code=201)
def creer_bien(
    payload: BienCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    bien = Bien(**payload.model_dump(), proprietaire_id=current_user.id)
    db.add(bien)
    db.commit()
    db.refresh(bien)
    return bien


def _get_bien_ou_404(db: Session, bien_id: int, proprietaire_id: int) -> Bien:
    bien = (
        db.query(Bien)
        .filter(Bien.id == bien_id, Bien.proprietaire_id == proprietaire_id)
        .first()
    )
    if not bien:
        raise HTTPException(status_code=404, detail="Bien introuvable.")
    return bien


@router.patch("/{bien_id}", response_model=BienOut)
def modifier_bien(
    bien_id: int,
    payload: BienUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    bien = _get_bien_ou_404(db, bien_id, current_user.id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(bien, field, value)
    db.commit()
    db.refresh(bien)
    return _avec_compteurs(db, bien)


@router.post("/{bien_id}/archiver", response_model=BienOut)
def archiver_bien(
    bien_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    bien = _get_bien_ou_404(db, bien_id, current_user.id)
    if bien.archive_le is None:
        bien.archive_le = datetime.now(timezone.utc)
        db.commit()
        db.refresh(bien)
    return _avec_compteurs(db, bien)


@router.post("/{bien_id}/restaurer", response_model=BienOut)
def restaurer_bien(
    bien_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    bien = _get_bien_ou_404(db, bien_id, current_user.id)
    bien.archive_le = None
    db.commit()
    db.refresh(bien)
    return _avec_compteurs(db, bien)


@router.delete("/{bien_id}", status_code=204)
def supprimer_bien(
    bien_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    bien = _get_bien_ou_404(db, bien_id, current_user.id)
    db.delete(bien)  # cascade -> chambres (voir relationship cascade="all, delete-orphan")
    db.commit()


# TODO : upload photos (S3/MinIO)
