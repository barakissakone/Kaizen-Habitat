from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey
from sqlalchemy.sql import func

from app.database import Base


class Notification(Base):
    """Cahier des charges §15 : notification in-app. `type` reste une chaîne
    libre (pas d'Enum) pour rester extensible à de futurs déclencheurs
    (retard de paiement, contrat, incident...) sans nouvelle migration."""
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    type = Column(String(50), nullable=False)
    titre = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    lien = Column(String(300), nullable=True)  # chemin frontend relatif (ex. /locataire/recus)

    lu = Column(Boolean, default=False, nullable=False)
    date_creation = Column(DateTime(timezone=True), server_default=func.now())

    # Notifications & Automatisations §13 : clé d'idempotence — un événement
    # métier (ex. « échéance #42 en retard », « rappel J-7 échéance #42 »)
    # ne doit jamais produire deux lignes. Nullable : les notifications
    # ponctuelles sans risque de répétition (ex. archivage manuel) n'en ont
    # pas besoin. Unique quand présente, vérifiée par notification_service
    # avant toute insertion.
    cle_dedup = Column(String(150), nullable=True, unique=True, index=True)
