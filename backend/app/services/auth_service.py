"""Logique métier d'authentification, appelée par app/routers/auth.py."""
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.user import User, RoleEnum
from app.models.invitation import Invitation, TypeInvitationEnum
from app.models.document import Document
from app.security import hash_password, verify_password, create_access_token
from app.services import notification_service


class AuthError(Exception):
    """Erreur métier d'authentification (le router la traduit en HTTPException)."""
    def __init__(self, message: str, status_code: int = 400):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


def authenticate(db: Session, email: str, password: str, role_attendu: RoleEnum) -> tuple[User, str]:
    """Vérifie email/mot de passe/rôle et retourne (user, token). Lève AuthError sinon."""
    user = db.query(User).filter(User.email == email).first()

    # Message volontairement identique pour mauvais mot de passe, mauvais
    # rôle, OU compte pas encore activé (password_hash vide) — ne jamais
    # révéler l'état interne du compte à quelqu'un qui ne le possède pas.
    invalid = AuthError("Email, mot de passe ou espace incorrect.", 401)

    if not user or not user.password_hash or not verify_password(password, user.password_hash):
        raise invalid
    if user.role != role_attendu:
        raise invalid
    if not user.is_active:
        raise AuthError("Compte désactivé.", 403)

    token = create_access_token({"sub": str(user.id), "role": user.role.value})
    return user, token


def activer_compte_par_code(
    db: Session,
    code: str,
    nom: str,
    prenom: str,
    email: str,
    password: str,
    confirm_password: str,
) -> User:
    """
    Cahier des charges §5 (propriétaire) et §6 (locataire) : "Première connexion"
    avec un code -> définition du mot de passe -> activation du compte.
    Le rôle créé dépend du type de l'invitation trouvée.
    """
    if password != confirm_password:
        raise AuthError("Les mots de passe ne correspondent pas.")

    invitation = db.query(Invitation).filter(Invitation.code == code.upper()).first()
    if not invitation:
        raise AuthError("Code invalide.")
    if invitation.utilisee:
        raise AuthError("Ce code a déjà été utilisé.")
    date_expiration = invitation.date_expiration
    if date_expiration and date_expiration.tzinfo is None:
        # Certains backends (ex. SQLite, utilisé en tests) ne conservent pas
        # le fuseau horaire sur les colonnes DateTime(timezone=True) : la
        # valeur relue est naïve alors qu'elle a été écrite en UTC.
        date_expiration = date_expiration.replace(tzinfo=timezone.utc)
    if date_expiration and date_expiration < datetime.now(timezone.utc):
        raise AuthError("Ce code a expiré.")

    role = (
        RoleEnum.proprietaire
        if invitation.type_invitation == TypeInvitationEnum.proprietaire
        else RoleEnum.locataire
    )

    if role == RoleEnum.locataire:
        # Le compte locataire existe déjà (créé dès l'invitation — cf.
        # proprietaires.inviter_locataire) : l'activation ne fait que lui
        # attacher un mot de passe et confirmer son identité, jamais une
        # création. L'e-mail peut différer de celui saisi par le
        # propriétaire à l'invitation (ex. coquille corrigée) : on l'accepte
        # tant qu'il n'appartient pas à un AUTRE compte.
        user = db.query(User).filter(User.invitation_id == invitation.id).first()
        if not user:
            raise AuthError("Dossier locataire introuvable pour ce code.")
        if db.query(User).filter(User.email == email, User.id != user.id).first():
            raise AuthError("Cet e-mail est déjà enregistré.")
        user.nom = nom
        user.prenom = prenom
        user.email = email
        user.password_hash = hash_password(password)
    else:
        if db.query(User).filter(User.email == email).first():
            raise AuthError("Cet e-mail est déjà enregistré.")
        user = User(nom=nom, prenom=prenom, email=email, password_hash=hash_password(password), role=role)
        db.add(user)

    invitation.utilisee = True
    db.commit()
    db.refresh(user)

    # Filet de sécurité : pour un locataire, les documents déposés à
    # l'invitation portent déjà locataire_id depuis leur upload (le compte
    # existe dès l'invitation). Ce filtre ne rattrape que l'éventuel cas
    # où un document aurait été déposé sans ce rattachement immédiat.
    db.query(Document).filter(Document.invitation_id == invitation.id).update({"locataire_id": user.id})
    db.commit()

    if role == RoleEnum.locataire:
        notification_service.notifier(
            db,
            user_id=invitation.cree_par_id,
            type="compte_active",
            titre=f"{user.prenom} {user.nom} a activé son compte",
            message="Le locataire peut désormais se connecter à son espace Kaizen Habitat.",
            lien="/proprietaire/locataires",
            cle_dedup=f"compte_active:{user.id}",
        )

    return user


def demander_reinitialisation(db: Session, email: str) -> None:
    """
    Ne révèle jamais si l'email existe ou non (le router renvoie toujours le
    même message de succès). Envoie un lien si un compte correspond.
    """
    import secrets
    from datetime import datetime, timedelta, timezone as tz
    from app.services.email_service import send_password_reset_email

    user = db.query(User).filter(User.email == email).first()
    if not user:
        return

    token = secrets.token_hex(32)
    user.reset_token = token
    user.reset_expire = datetime.now(tz.utc) + timedelta(minutes=30)
    db.commit()

    send_password_reset_email(to_email=user.email, to_name=f"{user.prenom} {user.nom}", token=token)


def reinitialiser_mot_de_passe(db: Session, token: str, nouveau_password: str) -> None:
    from datetime import datetime, timezone as tz

    user = db.query(User).filter(User.reset_token == token).first()
    reset_expire = user.reset_expire if user else None
    if reset_expire and reset_expire.tzinfo is None:
        reset_expire = reset_expire.replace(tzinfo=tz.utc)
    if not user or not reset_expire or reset_expire < datetime.now(tz.utc):
        raise AuthError("Lien de réinitialisation invalide ou expiré.")

    user.password_hash = hash_password(nouveau_password)
    user.reset_token = None
    user.reset_expire = None
    db.commit()
