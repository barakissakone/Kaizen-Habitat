from sqlalchemy import Column, Integer, Numeric, ForeignKey
from sqlalchemy.orm import relationship

from app.database import Base


class PaiementAffectation(Base):
    """Table de liaison Paiement <-> EcheanceLoyer (§4) : un paiement peut
    couvrir plusieurs échéances (avance), une échéance peut recevoir
    plusieurs paiements (partiels successifs)."""
    __tablename__ = "paiement_affectations"

    id = Column(Integer, primary_key=True, index=True)
    paiement_id = Column(Integer, ForeignKey("paiements.id", ondelete="CASCADE"), nullable=False, index=True)
    echeance_id = Column(Integer, ForeignKey("echeances_loyer.id", ondelete="CASCADE"), nullable=False, index=True)
    montant_affecte = Column(Numeric(12, 2), nullable=False)

    paiement = relationship("Paiement", back_populates="affectations")
    echeance = relationship("EcheanceLoyer", back_populates="affectations")
