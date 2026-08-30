"""Cahier des charges §12-14 : échéances de loyer et paiements — le
propriétaire suit ce qu'il a reçu, Kaizen Habitat n'encaisse jamais rien (§25)."""
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum
from app.models.paiement import Paiement
from app.models.user import User
from app.schemas.echeance_loyer import EcheanceLoyerOut
from app.schemas.paiement import MarquerPayeRequest, PaiementCreate, PaiementOut
from app.services import loyer_service, paiement_service
from app.services.locataire_service import get_locataire_du_proprietaire

router = APIRouter(prefix="/proprietaires/moi", tags=["paiements"])


def _vers_echeance_out(db: Session, echeance: EcheanceLoyer) -> EcheanceLoyerOut:
    # Le statut dépend aussi du temps qui passe (une échéance "À venir" peut
    # devenir "En retard" sans qu'aucun paiement n'ait bougé) : on le
    # recalcule à chaque lecture, pas seulement à la création/au paiement.
    paye = loyer_service.recalculer_statut(db, echeance)
    return EcheanceLoyerOut(
        id=echeance.id,
        locataire_id=echeance.locataire_id,
        locataire_nom=echeance.locataire.nom,
        locataire_prenom=echeance.locataire.prenom,
        chambre_id=echeance.chambre_id,
        chambre_numero=echeance.chambre.numero,
        bien_nom=echeance.chambre.bien.nom,
        periode=echeance.periode,
        montant_attendu=echeance.montant_attendu,
        montant_paye=paye,
        montant_restant=max(echeance.montant_attendu - paye, Decimal("0")),
        date_echeance=echeance.date_echeance,
        statut=echeance.statut,
        paye_a_lavance=loyer_service.est_paye_a_lavance(echeance),
    )


def _get_echeance_du_proprietaire(db: Session, echeance_id: int, proprietaire_id: int) -> EcheanceLoyer:
    echeance = (
        db.query(EcheanceLoyer)
        .filter(EcheanceLoyer.id == echeance_id, EcheanceLoyer.proprietaire_id == proprietaire_id)
        .first()
    )
    if not echeance:
        raise HTTPException(status_code=404, detail="Échéance introuvable.")
    return echeance


@router.get("/loyers", response_model=list[EcheanceLoyerOut])
def lister_loyers_du_mois(
    annee: int = Query(default_factory=lambda: datetime.now(timezone.utc).year),
    mois: int = Query(default_factory=lambda: datetime.now(timezone.utc).month, ge=1, le=12),
    bien_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§6 : vue mensuelle des échéances de tous les locataires du propriétaire.

    bien_id (optionnel) : filtre après coup — ne change rien à la logique de
    création paresseuse des échéances (loyer_service.lister_echeances_du_mois
    reste la seule source de vérité, réutilisée telle quelle)."""
    echeances = loyer_service.lister_echeances_du_mois(db, current_user.id, annee, mois)
    if bien_id is not None:
        echeances = [e for e in echeances if e.chambre.bien_id == bien_id]
    return [_vers_echeance_out(db, e) for e in echeances]


@router.get("/locataires/{locataire_id}/loyers", response_model=list[EcheanceLoyerOut])
def lister_loyers_locataire(
    locataire_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§14/§22 : historique complet des échéances d'un locataire."""
    get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    echeances = (
        db.query(EcheanceLoyer)
        .filter(EcheanceLoyer.locataire_id == locataire_id)
        .order_by(EcheanceLoyer.periode.desc())
        .all()
    )
    resultat = [_vers_echeance_out(db, e) for e in echeances]
    db.commit()
    return resultat


@router.post("/paiements", response_model=PaiementOut, status_code=201)
def enregistrer_paiement(
    payload: PaiementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§7 : enregistrement explicite d'un paiement reçu hors Kaizen Habitat."""
    get_locataire_du_proprietaire(db, payload.locataire_id, current_user.id)
    return paiement_service.enregistrer_paiement(
        db,
        proprietaire_id=current_user.id,
        locataire_id=payload.locataire_id,
        montant=payload.montant,
        date_paiement=payload.date_paiement,
        mode_paiement=payload.mode_paiement,
        commentaire=payload.commentaire,
        echeance_id=payload.echeance_id,
    )


@router.get("/locataires/{locataire_id}/paiements", response_model=list[PaiementOut])
def lister_paiements_locataire(
    locataire_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    return (
        db.query(Paiement)
        .filter(Paiement.locataire_id == locataire_id, Paiement.proprietaire_id == current_user.id)
        .order_by(Paiement.date_paiement.desc())
        .all()
    )


@router.post("/loyers/{echeance_id}/marquer-paye", response_model=PaiementOut, status_code=201)
def marquer_paye(
    echeance_id: int,
    payload: MarquerPayeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§8 : raccourci « Marquer comme payé » — mais toujours via confirmation
    explicite côté frontend (jamais un enregistrement silencieux). Le montant
    est calculé serveur-side : exactement le solde restant de l'échéance."""
    echeance = _get_echeance_du_proprietaire(db, echeance_id, current_user.id)
    if echeance.statut == StatutEcheanceEnum.paye:
        raise HTTPException(status_code=400, detail="Cette échéance est déjà payée.")

    solde = echeance.montant_attendu - loyer_service.montant_alloue(db, echeance)
    return paiement_service.enregistrer_paiement(
        db,
        proprietaire_id=current_user.id,
        locataire_id=echeance.locataire_id,
        montant=solde,
        date_paiement=payload.date_paiement,
        mode_paiement=payload.mode_paiement,
        commentaire=payload.commentaire,
        echeance_id=echeance.id,
    )
