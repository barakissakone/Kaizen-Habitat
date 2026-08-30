"""Schémas Pydantic pour EcheanceLoyer (§12-14)."""
from datetime import date
from decimal import Decimal

from pydantic import BaseModel

from app.models.echeance_loyer import StatutEcheanceEnum


class EcheanceLoyerOut(BaseModel):
    id: int
    locataire_id: int
    locataire_nom: str
    locataire_prenom: str
    chambre_id: int
    chambre_numero: str
    bien_nom: str
    periode: date
    montant_attendu: Decimal
    montant_paye: Decimal
    montant_restant: Decimal
    date_echeance: date
    statut: StatutEcheanceEnum
    # Distinction d'affichage uniquement (§9) : un statut "Payé" alors que la
    # date d'échéance n'est pas encore atteinte — jamais un statut stocké à
    # part, pour ne pas complexifier la logique déjà en place.
    paye_a_lavance: bool = False
