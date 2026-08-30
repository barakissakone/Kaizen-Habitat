from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User, RoleEnum
from app.security import decode_access_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Identifiants invalides ou expirés.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.id == int(user_id)).first()
    if user is None or not user.is_active:
        raise credentials_exception
    return user


def require_role(*allowed_roles: RoleEnum):
    """
    Garde-fou d'accès par rôle. Cahier des charges §28 :
    "Un propriétaire ne pourra accéder qu'à ses propres biens.
     Un locataire ne pourra accéder qu'à ses propres informations."
    - admin        : gère les comptes/invitations, pas les données métier des biens.
    - proprietaire : accès uniquement à SES biens/chambres/locataires/paiements.
    - locataire    : accès uniquement à SES informations (contrat, paiements, reçus).
    Ici on ne vérifie que le rôle ; le filtrage par propriété (ex: proprietaire_id
    == current_user.id) est fait dans chaque endpoint qui manipule des ressources
    appartenant à un utilisateur précis (voir routers/biens.py, chambres.py...).
    """

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Accès non autorisé pour ce rôle.",
            )
        return current_user

    return dependency


require_admin = require_role(RoleEnum.admin)
require_proprietaire = require_role(RoleEnum.proprietaire)
require_locataire = require_role(RoleEnum.locataire)
require_admin_or_proprietaire = require_role(RoleEnum.admin, RoleEnum.proprietaire)
require_proprietaire_ou_locataire = require_role(RoleEnum.proprietaire, RoleEnum.locataire)
