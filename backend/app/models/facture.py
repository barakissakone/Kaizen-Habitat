import enum

from sqlalchemy import Boolean, Column, Integer, String, Text, Numeric, Date, DateTime, Enum, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class CategorieFactureEnum(str, enum.Enum):
    electricite = "Électricité"
    eau = "Eau"
    gaz = "Gaz"
    internet = "Internet / Wi-Fi"
    assurance = "Assurance"
    taxe = "Taxe"
    nettoyage = "Nettoyage"
    entretien = "Entretien"
    reparation = "Réparation"
    autre = "Autre"


class StatutFactureEnum(str, enum.Enum):
    a_payer = "À payer"
    payee = "Payée"
    en_retard = "En retard"
    annulee = "Annulée"


class FrequenceRecurrenceEnum(str, enum.Enum):
    mensuelle = "Mensuelle"
    trimestrielle = "Trimestrielle"
    annuelle = "Annuelle"


class Facture(Base):
    """Refonte espace propriétaire §9-16 : charges et factures fournisseur
    (électricité, eau, internet, assurance...) liées à un bien.

    Distinct de Depense (§13) : une Depense est une sortie d'argent ponctuelle
    (réparation, travaux), une Facture est émise par un fournisseur, peut être
    récurrente, et suit un cycle À PAYER -> PAYÉE/EN RETARD. Les deux ne sont
    volontairement pas fusionnées pour garder cette distinction explicite.
    """
    __tablename__ = "factures"

    id = Column(Integer, primary_key=True, index=True)
    proprietaire_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    bien_id = Column(Integer, ForeignKey("biens.id", ondelete="CASCADE"), nullable=False, index=True)
    chambre_id = Column(Integer, ForeignKey("chambres.id", ondelete="SET NULL"), nullable=True, index=True)

    fournisseur = Column(String(255), nullable=False)
    categorie = Column(Enum(CategorieFactureEnum), nullable=False)
    periode = Column(Date, nullable=False, index=True)  # 1er jour du mois concerné
    date_facture = Column(Date, nullable=True)
    date_echeance = Column(Date, nullable=False, index=True)

    montant_ht = Column(Numeric(12, 2), nullable=True)
    montant_tva = Column(Numeric(12, 2), nullable=True)
    montant = Column(Numeric(12, 2), nullable=False)  # montant TTC dû
    montant_paye = Column(Numeric(12, 2), nullable=False, default=0)
    date_paiement = Column(Date, nullable=True)

    statut = Column(Enum(StatutFactureEnum), default=StatutFactureEnum.a_payer, nullable=False, index=True)
    description = Column(Text, nullable=True)

    # §7/11 : récurrence — ne génère jamais automatiquement une nouvelle
    # facture "officielle" ; crée seulement une échéance interne que le
    # propriétaire valide explicitement (voir facture_service.generer_prochaine_echeance).
    is_recurring = Column(Boolean, default=False, nullable=False)
    frequence = Column(Enum(FrequenceRecurrenceEnum), nullable=True)
    date_prochaine_echeance = Column(Date, nullable=True)

    date_creation = Column(DateTime(timezone=True), server_default=func.now())
    date_maj = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    archive_le = Column(DateTime(timezone=True), nullable=True)

    bien = relationship("Bien")
    chambre = relationship("Chambre")
    proprietaire = relationship("User")
