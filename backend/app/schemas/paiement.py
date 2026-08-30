"""Schémas Pydantic pour Paiement (§12-14) et son affectation aux échéances (§4)."""
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict

from app.models.paiement import ModePaiementEnum


class PaiementCreate(BaseModel):
    locataire_id: int
    montant: Decimal
    date_paiement: date
    mode_paiement: ModePaiementEnum
    commentaire: str | None = None
    echeance_id: int | None = None  # échéance ciblée en priorité ; le reste s'affecte aux plus anciennes impayées


class MarquerPayeRequest(BaseModel):
    date_paiement: date
    mode_paiement: ModePaiementEnum
    commentaire: str | None = None


class AffectationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    echeance_id: int
    montant_affecte: Decimal


class PaiementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    locataire_id: int
    montant: Decimal
    date_paiement: date
    mode_paiement: ModePaiementEnum
    commentaire: str | None = None
    date_creation: datetime
    affectations: list[AffectationOut] = []
