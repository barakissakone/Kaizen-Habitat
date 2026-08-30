"""Logique métier des invitations, appelée par app/routers/admin.py et proprietaires.py."""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.invitation import Invitation, TypeInvitationEnum
from app.models.user import PremierLoyerModeEnum, User
from app.security import generate_unique_code
from app.services.email_service import send_invitation_email

DUREE_VALIDITE_JOURS = 14


def creer_invitation(
    db: Session,
    type_invitation: TypeInvitationEnum,
    nom: str,
    prenom: str,
    email: str,
    telephone: str | None,
    cree_par_id: int,
    chambre_id: int | None = None,
    date_naissance: date | None = None,
    lieu_naissance: str | None = None,
    nationalite: str | None = None,
    date_entree: date | None = None,
    date_debut_contrat: date | None = None,
    date_fin_contrat: date | None = None,
    notes: str | None = None,
    date_debut_loyer: date | None = None,
    premier_loyer_mode: PremierLoyerModeEnum = PremierLoyerModeEnum.mois_suivant,
) -> Invitation:
    """
    Cahier des charges §5 (admin invite un propriétaire) et §6 (propriétaire
    invite un locataire pour une chambre précise) : génère un code unique,
    l'enregistre, puis envoie l'e-mail d'invitation. Les champs de dossier
    (date_naissance...notes) ne concernent que l'invitation locataire.
    """
    prefix = "KZP" if type_invitation == TypeInvitationEnum.proprietaire else "KZL"
    code = generate_unique_code(prefix=prefix)

    invitation = Invitation(
        code=code,
        type_invitation=type_invitation,
        nom=nom,
        prenom=prenom,
        email=email,
        telephone=telephone,
        chambre_id=chambre_id,
        cree_par_id=cree_par_id,
        date_naissance=date_naissance,
        lieu_naissance=lieu_naissance,
        nationalite=nationalite,
        date_entree=date_entree,
        date_debut_contrat=date_debut_contrat,
        date_fin_contrat=date_fin_contrat,
        notes=notes,
        date_debut_loyer=date_debut_loyer,
        premier_loyer_mode=premier_loyer_mode,
        date_expiration=datetime.now(timezone.utc) + timedelta(days=DUREE_VALIDITE_JOURS),
    )
    db.add(invitation)
    db.commit()
    db.refresh(invitation)

    role_label = "propriétaire" if type_invitation == TypeInvitationEnum.proprietaire else "locataire"
    inviteur = db.query(User).filter(User.id == cree_par_id).first()
    inviter_name = f"{inviteur.prenom} {inviteur.nom}" if inviteur else "L'équipe Kaizen Habitat"
    send_invitation_email(
        to_email=email, to_name=f"{prenom} {nom}", code=code, role=role_label, inviter_name=inviter_name
    )

    return invitation


def revoquer_invitation(db: Session, invitation_id: int) -> None:
    """TODO cahier des charges §4 : révoquer une invitation non utilisée."""
    invitation = db.query(Invitation).filter(Invitation.id == invitation_id).first()
    if invitation and not invitation.utilisee:
        db.delete(invitation)
        db.commit()


def regenerer_code(db: Session, invitation_id: int) -> Invitation:
    """Cahier des charges §4 : régénère un code d'activation (ex. invitation
    expirée, code perdu) et renvoie l'e-mail d'invitation avec ce nouveau code."""
    invitation = db.query(Invitation).filter(Invitation.id == invitation_id).first()
    if not invitation:
        raise ValueError("Invitation introuvable.")
    prefix = invitation.code.split("-")[0]
    invitation.code = generate_unique_code(prefix=prefix)
    invitation.date_expiration = datetime.now(timezone.utc) + timedelta(days=DUREE_VALIDITE_JOURS)
    invitation.utilisee = False
    db.commit()
    db.refresh(invitation)

    role_label = "propriétaire" if invitation.type_invitation == TypeInvitationEnum.proprietaire else "locataire"
    inviteur = db.query(User).filter(User.id == invitation.cree_par_id).first()
    inviter_name = f"{inviteur.prenom} {inviteur.nom}" if inviteur else "L'équipe Kaizen Habitat"
    send_invitation_email(
        to_email=invitation.email,
        to_name=f"{invitation.prenom} {invitation.nom}",
        code=invitation.code,
        role=role_label,
        inviter_name=inviter_name,
    )

    return invitation
