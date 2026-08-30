import enum

from sqlalchemy import Column, Integer, String, Enum, DateTime, Date, Text, ForeignKey, Boolean
from sqlalchemy.sql import func

from app.database import Base
from app.models.user import PremierLoyerModeEnum


class TypeInvitationEnum(str, enum.Enum):
    proprietaire = "proprietaire"  # créée par un admin (section 5)
    locataire = "locataire"        # créée par un propriétaire (section 6)


class Invitation(Base):
    """
    Cahier des charges, section 5 (invitation propriétaire) et section 6
    (invitation locataire) : un code unique, à usage unique, expirable.
    """
    __tablename__ = "invitations"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, nullable=False, index=True)
    type_invitation = Column(Enum(TypeInvitationEnum), nullable=False)

    # Coordonnées de la personne invitée, saisies avant l'envoi du code
    nom = Column(String(100), nullable=False)
    prenom = Column(String(100), nullable=False)
    email = Column(String(255), nullable=False)
    telephone = Column(String(20), nullable=True)

    # Si invitation locataire : pour quelle chambre ?
    chambre_id = Column(Integer, ForeignKey("chambres.id", ondelete="CASCADE"), nullable=True)

    # Dossier d'entrée locative (invitation locataire uniquement) : identité et
    # dates saisies par le propriétaire, recopiées sur le User à l'activation
    # (cf. auth_service.activer_compte_par_code) — le loyer/charges/caution
    # restent portés par la Chambre, seule source de vérité déjà utilisée
    # ailleurs (échéances, contrats).
    date_naissance = Column(Date, nullable=True)
    lieu_naissance = Column(String(200), nullable=True)
    nationalite = Column(String(100), nullable=True)
    date_entree = Column(Date, nullable=True)
    date_debut_contrat = Column(Date, nullable=True)
    date_fin_contrat = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)

    # Correction logique loyers/échéances §1 : mêmes champs que sur User,
    # recopiés dessus à l'invitation (voir proprietaires.inviter_locataire) —
    # conservés ici uniquement pour l'audit/traçabilité de l'invitation d'origine.
    date_debut_loyer = Column(Date, nullable=True)
    premier_loyer_mode = Column(Enum(PremierLoyerModeEnum), nullable=True)

    # Qui a créé l'invitation (admin_id si proprietaire, proprietaire_id si locataire)
    cree_par_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    utilisee = Column(Boolean, default=False)
    date_creation = Column(DateTime(timezone=True), server_default=func.now())
    date_expiration = Column(DateTime(timezone=True), nullable=True)
