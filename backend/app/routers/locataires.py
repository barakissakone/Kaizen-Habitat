"""Cahier des charges §9, §18 : fiche locataire (propriétaire) + espace personnel (locataire)."""
import io
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_locataire
from app.models.echeance_loyer import EcheanceLoyer
from app.models.paiement import Paiement
from app.models.recu import Recu
from app.models.user import User
from app.models.echeance_loyer import StatutEcheanceEnum
from app.schemas.echeance_loyer import EcheanceLoyerOut
from app.schemas.locataire import MonLogementOut, MonProfilOut
from app.schemas.paiement import PaiementOut
from app.schemas.recu import RecuOut
from app.services import email_service, loyer_service, notification_service
from app.services.format_utils import formater_montant
from app.services.storage_service import download_bytes

router = APIRouter(prefix="/locataires", tags=["locataires"])


@router.get("/moi/profil", response_model=MonProfilOut)
def mon_profil(current_user: User = Depends(require_locataire)):
    """Refonte espace locataire §11 : lecture seule — le propriétaire reste
    la source des informations administratives."""
    chambre = current_user.chambre
    if chambre is None:
        raise HTTPException(status_code=404, detail="Aucun logement n'est associé à votre compte.")
    return MonProfilOut(
        nom=current_user.nom,
        prenom=current_user.prenom,
        email=current_user.email,
        telephone=current_user.telephone,
        bien_nom=chambre.bien.nom,
        chambre_numero=chambre.numero,
    )


@router.get("/moi/logement", response_model=MonLogementOut)
def mon_logement(current_user: User = Depends(require_locataire)):
    chambre = current_user.chambre
    if chambre is None:
        raise HTTPException(status_code=404, detail="Aucun logement n'est associé à votre compte.")
    bien = chambre.bien

    return MonLogementOut(
        bien_nom=bien.nom,
        bien_type=bien.type_bien,
        adresse=bien.adresse,
        ville=bien.ville,
        code_postal=bien.code_postal,
        photo_principale=bien.photo_principale,
        equipements=bien.equipements,
        description=bien.description,
        chambre_numero=chambre.numero,
        chambre_nom=chambre.nom,
        loyer_mensuel=chambre.loyer_mensuel,
        charges=chambre.charges,
        caution=chambre.caution,
        echeance_jour_du_mois=chambre.echeance_jour_du_mois,
        statut=chambre.statut,
    )


def _vers_echeance_out(db: Session, echeance: EcheanceLoyer) -> EcheanceLoyerOut:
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


def _notifier_retard_si_necessaire(db: Session, echeance: EcheanceLoyer) -> None:
    """Notifications & Automatisations §5/§6/§12 : même détection que la
    tâche planifiée (verification_service.verifier_loyers), déclenchée ici
    en plus dès que le locataire consulte lui-même ses loyers — pour ne pas
    attendre le prochain passage du scheduler. La clé de déduplication
    (« loyer_retard:{id}:locataire ») est partagée avec le scheduler : peu
    importe lequel des deux passe en premier, jamais de doublon (§13)."""
    if echeance.statut != StatutEcheanceEnum.retard:
        return
    montant = formater_montant(echeance.montant_attendu)
    date_echeance = echeance.date_echeance.strftime("%d/%m/%Y")
    locataire = echeance.locataire
    notification_service.notifier(
        db,
        user_id=echeance.locataire_id,
        type="loyer_retard",
        titre="Votre loyer est en retard",
        message=f"Votre loyer de {montant} arrivé à échéance le {date_echeance} est actuellement en retard.",
        lien="/locataire/loyers",
        cle_dedup=f"loyer_retard:{echeance.id}:locataire",
        categorie="loyers",
        email_fn=lambda: email_service.send_retard_paiement_email(
            to_email=locataire.email, to_name=f"{locataire.prenom} {locataire.nom}",
            montant=montant, date_echeance=date_echeance,
        ),
    )
    notification_service.notifier(
        db,
        user_id=echeance.proprietaire_id,
        type="loyer_retard",
        titre="Loyer en retard",
        message=f"Le loyer de {montant} de {locataire.prenom} {locataire.nom} est en retard.",
        lien="/proprietaire/loyers",
        cle_dedup=f"loyer_retard:{echeance.id}:proprietaire",
    )


@router.get("/moi/loyers", response_model=list[EcheanceLoyerOut])
def mes_loyers(db: Session = Depends(get_db), current_user: User = Depends(require_locataire)):
    """§13-14 : prochaine échéance + historique complet, vus par le locataire lui-même.

    Correction logique loyers/échéances §5 : `assurer_premiere_echeance`
    garantit que la toute première échéance du locataire est visible dès
    que sa date de début de loyer est connue, même avant le mois courant
    (ex. "Prochain loyer : 415 € — Échéance : 05 septembre — À venir" alors
    qu'on est encore en août) — sans jamais rien générer avant cette date."""
    if current_user.chambre is not None:
        aujourdhui = datetime.now(timezone.utc).date()
        loyer_service.obtenir_ou_creer_echeance(db, current_user.chambre, aujourdhui.year, aujourdhui.month)
        loyer_service.assurer_premiere_echeance(db, current_user.chambre)

    echeances = (
        db.query(EcheanceLoyer)
        .filter(EcheanceLoyer.locataire_id == current_user.id)
        .order_by(EcheanceLoyer.periode.desc())
        .all()
    )
    resultat = [_vers_echeance_out(db, e) for e in echeances]
    db.commit()
    for echeance in echeances:
        _notifier_retard_si_necessaire(db, echeance)
    return resultat


@router.get("/moi/paiements", response_model=list[PaiementOut])
def mes_paiements(db: Session = Depends(get_db), current_user: User = Depends(require_locataire)):
    return (
        db.query(Paiement)
        .filter(Paiement.locataire_id == current_user.id)
        .order_by(Paiement.date_paiement.desc())
        .all()
    )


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


@router.get("/moi/recus", response_model=list[RecuOut])
def mes_recus(db: Session = Depends(get_db), current_user: User = Depends(require_locataire)):
    """§17 : Locataire → Mes reçus."""
    recus = (
        db.query(Recu)
        .filter(Recu.locataire_id == current_user.id)
        .order_by(Recu.periode.desc())
        .all()
    )
    return [_vers_recu_out(r) for r in recus]


@router.get("/moi/recus/{recu_id}/telecharger")
def telecharger_mon_recu(
    recu_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_locataire),
):
    recu = db.query(Recu).filter(Recu.id == recu_id, Recu.locataire_id == current_user.id).first()
    if not recu or not recu.chemin_pdf:
        raise HTTPException(status_code=404, detail="Reçu introuvable.")

    data = download_bytes(recu.chemin_pdf)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disposition}; filename="{recu.numero_unique}.pdf"'},
    )


# TODO §9 : GET /locataires (liste, pour le propriétaire, avec filtre par bien)
