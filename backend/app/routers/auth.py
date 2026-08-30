from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.auth import LoginRequest, TokenResponse, ActivationRequest
from app.services import auth_service
from app.services.rate_limit import enforce_rate_limit

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    enforce_rate_limit(
        f"login:{request.client.host}:{payload.email.lower()}", max_attempts=5, window_seconds=300
    )
    try:
        user, token = auth_service.authenticate(db, payload.email, payload.password, payload.role_attendu)
    except auth_service.AuthError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)

    return TokenResponse(access_token=token, role=user.role, nom=user.nom, prenom=user.prenom)


@router.post("/activation", status_code=201)
def activation(payload: ActivationRequest, request: Request, db: Session = Depends(get_db)):
    """
    Cahier des charges §5 et §6 : "Première connexion" avec un code, pour un
    propriétaire OU un locataire (le rôle est déterminé par le type d'invitation).
    """
    enforce_rate_limit(f"activation:{request.client.host}", max_attempts=10, window_seconds=600)
    try:
        auth_service.activer_compte_par_code(
            db,
            code=payload.code,
            nom=payload.nom,
            prenom=payload.prenom,
            email=payload.email,
            password=payload.password,
            confirm_password=payload.confirm_password,
        )
    except auth_service.AuthError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)

    return {"message": "Compte activé. Vous pouvez vous connecter."}


class MotDePasseOublieRequest(BaseModel):
    email: EmailStr


class ReinitialiserMotDePasseRequest(BaseModel):
    token: str
    nouveau_password: str


@router.post("/mot-de-passe-oublie")
def mot_de_passe_oublie(payload: MotDePasseOublieRequest, request: Request, db: Session = Depends(get_db)):
    enforce_rate_limit(
        f"reset:{request.client.host}:{payload.email.lower()}", max_attempts=3, window_seconds=600
    )
    auth_service.demander_reinitialisation(db, payload.email)
    # Message identique que le compte existe ou non (ne pas révéler l'existence d'un email).
    return {"message": "Si un compte existe avec cette adresse, un lien vient d'être envoyé."}


@router.post("/reinitialiser-mot-de-passe")
def reinitialiser_mot_de_passe(payload: ReinitialiserMotDePasseRequest, db: Session = Depends(get_db)):
    try:
        auth_service.reinitialiser_mot_de_passe(db, payload.token, payload.nouveau_password)
    except auth_service.AuthError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    return {"message": "Mot de passe réinitialisé. Vous pouvez vous connecter."}
