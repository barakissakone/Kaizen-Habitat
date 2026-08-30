import enum

from sqlalchemy import Column, Integer, String, Numeric, Date, DateTime, Enum, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class StatutEnvoiEnum(str, enum.Enum):
    """Statut de l'envoi email du reçu — jamais silencieux : un échec reste
    visible et renvoyable manuellement par le propriétaire (§ reçus)."""
    pending = "PENDING"
    sent = "SENT"
    failed = "FAILED"


class Recu(Base):
    """Cahier des charges §16-17 : reçu de paiement PDF, généré automatiquement
    à l'enregistrement d'un paiement — jamais sur action manuelle.

    Un paiement peut couvrir plusieurs échéances (avance sur plusieurs mois) :
    un reçu est généré PAR AFFECTATION (PaiementAffectation), donc un par mois
    réellement couvert, chacun avec son propre montant payé / reste à payer."""
    __tablename__ = "recus"

    id = Column(Integer, primary_key=True, index=True)
    numero_unique = Column(String(30), unique=True, nullable=False, index=True)

    paiement_id = Column(Integer, ForeignKey("paiements.id", ondelete="CASCADE"), nullable=False, index=True)
    paiement_affectation_id = Column(
        Integer, ForeignKey("paiement_affectations.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    echeance_id = Column(Integer, ForeignKey("echeances_loyer.id", ondelete="CASCADE"), nullable=False, index=True)
    locataire_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    # Valeurs figées au moment de la génération (indépendantes d'un
    # changement ultérieur du loyer/charges de la chambre).
    periode = Column(Date, nullable=False)
    montant_loyer = Column(Numeric(12, 2), nullable=False)
    montant_charges = Column(Numeric(12, 2), nullable=False, default=0)
    montant_paye = Column(Numeric(12, 2), nullable=False)
    montant_restant = Column(Numeric(12, 2), nullable=False, default=0)

    chemin_pdf = Column(String(500), nullable=True)  # clé S3/MinIO — jamais d'URL publique
    statut_envoi = Column(Enum(StatutEnvoiEnum), default=StatutEnvoiEnum.pending, nullable=False)

    date_generation = Column(DateTime(timezone=True), server_default=func.now())
    date_envoi = Column(DateTime(timezone=True), nullable=True)

    paiement = relationship("Paiement")
    affectation = relationship("PaiementAffectation")
    echeance = relationship("EcheanceLoyer")
    locataire = relationship("User", foreign_keys=[locataire_id])
    proprietaire = relationship("User", foreign_keys=[proprietaire_id])
