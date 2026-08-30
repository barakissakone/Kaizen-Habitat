"""Refonte espace propriétaire §9-16 : logique métier des charges/factures.

Le statut n'est jamais un simple booléen payé/impayé (même convention que
loyer_service.recalculer_statut pour les échéances de loyer) : À PAYER / EN
RETARD / PAYÉE sont toujours dérivés de montant_paye et de la date
d'échéance. ANNULÉE reste la seule valeur pilotée manuellement par le
propriétaire.
"""
from datetime import date, datetime, timezone

from sqlalchemy.orm import Session

from app.models.facture import Facture, FrequenceRecurrenceEnum, StatutFactureEnum


def recalculer_statut(facture: Facture, aujourdhui: date | None = None) -> None:
    if facture.statut == StatutFactureEnum.annulee:
        return
    aujourdhui = aujourdhui or datetime.now(timezone.utc).date()
    if facture.montant_paye >= facture.montant:
        facture.statut = StatutFactureEnum.payee
    elif aujourdhui > facture.date_echeance:
        facture.statut = StatutFactureEnum.en_retard
    else:
        facture.statut = StatutFactureEnum.a_payer


def _ajouter_periode(d: date, frequence: FrequenceRecurrenceEnum) -> date:
    """Avance une date d'un cycle de récurrence, sans dépendance externe
    (pas de python-dateutil dans le projet) — même esprit que
    loyer_service (calcul de dates par arithmétique manuelle)."""
    mois_a_ajouter = {
        FrequenceRecurrenceEnum.mensuelle: 1,
        FrequenceRecurrenceEnum.trimestrielle: 3,
        FrequenceRecurrenceEnum.annuelle: 12,
    }[frequence]

    mois_total = d.month - 1 + mois_a_ajouter
    annee = d.year + mois_total // 12
    mois = mois_total % 12 + 1

    import calendar

    jour = min(d.day, calendar.monthrange(annee, mois)[1])
    return date(annee, mois, jour)


def generer_prochaine_echeance(db: Session, facture: Facture) -> Facture:
    """§7/11 : le propriétaire déclenche explicitement la création de
    l'échéance de charge suivante d'une facture récurrente — jamais générée
    automatiquement (pas de scheduler dans ce projet, et §11 interdit de
    toute façon d'émettre un document fournisseur sans contrôle)."""
    if not facture.is_recurring or not facture.frequence:
        raise ValueError("Cette facture n'est pas récurrente.")

    nouvelle_echeance = facture.date_prochaine_echeance or _ajouter_periode(facture.date_echeance, facture.frequence)
    nouvelle_periode = _ajouter_periode(facture.periode, facture.frequence)

    nouvelle = Facture(
        proprietaire_id=facture.proprietaire_id,
        bien_id=facture.bien_id,
        chambre_id=facture.chambre_id,
        fournisseur=facture.fournisseur,
        categorie=facture.categorie,
        periode=nouvelle_periode,
        date_echeance=nouvelle_echeance,
        montant_ht=facture.montant_ht,
        montant_tva=facture.montant_tva,
        montant=facture.montant,
        montant_paye=0,
        statut=StatutFactureEnum.a_payer,
        description=facture.description,
        is_recurring=True,
        frequence=facture.frequence,
        date_prochaine_echeance=_ajouter_periode(nouvelle_echeance, facture.frequence),
    )
    db.add(nouvelle)

    facture.date_prochaine_echeance = nouvelle.date_prochaine_echeance
    db.commit()
    db.refresh(nouvelle)
    return nouvelle
