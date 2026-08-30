import enum

from sqlalchemy import Column, Integer, String, Text, Enum, Date, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class CategorieIncidentEnum(str, enum.Enum):
    fuite_eau = "Fuite d'eau"
    electrique = "Problème électrique"
    chauffage = "Chauffage"
    wifi = "Wi-Fi"
    serrure = "Serrure"
    fenetre = "Fenêtre"
    mobilier = "Mobilier"
    parties_communes = "Parties communes"
    autre = "Autre"


class StatutIncidentEnum(str, enum.Enum):
    """Cahier des charges §15/§25 : workflow simple, pas de sous-états —
    NOUVEAU -> PRIS_EN_CHARGE -> EN_COURS -> RESOLU. L'archivage (§16, refonte
    Incidents & Interventions) est géré séparément via `archive_le`, jamais
    comme un cinquième statut — même convention que Bien/Facture/Locataire."""
    nouveau = "NOUVEAU"
    pris_en_charge = "PRIS_EN_CHARGE"
    en_cours = "EN_COURS"
    resolu = "RESOLU"


class PrioriteIncidentEnum(str, enum.Enum):
    """Refonte Incidents & Interventions §4 : la priorité est choisie par le
    locataire au signalement, modifiable ensuite par le propriétaire."""
    basse = "Basse"
    normale = "Normale"
    haute = "Haute"
    urgente = "Urgente"


class Incident(Base):
    """Signalement d'un problème par un locataire dans son logement."""
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    chambre_id = Column(Integer, ForeignKey("chambres.id", ondelete="CASCADE"), nullable=False, index=True)
    locataire_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    categorie = Column(Enum(CategorieIncidentEnum), nullable=False)
    priorite = Column(Enum(PrioriteIncidentEnum), default=PrioriteIncidentEnum.normale, nullable=False, index=True)
    titre = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    statut = Column(Enum(StatutIncidentEnum), default=StatutIncidentEnum.nouveau, nullable=False, index=True)

    date_creation = Column(DateTime(timezone=True), server_default=func.now())
    date_maj = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    archive_le = Column(DateTime(timezone=True), nullable=True)

    chambre = relationship("Chambre")
    locataire = relationship("User", foreign_keys=[locataire_id])
    proprietaire = relationship("User", foreign_keys=[proprietaire_id])
    commentaires = relationship(
        "IncidentCommentaire", back_populates="incident", cascade="all, delete-orphan",
        order_by="IncidentCommentaire.date_creation",
    )
    interventions = relationship(
        "Intervention", back_populates="incident", cascade="all, delete-orphan",
        order_by="Intervention.date_creation",
    )
    evenements = relationship(
        "IncidentEvenement", back_populates="incident", cascade="all, delete-orphan",
        order_by="IncidentEvenement.date_creation",
    )


class IncidentCommentaire(Base):
    """Échange locataire/propriétaire sur un incident."""
    __tablename__ = "incident_commentaires"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    auteur_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    message = Column(Text, nullable=False)
    date_creation = Column(DateTime(timezone=True), server_default=func.now())

    incident = relationship("Incident", back_populates="commentaires")
    auteur = relationship("User")


class StatutInterventionEnum(str, enum.Enum):
    a_planifier = "À planifier"
    planifiee = "Planifiée"
    en_cours = "En cours"
    terminee = "Terminée"
    annulee = "Annulée"


class Intervention(Base):
    """Refonte Incidents & Interventions §7 : intervention d'un prestataire
    déclenchée par le propriétaire pour traiter un incident. Une intervention
    peut ensuite générer une ou plusieurs Depense (§8) — jamais l'inverse."""
    __tablename__ = "interventions"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    prestataire = Column(String(200), nullable=False)
    date_prevue = Column(Date, nullable=True)
    description = Column(Text, nullable=True)
    statut = Column(Enum(StatutInterventionEnum), default=StatutInterventionEnum.a_planifier, nullable=False)

    date_creation = Column(DateTime(timezone=True), server_default=func.now())
    date_maj = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    incident = relationship("Incident", back_populates="interventions")
    proprietaire = relationship("User")


class IncidentEvenement(Base):
    """Refonte Incidents & Interventions §2/§10 : timeline append-only —
    jamais modifiée ni supprimée, contrairement à `Incident.statut` qui lui
    n'expose que l'état courant. C'est cette table qui porte l'historique
    réel (« ne jamais perdre ces informations »)."""
    __tablename__ = "incident_evenements"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String(50), nullable=False)  # creation | priorite | statut | intervention | depense
    libelle = Column(String(300), nullable=False)
    date_creation = Column(DateTime(timezone=True), server_default=func.now())

    incident = relationship("Incident", back_populates="evenements")
