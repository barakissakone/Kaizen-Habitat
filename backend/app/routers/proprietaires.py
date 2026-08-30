from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import extract
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_proprietaire
from app.models.bien import Bien
from app.models.chambre import Chambre, StatutChambreEnum
from app.models.contrat import Contrat, StatutContratEnum
from app.models.depense import Depense
from app.models.document import Document
from app.models.facture import Facture, StatutFactureEnum
from app.models.incident import Incident, PrioriteIncidentEnum, StatutIncidentEnum
from app.models.invitation import Invitation, TypeInvitationEnum
from app.models.echeance_loyer import StatutEcheanceEnum
from app.models.user import RoleEnum, User
from app.schemas.dashboard import ActionATraiterOut, TableauDeBordOut
from app.schemas.invitation import InvitationCreate, InvitationOut
from app.schemas.locataire import LocataireArchiveOut, LocataireItemOut
from app.services import facture_service, invitation_service, loyer_service
from app.services.locataire_service import get_locataire_du_proprietaire, verifier_suppression_possible

router = APIRouter(prefix="/proprietaires/moi", tags=["proprietaires"])


def _statut_compte(locataire: User) -> str:
    """PENDING/ACTIVE/INVITATION_EXPIRED — dérivé, jamais stocké : ACTIVE dès
    qu'un mot de passe est défini, sinon PENDING (ou EXPIRED si le code de
    l'invitation d'origine n'est plus valable)."""
    if locataire.password_hash:
        return "ACTIVE"
    invitation = locataire.invitation
    date_expiration = invitation.date_expiration if invitation else None
    if date_expiration and date_expiration.tzinfo is None:
        date_expiration = date_expiration.replace(tzinfo=timezone.utc)
    if date_expiration and date_expiration < datetime.now(timezone.utc):
        return "INVITATION_EXPIRED"
    return "PENDING"


def _vers_locataire_item_out(locataire: User) -> LocataireItemOut:
    chambre = locataire.chambre
    return LocataireItemOut(
        id=locataire.id,
        nom=locataire.nom,
        prenom=locataire.prenom,
        email=locataire.email,
        telephone=locataire.telephone,
        date_creation=locataire.date_creation,
        bien_id=chambre.bien_id,
        bien_nom=chambre.bien.nom,
        chambre_id=chambre.id,
        chambre_numero=chambre.numero,
        loyer_mensuel=chambre.loyer_mensuel,
        charges=chambre.charges,
        caution=chambre.caution,
        chambre_statut=chambre.statut,
        statut_compte=_statut_compte(locataire),
        date_naissance=locataire.date_naissance,
        lieu_naissance=locataire.lieu_naissance,
        nationalite=locataire.nationalite,
        date_entree=locataire.date_entree,
        date_debut_contrat=locataire.date_debut_contrat,
        date_fin_contrat=locataire.date_fin_contrat,
        notes=locataire.notes,
        date_debut_loyer=locataire.date_debut_loyer,
        premier_loyer_mode=locataire.premier_loyer_mode,
    )


@router.get("/locataires", response_model=list[LocataireItemOut])
def lister_mes_locataires(
    search: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Cahier des charges §9 : tous les locataires occupant un bien du propriétaire
    connecté — y compris ceux qui n'ont pas encore activé leur compte (§ statut
    PENDING) : le dossier existe dès l'invitation, pas seulement à l'activation."""
    query = (
        db.query(User)
        .join(Chambre, User.chambre_id == Chambre.id)
        .join(Bien, Chambre.bien_id == Bien.id)
        .filter(
            User.role == RoleEnum.locataire,
            Bien.proprietaire_id == current_user.id,
            User.archive_le.is_(None),
        )
    )
    if search:
        like = f"%{search}%"
        query = query.filter((User.nom.ilike(like)) | (User.prenom.ilike(like)) | (User.email.ilike(like)))

    return [_vers_locataire_item_out(l) for l in query.order_by(User.date_creation.desc()).all()]


@router.get("/locataires/archives", response_model=list[LocataireArchiveOut])
def lister_mes_locataires_archives(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§15 : locataires ayant quitté un logement — leur dossier (contrats,
    paiements, reçus, documents, incidents) reste consultable via la fiche
    (Voir), qui fonctionne toujours sans chambre grâce à l'historique.

    Un locataire archivé n'a plus de chambre (libérée à l'archivage) : on ne
    peut donc plus filtrer par bien via une jointure directe. On passe par
    l'invitation d'origine (jamais effacée), dont cree_par_id est toujours
    ce propriétaire — fonctionne même pour un locataire sans le moindre
    paiement/échéance."""
    locataires = (
        db.query(User)
        .join(Invitation, User.invitation_id == Invitation.id)
        .filter(
            User.role == RoleEnum.locataire,
            User.archive_le.isnot(None),
            Invitation.cree_par_id == current_user.id,
        )
        .order_by(User.archive_le.desc())
        .all()
    )
    return [LocataireArchiveOut(id=l.id, nom=l.nom, prenom=l.prenom, archive_le=l.archive_le) for l in locataires]


