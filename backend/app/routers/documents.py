"""Justificatifs locataires (pièce d'identité, revenus, etc.) — upload/liste/téléchargement/suppression.

Sécurité (données sensibles : CNI, passeport, bulletins de salaire...) :
- ownership vérifiée à chaque endpoint (propriétaire du bien du locataire
  concerné, ou créateur de l'invitation pour un upload pré-activation) ;
- jamais d'accès par simple connaissance d'un ID (IDOR/BOLA) ;
- le fichier n'est jamais servi directement depuis MinIO : toujours en
  streaming via l'API, après vérification des permissions ;
- le type réel du fichier (signature binaire) est vérifié, pas seulement
  l'extension ou le Content-Type déclarés par le navigateur (spoofables) ;
- le nom de fichier stocké est assaini (jamais le chemin fourni par le client).

Ce router n'a pas de prefix commun avec locataires.py : les chemins sont
explicites (/locataires/{id}/documents, /invitations/{id}/documents).
"""
import io
import re
from pathlib import PurePosixPath

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_locataire, require_proprietaire, require_proprietaire_ou_locataire
from app.models.document import Document
from app.models.invitation import Invitation, TypeInvitationEnum
from app.models.user import User
from app.schemas.document import DocumentOut
from app.routers.depenses import get_depense_accessible
from app.routers.factures import get_facture_accessible
from app.services import incident_service
from app.services.locataire_service import get_locataire_du_proprietaire
from app.services.storage_service import delete_object, download_bytes, upload_bytes

router = APIRouter(tags=["documents"])

TAILLE_MAX_OCTETS = 10 * 1024 * 1024  # 10 Mo

# Signatures binaires (magic bytes) des formats acceptés — vérifie le contenu
# réel du fichier, jamais seulement son extension ou son Content-Type déclaré.
_SIGNATURES = {
    "application/pdf": (b"%PDF-",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
}
_EXTENSIONS_PAR_MIME = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
}


def _detecter_type_reel(contenu: bytes) -> str | None:
    if contenu[:4] == b"RIFF" and contenu[8:12] == b"WEBP":
        return "image/webp"
    for mime, signatures in _SIGNATURES.items():
        if any(contenu.startswith(sig) for sig in signatures):
            return mime
    return None


def _nom_fichier_securise(nom: str | None, mime: str) -> str:
    """Ne jamais faire confiance au nom fourni par le client : on retire tout
    chemin, on assainit les caractères, et on force une extension cohérente
    avec le type réel détecté (pas celle — potentiellement mensongère —
    fournie par le navigateur)."""
    base = PurePosixPath(nom or "document").stem
    base = re.sub(r"[^A-Za-z0-9._-]", "_", base)[:100] or "document"
    ext = _EXTENSIONS_PAR_MIME.get(mime, ".webp" if mime == "image/webp" else "")
    return f"{base}{ext}"


def _valider_et_nommer(fichier: UploadFile, contenu: bytes) -> tuple[str, str]:
    """Valide taille + type réel du fichier. Retourne (nom_fichier_securise, mime_type)."""
    if not contenu:
        raise HTTPException(status_code=400, detail="Fichier vide.")
    if len(contenu) > TAILLE_MAX_OCTETS:
        raise HTTPException(status_code=400, detail="Fichier trop volumineux (10 Mo maximum).")

    mime_reel = _detecter_type_reel(contenu)
    if mime_reel is None:
        raise HTTPException(
            status_code=400,
            detail="Format de fichier non pris en charge. Formats acceptés : PDF, JPG, PNG, WEBP.",
        )
    return _nom_fichier_securise(fichier.filename, mime_reel), mime_reel


def _get_invitation_du_proprietaire(db: Session, invitation_id: int, proprietaire_id: int) -> Invitation:
    """Un propriétaire ne peut déposer des documents que sur SES PROPRES invitations
    de type locataire (créées par lui) — jamais celles d'un autre propriétaire."""
    invitation = (
        db.query(Invitation)
        .filter(
            Invitation.id == invitation_id,
            Invitation.cree_par_id == proprietaire_id,
            Invitation.type_invitation == TypeInvitationEnum.locataire,
        )
        .first()
    )
    if not invitation:
        raise HTTPException(status_code=404, detail="Invitation introuvable.")
    return invitation


@router.get("/locataires/moi/documents", response_model=list[DocumentOut])
def mes_documents(db: Session = Depends(get_db), current_user: User = Depends(require_locataire)):
    """Refonte espace locataire §9 : le locataire consulte SES propres
    justificatifs (pièce d'identité, etc.), jamais ceux d'un autre — filtré
    directement sur son propre id, jamais sur un id fourni par le client."""
    return (
        db.query(Document)
        .filter(Document.locataire_id == current_user.id)
        .order_by(Document.date_upload.desc())
        .all()
    )


