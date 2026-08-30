"""Refonte espace propriétaire §9-16 : gestion des charges & factures.

Distinct de /depenses (§13) : voir app/models/facture.py pour la
justification. Les justificatifs (PDF/photo de facture) réutilisent
l'infrastructure Document déjà en place (voir app/routers/documents.py,
endpoints /factures/{id}/documents), exactement comme pour les dépenses —
jamais de champ nom_fichier/chemin_stockage dupliqué sur Facture elle-même.
"""
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import extract
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.bien import Bien
from app.models.chambre import Chambre
from app.models.document import Document
from app.models.facture import Facture, StatutFactureEnum
from app.models.user import User
from app.schemas.facture import FactureCreate, FactureOut, FacturePayer, FactureUpdate
from app.services import facture_service, notification_service

router = APIRouter(prefix="/factures", tags=["factures"])


def _get_bien_du_proprietaire(db: Session, bien_id: int, proprietaire_id: int) -> Bien:
    bien = db.query(Bien).filter(Bien.id == bien_id, Bien.proprietaire_id == proprietaire_id).first()
    if not bien:
        raise HTTPException(status_code=404, detail="Bien introuvable.")
    return bien


def _valider_chambre(db: Session, chambre_id: int | None, bien_id: int) -> None:
    if chambre_id is None:
        return
    chambre = db.query(Chambre).filter(Chambre.id == chambre_id, Chambre.bien_id == bien_id).first()
    if not chambre:
        raise HTTPException(status_code=404, detail="Chambre introuvable pour ce bien.")


def get_facture_accessible(db: Session, facture_id: int, proprietaire_id: int) -> Facture:
    facture = db.query(Facture).filter(Facture.id == facture_id, Facture.proprietaire_id == proprietaire_id).first()
    if not facture:
        raise HTTPException(status_code=404, detail="Facture introuvable.")
    return facture


def _vers_facture_out(db: Session, facture: Facture) -> FactureOut:
    facture_service.recalculer_statut(facture)
    nb_justificatifs = db.query(Document).filter(Document.facture_id == facture.id).count()
    return FactureOut(
        id=facture.id,
        bien_id=facture.bien_id,
        bien_nom=facture.bien.nom,
        chambre_id=facture.chambre_id,
        chambre_numero=facture.chambre.numero if facture.chambre else None,
        fournisseur=facture.fournisseur,
        categorie=facture.categorie,
        periode=facture.periode,
        date_facture=facture.date_facture,
        date_echeance=facture.date_echeance,
        montant_ht=facture.montant_ht,
        montant_tva=facture.montant_tva,
        montant=facture.montant,
        montant_paye=facture.montant_paye,
        montant_restant=max(facture.montant - facture.montant_paye, Decimal("0")),
        date_paiement=facture.date_paiement,
        statut=facture.statut,
        description=facture.description,
        is_recurring=facture.is_recurring,
        frequence=facture.frequence,
        date_prochaine_echeance=facture.date_prochaine_echeance,
        date_creation=facture.date_creation,
        archive_le=facture.archive_le,
        nb_justificatifs=nb_justificatifs,
    )


def _appliquer_filtres(query, annee, mois, bien_id, categorie, statut, fournisseur):
    if annee is not None:
        query = query.filter(extract("year", Facture.periode) == annee)
    if mois is not None:
        query = query.filter(extract("month", Facture.periode) == mois)
    if bien_id is not None:
        query = query.filter(Facture.bien_id == bien_id)
    if categorie:
        query = query.filter(Facture.categorie == categorie)
    if statut:
        query = query.filter(Facture.statut == statut)
    if fournisseur:
        query = query.filter(Facture.fournisseur.ilike(f"%{fournisseur}%"))
    return query


