"""Tests du statut de compte locataire (PENDING/ACTIVE/INVITATION_EXPIRED) :
le dossier doit apparaître immédiatement à l'invitation, rester pleinement
gérable avant activation, et transitionner correctement au fil du cycle de vie."""
from datetime import date, datetime, timedelta, timezone

from app.models.chambre import StatutChambreEnum
from app.models.invitation import Invitation
from app.models.user import User
from tests.conftest import auth_headers

PDF_VALIDE = b"%PDF-1.4\n%fake-mais-signature-valide\n"


def _inviter(client, chambre_id, proprietaire, email="pending@test.dev"):
    return client.post(
        f"/proprietaires/moi/chambres/{chambre_id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={"nom": "Traore", "prenom": "Fatou", "email": email, "telephone": None},
    )


def test_locataire_pending_apparait_immediatement_dans_la_liste(client, proprietaire, chambre_libre):
    resp = _inviter(client, chambre_libre.id, proprietaire)
    assert resp.status_code == 201

    liste = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()
    assert len(liste) == 1
    assert liste[0]["nom"] == "Traore"
    assert liste[0]["statut_compte"] == "PENDING"
    assert liste[0]["chambre_numero"] == chambre_libre.numero


def test_invitation_locataire_occupe_immediatement_la_chambre(client, db_session, proprietaire, chambre_libre):
    _inviter(client, chambre_libre.id, proprietaire)
    db_session.refresh(chambre_libre)
    assert chambre_libre.statut == StatutChambreEnum.occupee

    # Une deuxième invitation sur la même chambre doit maintenant être refusée
    # (avant ce correctif, la chambre restait "Libre" jusqu'à l'activation).
    resp = _inviter(client, chambre_libre.id, proprietaire, email="autre@test.dev")
    assert resp.status_code == 400


def test_email_deja_utilise_refuse_a_linvitation(client, proprietaire, chambre_libre, chambre_occupee, locataire):
    resp = _inviter(client, chambre_libre.id, proprietaire, email=locataire.email)
    assert resp.status_code == 400


def test_locataire_pending_gerable_avant_activation(client, proprietaire, chambre_libre):
    """Documents, échéances/loyers et contrat doivent fonctionner sans attendre l'activation."""
    invitation = _inviter(client, chambre_libre.id, proprietaire).json()
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]

    doc = client.post(
        f"/invitations/{invitation['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "CNI"},
        files={"fichier": ("carte.pdf", PDF_VALIDE, "application/pdf")},
    )
    assert doc.status_code == 201

    documents = client.get(f"/locataires/{locataire_id}/documents", headers=auth_headers(proprietaire))
    assert documents.status_code == 200
    assert len(documents.json()) == 1

    loyers = client.get(f"/proprietaires/moi/locataires/{locataire_id}/loyers", headers=auth_headers(proprietaire))
    assert loyers.status_code == 200

    # La chambre doit déjà être reconnue comme occupée par ce locataire en
    # attente : la génération de contrat (qui l'exige) doit donc réussir.
    contrat = client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_libre.id})
    assert contrat.status_code == 201


def test_paiement_possible_avant_activation(client, proprietaire, chambre_libre):
    # Correction logique loyers/échéances : par défaut le loyer démarre le
    # mois suivant l'entrée — ce test veut une échéance dès le mois courant,
    # donc mois_complet explicite (indépendant du sujet réel du test : la
    # gestion des paiements avant activation du compte).
    invitation = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={
            "nom": "Traore", "prenom": "Fatou", "email": "pending@test.dev", "telephone": None,
            "premier_loyer_mode": "mois_complet",
        },
    ).json()
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]

    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire),
        params={"annee": date.today().year, "mois": date.today().month},
    ).json()[0]
    assert echeance["locataire_id"] == locataire_id

    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire_id, "montant": 50000, "date_paiement": str(date.today()),
            "mode_paiement": "Espèces", "echeance_id": echeance["id"],
        },
    )
    assert resp.status_code == 201


