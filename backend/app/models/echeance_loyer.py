import enum

from sqlalchemy import Column, Integer, Numeric, Date, DateTime, Enum, ForeignKey, UniqueConstraint, Index
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class StatutEcheanceEnum(str, enum.Enum):
    """Cahier des charges §12-14 — jamais un simple booléen payé/impayé :
    le statut est recalculé à partir des paiements réellement affectés."""
    a_venir = "À venir"
    partiel = "Partiel"
    paye = "Payé"
    retard = "En retard"


class EcheanceLoyer(Base):
    """Une échéance de loyer mensuelle pour un locataire (RentDue)."""
    __tablename__ = "echeances_loyer"
    __table_args__ = (
        UniqueConstraint("locataire_id", "periode", name="uq_echeance_locataire_periode"),
        Index("ix_echeances_loyer_proprietaire_periode", "proprietaire_id", "periode"),
    )

    id = Column(Integer, primary_key=True, index=True)
    locataire_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    chambre_id = Column(Integer, ForeignKey("chambres.id", ondelete="CASCADE"), nullable=False, index=True)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    periode = Column(Date, nullable=False, index=True)  # 1er jour du mois concerné
    montant_attendu = Column(Numeric(12, 2), nullable=False)
    date_echeance = Column(Date, nullable=False, index=True)
    statut = Column(Enum(StatutEcheanceEnum), default=StatutEcheanceEnum.a_venir, nullable=False, index=True)

    date_creation = Column(DateTime(timezone=True), server_default=func.now())
    date_maj = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    locataire = relationship("User", foreign_keys=[locataire_id])
    proprietaire = relationship("User", foreign_keys=[proprietaire_id])
    chambre = relationship("Chambre")
    affectations = relationship("PaiementAffectation", back_populates="echeance", cascade="all, delete-orphan")
