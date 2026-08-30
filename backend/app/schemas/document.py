"""Schémas Pydantic pour les justificatifs (Document) liés à un locataire ou une invitation."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    locataire_id: int | None = None
    invitation_id: int | None = None
    nom_fichier: str
    type_document: str | None = None
    mime_type: str | None = None
    taille_octets: int | None = None
    date_upload: datetime