@router.get("/locataires/moi/documents/{document_id}/telecharger")
def telecharger_mon_document(
    document_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_locataire),
):
    document = (
        db.query(Document)
        .filter(Document.id == document_id, Document.locataire_id == current_user.id)
        .first()
    )
    if not document:
        raise HTTPException(status_code=404, detail="Document introuvable.")

    data = download_bytes(document.chemin_stockage)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type=document.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'{disposition}; filename="{document.nom_fichier}"'},
    )


@router.post("/locataires/{locataire_id}/documents", response_model=DocumentOut, status_code=201)
async def uploader_document(
    locataire_id: int,
    type_document: str = Form(...),
    fichier: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_locataire_du_proprietaire(db, locataire_id, current_user.id)

    contenu = await fichier.read()
    nom_fichier, mime_reel = _valider_et_nommer(fichier, contenu)

    document = Document(
        locataire_id=locataire_id,
        nom_fichier=nom_fichier,
        type_document=type_document,
        mime_type=mime_reel,
        taille_octets=len(contenu),
        chemin_stockage="",
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    key = f"documents/locataires/{locataire_id}/{document.id}-{nom_fichier}"
    upload_bytes(key, contenu, mime_reel)
    document.chemin_stockage = key
    db.commit()
    db.refresh(document)
    return document


@router.post("/invitations/{invitation_id}/documents", response_model=DocumentOut, status_code=201)
async def uploader_document_invitation(
    invitation_id: int,
    type_document: str = Form(...),
    fichier: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Dépôt d'un justificatif dès l'invitation — le compte locataire (en
    attente d'activation) existe déjà à ce stade, donc le document est
    rattaché directement à lui, en plus de l'invitation elle-même."""
    invitation = _get_invitation_du_proprietaire(db, invitation_id, current_user.id)
    locataire_en_attente = db.query(User).filter(User.invitation_id == invitation.id).first()

    contenu = await fichier.read()
    nom_fichier, mime_reel = _valider_et_nommer(fichier, contenu)

    document = Document(
        invitation_id=invitation.id,
        locataire_id=locataire_en_attente.id if locataire_en_attente else None,
        nom_fichier=nom_fichier,
        type_document=type_document,
        mime_type=mime_reel,
        taille_octets=len(contenu),
        chemin_stockage="",
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    key = f"documents/invitations/{invitation.id}/{document.id}-{nom_fichier}"
    upload_bytes(key, contenu, mime_reel)
    document.chemin_stockage = key
    db.commit()
    db.refresh(document)
    return document


@router.get("/locataires/{locataire_id}/documents", response_model=list[DocumentOut])
def lister_documents(
    locataire_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    return (
        db.query(Document)
        .filter(Document.locataire_id == locataire_id)
        .order_by(Document.date_upload.desc())
        .all()
    )


def _get_document(db: Session, locataire_id: int, document_id: int) -> Document:
    document = (
        db.query(Document)
        .filter(Document.id == document_id, Document.locataire_id == locataire_id)
        .first()
    )
    if not document:
        raise HTTPException(status_code=404, detail="Document introuvable.")
    return document


@router.get("/locataires/{locataire_id}/documents/{document_id}/telecharger")
def telecharger_document(
    locataire_id: int,
    document_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    document = _get_document(db, locataire_id, document_id)

    data = download_bytes(document.chemin_stockage)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type=document.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'{disposition}; filename="{document.nom_fichier}"'},
    )


@router.delete("/locataires/{locataire_id}/documents/{document_id}", status_code=204)
def supprimer_document(
    locataire_id: int,
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    document = _get_document(db, locataire_id, document_id)

    delete_object(document.chemin_stockage)
    db.delete(document)
    db.commit()


@router.post("/incidents/{incident_id}/documents", response_model=DocumentOut, status_code=201)
async def uploader_document_incident(
    incident_id: int,
    type_document: str = Form("Photo"),
    fichier: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire_ou_locataire),
):
    """§15/§25 : photo(s) et documents joints à un incident — accessible aux
    deux parties (locataire au signalement, propriétaire en suivi)."""
    incident = incident_service.get_incident_accessible(db, incident_id, current_user)

    contenu = await fichier.read()
    nom_fichier, mime_reel = _valider_et_nommer(fichier, contenu)

    document = Document(
        incident_id=incident.id,
        nom_fichier=nom_fichier,
        type_document=type_document,
        mime_type=mime_reel,
        taille_octets=len(contenu),
        chemin_stockage="",
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    key = f"documents/incidents/{incident.id}/{document.id}-{nom_fichier}"
    upload_bytes(key, contenu, mime_reel)
    document.chemin_stockage = key
    db.commit()
    db.refresh(document)
    return document


@router.get("/incidents/{incident_id}/documents", response_model=list[DocumentOut])
def lister_documents_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire_ou_locataire),
):
    incident_service.get_incident_accessible(db, incident_id, current_user)
    return (
        db.query(Document)
        .filter(Document.incident_id == incident_id)
        .order_by(Document.date_upload.desc())
        .all()
    )


@router.get("/incidents/{incident_id}/documents/{document_id}/telecharger")
def telecharger_document_incident(
    incident_id: int,
    document_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire_ou_locataire),
):
    incident_service.get_incident_accessible(db, incident_id, current_user)
    document = db.query(Document).filter(Document.id == document_id, Document.incident_id == incident_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document introuvable.")

    data = download_bytes(document.chemin_stockage)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type=document.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'{disposition}; filename="{document.nom_fichier}"'},
    )


@router.post("/depenses/{depense_id}/documents", response_model=DocumentOut, status_code=201)
async def uploader_justificatif_depense(
    depense_id: int,
    type_document: str = Form("Justificatif"),
    fichier: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§13 : justificatif d'une dépense (facture, devis...) — privé au propriétaire."""
    depense = get_depense_accessible(db, depense_id, current_user.id)

    contenu = await fichier.read()
    nom_fichier, mime_reel = _valider_et_nommer(fichier, contenu)

    document = Document(
        depense_id=depense.id,
        nom_fichier=nom_fichier,
        type_document=type_document,
        mime_type=mime_reel,
        taille_octets=len(contenu),
        chemin_stockage="",
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    key = f"documents/depenses/{depense.id}/{document.id}-{nom_fichier}"
    upload_bytes(key, contenu, mime_reel)
    document.chemin_stockage = key
    db.commit()
    db.refresh(document)
    return document


@router.get("/depenses/{depense_id}/documents", response_model=list[DocumentOut])
def lister_justificatifs_depense(
    depense_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_depense_accessible(db, depense_id, current_user.id)
    return (
        db.query(Document)
        .filter(Document.depense_id == depense_id)
        .order_by(Document.date_upload.desc())
        .all()
    )


@router.get("/depenses/{depense_id}/documents/{document_id}/telecharger")
def telecharger_justificatif_depense(
    depense_id: int,
    document_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_depense_accessible(db, depense_id, current_user.id)
    document = db.query(Document).filter(Document.id == document_id, Document.depense_id == depense_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document introuvable.")

    data = download_bytes(document.chemin_stockage)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type=document.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'{disposition}; filename="{document.nom_fichier}"'},
    )


@router.post("/factures/{facture_id}/documents", response_model=DocumentOut, status_code=201)
async def uploader_justificatif_facture(
    facture_id: int,
    type_document: str = Form("Justificatif"),
    fichier: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Refonte §12 : justificatif d'une facture/charge — privé au propriétaire."""
    facture = get_facture_accessible(db, facture_id, current_user.id)

    contenu = await fichier.read()
    nom_fichier, mime_reel = _valider_et_nommer(fichier, contenu)

    document = Document(
        facture_id=facture.id,
        nom_fichier=nom_fichier,
        type_document=type_document,
        mime_type=mime_reel,
        taille_octets=len(contenu),
        chemin_stockage="",
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    key = f"documents/factures/{facture.id}/{document.id}-{nom_fichier}"
    upload_bytes(key, contenu, mime_reel)
    document.chemin_stockage = key
    db.commit()
    db.refresh(document)
    return document


@router.get("/factures/{facture_id}/documents", response_model=list[DocumentOut])
def lister_justificatifs_facture(
    facture_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_facture_accessible(db, facture_id, current_user.id)
    return (
        db.query(Document)
        .filter(Document.facture_id == facture_id)
        .order_by(Document.date_upload.desc())
        .all()
    )


@router.get("/factures/{facture_id}/documents/{document_id}/telecharger")
def telecharger_justificatif_facture(
    facture_id: int,
    document_id: int,
    apercu: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_facture_accessible(db, facture_id, current_user.id)
    document = db.query(Document).filter(Document.id == document_id, Document.facture_id == facture_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document introuvable.")

    data = download_bytes(document.chemin_stockage)
    disposition = "inline" if apercu else "attachment"
    return StreamingResponse(
        io.BytesIO(data),
        media_type=document.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'{disposition}; filename="{document.nom_fichier}"'},
    )


@router.delete("/factures/{facture_id}/documents/{document_id}", status_code=204)
def supprimer_justificatif_facture(
    facture_id: int,
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    get_facture_accessible(db, facture_id, current_user.id)
    document = db.query(Document).filter(Document.id == document_id, Document.facture_id == facture_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document introuvable.")

    delete_object(document.chemin_stockage)
    db.delete(document)
    db.commit()