def test_statut_devient_active_apres_activation(client, proprietaire, chambre_libre):
    invitation = _inviter(client, chambre_libre.id, proprietaire).json()

    resp = client.post(
        "/auth/activation",
        json={
            "code": invitation["code"],
            "nom": "Traore", "prenom": "Fatou", "email": "pending@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )
    assert resp.status_code == 201

    liste = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()
    assert liste[0]["statut_compte"] == "ACTIVE"

    login = client.post(
        "/auth/login",
        json={"email": "pending@test.dev", "password": "NouveauPass123!", "role_attendu": "locataire"},
    )
    assert login.status_code == 200


def test_locataire_pending_ne_peut_pas_se_connecter(client, proprietaire, chambre_libre):
    _inviter(client, chambre_libre.id, proprietaire)
    resp = client.post(
        "/auth/login",
        json={"email": "pending@test.dev", "password": "peu-importe", "role_attendu": "locataire"},
    )
    assert resp.status_code == 401


def test_statut_expired_quand_invitation_perimee(client, db_session, proprietaire, chambre_libre):
    _inviter(client, chambre_libre.id, proprietaire)
    invitation = db_session.query(Invitation).filter(Invitation.email == "pending@test.dev").first()
    invitation.date_expiration = datetime.now(timezone.utc) - timedelta(days=1)
    db_session.commit()

    liste = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()
    assert liste[0]["statut_compte"] == "INVITATION_EXPIRED"


def test_renvoyer_invitation_regenere_le_code_et_reactive_le_statut(client, db_session, proprietaire, chambre_libre):
    _inviter(client, chambre_libre.id, proprietaire)
    invitation = db_session.query(Invitation).filter(Invitation.email == "pending@test.dev").first()
    ancien_code = invitation.code
    invitation.date_expiration = datetime.now(timezone.utc) - timedelta(days=1)
    db_session.commit()

    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]
    resp = client.post(
        f"/proprietaires/moi/locataires/{locataire_id}/renvoyer-invitation", headers=auth_headers(proprietaire)
    )
    assert resp.status_code == 200
    assert resp.json()["statut_compte"] == "PENDING"

    db_session.refresh(invitation)
    assert invitation.code != ancien_code
    nouvelle_expiration = invitation.date_expiration.replace(tzinfo=timezone.utc)
    assert nouvelle_expiration > datetime.now(timezone.utc)

    # Le nouveau code fonctionne pour activer le compte.
    activation = client.post(
        "/auth/activation",
        json={
            "code": invitation.code,
            "nom": "Traore", "prenom": "Fatou", "email": "pending@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )
    assert activation.status_code == 201


def test_renvoyer_invitation_refuse_si_deja_active(client, proprietaire, chambre_libre):
    invitation = _inviter(client, chambre_libre.id, proprietaire).json()
    client.post(
        "/auth/activation",
        json={
            "code": invitation["code"],
            "nom": "Traore", "prenom": "Fatou", "email": "pending@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]
    resp = client.post(
        f"/proprietaires/moi/locataires/{locataire_id}/renvoyer-invitation", headers=auth_headers(proprietaire)
    )
    assert resp.status_code == 400


def test_archiver_locataire_pending(client, db_session, proprietaire, chambre_libre):
    _inviter(client, chambre_libre.id, proprietaire)
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]

    resp = client.post(
        f"/proprietaires/moi/locataires/{locataire_id}/archiver", headers=auth_headers(proprietaire)
    )
    assert resp.status_code == 200

    db_session.refresh(chambre_libre)
    assert chambre_libre.statut == StatutChambreEnum.libre
    liste = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()
    assert liste == []


def test_supprimer_locataire_pending_sans_historique(client, db_session, proprietaire, chambre_libre):
    _inviter(client, chambre_libre.id, proprietaire)
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]

    resp = client.delete(f"/proprietaires/moi/locataires/{locataire_id}", headers=auth_headers(proprietaire))
    assert resp.status_code == 204

    db_session.refresh(chambre_libre)
    assert chambre_libre.statut == StatutChambreEnum.libre


def test_activation_avec_code_dun_locataire_supprime_est_rejetee(client, proprietaire, chambre_libre):
    invitation = _inviter(client, chambre_libre.id, proprietaire).json()
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]
    client.delete(f"/proprietaires/moi/locataires/{locataire_id}", headers=auth_headers(proprietaire))

    resp = client.post(
        "/auth/activation",
        json={
            "code": invitation["code"],
            "nom": "Traore", "prenom": "Fatou", "email": "pending@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )
    assert resp.status_code == 400
