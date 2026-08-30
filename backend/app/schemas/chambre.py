from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict

from app.models.chambre import StatutChambreEnum


class ChambreBase(BaseModel):
    numero: str
    nom: str | None = None
    description: str | None = None
    loyer_mensuel: Decimal
    caution: Decimal = Decimal("0")
    charges: Decimal = Decimal("0")
    echeance_jour_du_mois: int = 5
    statut: StatutChambreEnum = StatutChambreEnum.libre
    date_disponibilite: date | None = None


class ChambreCreate(ChambreBase):
    pass


class ChambreOut(ChambreBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    bien_id: int
    date_creation: datetime
    locataire_nom: str | None = None
    locataire_prenom: str | None = None
    locataire_date_entree: date | None = None
    statut_paiement_actuel: str | None = None


class AffecterLocataireRequest(BaseModel):
    """Utilisé quand un propriétaire invite un locataire pour cette chambre (section 6)."""
    nom: str
    prenom: str
    email: str
    telephone: str | None = None
