"""Notifications & Automatisations §6/§7/§8/§12 : les quatre vérifications
périodiques (loyers, factures, comptes locataires en attente, contrats
arrivant à échéance). Chaque fonction est un simple appel synchrone prenant
une Session — appelée aussi bien par le scheduler (app/scheduler.py, en
tâche de fond) que directement dans les tests, sans dépendre d'aucune
infrastructure de file d'attente.

L'idempotence (§13) n'est pas gérée ici : chaque appel à
notification_service.notifier() passe une `cle_dedup` déterministe, donc
relancer une vérification (redémarrage, double exécution) ne recrée jamais
de doublon — voir notification_service.py.
"""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.chambre import Chambre, StatutChambreEnum
from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum
from app.models.facture import Facture, StatutFactureEnum
from app.models.user import RoleEnum, User
from app.services import email_service, facture_service, loyer_service, notification_service
from app.services.format_utils import formater_montant

SEUIL_COMPTE_INACTIF_JOURS = 3
FENETRE_CONTRAT_ECHEANCE_JOURS = 30
JOURS_RAPPEL_LOYER = (7, 3, 0)
JOURS_RAPPEL_FACTURE = 7


def _aujourdhui() -> date:
    return datetime.now(timezone.utc).date()


def verifier_loyers(db: Session) -> dict:
    """§6 : rappels J-7/J-3/jour J puis retard, pour le locataire ET le
    propriétaire. Crée d'abord l'échéance du mois courant pour chaque
    chambre occupée (get-or-create, déjà idempotent — voir loyer_service),
    car un rappel « J-7 » n'a de sens que si l'échéance existe déjà avant sa
    date d'échéance."""
    aujourdhui = _aujourdhui()
    compteurs = {"rappels": 0, "retards": 0}

    chambres = db.query(Chambre).filter(Chambre.statut == StatutChambreEnum.occupee).all()
    for chambre in chambres:
        loyer_service.obtenir_ou_creer_echeance(db, chambre, aujourdhui.year, aujourdhui.month)
        # Correction logique loyers/échéances : rend aussi visible la toute
        # première échéance d'un locataire dont le loyer démarre plus tard
        # que le mois courant — jamais une échéance avant sa date de début.
        loyer_service.assurer_premiere_echeance(db, chambre)

    echeances = (
        db.query(EcheanceLoyer)
        .filter(EcheanceLoyer.statut.in_([StatutEcheanceEnum.a_venir, StatutEcheanceEnum.partiel, StatutEcheanceEnum.retard]))
        .all()
    )
    for echeance in echeances:
        loyer_service.recalculer_statut(db, echeance, aujourdhui)
    db.commit()

    for echeance in echeances:
        montant = formater_montant(echeance.montant_attendu)
        locataire = echeance.locataire

        if echeance.statut == StatutEcheanceEnum.retard:
            date_str = echeance.date_echeance.strftime("%d/%m/%Y")

            nouvelle = notification_service.notifier(
                db,
                user_id=echeance.locataire_id,
                type="loyer_retard",
                titre="Votre loyer est en retard",
                message=f"Votre loyer de {montant} arrivé à échéance le {date_str} est actuellement en retard.",
                lien="/locataire/loyers",
                cle_dedup=f"loyer_retard:{echeance.id}:locataire",
                categorie="loyers",
                email_fn=lambda l=locataire, m=montant, d=date_str: email_service.send_retard_paiement_email(
                    to_email=l.email, to_name=f"{l.prenom} {l.nom}", montant=m, date_echeance=d
                ),
            )
            if nouvelle:
                compteurs["retards"] += 1

            notification_service.notifier(
                db,
                user_id=echeance.proprietaire_id,
                type="loyer_retard",
                titre="Loyer en retard",
                message=f"Le loyer de {montant} de {locataire.prenom} {locataire.nom} est en retard.",
                lien="/proprietaire/loyers",
                cle_dedup=f"loyer_retard:{echeance.id}:proprietaire",
                categorie="loyers",
            )
            continue

        if echeance.statut not in (StatutEcheanceEnum.a_venir, StatutEcheanceEnum.partiel):
            continue

        jours_restants = (echeance.date_echeance - aujourdhui).days
        if jours_restants not in JOURS_RAPPEL_LOYER:
            continue

        if jours_restants == 0:
            phrase = "arrive à échéance aujourd'hui"
        else:
            phrase = f"arrive à échéance dans {jours_restants} jours"

        nouvelle = notification_service.notifier(
            db,
            user_id=echeance.locataire_id,
            type="loyer_rappel",
            titre="Rappel — loyer à venir",
            message=f"Votre loyer de {montant} {phrase}.",
            lien="/locataire/loyers",
            cle_dedup=f"loyer_rappel_j{jours_restants}:{echeance.id}:locataire",
        )
        if nouvelle:
            compteurs["rappels"] += 1

        notification_service.notifier(
            db,
            user_id=echeance.proprietaire_id,
            type="loyer_rappel",
            titre="Rappel — loyer à venir",
            message=f"Le loyer de {montant} de {locataire.prenom} {locataire.nom} {phrase}.",
            lien="/proprietaire/loyers",
            cle_dedup=f"loyer_rappel_j{jours_restants}:{echeance.id}:proprietaire",
        )

    return compteurs


