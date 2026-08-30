from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_admin
from app.models.invitation import Invitation, TypeInvitationEnum
from app.models.user import User, RoleEnum
from app.schemas.admin import DashboardAdminOut, ProprietaireOut
from app.schemas.invitation import InvitationCreate, InvitationOut
from app.schemas.user import UserOut, UtilisateurUpdate
from app.services import admin_service, invitation_service

router = APIRouter(prefix="/admin", tags=["admin"])


@router.post("/proprietaires/inviter", response_model=InvitationOut, status_code=201)
def inviter_proprietaire(
    payload: InvitationCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """Cahier des charges §5 : l'administrateur crée l'invitation, le code est envoyé par e-mail."""
    return invitation_service.creer_invitation(
        db,
        type_invitation=TypeInvitationEnum.proprietaire,
        nom=payload.nom,
        prenom=payload.prenom,
        email=payload.email,
        telephone=payload.telephone,
        cree_par_id=current_admin.id,
    )


@router.get("/dashboard", response_model=DashboardAdminOut)
def tableau_de_bord(
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """§10 : administration de la plateforme uniquement — jamais de chiffres
    financiers ou d'activité locative privée d'un propriétaire."""
    proprietaires = db.query(User).filter(User.role == RoleEnum.proprietaire).all()
    nb_proprietaires_archives = sum(1 for p in proprietaires if p.archive_le is not None)
    nb_proprietaires_actifs = sum(1 for p in proprietaires if p.archive_le is None and p.is_active)
    nb_proprietaires_desactives = sum(1 for p in proprietaires if p.archive_le is None and not p.is_active)

    invitations_en_attente = db.query(func.count(Invitation.id)).filter(Invitation.utilisee.is_(False)).scalar() or 0
    utilisateurs_actifs = (
        db.query(func.count(User.id))
        .filter(User.is_active.is_(True), User.role != RoleEnum.admin)
        .scalar()
        or 0
    )

    return DashboardAdminOut(
        nb_proprietaires=len(proprietaires),
        nb_proprietaires_actifs=nb_proprietaires_actifs,
        nb_proprietaires_desactives=nb_proprietaires_desactives,
        nb_proprietaires_archives=nb_proprietaires_archives,
        utilisateurs_actifs=utilisateurs_actifs,
        invitations_en_attente=invitations_en_attente,
    )


@router.get("/proprietaires", response_model=list[ProprietaireOut])
def lister_proprietaires(
    search: str = "",
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    query = db.query(User).filter(User.role == RoleEnum.proprietaire)
    if search:
        like = f"%{search}%"
        query = query.filter((User.nom.ilike(like)) | (User.prenom.ilike(like)) | (User.email.ilike(like)))
    return query.order_by(User.date_creation.desc()).all()


@router.get("/invitations", response_model=list[InvitationOut])
def lister_invitations(
    type: TypeInvitationEnum | None = None,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    query = db.query(Invitation)
    if type:
        query = query.filter(Invitation.type_invitation == type)
    return query.order_by(Invitation.date_creation.desc()).all()


@router.post("/invitations/{invitation_id}/revoquer", status_code=204)
def revoquer_invitation(
    invitation_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    invitation_service.revoquer_invitation(db, invitation_id)


@router.post("/invitations/{invitation_id}/regenerer-code", response_model=InvitationOut)
def regenerer_code(
    invitation_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    try:
        return invitation_service.regenerer_code(db, invitation_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/utilisateurs", response_model=list[UserOut])
def lister_utilisateurs(
    role: RoleEnum | None = None,
    search: str = "",
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    if search:
        like = f"%{search}%"
        query = query.filter((User.nom.ilike(like)) | (User.prenom.ilike(like)) | (User.email.ilike(like)))
    return query.order_by(User.date_creation.desc()).all()


def _get_utilisateur_ou_404(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    return user


def _get_proprietaire_ou_404(db: Session, user_id: int) -> User:
    """§1 : l'admin gère le COMPTE propriétaire, jamais un locataire ni un
    autre admin via ces routes — l'activité locative reste au propriétaire."""
    user = db.query(User).filter(User.id == user_id, User.role == RoleEnum.proprietaire).first()
    if not user:
        raise HTTPException(status_code=404, detail="Propriétaire introuvable.")
    return user


@router.patch("/utilisateurs/{user_id}", response_model=UserOut)
def modifier_utilisateur(
    user_id: int,
    payload: UtilisateurUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """Corrige l'identité/les coordonnées du COMPTE d'un propriétaire (coquille,
    changement de numéro...) — jamais son activité locative, jamais un
    locataire (§1, §3, §8) : leur gestion appartient au propriétaire."""
    user = _get_proprietaire_ou_404(db, user_id)

    if payload.email is not None and payload.email != user.email:
        if db.query(User).filter(User.email == payload.email, User.id != user.id).first():
            raise HTTPException(status_code=400, detail="Cet e-mail est déjà utilisé par un autre compte.")
        user.email = payload.email
    if payload.nom is not None:
        user.nom = payload.nom
    if payload.prenom is not None:
        user.prenom = payload.prenom
    if payload.telephone is not None:
        user.telephone = payload.telephone

    db.commit()
    db.refresh(user)
    return user


@router.patch("/utilisateurs/{user_id}/activer", response_model=UserOut)
def activer_utilisateur(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    user = _get_utilisateur_ou_404(db, user_id)
    user.is_active = True
    db.commit()
    db.refresh(user)
    return user


@router.patch("/utilisateurs/{user_id}/desactiver", response_model=UserOut)
def desactiver_utilisateur(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    user = _get_utilisateur_ou_404(db, user_id)
    if user.role == RoleEnum.admin:
        raise HTTPException(status_code=400, detail="Impossible de désactiver un compte administrateur.")
    user.is_active = False
    db.commit()
    db.refresh(user)
    return user


@router.post("/utilisateurs/{user_id}/archiver", response_model=UserOut)
def archiver_proprietaire(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """§5 : distinct de la désactivation — retire le compte de l'administration
    courante (filtré hors de « Actifs »/« Désactivés ») sans toucher à ses
    données. Toujours restaurable."""
    proprietaire = _get_proprietaire_ou_404(db, user_id)
    if proprietaire.archive_le is None:
        proprietaire.archive_le = datetime.now(timezone.utc)
        proprietaire.is_active = False
        db.commit()
        db.refresh(proprietaire)
    return proprietaire


@router.post("/utilisateurs/{user_id}/restaurer", response_model=UserOut)
def restaurer_proprietaire(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    proprietaire = _get_proprietaire_ou_404(db, user_id)
    proprietaire.archive_le = None
    proprietaire.is_active = True
    db.commit()
    db.refresh(proprietaire)
    return proprietaire


@router.delete("/utilisateurs/{user_id}", status_code=204)
def supprimer_utilisateur(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """Suppression définitive — réservée au COMPTE propriétaire, et seulement
    sans historique réel (§1, §6, §28) : jamais un locataire (son compte
    appartient au propriétaire, cf. §8), jamais un admin."""
    user = _get_utilisateur_ou_404(db, user_id)

    if user.role == RoleEnum.admin:
        raise HTTPException(status_code=400, detail="Impossible de supprimer un compte administrateur.")
    if user.role == RoleEnum.locataire:
        raise HTTPException(
            status_code=400,
            detail="La gestion des locataires appartient au propriétaire — utilisez son espace de gestion.",
        )
    admin_service.verifier_suppression_proprietaire_possible(db, user.id)

    db.delete(user)
    db.commit()


# TODO cahier des charges §23 : GET /admin/journal-audit
