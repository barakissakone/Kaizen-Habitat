import enum

from sqlalchemy import Column, Integer, String, Text, Enum, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class TypeBienEnum(str, enum.Enum):
    maison = "Maison"
    appartement = "Appartement"
    immeuble = "Immeuble"
    residence = "Résidence"
    logement_individuel = "Logement individuel"


class Bien(Base):
    """Cahier des charges, section 7 : Gestion des biens."""
    __tablename__ = "biens"

    id = Column(Integer, primary_key=True, index=True)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    nom = Column(String(255), nullable=False)
    type_bien = Column(Enum(TypeBienEnum), default=TypeBienEnum.appartement)
    adresse = Column(String(255))
    ville = Column(String(100), index=True)
    code_postal = Column(String(20))
    description = Column(Text)
    equipements = Column(Text)  # liste libre ou JSON selon évolution
    photo_principale = Column(String(255), nullable=True)

    date_creation = Column(DateTime(timezone=True), server_default=func.now())
    archive_le = Column(DateTime(timezone=True), nullable=True)

    proprietaire = relationship("User", back_populates="biens")
    chambres = relationship("Chambre", back_populates="bien", cascade="all, delete-orphan")
