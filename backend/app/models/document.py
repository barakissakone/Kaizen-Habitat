from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class Document(Base):
    """Justificatifs liés à un locataire (pièce d'identité, revenus, etc.).

    Un document peut être déposé AVANT l'activation du compte locataire (au
    moment où le propriétaire l'invite : le User n'existe pas encore) — il
    est alors rattaché à l'Invitation. Dès l'activation (auth_service.
    activer_compte_par_code), locataire_id est renseigné rétroactivement.
    """
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    locataire_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    invitation_id = Column(Integer, ForeignKey("invitations.id", ondelete="CASCADE"), nullable=True, index=True)
    # Photo/document joint à un incident (§15/§25) — même infrastructure de
    # stockage/permissions que les justificatifs locataire, pas de service séparé.
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=True, index=True)
    # Justificatif d'une dépense (§13) — même infrastructure encore.
    depense_id = Column(Integer, ForeignKey("depenses.id", ondelete="CASCADE"), nullable=True, index=True)
    # Justificatif d'une facture/charge (refonte §9-16) — même infrastructure encore.
    facture_id = Column(Integer, ForeignKey("factures.id", ondelete="CASCADE"), nullable=True, index=True)

    nom_fichier = Column(String(255), nullable=False)
    chemin_stockage = Column(String(500), nullable=False)  # clé S3/MinIO
    type_document = Column(String(100), nullable=True)
    mime_type = Column(String(100), nullable=True)
    taille_octets = Column(Integer, nullable=True)

    date_upload = Column(DateTime(timezone=True), server_default=func.now())

    locataire = relationship("User")
    invitation = relationship("Invitation")
    incident = relationship("Incident")
    depense = relationship("Depense")
    facture = relationship("Facture")
