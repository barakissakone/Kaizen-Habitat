"""Tests archivage / suppression d'un locataire (§ actions liste locataires) :
- l'archivage préserve l'historique et libère la chambre ;
- la suppression est bloquée dès qu'un historique financier/légal existe ;
- permissions strictes (IDOR)."""
from datetime import date

from app.models.chambre import StatutChambreEnum
from tests.conftest import auth_headers


def test_archiver_libere_la_chambre_et_disparait_de_la_liste(client, proprietaire, locataire, chambre_occupee, db_session):
    resp = client.post(f"/proprietaires/moi/locataires/{locataire.id}/archiver", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    body = resp.json()
    assert body["id"] == locataire.id
    assert body["archive_le"] is not None

    db_session.refresh(chambre_occupee)
    assert chambre_occupee.statut == StatutChambreEnum.libre

    liste = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()
    assert all(l["id"] != locataire.id for l in liste)


def test_archiver_desactive_la_connexion(client, proprietaire, locataire):
    client.post(f"/proprietaires/moi/locataires/{locataire.id}/archiver", headers=auth_headers(proprietaire))
    resp = client.post(
        "/auth/login",
        json={"email": locataire.email, "password": "Password123!", "role_attendu": "locataire"},
    )
    assert resp.status_code in (400, 401, 403)


def test_archiver_preserve_lhistorique_des_paiements(client, proprietaire, locataire, chambre_occupee):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire),
        params={"annee": date.today().year, "mois": date.today().month},
    ).json()[0]
    client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": 120000, "date_paiement": str(date.today()),
            "mode_paiement": "Virement", "echeance_id": echeance["id"],
        },
    )

    resp = client.post(f"/proprietaires/moi/locataires/{locataire.id}/archiver", headers=auth_headers(proprietaire))
    assert resp.status_code == 200

    paiements = client.get(f"/proprietaires/moi/locataires/{locataire.id}/paiements", headers=auth_headers(proprietaire))
    assert paiements.status_code == 200
    assert len(paiements.json()) == 1


def test_archiver_locataire_dun_autre_proprietaire_refuse(client, autre_proprietaire, locataire):
    resp = client.post(
        f"/proprietaires/moi/locataires/{locataire.id}/archiver", headers=auth_headers(autre_proprietaire)
    )
    assert resp.status_code == 404


def test_supprimer_locataire_sans_historique_ok(client, proprietaire, locataire, chambre_occupee, db_session):
    resp = client.delete(f"/proprietaires/moi/locataires/{locataire.id}", headers=auth_headers(proprietaire))
    assert resp.status_code == 204

    db_session.refresh(chambre_occupee)
    assert chambre_occupee.statut == StatutChambreEnum.libre

    liste = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()
    assert all(l["id"] != locataire.id for l in liste)


def test_supprimer_bloque_si_paiements(client, proprietaire, locataire, chambre_occupee):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire),
        params={"annee": date.today().year, "mois": date.today().month},
    ).json()[0]
    client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": 50000, "date_paiement": str(date.today()),
            "mode_paiement": "Espèces", "echeance_id": echeance["id"],
        },
    )

    resp = client.delete(f"/proprietaires/moi/locataires/{locataire.id}", headers=auth_headers(proprietaire))
    assert resp.status_code == 400
    assert "Archivez" in resp.json()["detail"]


def test_supprimer_locataire_dun_autre_proprietaire_refuse(client, autre_proprietaire, locataire):
    resp = client.delete(f"/proprietaires/moi/locataires/{locataire.id}", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404
