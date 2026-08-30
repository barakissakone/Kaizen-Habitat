"""Cahier des charges §12-14 : échéances de loyer mensuelles.

Les échéances sont créées paresseusement (get-or-create) au moment où le
propriétaire consulte un mois donné, plutôt que par une tâche planifiée —
plus simple et sans dépendance à un scheduler pour cette première version.
"""
import calendar
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.bien import Bien
from app.models.chambre import Chambre, StatutChambreEnum
from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum
from app.models.paiement_affectation import PaiementAffectation
from app.models.user import PremierLoyerModeEnum


MOIS_FR = [
    "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
]


def premier_jour_du_mois(annee: int, mois: int) -> date:
    return date(annee, mois, 1)


def libelle_periode(periode: date) -> str:
    """« Août 2026 » — jamais via strftime('%B') : dépendrait de la locale
    système du conteneur, non garantie disponible (fr_FR)."""
    return f"{MOIS_FR[periode.month - 1]} {periode.year}"


def _date_echeance_pour(annee: int, mois: int, jour_du_mois: int) -> date:
    dernier_jour = calendar.monthrange(annee, mois)[1]
    return date(annee, mois, min(jour_du_mois, dernier_jour))


def calculer_date_debut_loyer_par_defaut(date_entree: date, mode: PremierLoyerModeEnum) -> date:
    """Correction logique loyers/échéances §1 : dérive la date de début de
    facturation à partir de la date d'entrée quand le propriétaire n'en a
    pas saisi une explicitement.
    - mois_suivant : le 1er du mois suivant l'entrée.
    - mois_complet / prorata : le 1er du mois d'entrée (seul le MONTANT de
      la toute première échéance diffère ensuite — voir _montant_premiere_echeance)."""
    if mode == PremierLoyerModeEnum.mois_suivant:
        mois = date_entree.month + 1
        annee = date_entree.year + (1 if mois > 12 else 0)
        mois = 1 if mois > 12 else mois
        return date(annee, mois, 1)
    return premier_jour_du_mois(date_entree.year, date_entree.month)


def _montant_premiere_echeance(loyer_mensuel: Decimal, date_debut_loyer: date, mode: PremierLoyerModeEnum) -> Decimal:
    """Montant de la toute première échéance : plein tarif, sauf en mode
    prorata où seuls les jours réellement occupés à partir de
    date_debut_loyer sont facturés ce premier mois-là."""
    if mode != PremierLoyerModeEnum.prorata:
        return loyer_mensuel
    jours_du_mois = calendar.monthrange(date_debut_loyer.year, date_debut_loyer.month)[1]
    jours_restants = jours_du_mois - date_debut_loyer.day + 1
    return (loyer_mensuel * jours_restants / jours_du_mois).quantize(Decimal("0.01"))


def montant_alloue(db: Session, echeance: EcheanceLoyer) -> Decimal:
    total = (
        db.query(PaiementAffectation)
        .filter(PaiementAffectation.echeance_id == echeance.id)
        .with_entities(PaiementAffectation.montant_affecte)
        .all()
    )
    return sum((t[0] for t in total), Decimal("0"))


def est_paye_a_lavance(echeance: EcheanceLoyer, aujourdhui: date | None = None) -> bool:
    """Distinction d'affichage (§9) : entièrement payée alors que sa date
    d'échéance n'est pas encore atteinte."""
    aujourdhui = aujourdhui or datetime.now(timezone.utc).date()
    return echeance.statut == StatutEcheanceEnum.paye and aujourdhui < echeance.date_echeance


def recalculer_statut(db: Session, echeance: EcheanceLoyer, aujourdhui: date | None = None) -> Decimal:
    """Ne jamais utiliser un simple booléen : le statut est toujours dérivé
    des paiements réellement affectés (§2). Retourne le montant alloué."""
    aujourdhui = aujourdhui or datetime.now(timezone.utc).date()
    alloue = montant_alloue(db, echeance)

    if alloue <= 0:
        echeance.statut = (
            StatutEcheanceEnum.retard if aujourdhui > echeance.date_echeance else StatutEcheanceEnum.a_venir
        )
    elif alloue < echeance.montant_attendu:
        echeance.statut = StatutEcheanceEnum.partiel
    else:
        echeance.statut = StatutEcheanceEnum.paye

    return alloue


