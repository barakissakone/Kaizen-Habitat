"""Schémas Pydantic pour Recu (§16-17 : reçu de paiement PDF automatique)."""
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel

from app.models.recu import StatutEnvoiEnum


class RecuOut(BaseModel):
    id: int
    numero_unique: str
    paiement_id: int
    locataire_id: int
    locataire_nom: str
    locataire_prenom: str
    bien_nom: str
    chambre_numero: str
    periode: date
    montant_loyer: Decimal
    montant_charges: Decimal
    montant_paye: Decimal
    montant_restant: Decimal
    date_paiement: date
    mode_paiement: str
    statut_envoi: StatutEnvoiEnum
    date_generation: datetime
    date_envoi: datetime | None = None
