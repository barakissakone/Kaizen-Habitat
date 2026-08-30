"""Tests des incidents (§15/§25) : signalement locataire, suivi propriétaire,
commentaires, photos, notifications et permissions (IDOR)."""
from tests.conftest import auth_headers

PNG_VALIDE = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20


def _signaler(client, locataire, titre="Fuite d'eau", categorie="Fuite d'eau"):
    return client.post(
        "/incidents",
        headers=auth_headers(locataire),
        json={"categorie": categorie, "titre": titre, "description": "Sous l'évier."},
    )


def test_locataire_signale_un_incident(client, locataire, chambre_occupee):
    resp = _signaler(client, locataire)
    assert resp.status_code == 201
    body = resp.json()
    assert body["statut"] == "NOUVEAU"
    assert body["locataire_id"] == locataire.id
    assert body["chambre_numero"] == chambre_occupee.numero


def test_proprietaire_voit_les_incidents_de_ses_locataires(client, proprietaire, locataire, chambre_occupee):
    _signaler(client, locataire)
    resp = client.get("/incidents", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["titre"] == "Fuite d'eau"


def test_locataire_voit_ses_propres_incidents(client, locataire, chambre_occupee):
    _signaler(client, locataire)
    resp = client.get("/incidents/moi", headers=auth_headers(locataire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_proprietaire_change_le_statut_et_notifie_le_locataire(client, db_session, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()

    resp = client.post(
        f"/incidents/{incident['id']}/statut", headers=auth_headers(proprietaire), json={"statut": "PRIS_EN_CHARGE"}
    )
    assert resp.status_code == 200
    assert resp.json()["statut"] == "PRIS_EN_CHARGE"

    from app.models.notification import Notification

    notif = (
        db_session.query(Notification)
        .filter(Notification.user_id == locataire.id, Notification.type == "incident")
        .first()
    )
    assert notif is not None
    assert "pris en charge" in notif.titre.lower() or "pris_en_charge" in notif.message.lower() or "PRIS_EN_CHARGE" in notif.message


def test_commentaires_visibles_par_les_deux_parties(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()

    resp = client.post(
        f"/incidents/{incident['id']}/commentaires",
        headers=auth_headers(proprietaire),
        json={"message": "Un plombier passe demain."},
    )
    assert resp.status_code == 201

    detail = client.get(f"/incidents/{incident['id']}", headers=auth_headers(locataire))
    assert detail.status_code == 200
    assert len(detail.json()["commentaires"]) == 1
    assert detail.json()["commentaires"][0]["message"] == "Un plombier passe demain."


def test_upload_photo_incident(client, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/documents",
        headers=auth_headers(locataire),
        data={"type_document": "Photo"},
        files={"fichier": ("fuite.png", PNG_VALIDE, "image/png")},
    )
    assert resp.status_code == 201

    detail = client.get(f"/incidents/{incident['id']}", headers=auth_headers(locataire))
    assert detail.json()["nb_photos"] == 1


def test_notification_propriete_a_la_creation(client, db_session, proprietaire, locataire, chambre_occupee):
    _signaler(client, locataire)
    from app.models.notification import Notification

    notif = (
        db_session.query(Notification)
        .filter(Notification.user_id == proprietaire.id, Notification.type == "incident")
        .first()
    )
    assert notif is not None


def test_idor_autre_proprietaire_ne_voit_pas_lincident(client, autre_proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.get(f"/incidents/{incident['id']}", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_changer_le_statut(client, autre_proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/statut", headers=auth_headers(autre_proprietaire), json={"statut": "RESOLU"}
    )
    assert resp.status_code == 404


def test_locataire_ne_peut_pas_changer_le_statut(client, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/statut", headers=auth_headers(locataire), json={"statut": "RESOLU"}
    )
    assert resp.status_code == 403


def test_lister_incidents_filtre_par_locataire(client, db_session, proprietaire, locataire, chambre_occupee, chambre_libre):
    from tests.conftest import _creer_utilisateur
    from app.models.user import RoleEnum

    _signaler(client, locataire, titre="Fuite salle de bain")
    autre_locataire = _creer_utilisateur(
        db_session, RoleEnum.locataire, "autre-locataire@test.dev", nom="Kone", prenom="Awa",
        chambre_id=chambre_libre.id,
    )
    _signaler(client, autre_locataire, titre="Chauffage en panne", categorie="Chauffage")

    resp = client.get(f"/incidents?locataire_id={locataire.id}", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["titre"] == "Fuite salle de bain"