@router.post("", response_model=FactureOut, status_code=201)
def creer_facture(
    payload: FactureCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    bien = _get_bien_du_proprietaire(db, payload.bien_id, current_user.id)
    _valider_chambre(db, payload.chambre_id, bien.id)
    if payload.is_recurring and not payload.frequence:
        raise HTTPException(status_code=400, detail="Une facture récurrente doit préciser une fréquence.")

    facture = Facture(
        proprietaire_id=current_user.id,
        bien_id=bien.id,
        chambre_id=payload.chambre_id,
        fournisseur=payload.fournisseur,
        categorie=payload.categorie,
        periode=payload.periode,
        date_facture=payload.date_facture,
        date_echeance=payload.date_echeance,
        montant_ht=payload.montant_ht,
        montant_tva=payload.montant_tva,
        montant=payload.montant,
        description=payload.description,
        is_recurring=payload.is_recurring,
        frequence=payload.frequence,
        date_prochaine_echeance=payload.date_prochaine_echeance,
    )
    db.add(facture)
    db.commit()
    db.refresh(facture)
    return _vers_facture_out(db, facture)


@router.get("", response_model=list[FactureOut])
def lister_mes_factures(
    annee: int | None = None,
    mois: int | None = None,
    bien_id: int | None = None,
    categorie: str | None = None,
    statut: str | None = None,
    fournisseur: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    query = db.query(Facture).filter(Facture.proprietaire_id == current_user.id, Facture.archive_le.is_(None))
    query = _appliquer_filtres(query, annee, mois, bien_id, categorie, statut, fournisseur)
    factures = query.order_by(Facture.date_echeance.asc()).all()
    for f in factures:
        facture_service.recalculer_statut(f)
    db.commit()
    return [_vers_facture_out(db, f) for f in factures]


@router.get("/archives", response_model=list[FactureOut])
def lister_mes_factures_archivees(
    annee: int | None = None,
    mois: int | None = None,
    bien_id: int | None = None,
    categorie: str | None = None,
    statut: str | None = None,
    fournisseur: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§11 : archives organisées année -> mois -> bien -> catégorie côté
    frontend ; le backend expose la liste filtrable, le regroupement est un
    détail d'affichage."""
    query = db.query(Facture).filter(Facture.proprietaire_id == current_user.id, Facture.archive_le.isnot(None))
    query = _appliquer_filtres(query, annee, mois, bien_id, categorie, statut, fournisseur)
    factures = query.order_by(Facture.archive_le.desc()).all()
    return [_vers_facture_out(db, f) for f in factures]


@router.get("/{facture_id}", response_model=FactureOut)
def detail_facture(
    facture_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    facture = get_facture_accessible(db, facture_id, current_user.id)
    return _vers_facture_out(db, facture)


@router.patch("/{facture_id}", response_model=FactureOut)
def modifier_facture(
    facture_id: int,
    payload: FactureUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    facture = get_facture_accessible(db, facture_id, current_user.id)
    data = payload.model_dump(exclude_unset=True)

    bien_id_cible = data.get("bien_id", facture.bien_id)
    if "bien_id" in data:
        _get_bien_du_proprietaire(db, data["bien_id"], current_user.id)
    if "chambre_id" in data:
        _valider_chambre(db, data["chambre_id"], bien_id_cible)

    for field, value in data.items():
        setattr(facture, field, value)

    facture_service.recalculer_statut(facture)
    db.commit()
    db.refresh(facture)
    return _vers_facture_out(db, facture)


@router.post("/{facture_id}/payer", response_model=FactureOut)
def payer_facture(
    facture_id: int,
    payload: FacturePayer,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§8 : un paiement partiel ne fait jamais basculer automatiquement le
    statut à PAYÉE — seule la couverture intégrale du montant le fait
    (voir facture_service.recalculer_statut)."""
    facture = get_facture_accessible(db, facture_id, current_user.id)
    if facture.statut == StatutFactureEnum.annulee:
        raise HTTPException(status_code=400, detail="Une facture annulée ne peut pas être payée.")

    facture.montant_paye = payload.montant_paye
    facture.date_paiement = payload.date_paiement or datetime.now(timezone.utc).date()
    facture_service.recalculer_statut(facture)
    db.commit()
    db.refresh(facture)
    return _vers_facture_out(db, facture)


@router.post("/{facture_id}/annuler", response_model=FactureOut)
def annuler_facture(
    facture_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    facture = get_facture_accessible(db, facture_id, current_user.id)
    facture.statut = StatutFactureEnum.annulee
    db.commit()
    db.refresh(facture)
    return _vers_facture_out(db, facture)


@router.post("/{facture_id}/generer-prochaine-echeance", response_model=FactureOut, status_code=201)
def generer_prochaine_echeance(
    facture_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    facture = get_facture_accessible(db, facture_id, current_user.id)
    try:
        nouvelle = facture_service.generer_prochaine_echeance(db, facture)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    notification_service.notifier(
        db,
        user_id=current_user.id,
        type="facture_a_payer",
        titre=f"Nouvelle échéance — {facture.fournisseur}",
        message=f"Une nouvelle échéance de {facture.montant} € a été créée pour {facture.bien.nom}.",
        lien="/proprietaire/charges",
        cle_dedup=f"facture_a_payer:{nouvelle.id}",
    )
    return _vers_facture_out(db, nouvelle)


@router.post("/{facture_id}/archiver", response_model=FactureOut)
def archiver_facture(
    facture_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    facture = get_facture_accessible(db, facture_id, current_user.id)
    if facture.archive_le is None:
        facture.archive_le = datetime.now(timezone.utc)
        db.commit()
        db.refresh(facture)
    return _vers_facture_out(db, facture)


@router.post("/{facture_id}/restaurer", response_model=FactureOut)
def restaurer_facture(
    facture_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    facture = get_facture_accessible(db, facture_id, current_user.id)
    facture.archive_le = None
    db.commit()
    db.refresh(facture)
    return _vers_facture_out(db, facture)


@router.delete("/{facture_id}", status_code=204)
def supprimer_facture(
    facture_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    facture = get_facture_accessible(db, facture_id, current_user.id)
    db.delete(facture)
    db.commit()