def obtenir_ou_creer_echeance(db: Session, chambre: Chambre, annee: int, mois: int) -> EcheanceLoyer | None:
    """Retourne l'échéance du locataire actuel de cette chambre pour la
    période donnée, la créant si nécessaire. None si la chambre n'a pas de
    locataire (rien à suivre) — OU si la période demandée est antérieure à
    la date de début de facturation du locataire (correction logique
    loyers/échéances : UN LOCATAIRE EXISTANT ≠ UN LOYER DÛ — un loyer n'est
    dû que pour une période réellement couverte par son bail. Ne jamais
    générer d'échéance, donc jamais de statut "En retard" ni de notification,
    pour un mois antérieur à `locataire.date_debut_loyer`)."""
    if chambre.locataire is None:
        return None
    locataire = chambre.locataire

    periode = premier_jour_du_mois(annee, mois)
    if locataire.date_debut_loyer and periode < premier_jour_du_mois(
        locataire.date_debut_loyer.year, locataire.date_debut_loyer.month
    ):
        return None

    echeance = (
        db.query(EcheanceLoyer)
        .filter(EcheanceLoyer.locataire_id == locataire.id, EcheanceLoyer.periode == periode)
        .first()
    )
    if echeance:
        recalculer_statut(db, echeance)
        db.commit()
        return echeance

    montant_attendu = chambre.loyer_mensuel
    if locataire.date_debut_loyer and periode == premier_jour_du_mois(
        locataire.date_debut_loyer.year, locataire.date_debut_loyer.month
    ):
        montant_attendu = _montant_premiere_echeance(
            chambre.loyer_mensuel, locataire.date_debut_loyer, locataire.premier_loyer_mode
        )

    echeance = EcheanceLoyer(
        locataire_id=locataire.id,
        chambre_id=chambre.id,
        proprietaire_id=chambre.bien.proprietaire_id,
        periode=periode,
        montant_attendu=montant_attendu,
        date_echeance=_date_echeance_pour(annee, mois, chambre.echeance_jour_du_mois or 5),
        statut=StatutEcheanceEnum.a_venir,
    )
    db.add(echeance)
    db.commit()
    db.refresh(echeance)
    recalculer_statut(db, echeance)
    db.commit()
    return echeance


def assurer_premiere_echeance(db: Session, chambre: Chambre) -> EcheanceLoyer | None:
    """Garantit que la toute première échéance facturable du locataire est
    visible dès que sa date de début de loyer est connue — même si ce mois
    n'est pas encore le mois courant (ex. locataire qui entre le mois
    prochain : son "Prochain loyer" doit être visible sans attendre). Ne
    crée jamais rien avant cette date (voir obtenir_ou_creer_echeance)."""
    locataire = chambre.locataire
    if locataire is None or locataire.date_debut_loyer is None:
        return None
    return obtenir_ou_creer_echeance(db, chambre, locataire.date_debut_loyer.year, locataire.date_debut_loyer.month)


def lister_echeances_du_mois(db: Session, proprietaire_id: int, annee: int, mois: int) -> list[EcheanceLoyer]:
    """Toutes les échéances des chambres occupées du propriétaire pour ce mois
    (créées à la volée si elles n'existent pas encore)."""
    chambres = (
        db.query(Chambre)
        .join(Bien, Chambre.bien_id == Bien.id)
        .filter(Bien.proprietaire_id == proprietaire_id, Chambre.statut == StatutChambreEnum.occupee)
        .all()
    )
    echeances = []
    for chambre in chambres:
        echeance = obtenir_ou_creer_echeance(db, chambre, annee, mois)
        if echeance:
            echeances.append(echeance)
    return echeances