def verifier_factures(db: Session) -> dict:
    """§7 : même principe pour les factures fournisseur du propriétaire —
    jamais de génération automatique d'échéance (décision déjà actée dans
    facture_service.generer_prochaine_echeance), uniquement des rappels sur
    les factures existantes."""
    aujourdhui = _aujourdhui()
    compteurs = {"rappels": 0, "retards": 0}

    factures = (
        db.query(Facture)
        .filter(Facture.archive_le.is_(None), Facture.statut != StatutFactureEnum.annulee)
        .all()
    )
    for facture in factures:
        facture_service.recalculer_statut(facture, aujourdhui)
    db.commit()

    for facture in factures:
        montant = formater_montant(facture.montant - facture.montant_paye)

        if facture.statut == StatutFactureEnum.en_retard:
            nouvelle = notification_service.notifier(
                db,
                user_id=facture.proprietaire_id,
                type="facture_retard",
                titre=f"Facture en retard — {facture.fournisseur}",
                message=f"Votre facture {facture.fournisseur} de {montant} est en retard.",
                lien="/proprietaire/charges",
                cle_dedup=f"facture_retard:{facture.id}",
            )
            if nouvelle:
                compteurs["retards"] += 1
            continue

        if facture.statut != StatutFactureEnum.a_payer:
            continue

        jours_restants = (facture.date_echeance - aujourdhui).days
        if jours_restants != JOURS_RAPPEL_FACTURE:
            continue

        nouvelle = notification_service.notifier(
            db,
            user_id=facture.proprietaire_id,
            type="facture_rappel",
            titre=f"Facture à échéance — {facture.fournisseur}",
            message=f"Votre facture {facture.fournisseur} de {montant} arrive à échéance dans {JOURS_RAPPEL_FACTURE} jours.",
            lien="/proprietaire/charges",
            cle_dedup=f"facture_rappel_j{JOURS_RAPPEL_FACTURE}:{facture.id}",
        )
        if nouvelle:
            compteurs["rappels"] += 1

    return compteurs


def verifier_comptes_locataires(db: Session) -> dict:
    """§8 : un compte locataire toujours PENDING après un certain délai
    prévient le propriétaire une seule fois (pas de relance quotidienne —
    le bouton [Renvoyer l'invitation] existe déjà sur /proprietaire/locataires)."""
    aujourdhui = datetime.now(timezone.utc)
    seuil = aujourdhui - timedelta(days=SEUIL_COMPTE_INACTIF_JOURS)
    compteurs = {"notifies": 0}

    locataires_en_attente = (
        db.query(User)
        .filter(
            User.role == RoleEnum.locataire,
            User.password_hash.is_(None),
            User.archive_le.is_(None),
            User.date_creation <= seuil,
        )
        .all()
    )
    for locataire in locataires_en_attente:
        proprietaire_id = locataire.invitation.cree_par_id if locataire.invitation else None
        if not proprietaire_id:
            continue
        nouvelle = notification_service.notifier(
            db,
            user_id=proprietaire_id,
            type="compte_inactif",
            titre=f"{locataire.prenom} {locataire.nom} n'a pas encore activé son compte",
            message="Vous pouvez renvoyer l'invitation depuis sa fiche.",
            lien="/proprietaire/locataires",
            cle_dedup=f"compte_inactif:{locataire.id}",
        )
        if nouvelle:
            compteurs["notifies"] += 1

    return compteurs


def verifier_contrats_echeance(db: Session) -> dict:
    """§3 : contrat arrivant prochainement à échéance — s'appuie sur
    User.date_fin_contrat (dossier d'entrée locative), le seul champ de fin
    de bail existant dans le projet ; le PDF Contrat n'a pas de date de fin
    (voir app/models/contrat.py). Se redéclenche si la date change (la clé
    de déduplication inclut la date), jamais sinon."""
    aujourdhui = _aujourdhui()
    borne = aujourdhui + timedelta(days=FENETRE_CONTRAT_ECHEANCE_JOURS)
    compteurs = {"notifies": 0}

    locataires = (
        db.query(User)
        .filter(
            User.role == RoleEnum.locataire,
            User.archive_le.is_(None),
            User.date_fin_contrat.isnot(None),
            User.date_fin_contrat >= aujourdhui,
            User.date_fin_contrat <= borne,
        )
        .all()
    )
    for locataire in locataires:
        chambre = locataire.chambre
        if chambre is None:
            continue
        proprietaire_id = chambre.bien.proprietaire_id
        date_str = locataire.date_fin_contrat.strftime("%d/%m/%Y")
        nouvelle = notification_service.notifier(
            db,
            user_id=proprietaire_id,
            type="contrat_echeance",
            titre=f"Contrat arrivant à échéance — {locataire.prenom} {locataire.nom}",
            message=f"Le contrat de {locataire.prenom} {locataire.nom} arrive à échéance le {date_str}.",
            lien="/proprietaire/locataires",
            cle_dedup=f"contrat_echeance:{locataire.id}:{locataire.date_fin_contrat.isoformat()}",
        )
        if nouvelle:
            compteurs["notifies"] += 1

    return compteurs
