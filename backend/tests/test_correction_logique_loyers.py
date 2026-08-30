"""Correction logique loyers/échéances/notifications : UN LOCATAIRE EXISTANT
≠ UN LOYER DÛ. Un loyer n'est dû (échéance créée, retard possible,
notification envoyée) que pour une période réellement couverte par la date
de début de facturation du locataire (`User.date_debut_loyer`), jamais avant."""
from datetime import date

from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum
from app.models.notification import Notification
from app.models.user import PremierLoyerModeEnum, RoleEnum
from app.services import loyer_service, verification_service
from tests.conftest import _creer_utilisateur, auth_headers


def _premier_jour_mois_relatif(offset_mois: int) -> date:
    """1er jour du mois courant + offset_mois (négatif = mois passés) —
    relatif à aujourd'hui pour ne jamais dépendre d'une date figée."""
    today = date.today()
    total = today.month - 1 + offset_mois
    annee = today.year + total // 12
    mois = total % 12 + 1
    return date(annee, mois, 1)


def _locataire_avec_debut_loyer(
    db_session, chambre, *, date_entree, date_debut_loyer,
    mode=PremierLoyerModeEnum.mois_suivant, email="loc-correction@test.dev",
):
    loc = _creer_utilisateur(db_session, RoleEnum.locataire, email, chambre_id=chambre.id)
    loc.date_entree = date_entree
    loc.date_debut_loyer = date_debut_loyer
    loc.premier_loyer_mode = mode
    db_session.commit()
    db_session.refresh(loc)
    return loc


# --- 1-3 : aucune échéance avant la date de début de loyer ---------------

def test_1_entree_aout_premier_loyer_septembre_aucune_echeance_avant(db_session, chambre_occupee):
    _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=date(2026, 8, 20), date_debut_loyer=date(2026, 9, 1),
    )
    assert loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, 2026, 8) is None
    echeance = loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, 2026, 9)
    assert echeance is not None
    assert echeance.periode == date(2026, 9, 1)


def test_2_entree_aout_premier_loyer_octobre_aucune_echeance_avant(db_session, chambre_occupee):
    _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=date(2026, 8, 20), date_debut_loyer=date(2026, 10, 1),
    )
    assert loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, 2026, 8) is None
    assert loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, 2026, 9) is None
    assert loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, 2026, 10) is not None


def test_3_entree_aout_premier_loyer_novembre_premiere_echeance_novembre(db_session, chambre_occupee):
    _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=date(2026, 8, 20), date_debut_loyer=date(2026, 11, 1),
    )
    for annee, mois in [(2026, 8), (2026, 9), (2026, 10)]:
        assert loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, annee, mois) is None
    echeance = loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, 2026, 11)
    assert echeance is not None
    assert echeance.statut == StatutEcheanceEnum.a_venir


# --- 4 : aucun impayé avant la première échéance (scheduler compris) -----

def test_4_scheduler_ninvente_aucun_impaye_avant_le_debut_du_loyer(db_session, chambre_occupee):
    """Même la vérification planifiée (qui scanne toutes les chambres
    occupées du système) ne doit jamais faire apparaître de retard pour un
    mois antérieur à date_debut_loyer."""
    debut = _premier_jour_mois_relatif(+1)
    loc = _locataire_avec_debut_loyer(db_session, chambre_occupee, date_entree=date.today(), date_debut_loyer=debut)

    resultat = verification_service.verifier_loyers(db_session)
    assert resultat["retards"] == 0

    echeances = db_session.query(EcheanceLoyer).filter(EcheanceLoyer.locataire_id == loc.id).all()
    assert all(e.statut != StatutEcheanceEnum.retard for e in echeances)
    assert db_session.query(Notification).filter(
        Notification.user_id == loc.id, Notification.type == "loyer_retard"
    ).count() == 0


# --- 5-7 : le statut réel (retard / payé / partiel) reste inchangé -------

def test_5_loyer_echu_impaye_statut_retard_et_notification(client, db_session, proprietaire, chambre_occupee):
    debut = _premier_jour_mois_relatif(-2)
    _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=debut, date_debut_loyer=debut,
        mode=PremierLoyerModeEnum.mois_complet,
    )
    resultat = verification_service.verifier_loyers(db_session)
    assert resultat["retards"] >= 1
    notif = db_session.query(Notification).filter(Notification.type == "loyer_retard").first()
    assert notif is not None


def test_6_loyer_paye_integralement_aucune_notification_impaye(client, db_session, proprietaire, chambre_occupee):
    # Le mois de début EST le mois courant (pas -1) : la vérification
    # planifiée ne doit gérer qu'une seule échéance ici (jamais une seconde,
    # distincte, créée pour "le mois courant" qui serait, elle, restée
    # impayée et fausserait l'assertion — cf. le piège déjà documenté :
    # une échéance du mois courant peut naître "En retard" si le jour
    # d'échéance par défaut est déjà passé).
    debut = _premier_jour_mois_relatif(0)
    loc = _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=debut, date_debut_loyer=debut,
        mode=PremierLoyerModeEnum.mois_complet, email="loc-paye@test.dev",
    )
    echeance = loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, debut.year, debut.month)
    client.post(
        "/proprietaires/moi/paiements", headers=auth_headers(proprietaire),
        json={
            "locataire_id": loc.id, "montant": str(chambre_occupee.loyer_mensuel),
            "date_paiement": str(date.today()), "mode_paiement": "Espèces", "echeance_id": echeance.id,
        },
    )
    verification_service.verifier_loyers(db_session)
    assert db_session.query(Notification).filter(
        Notification.user_id == loc.id, Notification.type == "loyer_retard"
    ).count() == 0


