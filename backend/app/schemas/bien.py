from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict

from app.models.bien import TypeBienEnum


class BienBase(BaseModel):
    nom: str
    type_bien: TypeBienEnum = TypeBienEnum.appartement
    adresse: str | None = None
    ville: str | None = None
    code_postal: str | None = None
    description: str | None = None
    equipements: str | None = None


class BienCreate(BienBase):
    pass


class BienUpdate(BaseModel):
    nom: str | None = None
    type_bien: TypeBienEnum | None = None
    adresse: str | None = None
    ville: str | None = None
    code_postal: str | None = None
    description: str | None = None
    equipements: str | None = None


class BienOut(BienBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    proprietaire_id: int
    photo_principale: str | None = None
    date_creation: datetime
    archive_le: datetime | None = None
    nb_chambres: int = 0
    nb_chambres_libres: int = 0
    revenus_mensuels_attendus: Decimal = Decimal("0")
