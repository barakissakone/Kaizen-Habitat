"""Schémas Pydantic pour Depense (§13 : suivi des dépenses par bien)."""
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel

from app.models.depense import CategorieDepenseEnum


class DepenseCreate(BaseModel):
    bien_id: int
    chambre_id: int | None = None
    categorie: CategorieDepenseEnum
    montant: Decimal
    date_depense: date
    description: str | None = None
    # Refonte Incidents & Interventions §8 : une dépense créée depuis une
    # intervention reste tracable jusqu'à l'incident d'origine.
    incident_id: int | None = None
    intervention_id: int | None = None


class DepenseOut(BaseModel):
    id: int
    bien_id: int
    bien_nom: str
    chambre_id: int | None = None
    chambre_numero: str | None = None
    categorie: CategorieDepenseEnum
    montant: Decimal
    date_depense: date
    description: str | None = None
    date_creation: datetime
    nb_justificatifs: int = 0
    incident_id: int | None = None
    incident_titre: str | None = None
    intervention_id: int | None = None
