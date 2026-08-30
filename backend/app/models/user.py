import enum

from sqlalchemy import Column, Integer, String, Enum, DateTime, Date, Text, ForeignKey, Boolean, JSON
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class RoleEnum(str, enum.Enum):
    """
    Cahier des charges, section 3 : trois rôles, permissions différentes.
    - admin        : connexion uniquement, gère les propriétaires
    - proprietaire : connexion uniquement, créé par l'admin (section 5)
    - locataire    : inscription par code puis connexion (section 6)
    """
    admin = "admin"
    proprietaire = "proprietaire"
    locataire = "locataire"


class PremierLoyerModeEnum(str, enum.Enum):
    """Correction logique loyers/échéances §1 : comment calculer la toute
    première période facturable d'un locataire à partir de sa date d'entrée.
    - mois_suivant : le loyer démarre le 1er du mois suivant l'entrée (défaut).
    - mois_complet : le loyer démarre dès le 1er du mois d'entrée, montant plein.
    - prorata      : le loyer démarre dès le 1er du mois d'entrée, montant
                      calculé au prorata des jours réellement occupés ce mois-là.
    Ne concerne que la toute première échéance — voir loyer_service."""
    mois_suivant = "mois_suivant"
    mois_complet = "mois_complet"
    prorata = "prorata"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    nom = Column(String(100), nullable=False)
    prenom = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    telephone = Column(String(20), nullable=True)
    # Null tant que le compte n'est pas activé (locataire pré-créé à
    # l'invitation, avant sa première connexion — cf. statut_compte).
    password_hash = Column(String(255), nullable=True)
    role = Column(Enum(RoleEnum), nullable=False, index=True)
    is_active = Column(Boolean, default=True)
    reset_token = Column(String(255), nullable=True)
    reset_expire = Column(DateTime(timezone=True), nullable=True)

    # Un locataire est toujours rattaché à une chambre précise (section 8/9)
    chambre_id = Column(Integer, ForeignKey("chambres.id", ondelete="SET NULL"), nullable=True)
    chambre = relationship("Chambre", back_populates="locataire", foreign_keys=[chambre_id])

    # Invitation à l'origine du compte locataire — créé dès l'invitation
    # (pas seulement à l'activation) pour que le propriétaire voie et gère
    # immédiatement son dossier (documents, contrat, loyers) sans attendre
    # que le locataire active son compte. Sert aussi à retrouver le code
    # pour un renvoi manuel et à détecter une invitation expirée.
    invitation_id = Column(Integer, ForeignKey("invitations.id", ondelete="SET NULL"), nullable=True)
    invitation = relationship("Invitation", foreign_keys=[invitation_id])

    # Archivage d'un locataire (départ du logement) : son historique (loyers,
    # paiements, contrats, documents) reste intact, seule la chambre associée
    # se libère. Distinct de is_active, qui désactive juste la connexion.
    archive_le = Column(DateTime(timezone=True), nullable=True)

    # Dossier d'entrée locative (locataire uniquement) : recopié depuis
    # l'Invitation à l'activation du compte (cf. auth_service).
    date_naissance = Column(Date, nullable=True)
    lieu_naissance = Column(String(200), nullable=True)
    nationalite = Column(String(100), nullable=True)
    date_entree = Column(Date, nullable=True)
    date_debut_contrat = Column(Date, nullable=True)
    date_fin_contrat = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)

    # Correction logique loyers/échéances §1/§10 : date de la toute première
    # période de loyer réellement facturable — distincte de date_entree
    # (emménagement) et de date_debut_contrat (bail). C'est LA source de
    # vérité utilisée par loyer_service.obtenir_ou_creer_echeance pour ne
    # jamais générer d'échéance (donc jamais de retard/notification) avant
    # cette date. Nullable pour les locataires déjà existants avant cette
    # correction — voir la migration de rétro-remplissage.
    date_debut_loyer = Column(Date, nullable=True)
    premier_loyer_mode = Column(
        Enum(PremierLoyerModeEnum), default=PremierLoyerModeEnum.mois_suivant, nullable=False
    )

    date_creation = Column(DateTime(timezone=True), server_default=func.now())

    # Notifications & Automatisations §11 : préférences app/email par
    # catégorie (loyers, factures, incidents, contrats, locataires). Clé
    # absente ou valeur absente = comportement par défaut (tout activé) —
    # voir notification_service._preference_active. Jamais NULL pour éviter
    # un cas particulier à chaque lecture.
    preferences_notifications = Column(JSON, nullable=False, default=dict, server_default="{}")

    # Biens possédés (si role == proprietaire)
    biens = relationship("Bien", back_populates="proprietaire")
