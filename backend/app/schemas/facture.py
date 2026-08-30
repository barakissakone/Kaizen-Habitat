"""Schémas Pydantic pour Facture (refonte espace propriétaire §9-16 : charges & factures)."""
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel

from app.models.facture import CategorieFactureEnum, FrequenceRecurrenceEnum, StatutFactureEnum


class FactureCreate(BaseModel):
    bien_id: int
    chambre_id: int | None = None
    fournisseur: str
    categorie: CategorieFactureEnum
    periode: date
    date_facture: date | None = None
    date_echeance: date
    montant_ht: Decimal | None = None
    montant_tva: Decimal | None = None
    montant: Decimal
    description: str | None = None
    is_recurring: bool = False
    frequence: FrequenceRecurrenceEnum | None = None
    date_prochaine_echeance: date | None = None


class FactureUpdate(BaseModel):
    fournisseur: str | None = None
    categorie: CategorieFactureEnum | None = None
    bien_id: int | None = None
    chambre_id: int | None = None
    periode: date | None = None
    date_facture: date | None = None
    date_echeance: date | None = None
    montant_ht: Decimal | None = None
    montant_tva: Decimal | None = None
    montant: Decimal | None = None
    description: str | None = None
    is_recurring: bool | None = None
    frequence: FrequenceRecurrenceEnum | None = None
    date_prochaine_echeance: date | None = None


class FacturePayer(BaseModel):
    """§8 : enregistrer un paiement (total ou partiel) sur une facture."""
    montant_paye: Decimal
    date_paiement: date | None = None


class FactureOut(BaseModel):
    id: int
    bien_id: int
    bien_nom: str
    chambre_id: int | None = None
    chambre_numero: str | None = None
    fournisseur: str
    categorie: CategorieFactureEnum
    periode: date
    date_facture: date | None = None
    date_echeance: date
    montant_ht: Decimal | None = None
    montant_tva: Decimal | None = None
    montant: Decimal
    montant_paye: Decimal
    montant_restant: Decimal
    date_paiement: date | None = None
    statut: StatutFactureEnum
    description: str | None = None
    is_recurring: bool
    frequence: FrequenceRecurrenceEnum | None = None
    date_prochaine_echeance: date | None = None
    date_creation: datetime
    archive_le: datetime | None = None
    nb_justificatifs: int = 0
