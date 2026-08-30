"""Schémas Pydantic pour Incident (§15/§25, refonte Incidents & Interventions)."""
from datetime import date, datetime

from pydantic import BaseModel

from app.models.incident import CategorieIncidentEnum, PrioriteIncidentEnum, StatutIncidentEnum, StatutInterventionEnum


class IncidentCreate(BaseModel):
    categorie: CategorieIncidentEnum
    priorite: PrioriteIncidentEnum = PrioriteIncidentEnum.normale
    titre: str
    description: str | None = None


class StatutIncidentUpdate(BaseModel):
    statut: StatutIncidentEnum


class PrioriteIncidentUpdate(BaseModel):
    priorite: PrioriteIncidentEnum


class CommentaireCreate(BaseModel):
    message: str


class CommentaireOut(BaseModel):
    id: int
    auteur_id: int
    auteur_nom: str
    auteur_role: str
    message: str
    date_creation: datetime


class EvenementOut(BaseModel):
    id: int
    type: str
    libelle: str
    date_creation: datetime


class InterventionCreate(BaseModel):
    prestataire: str
    date_prevue: date | None = None
    description: str | None = None


class InterventionUpdate(BaseModel):
    prestataire: str | None = None
    date_prevue: date | None = None
    description: str | None = None
    statut: StatutInterventionEnum | None = None


class InterventionOut(BaseModel):
    id: int
    incident_id: int
    prestataire: str
    date_prevue: date | None = None
    description: str | None = None
    statut: StatutInterventionEnum
    date_creation: datetime
    date_maj: datetime
    nb_depenses: int = 0


class IncidentOut(BaseModel):
    id: int
    categorie: CategorieIncidentEnum
    priorite: PrioriteIncidentEnum
    titre: str
    description: str | None = None
    statut: StatutIncidentEnum
    locataire_id: int
    locataire_nom: str
    locataire_prenom: str
    bien_id: int
    bien_nom: str
    chambre_id: int
    chambre_numero: str
    date_creation: datetime
    date_maj: datetime
    archive_le: datetime | None = None
    nb_commentaires: int = 0
    nb_photos: int = 0
    nb_interventions: int = 0


class IncidentDetailOut(IncidentOut):
    commentaires: list[CommentaireOut] = []
    interventions: list[InterventionOut] = []
    evenements: list[EvenementOut] = []
