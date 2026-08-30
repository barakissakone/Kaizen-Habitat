"""Schémas pour l'espace personnel du locataire (§9, §18) et sa fiche côté propriétaire (§9)."""
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr

from app.models.bien import TypeBienEnum
from app.models.chambre import StatutChambreEnum
from app.models.user import PremierLoyerModeEnum


class MonProfilOut(BaseModel):
    """Refonte espace locataire §11 : le locataire consulte ses informations,
    il ne les modifie jamais lui-même ici (le propriétaire reste la source)."""
    nom: str
    prenom: str
    email: EmailStr
    telephone: str | None = None
    bien_nom: str
    chambre_numero: str


class MonLogementOut(BaseModel):
    bien_nom: str
    bien_type: TypeBienEnum
    adresse: str | None = None
    ville: str | None = None
    code_postal: str | None = None
    photo_principale: str | None = None
    equipements: str | None = None
    description: str | None = None

    chambre_numero: str
    chambre_nom: str | None = None
    loyer_mensuel: Decimal
    charges: Decimal
    caution: Decimal
    echeance_jour_du_mois: int
    statut: StatutChambreEnum


class LocataireItemOut(BaseModel):
    """Fiche d'un locataire, telle que listée par son propriétaire (§9)."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    nom: str
    prenom: str
    email: EmailStr
    telephone: str | None = None
    date_creation: datetime

    bien_id: int
    bien_nom: str
    chambre_id: int
    chambre_numero: str
    loyer_mensuel: Decimal
    charges: Decimal
    caution: Decimal
    chambre_statut: StatutChambreEnum

    # PENDING : dossier créé, chambre affectée, invitation envoyée, mais le
    # locataire n'a pas encore activé son compte. ACTIVE : compte activé.
    # INVITATION_EXPIRED : jamais activé et le code a expiré (renvoyable).
    statut_compte: Literal["PENDING", "ACTIVE", "INVITATION_EXPIRED"]

    # Dossier d'entrée locative — renseigné à l'invitation, recopié à l'activation.
    date_naissance: date | None = None
    lieu_naissance: str | None = None
    nationalite: str | None = None
    date_entree: date | None = None
    date_debut_contrat: date | None = None
    date_fin_contrat: date | None = None
    notes: str | None = None

    # Correction logique loyers/échéances §1 : date de début de facturation
    # réellement appliquée — distincte de date_entree/date_debut_contrat.
    date_debut_loyer: date | None = None
    premier_loyer_mode: PremierLoyerModeEnum


class LocataireArchiveOut(BaseModel):
    """Confirmation renvoyée après archivage : la chambre n'est plus rattachée,
    d'où un schéma distinct de LocataireItemOut (qui l'exige)."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    nom: str
    prenom: str
    archive_le: datetime
