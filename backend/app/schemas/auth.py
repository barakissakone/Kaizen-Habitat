from pydantic import BaseModel, EmailStr

from app.models.user import RoleEnum


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    role_attendu: RoleEnum  # le panneau utilisé côté frontend (locataire/proprietaire/admin)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: RoleEnum
    nom: str
    prenom: str


class ActivationRequest(BaseModel):
    """Activation par code (§5 propriétaire, §6 locataire) : le rôle dépend du type d'invitation trouvée."""
    code: str
    nom: str
    prenom: str
    email: EmailStr
    password: str
    confirm_password: str