def _get_chambre_du_proprietaire(db: Session, chambre_id: int, proprietaire_id: int) -> Chambre:
    """Vérifie que la chambre appartient bien à un bien du propriétaire connecté (§28)."""
    chambre = (
        db.query(Chambre)
        .join(Bien, Chambre.bien_id == Bien.id)
        .filter(Chambre.id == chambre_id, Bien.proprietaire_id == proprietaire_id)
        .first()
    )
    if not chambre:
        raise HTTPException(status_code=404, detail="Chambre introuvable.")
    return chambre


@router.post("/chambres/{chambre_id}/inviter-locataire", response_model=InvitationOut, status_code=201)
def inviter_locataire(
    chambre_id: int,
    payload: InvitationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Cahier des charges §6 : le propriétaire invite un locataire pour une chambre précise.

    Rejeté côté backend si la chambre n'est pas Libre — même si un client
    contourne le filtre du frontend (qui ne propose déjà que les Libres).
    """
    chambre = _get_chambre_du_proprietaire(db, chambre_id, current_user.id)
    if chambre.statut != StatutChambreEnum.libre:
        raise HTTPException(status_code=400, detail="Cette chambre n'est pas disponible (déjà occupée).")
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Cet e-mail est déjà utilisé par un compte existant.")

    # Correction logique loyers/échéances §1 : la date de début de
    # facturation est soit saisie explicitement, soit dérivée de la date
    # d'entrée + du mode choisi (par défaut : mois suivant). Le garde-fou
    # "pas avant l'entrée" ne s'applique qu'à une date saisie EXPLICITEMENT
    # par le propriétaire — jamais à notre propre valeur par défaut (qui,
    # en mode mois_complet/prorata, remonte volontairement au 1er du mois
    # d'entrée même si l'entrée a lieu en cours de mois : ce n'est pas le
    # cas "antérieur" que ce garde-fou vise à signaler).
    date_entree_effective = payload.date_entree or datetime.now(timezone.utc).date()
    if payload.date_debut_loyer is not None:
        date_debut_loyer = payload.date_debut_loyer
        if date_debut_loyer < date_entree_effective and not payload.confirmer_anteriorite:
            raise HTTPException(
                status_code=400,
                detail="La date de début du loyer est antérieure à la date d'entrée. "
                "Confirmez explicitement si c'est bien intentionnel.",
            )
    else:
        date_debut_loyer = loyer_service.calculer_date_debut_loyer_par_defaut(
            date_entree_effective, payload.premier_loyer_mode
        )

    # Conditions locatives saisies dans le dossier : la chambre reste la
    # seule source de vérité pour le loyer/charges/caution (échéances,
    # contrats en dépendent déjà), donc on la met à jour ici plutôt que de
    # dupliquer ces montants sur l'invitation.
    if payload.loyer_mensuel is not None:
        chambre.loyer_mensuel = payload.loyer_mensuel
    if payload.charges is not None:
        chambre.charges = payload.charges
    if payload.caution is not None:
        chambre.caution = payload.caution
    if payload.echeance_jour_du_mois is not None:
        chambre.echeance_jour_du_mois = payload.echeance_jour_du_mois

    invitation = invitation_service.creer_invitation(
        db,
        type_invitation=TypeInvitationEnum.locataire,
        nom=payload.nom,
        prenom=payload.prenom,
        email=payload.email,
        telephone=payload.telephone,
        cree_par_id=current_user.id,
        chambre_id=chambre.id,
        date_naissance=payload.date_naissance,
        lieu_naissance=payload.lieu_naissance,
        nationalite=payload.nationalite,
        date_entree=payload.date_entree,
        date_debut_contrat=payload.date_debut_contrat,
        date_fin_contrat=payload.date_fin_contrat,
        notes=payload.notes,
        date_debut_loyer=date_debut_loyer,
        premier_loyer_mode=payload.premier_loyer_mode,
    )

    # § statut PENDING : le dossier locataire (et son accès pour le
    # propriétaire — documents, contrat, loyers) existe dès l'invitation,
    # pas seulement à l'activation. Le compte reste simplement sans mot de
    # passe (donc inutilisable pour se connecter) jusqu'à ce que le
    # locataire active son compte avec son code.
    locataire = User(
        nom=payload.nom,
        prenom=payload.prenom,
        email=payload.email,
        telephone=payload.telephone,
        password_hash=None,
        role=RoleEnum.locataire,
        chambre_id=chambre.id,
        invitation_id=invitation.id,
        date_naissance=payload.date_naissance,
        lieu_naissance=payload.lieu_naissance,
        nationalite=payload.nationalite,
        date_entree=payload.date_entree,
        date_debut_contrat=payload.date_debut_contrat,
        date_fin_contrat=payload.date_fin_contrat,
        notes=payload.notes,
        date_debut_loyer=date_debut_loyer,
        premier_loyer_mode=payload.premier_loyer_mode,
    )
    db.add(locataire)
    chambre.statut = StatutChambreEnum.occupee
    db.commit()

    return invitation


@router.post("/locataires/{locataire_id}/renvoyer-invitation", response_model=LocataireItemOut)
def renvoyer_invitation(
    locataire_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Régénère le code (et prolonge sa validité) puis renvoie l'e-mail
    d'invitation — utile en cas de code perdu ou d'invitation expirée."""
    locataire = get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    if locataire.password_hash:
        raise HTTPException(status_code=400, detail="Ce locataire a déjà activé son compte.")
    if not locataire.invitation_id:
        raise HTTPException(status_code=404, detail="Invitation introuvable.")

    invitation_service.regenerer_code(db, locataire.invitation_id)
    db.refresh(locataire)
    return _vers_locataire_item_out(locataire)


@router.post("/locataires/{locataire_id}/archiver", response_model=LocataireArchiveOut)
def archiver_locataire(
    locataire_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Départ du locataire : son historique (loyers, paiements, contrats,
    documents) reste conservé, seule la chambre se libère pour un nouveau
    locataire. Action à privilégier plutôt que la suppression."""
    locataire = get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    chambre = locataire.chambre

    locataire.archive_le = datetime.now(timezone.utc)
    locataire.is_active = False
    locataire.chambre_id = None
    if chambre is not None:
        chambre.statut = StatutChambreEnum.libre

    db.commit()
    db.refresh(locataire)
    return locataire


@router.delete("/locataires/{locataire_id}", status_code=204)
def supprimer_locataire(
    locataire_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """Suppression définitive — réservée aux cas sans historique réel
    (aucun paiement, contrat ni document) : sinon, archivez plutôt le
    locataire pour respecter la conservation des données."""
    locataire = get_locataire_du_proprietaire(db, locataire_id, current_user.id)
    verifier_suppression_possible(db, locataire_id)

    chambre = locataire.chambre
    db.delete(locataire)
    if chambre is not None:
        chambre.statut = StatutChambreEnum.libre
    db.commit()


@router.get("/tableau-de-bord", response_model=TableauDeBordOut)
def tableau_de_bord(
    annee: int = Query(default_factory=lambda: datetime.now(timezone.utc).year),
    mois: int = Query(default_factory=lambda: datetime.now(timezone.utc).month, ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_proprietaire),
):
    """§1 : vue de gestion — pas un simple CRUD. Regroupe biens/chambres,
    situation des loyers du mois choisi (défaut : mois courant), et une
    section « à traiter » pointant vers ce qui nécessite une action."""
    biens = db.query(Bien).filter(Bien.proprietaire_id == current_user.id, Bien.archive_le.is_(None)).all()
    bien_ids = [b.id for b in biens]

    chambres = db.query(Chambre).filter(Chambre.bien_id.in_(bien_ids)).all() if bien_ids else []
    nb_chambres_occupees = sum(1 for c in chambres if c.statut == StatutChambreEnum.occupee)

    locataires = (
        db.query(User)
        .join(Chambre, User.chambre_id == Chambre.id)
        .filter(User.role == RoleEnum.locataire, Chambre.bien_id.in_(bien_ids), User.archive_le.is_(None))
        .all()
        if bien_ids
        else []
    )
    locataire_ids = [l.id for l in locataires]

    a_traiter: list[ActionATraiterOut] = []
    nb_locataires_en_attente = 0
    for locataire in locataires:
        if _statut_compte(locataire) in ("PENDING", "INVITATION_EXPIRED"):
            nb_locataires_en_attente += 1
            a_traiter.append(
                ActionATraiterOut(
                    type="compte_en_attente",
                    titre=f"{locataire.prenom} {locataire.nom} — compte en attente",
                    description="Le locataire n'a pas encore activé son compte.",
                    lien="/proprietaire/locataires",
                )
            )

    echeances = loyer_service.lister_echeances_du_mois(db, current_user.id, annee, mois)

    loyers_attendus = Decimal("0")
    loyers_encaisses = Decimal("0")
    nb_payes = nb_partiels = nb_en_retard = 0
    for echeance in echeances:
        paye = loyer_service.recalculer_statut(db, echeance)
        loyers_attendus += echeance.montant_attendu
        loyers_encaisses += paye
        if echeance.statut == StatutEcheanceEnum.paye:
            nb_payes += 1
        elif echeance.statut == StatutEcheanceEnum.partiel:
            nb_partiels += 1
            a_traiter.append(
                ActionATraiterOut(
                    type="paiement_partiel",
                    titre=f"{echeance.locataire.prenom} {echeance.locataire.nom} — paiement partiel",
                    description=f"{echeance.chambre.bien.nom}, chambre {echeance.chambre.numero}",
                    lien="/proprietaire/loyers",
                )
            )
        elif echeance.statut == StatutEcheanceEnum.retard:
            nb_en_retard += 1
            jours_retard = (datetime.now(timezone.utc).date() - echeance.date_echeance).days
            a_traiter.append(
                ActionATraiterOut(
                    type="loyer_retard",
                    titre=f"{echeance.locataire.prenom} {echeance.locataire.nom} — en retard ({jours_retard} j)",
                    description=f"{echeance.chambre.bien.nom}, chambre {echeance.chambre.numero}",
                    lien="/proprietaire/loyers",
                )
            )
    db.commit()

    nb_dossiers_incomplets = 0
    for locataire in locataires:
        a_un_document = db.query(Document.id).filter(Document.locataire_id == locataire.id).first() is not None
        if not a_un_document:
            nb_dossiers_incomplets += 1
            a_traiter.append(
                ActionATraiterOut(
                    type="document_manquant",
                    titre=f"{locataire.prenom} {locataire.nom} — dossier incomplet",
                    description="Aucun justificatif déposé pour le moment.",
                    lien="/proprietaire/locataires",
                )
            )

    contrats = db.query(Contrat).filter(Contrat.proprietaire_id == current_user.id).all() if locataire_ids else []
    locataires_avec_contrat = {c.locataire_id for c in contrats}
    nb_contrats_en_attente = sum(1 for lid in locataire_ids if lid not in locataires_avec_contrat)
    for contrat in contrats:
        if contrat.statut == StatutContratEnum.genere:
            locataire = next((l for l in locataires if l.id == contrat.locataire_id), None)
            if locataire:
                a_traiter.append(
                    ActionATraiterOut(
                        type="contrat_a_envoyer",
                        titre=f"{locataire.prenom} {locataire.nom} — contrat à envoyer",
                        description="Le contrat a été généré mais pas encore envoyé.",
                        lien="/proprietaire/locataires",
                    )
                )

    incidents_ouverts = (
        db.query(Incident)
        .filter(
            Incident.proprietaire_id == current_user.id,
            Incident.statut != StatutIncidentEnum.resolu,
            Incident.archive_le.is_(None),
        )
        .all()
    )
    nb_incidents_urgents = sum(1 for i in incidents_ouverts if i.priorite == PrioriteIncidentEnum.urgente)
    nb_incidents_en_cours = sum(1 for i in incidents_ouverts if i.statut == StatutIncidentEnum.en_cours)
    for incident in incidents_ouverts:
        if incident.priorite == PrioriteIncidentEnum.urgente:
            a_traiter.append(
                ActionATraiterOut(
                    type="incident_urgent",
                    titre=f"Urgent — {incident.titre}",
                    description=f"{incident.chambre.bien.nom}, chambre {incident.chambre.numero}",
                    lien="/proprietaire/incidents",
                )
            )
        elif incident.statut == StatutIncidentEnum.nouveau:
            a_traiter.append(
                ActionATraiterOut(
                    type="incident",
                    titre=f"Nouveau signalement — {incident.titre}",
                    description=f"{incident.chambre.bien.nom}, chambre {incident.chambre.numero}",
                    lien="/proprietaire/incidents",
                )
            )

    factures_actives = (
        db.query(Facture)
        .filter(Facture.proprietaire_id == current_user.id, Facture.archive_le.is_(None))
        .all()
        if bien_ids
        else []
    )
    for facture in factures_actives:
        facture_service.recalculer_statut(facture)
    db.commit()

    periode_mois = loyer_service.premier_jour_du_mois(annee, mois)
    charges_du_mois = sum((f.montant for f in factures_actives if f.periode == periode_mois), Decimal("0"))
    montant_factures_a_payer = sum(
        (f.montant - f.montant_paye for f in factures_actives if f.statut == StatutFactureEnum.a_payer), Decimal("0")
    )
    montant_factures_en_retard = sum(
        (f.montant - f.montant_paye for f in factures_actives if f.statut == StatutFactureEnum.en_retard), Decimal("0")
    )
    aujourdhui = datetime.now(timezone.utc).date()
    for facture in factures_actives:
        if facture.statut == StatutFactureEnum.en_retard:
            jours_retard = (aujourdhui - facture.date_echeance).days
            a_traiter.append(
                ActionATraiterOut(
                    type="facture_en_retard",
                    titre=f"{facture.fournisseur} — en retard ({jours_retard} j)",
                    description=f"{facture.bien.nom} — {facture.montant - facture.montant_paye} € restants",
                    lien="/proprietaire/charges",
                )
            )
        elif facture.statut == StatutFactureEnum.a_payer and 0 <= (facture.date_echeance - aujourdhui).days <= 7:
            a_traiter.append(
                ActionATraiterOut(
                    type="facture_a_payer",
                    titre=f"{facture.fournisseur} — à payer avant le {facture.date_echeance.strftime('%d/%m/%Y')}",
                    description=f"{facture.bien.nom} — {facture.montant} €",
                    lien="/proprietaire/charges",
                )
            )

    depenses_du_mois = (
        sum(
            (
                d.montant
                for d in db.query(Depense)
                .filter(
                    Depense.bien_id.in_(bien_ids),
                    extract("year", Depense.date_depense) == annee,
                    extract("month", Depense.date_depense) == mois,
                )
                .all()
            ),
            Decimal("0"),
        )
        if bien_ids
        else Decimal("0")
    )
    revenu_net_estime = loyers_encaisses - charges_du_mois - depenses_du_mois

    return TableauDeBordOut(
        annee=annee,
        mois=mois,
        nb_biens=len(biens),
        nb_chambres=len(chambres),
        nb_chambres_occupees=nb_chambres_occupees,
        nb_chambres_disponibles=len(chambres) - nb_chambres_occupees,
        nb_locataires=len(locataires),
        nb_locataires_en_attente=nb_locataires_en_attente,
        loyers_attendus=loyers_attendus,
        loyers_encaisses=loyers_encaisses,
        loyers_restants=loyers_attendus - loyers_encaisses,
        nb_payes=nb_payes,
        nb_partiels=nb_partiels,
        nb_en_retard=nb_en_retard,
        nb_dossiers_incomplets=nb_dossiers_incomplets,
        nb_contrats_en_attente=nb_contrats_en_attente,
        nb_incidents_ouverts=len(incidents_ouverts),
        nb_incidents_urgents=nb_incidents_urgents,
        nb_incidents_en_cours=nb_incidents_en_cours,
        charges_du_mois=charges_du_mois,
        montant_factures_a_payer=montant_factures_a_payer,
        montant_factures_en_retard=montant_factures_en_retard,
        depenses_du_mois=depenses_du_mois,
        revenu_net_estime=revenu_net_estime,
        a_traiter=a_traiter,
    )
