"""Schémas Pydantic pour le tableau de bord et les listes de l'espace admin (§21, §2)."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr


class DashboardAdminOut(BaseModel):
    """§10 : administration de la plateforme uniquement — jamais de données
    financières ou d'activité locative privée d'un propriétaire."""
    nb_proprietaires: int
    nb_proprietaires_actifs: int
    nb_proprietaires_desactives: int
    nb_proprietaires_archives: int
    utilisateurs_actifs: int
    invitations_en_attente: int


class ProprietaireOut(BaseModel):
    """§2, §7 : uniquement les informations nécessaires à la gestion du
    COMPTE — jamais le détail de son activité locative (biens, locataires,
    paiements...)."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    nom: str
    prenom: str
    email: EmailStr
    telephone: str | None = None
    is_active: bool
    date_creation: datetime
    archive_le: datetime | None = None
