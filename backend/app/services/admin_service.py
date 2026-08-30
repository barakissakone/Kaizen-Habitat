"""Logique métier propre à l'espace admin — suppression de comptes avec les
mêmes garde-fous d'intégrité que le reste de l'application (§28)."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.bien import Bien


def verifier_suppression_proprietaire_possible(db: Session, proprietaire_id: int) -> None:
    """Un propriétaire ayant déjà créé des biens ne peut pas être supprimé
    directement (la suppression en cascade emporterait tout l'historique de
    ses locataires — loyers, paiements, reçus, contrats). Désactiver le
    compte reste toujours possible sans cette contrainte."""
    a_des_biens = db.query(Bien.id).filter(Bien.proprietaire_id == proprietaire_id).first() is not None
    if a_des_biens:
        raise HTTPException(
            status_code=400,
            detail=(
                "Ce compte possède encore des données associées. "
                "La désactivation ou l'archivage est recommandé."
            ),
        )