def test_7_paiement_partiel_statut_partiel(client, db_session, proprietaire, chambre_occupee):
    debut = _premier_jour_mois_relatif(-1)
    loc = _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=debut, date_debut_loyer=debut,
        mode=PremierLoyerModeEnum.mois_complet, email="loc-partiel@test.dev",
    )
    echeance = loyer_service.obtenir_ou_creer_echeance(db_session, chambre_occupee, debut.year, debut.month)
    client.post(
        "/proprietaires/moi/paiements", headers=auth_headers(proprietaire),
        json={
            "locataire_id": loc.id, "montant": "1", "date_paiement": str(date.today()),
            "mode_paiement": "Espèces", "echeance_id": echeance.id,
        },
    )
    db_session.refresh(echeance)
    loyer_service.recalculer_statut(db_session, echeance)
    assert echeance.statut == StatutEcheanceEnum.partiel


# --- 8 : locataire ajouté tardivement, contrat historique -----------------

def test_8_locataire_ajoute_tardivement_aucun_backfill_de_masse(db_session, chambre_occupee):
    """Un locataire dont le bail a débuté il y a plusieurs mois ne doit
    jamais se voir générer en masse tous les mois intermédiaires par la
    vérification planifiée — seuls le mois courant et sa toute première
    échéance sont assurés (§2 : jamais de génération rétroactive en masse)."""
    debut = _premier_jour_mois_relatif(-6)
    loc = _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=debut, date_debut_loyer=debut,
        mode=PremierLoyerModeEnum.mois_complet, email="loc-tardif@test.dev",
    )
    verification_service.verifier_loyers(db_session)
    periodes = [
        e.periode for e in
        db_session.query(EcheanceLoyer).filter(EcheanceLoyer.locataire_id == loc.id).order_by(EcheanceLoyer.periode)
    ]
    # Jamais les 5 mois intermédiaires inventés — au plus la première
    # échéance (le mois de début) et le mois courant.
    assert len(periodes) <= 2
    assert periodes[0] == debut


# --- 9 : date de début du loyer incohérente → validation ------------------

def test_9_date_debut_loyer_anterieure_a_entree_rejetee(client, proprietaire, chambre_libre):
    resp = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={
            "nom": "Martin", "prenom": "Marie", "email": "marie.incoherent@test.dev",
            "date_entree": "2026-09-01", "date_debut_loyer": "2026-06-01",
        },
    )
    assert resp.status_code == 400


def test_9_date_debut_loyer_anterieure_acceptee_avec_confirmation(client, proprietaire, chambre_libre):
    resp = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={
            "nom": "Martin", "prenom": "Marie", "email": "marie.confirme@test.dev",
            "date_entree": "2026-09-01", "date_debut_loyer": "2026-06-01",
            "confirmer_anteriorite": True,
        },
    )
    assert resp.status_code == 201


# --- 10 : IDOR/BOLA — isolation stricte par propriétaire ------------------

def test_10_idor_proprietaire_ne_voit_jamais_les_loyers_dun_autre(
    client, db_session, proprietaire, autre_proprietaire, chambre_occupee,
):
    debut = _premier_jour_mois_relatif(-1)
    _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=debut, date_debut_loyer=debut,
        mode=PremierLoyerModeEnum.mois_complet, email="loc-idor@test.dev",
    )
    resp = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(autre_proprietaire),
        params={"annee": debut.year, "mois": debut.month},
    )
    assert resp.status_code == 200
    assert resp.json() == []


# --- Espace locataire (§5) et dashboard (§4) — vérifications de bout en bout

def test_espace_locataire_voit_sa_prochaine_echeance_avant_le_debut_du_loyer(client, db_session, chambre_occupee):
    debut = _premier_jour_mois_relatif(+1)
    loc = _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=date.today(), date_debut_loyer=debut,
        email="loc-espace@test.dev",
    )
    resp = client.get("/locataires/moi/loyers", headers=auth_headers(loc))
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["periode"] == str(debut)
    assert body[0]["statut"] == "À venir"


def test_dashboard_proprietaire_zero_retard_avant_le_debut_du_loyer(client, db_session, proprietaire, chambre_occupee):
    debut = _premier_jour_mois_relatif(+1)
    _locataire_avec_debut_loyer(
        db_session, chambre_occupee, date_entree=date.today(), date_debut_loyer=debut,
        email="loc-dashboard@test.dev",
    )
    aujourdhui = date.today()
    resp = client.get(
        "/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire),
        params={"annee": aujourdhui.year, "mois": aujourdhui.month},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["nb_en_retard"] == 0
    assert all(a["type"] != "loyer_retard" for a in body["a_traiter"])
