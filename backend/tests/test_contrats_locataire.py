"""Tests des ajouts contrat (§14/§23) : accès locataire à son propre contrat,
archivage, et permissions."""
from tests.conftest import auth_headers


def test_locataire_ne_voit_pas_un_contrat_non_envoye(client, proprietaire, locataire, chambre_occupee):
    """Refonte espace locataire §10 : générer un contrat n'est pas l'envoyer —
    tant que le propriétaire ne l'a pas explicitement transmis, le locataire
    ne doit rien voir (« Votre propriétaire n'a pas encore transmis votre
    contrat »)."""
    client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id})

    resp = client.get("/contrats/moi", headers=auth_headers(locataire))
    assert resp.status_code == 200
    assert resp.json() == []


def test_locataire_voit_son_contrat_une_fois_envoye(client, proprietaire, locataire, chambre_occupee):
    contrat = client.post(
        "/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}
    ).json()
    client.post(f"/contrats/{contrat['id']}/envoyer", headers=auth_headers(proprietaire))

    resp = client.get("/contrats/moi", headers=auth_headers(locataire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    contrat_id = resp.json()[0]["id"]
    telechargement = client.get(f"/contrats/moi/{contrat_id}/telecharger", headers=auth_headers(locataire))
    assert telechargement.status_code == 200
    assert telechargement.headers["content-type"] == "application/pdf"


def test_idor_locataire_ne_peut_pas_telecharger_le_contrat_dun_autre_locataire(
    client, db_session, proprietaire, locataire, chambre_occupee, chambre_libre
):
    contrat = client.post(
        "/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}
    ).json()
    # Envoyé pour isoler la vérification IDOR de la vérification "non transmis"
    # (déjà couverte par test_locataire_ne_voit_pas_un_contrat_non_envoye).
    client.post(f"/contrats/{contrat['id']}/envoyer", headers=auth_headers(proprietaire))

    from tests.conftest import _creer_utilisateur
    from app.models.user import RoleEnum

    autre_locataire = _creer_utilisateur(
        db_session, RoleEnum.locataire, "autre-locataire@test.dev", nom="Kone", prenom="Awa",
        chambre_id=chambre_libre.id,
    )

    resp = client.get(f"/contrats/moi/{contrat['id']}/telecharger", headers=auth_headers(autre_locataire))
    assert resp.status_code == 404


def test_proprietaire_archive_le_contrat(client, proprietaire, locataire, chambre_occupee):
    contrat = client.post(
        "/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}
    ).json()

    resp = client.post(f"/contrats/{contrat['id']}/archiver", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert resp.json()["statut"] == "Archivé"


def test_idor_autre_proprietaire_ne_peut_pas_archiver(client, autre_proprietaire, proprietaire, locataire, chambre_occupee):
    contrat = client.post(
        "/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}
    ).json()

    resp = client.post(f"/contrats/{contrat['id']}/archiver", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404
