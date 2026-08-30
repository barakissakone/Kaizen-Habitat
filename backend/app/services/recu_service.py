"""Cahier des charges §16-17 : génération automatique du reçu PDF à chaque
paiement enregistré, archivage privé dans MinIO, envoi email automatique
(jamais bloquant : un échec d'envoi laisse le paiement et le reçu intacts,
avec un statut d'envoi renvoyable manuellement), et notification in-app."""
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.paiement import Paiement
from app.models.recu import Recu, StatutEnvoiEnum
from app.services import email_service, loyer_service, notification_service, recu_pdf_service
from app.services.storage_service import download_bytes, upload_bytes


def _prochain_numero(db: Session, annee: int) -> str:
    """REC-{année}-{séquence sur 5 chiffres} — la séquence repart à 1 chaque
    année civile (numérotation lisible, jamais un simple auto-increment)."""
    prefixe = f"REC-{annee}-"
    total = (
        db.query(func.count(Recu.id))
        .filter(Recu.numero_unique.like(f"{prefixe}%"))
        .scalar()
        or 0
    )
    return f"{prefixe}{total + 1:05d}"


def _pdf_filename(recu: Recu) -> str:
    return f"{recu.numero_unique}.pdf"


def _envoyer_email(recu: Recu, pdf_bytes: bytes) -> tuple[StatutEnvoiEnum, datetime | None]:
    """N'écrit jamais en base elle-même (appelée aussi bien juste après un
    flush qu'après un commit) — retourne le nouvel état à appliquer."""
    try:
        email_service.send_recu_email(
            to_email=recu.locataire.email,
            to_name=f"{recu.locataire.prenom} {recu.locataire.nom}",
            periode_label=loyer_service.libelle_periode(recu.periode),
            montant_paye=f"{recu.montant_paye:,.0f}".replace(",", " ") + " €",
            pdf_bytes=pdf_bytes,
            filename=_pdf_filename(recu),
        )
        return StatutEnvoiEnum.sent, datetime.now(timezone.utc)
    except Exception:
        # Ne remonte jamais : le paiement et le reçu doivent rester
        # enregistrés même si l'e-mail échoue (SMTP indisponible, etc.).
        return StatutEnvoiEnum.failed, None


def generer_recus_pour_paiement(db: Session, paiement: Paiement) -> list[Recu]:
    """Un reçu par échéance réellement couverte par ce paiement (§ paiement
    sur plusieurs mois) — chacun avec son propre montant payé / reste à
    payer, donc correct aussi pour un paiement partiel."""
    recus: list[Recu] = []

    for affectation in paiement.affectations:
        echeance = affectation.echeance
        chambre = echeance.chambre
        bien = chambre.bien
        locataire = paiement.locataire
        proprietaire = paiement.proprietaire

        montant_alloue_total = loyer_service.montant_alloue(db, echeance)
        montant_restant = max(echeance.montant_attendu - montant_alloue_total, Decimal("0"))

        recu = Recu(
            numero_unique=_prochain_numero(db, paiement.date_paiement.year),
            paiement_id=paiement.id,
            paiement_affectation_id=affectation.id,
            echeance_id=echeance.id,
            locataire_id=locataire.id,
            proprietaire_id=proprietaire.id,
            periode=echeance.periode,
            montant_loyer=echeance.montant_attendu,
            montant_charges=chambre.charges or Decimal("0"),
            montant_paye=affectation.montant_affecte,
            montant_restant=montant_restant,
            statut_envoi=StatutEnvoiEnum.pending,
        )
        db.add(recu)
        db.flush()  # obtient recu.id + rend le numéro visible pour le suivant

        pdf_bytes = recu_pdf_service.generer_recu_pdf(
            recu=recu, paiement=paiement, locataire=locataire, proprietaire=proprietaire, bien=bien, chambre=chambre
        )
        key = f"recus/{recu.id}.pdf"
        upload_bytes(key, pdf_bytes, "application/pdf")
        recu.chemin_pdf = key
        db.commit()
        db.refresh(recu)

        statut, date_envoi = _envoyer_email(recu, pdf_bytes)
        recu.statut_envoi = statut
        recu.date_envoi = date_envoi
        db.commit()
        db.refresh(recu)

        notification_service.notifier(
            db,
            user_id=locataire.id,
            type="recu",
            titre=f"Nouveau reçu — {loyer_service.libelle_periode(recu.periode)}",
            message=f"Votre reçu de paiement ({recu.numero_unique}) est disponible.",
            lien="/locataire/recus",
            cle_dedup=f"recu_disponible:{recu.id}",
        )

        recus.append(recu)

    return recus


def renvoyer_recu(db: Session, recu: Recu) -> Recu:
    """Renvoi manuel (bouton propriétaire) — utilisable après un échec, ou
    simplement si le locataire dit ne pas avoir reçu l'e-mail initial."""
    pdf_bytes = download_bytes(recu.chemin_pdf)
    statut, date_envoi = _envoyer_email(recu, pdf_bytes)
    recu.statut_envoi = statut
    recu.date_envoi = date_envoi
    db.commit()
    db.refresh(recu)
    return recu
