"""Schémas Pydantic pour Contrat (§10) — version minimale."""
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict

from app.models.contrat import StatutContratEnum


class ContratCreate(BaseModel):
    chambre_id: int


class ContratOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    chambre_id: int
    locataire_id: int
    date_debut: date
    montant_loyer: Decimal
    montant_caution: Decimal
    chemin_pdf: str | None = None
    statut: StatutContratEnum
    date_creation: datetime
    date_envoi: datetime | None = None


class MonContratOut(BaseModel):
    """Refonte espace locataire §10 : uniquement les contrats réellement
    transmis (statut Envoyé/Archivé) — un brouillon ou un contrat généré
    mais pas encore envoyé ne doit jamais apparaître côté locataire."""
    id: int
    bien_nom: str
    chambre_numero: str
    date_debut: date
    montant_loyer: Decimal
    montant_charges: Decimal
    montant_caution: Decimal
    statut: StatutContratEnum
    date_creation: datetime
    date_envoi: datetime | None = None
