"""Vérification d'appartenance locataire -> propriétaire, factorisée ici
car requise par plusieurs routers (documents, paiements, loyers, contrats...)."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.bien import Bien
from app.models.chambre import Chambre
from app.models.contrat import Contrat
from app.models.document import Document
from app.models.echeance_loyer import EcheanceLoyer
from app.models.paiement import Paiement
from app.models.user import RoleEnum, User


def get_locataire_du_proprietaire(db: Session, locataire_id: int, proprietaire_id: int) -> User:
    """Vérifie l'appartenance. Un locataire actif est rattaché à une chambre
    (jointure directe) ; un locataire archivé n'a plus de chambre (libérée),
    donc l'appartenance est alors vérifiée via son historique (échéances,
    paiements, contrats), qui porte proprietaire_id en dur — ce qui permet
    de continuer à consulter son dossier après son départ."""
    locataire = (
        db.query(User)
        .join(Chambre, User.chambre_id == Chambre.id)
        .join(Bien, Chambre.bien_id == Bien.id)
        .filter(User.id == locataire_id, User.role == RoleEnum.locataire, Bien.proprietaire_id == proprietaire_id)
        .first()
    )
    if locataire:
        return locataire

    locataire = db.query(User).filter(User.id == locataire_id, User.role == RoleEnum.locataire).first()
    if locataire and locataire.archive_le is not None:
        a_un_historique = (
            db.query(EcheanceLoyer.id).filter(
                EcheanceLoyer.locataire_id == locataire_id, EcheanceLoyer.proprietaire_id == proprietaire_id
            ).first()
            or db.query(Paiement.id).filter(
                Paiement.locataire_id == locataire_id, Paiement.proprietaire_id == proprietaire_id
            ).first()
            or db.query(Contrat.id).filter(
                Contrat.locataire_id == locataire_id, Contrat.proprietaire_id == proprietaire_id
            ).first()
        )
        if a_un_historique:
            return locataire

    raise HTTPException(status_code=404, detail="Locataire introuvable.")


def verifier_suppression_possible(db: Session, locataire_id: int) -> None:
    """Bloque la suppression définitive dès qu'un historique réel existe
    (paiements, contrat, documents) — seul l'archivage reste alors possible,
    pour respecter la conservation des données (§ suppression locataire)."""
    if db.query(Paiement).filter(Paiement.locataire_id == locataire_id).first():
        raise HTTPException(
            status_code=400,
            detail="Impossible de supprimer : ce locataire a des paiements enregistrés. Archivez-le plutôt.",
        )
    if db.query(Contrat).filter(Contrat.locataire_id == locataire_id).first():
        raise HTTPException(
            status_code=400,
            detail="Impossible de supprimer : ce locataire a un contrat. Archivez-le plutôt.",
        )
    if db.query(Document).filter(Document.locataire_id == locataire_id).first():
        raise HTTPException(
            status_code=400,
            detail="Impossible de supprimer : ce locataire a des documents. Archivez-le plutôt.",
        )
