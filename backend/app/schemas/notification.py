"""Schémas Pydantic pour Notification (§15 : notifications in-app) et pour
les préférences app/email par catégorie (Notifications & Automatisations §11)."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    titre: str
    message: str
    lien: str | None = None
    lu: bool
    date_creation: datetime


class CanalPreference(BaseModel):
    app: bool = True
    email: bool = True


class NotificationPreferencesOut(BaseModel):
    loyers: CanalPreference = CanalPreference()
    factures: CanalPreference = CanalPreference()
    incidents: CanalPreference = CanalPreference()
    contrats: CanalPreference = CanalPreference()
    locataires: CanalPreference = CanalPreference()


class NotificationPreferencesUpdate(BaseModel):
    """Mise à jour partielle : seules les catégories présentes sont modifiées."""

    loyers: CanalPreference | None = None
    factures: CanalPreference | None = None
    incidents: CanalPreference | None = None
    contrats: CanalPreference | None = None
    locataires: CanalPreference | None = None


StatutFiltre = Literal["tous", "non_lues", "lues"]
