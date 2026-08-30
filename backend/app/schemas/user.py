"""Schémas Pydantic pour User (profil, mise à jour, sortie API)."""
from datetime import datetime
from pydantic import BaseModel, EmailStr, ConfigDict
from app.models.user import RoleEnum


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nom: str
    prenom: str
    email: EmailStr
    telephone: str | None = None
    role: RoleEnum
    is_active: bool
    chambre_id: int | None = None
    date_creation: datetime
    archive_le: datetime | None = None


class UtilisateurUpdate(BaseModel):
    """Admin uniquement : identité/coordonnées. Jamais le rôle ni le mot de
    passe via cette route (§27 — RBAC strict)."""
    nom: str | None = None
    prenom: str | None = None
    telephone: str | None = None
    email: EmailStr | None = None
