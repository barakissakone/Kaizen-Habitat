import enum

from sqlalchemy import Column, Integer, String, Text, Enum, Numeric, DateTime, ForeignKey, Date
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class StatutChambreEnum(str, enum.Enum):
    libre = "Libre"
    occupee = "Occupée"
    en_travaux = "En travaux"
    indisponible = "Indisponible"


class Chambre(Base):
    """Cahier des charges, section 8 : Gestion des chambres."""
    __tablename__ = "chambres"

    id = Column(Integer, primary_key=True, index=True)
    bien_id = Column(Integer, ForeignKey("biens.id", ondelete="CASCADE"), nullable=False)

    numero = Column(String(20), nullable=False)
    nom = Column(String(100), nullable=True)
    description = Column(Text, nullable=True)

    loyer_mensuel = Column(Numeric(12, 2), nullable=False, default=0)
    caution = Column(Numeric(12, 2), default=0)
    charges = Column(Numeric(12, 2), default=0)
    echeance_jour_du_mois = Column(Integer, default=5)  # section 11

    statut = Column(Enum(StatutChambreEnum), default=StatutChambreEnum.libre, index=True)
    date_disponibilite = Column(Date, nullable=True)

    date_creation = Column(DateTime(timezone=True), server_default=func.now())

    bien = relationship("Bien", back_populates="chambres")
    # Le ou les locataires (historique) de cette chambre. Le locataire ACTUEL
    # est celui dont chambre_id pointe ici (voir User.chambre).
    locataire = relationship("User", back_populates="chambre", uselist=False, foreign_keys="User.chambre_id")

    # TODO cahier des charges §8 : historique des occupants (table séparée
    # HistoriqueOccupation si on veut garder trace des locataires précédents
    # au-delà de la seule relation "locataire actuel").
