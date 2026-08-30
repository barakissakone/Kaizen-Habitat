import enum

from sqlalchemy import Column, Integer, String, Numeric, Date, DateTime, Enum, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class StatutContratEnum(str, enum.Enum):
    brouillon = "Brouillon"
    genere = "Généré"
    envoye = "Envoyé"
    archive = "Archivé"


class Contrat(Base):
    """Cahier des charges, section 10 : contrat de bail (version minimale)."""
    __tablename__ = "contrats"

    id = Column(Integer, primary_key=True, index=True)
    chambre_id = Column(Integer, ForeignKey("chambres.id", ondelete="CASCADE"), nullable=False)
    locataire_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    date_debut = Column(Date, nullable=False)
    montant_loyer = Column(Numeric(12, 2), nullable=False)
    montant_caution = Column(Numeric(12, 2), default=0)

    chemin_pdf = Column(String(500), nullable=True)  # clé S3/MinIO
    statut = Column(Enum(StatutContratEnum), default=StatutContratEnum.brouillon, nullable=False)
    date_creation = Column(DateTime(timezone=True), server_default=func.now())
    date_envoi = Column(DateTime(timezone=True), nullable=True)

    chambre = relationship("Chambre")
    locataire = relationship("User", foreign_keys=[locataire_id])

    # TODO §10 : date_fin, conditions (texte libre) une fois le cycle de vie du bail précisé.
