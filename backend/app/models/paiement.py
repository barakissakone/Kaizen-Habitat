import enum

from sqlalchemy import Column, Integer, Numeric, Date, DateTime, Enum, String, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class ModePaiementEnum(str, enum.Enum):
    virement = "Virement"
    especes = "Espèces"
    cheque = "Chèque"
    autre = "Autre"


class Paiement(Base):
    """Cahier des charges §12-14 : le propriétaire enregistre un paiement qu'il a
    reçu HORS Kaizen Habitat (aucun argent ne transite par la plateforme)."""
    __tablename__ = "paiements"

    id = Column(Integer, primary_key=True, index=True)
    locataire_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    montant = Column(Numeric(12, 2), nullable=False)
    date_paiement = Column(Date, nullable=False)
    mode_paiement = Column(Enum(ModePaiementEnum), nullable=False)
    commentaire = Column(String(500), nullable=True)

    date_creation = Column(DateTime(timezone=True), server_default=func.now())

    locataire = relationship("User", foreign_keys=[locataire_id])
    proprietaire = relationship("User", foreign_keys=[proprietaire_id])
    affectations = relationship("PaiementAffectation", back_populates="paiement", cascade="all, delete-orphan")

    # TODO §16 : lien vers Recu une fois le service de génération PDF activé.
