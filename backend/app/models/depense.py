import enum

from sqlalchemy import Column, Integer, String, Text, Numeric, Date, DateTime, Enum, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class CategorieDepenseEnum(str, enum.Enum):
    plomberie = "Plomberie"
    electricite = "Électricité"
    reparation = "Réparation"
    entretien = "Entretien"
    travaux = "Travaux"
    autre = "Autre"


class Depense(Base):
    """Cahier des charges §13 : suivi des dépenses liées aux biens (hors
    gestion locative — jamais mêlé aux loyers/paiements des locataires)."""
    __tablename__ = "depenses"

    id = Column(Integer, primary_key=True, index=True)
    bien_id = Column(Integer, ForeignKey("biens.id", ondelete="CASCADE"), nullable=False, index=True)
    chambre_id = Column(Integer, ForeignKey("chambres.id", ondelete="SET NULL"), nullable=True, index=True)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    # Refonte Incidents & Interventions §8 : traçabilité — une dépense issue
    # d'une intervention reste liée à l'incident ET à l'intervention qui l'a
    # générée, même si l'intervention ou l'incident est ensuite archivé
    # (SET NULL seulement en cas de suppression réelle, pas d'archivage).
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True)
    intervention_id = Column(Integer, ForeignKey("interventions.id", ondelete="SET NULL"), nullable=True, index=True)

    categorie = Column(Enum(CategorieDepenseEnum), nullable=False)
    montant = Column(Numeric(12, 2), nullable=False)
    date_depense = Column(Date, nullable=False, index=True)
    description = Column(Text, nullable=True)

    date_creation = Column(DateTime(timezone=True), server_default=func.now())

    bien = relationship("Bien")
    chambre = relationship("Chambre")
    proprietaire = relationship("User")
    incident = relationship("Incident")
    intervention = relationship("Intervention")
