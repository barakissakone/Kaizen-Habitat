"""Cahier des charges §12-14 : enregistrement des paiements et affectation
aux échéances (§4). Kaizen Habitat n'encaisse jamais rien — le propriétaire
indique simplement ici un paiement qu'il a reçu par ailleurs (§25)."""
from datetime import date
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum
from app.models.paiement import ModePaiementEnum, Paiement
from app.models.paiement_affectation import PaiementAffectation
from app.services import notification_service, recu_service
from app.services.format_utils import formater_montant
from app.services.loyer_service import recalculer_statut


def enregistrer_paiement(
    db: Session,
    *,
    proprietaire_id: int,
    locataire_id: int,
    montant: Decimal,
    date_paiement: date,
    mode_paiement: ModePaiementEnum,
    commentaire: str | None,
    echeance_id: int | None,
) -> Paiement:
    """Enregistre un paiement et l'affecte automatiquement :
    - d'abord à `echeance_id` si fourni (jusqu'à son solde restant) ;
    - sinon, ou pour tout excédent, aux échéances impayées les plus
      anciennes du locataire, dans l'ordre chronologique (§10 : jamais
      perdre l'excédent — un trop-perçu couvre les échéances suivantes,
      qui passent alors en PAYÉ D'AVANCE côté affichage).
    """
    if montant <= 0:
        raise HTTPException(status_code=400, detail="Le montant doit être supérieur à 0.")

    echeances_candidates: list[EcheanceLoyer] = []
    if echeance_id is not None:
        echeance = (
            db.query(EcheanceLoyer)
            .filter(EcheanceLoyer.id == echeance_id, EcheanceLoyer.locataire_id == locataire_id)
            .first()
        )
        if not echeance:
            raise HTTPException(status_code=404, detail="Échéance introuvable.")
        echeances_candidates.append(echeance)

    # Le reste (ou la totalité si aucune échéance n'était ciblée) va aux
    # échéances non soldées les plus anciennes, dans l'ordre.
    deja_ciblees = {e.id for e in echeances_candidates}
    autres = (
        db.query(EcheanceLoyer)
        .filter(EcheanceLoyer.locataire_id == locataire_id, EcheanceLoyer.statut != StatutEcheanceEnum.paye)
        .filter(~EcheanceLoyer.id.in_(deja_ciblees) if deja_ciblees else True)
        .order_by(EcheanceLoyer.periode.asc())
        .all()
    )
    echeances_candidates.extend(autres)

    paiement = Paiement(
        locataire_id=locataire_id,
        proprietaire_id=proprietaire_id,
        montant=montant,
        date_paiement=date_paiement,
        mode_paiement=mode_paiement,
        commentaire=commentaire,
    )
    db.add(paiement)
    db.flush()  # obtient paiement.id sans clôturer la transaction

    restant = montant
    echeances_touchees: list[EcheanceLoyer] = []
    for echeance in echeances_candidates:
        if restant <= 0:
            break
        deja_alloue = sum(
            (a.montant_affecte for a in echeance.affectations), Decimal("0")
        )
        solde = echeance.montant_attendu - deja_alloue
        if solde <= 0:
            continue
        montant_affecte = min(restant, solde)

        db.add(
            PaiementAffectation(paiement_id=paiement.id, echeance_id=echeance.id, montant_affecte=montant_affecte)
        )
        restant -= montant_affecte
        echeances_touchees.append(echeance)

    db.flush()
    for echeance in echeances_touchees:
        recalculer_statut(db, echeance)

    db.commit()
    db.refresh(paiement)

    # §16 : le reçu (PDF + email + notification) est toujours généré ici,
    # jamais sur une action séparée du propriétaire — quel que soit le point
    # d'entrée (enregistrement libre ou « marquer comme payé »).
    recu_service.generer_recus_pour_paiement(db, paiement)

    # Notifications & Automatisations §3 : le propriétaire est notifié de
    # son propre enregistrement — utile quand il est fait par un
    # collaborateur, et pour garder une trace visible dans le centre de
    # notifications sans devoir consulter la liste des paiements.
    locataire = paiement.locataire
    partiel = any(e.statut == StatutEcheanceEnum.partiel for e in echeances_touchees)
    montant = formater_montant(paiement.montant)
    notification_service.notifier(
        db,
        user_id=proprietaire_id,
        type="paiement_enregistre",
        titre="Paiement partiel enregistré" if partiel else "Paiement enregistré",
        message=f"Un paiement de {montant} a été enregistré pour {locataire.prenom} {locataire.nom}.",
        lien="/proprietaire/paiements",
        cle_dedup=f"paiement_enregistre:{paiement.id}:proprietaire",
    )

    return paiement
