"""Schémas Pydantic pour Invitation (codes uniques admin->propriétaire, propriétaire->locataire)."""
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, EmailStr
from app.models.invitation import TypeInvitationEnum
from app.models.user import PremierLoyerModeEnum


class InvitationCreate(BaseModel):
    nom: str
    prenom: str
    email: EmailStr
    telephone: str | None = None

    # Dossier d'entrée locative (invitation locataire uniquement — ignoré,
    # sans effet, pour une invitation propriétaire créée par l'admin).
    date_naissance: date | None = None
    lieu_naissance: str | None = None
    nationalite: str | None = None
    date_entree: date | None = None
    date_debut_contrat: date | None = None
    date_fin_contrat: date | None = None
    notes: str | None = None

    # Conditions locatives — mettent à jour la chambre choisie (seule source
    # de vérité pour le loyer/charges/caution, déjà utilisée par le suivi
    # des loyers et les contrats).
    loyer_mensuel: Decimal | None = None
    charges: Decimal | None = None
    caution: Decimal | None = None
    echeance_jour_du_mois: int | None = None

    # Correction logique loyers/échéances §1 : date de début de facturation.
    # Si absente, calculée depuis date_entree + premier_loyer_mode (voir
    # loyer_service.calculer_date_debut_loyer_par_defaut).
    date_debut_loyer: date | None = None
    premier_loyer_mode: PremierLoyerModeEnum = PremierLoyerModeEnum.mois_suivant
    # Autorise explicitement une date de début de loyer antérieure à la date
    # d'entrée (cas métier particulier — §1) ; sinon rejetée en 400.
    confirmer_anteriorite: bool = False


class InvitationOut(BaseModel):
    id: int
    code: str
    type_invitation: TypeInvitationEnum
    nom: str
    prenom: str
    email: EmailStr
    utilisee: bool
    date_creation: datetime
    date_expiration: datetime | None = None
