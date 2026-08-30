"""Tests de gestion de compte côté admin (§1, §3, §6, §28) : l'admin ne gère
QUE le compte propriétaire (modifier/désactiver/archiver/supprimer) — jamais
un locataire, jamais un admin. Suppression protégée par les mêmes garde-fous
d'intégrité qu'ailleurs dans l'app."""
from tests.conftest import auth_headers, _creer_utilisateur
from app.models.user import RoleEnum


def test_admin_supprime_un_proprietaire_sans_biens(client, admin, db_session):
    proprio_vide = _creer_utilisateur(db_session, RoleEnum.proprietaire, "vide@test.dev", nom="Sans", prenom="Bien")

    resp = client.delete(f"/admin/utilisateurs/{proprio_vide.id}", headers=auth_headers(admin))
    assert resp.status_code == 204


def test_admin_ne_peut_pas_supprimer_un_proprietaire_avec_des_biens(client, admin, proprietaire, bien):
    resp = client.delete(f"/admin/utilisateurs/{proprietaire.id}", headers=auth_headers(admin))
    assert resp.status_code == 400
    assert "désactivation" in resp.json()["detail"].lower() or "archivage" in resp.json()["detail"].lower()


def test_admin_ne_peut_jamais_supprimer_un_locataire(client, admin, locataire, chambre_occupee):
    """§8 : la gestion des locataires appartient au propriétaire — même un
    locataire sans le moindre historique ne peut pas être supprimé par l'admin."""
    resp = client.delete(f"/admin/utilisateurs/{locataire.id}", headers=auth_headers(admin))
    assert resp.status_code == 400


def test_admin_ne_peut_pas_supprimer_un_locataire_archive(client, admin, proprietaire, locataire, chambre_occupee):
    client.post(f"/proprietaires/moi/locataires/{locataire.id}/archiver", headers=auth_headers(proprietaire))

    resp = client.delete(f"/admin/utilisateurs/{locataire.id}", headers=auth_headers(admin))
    assert resp.status_code == 400


def test_admin_ne_peut_pas_supprimer_un_admin(client, admin, db_session):
    autre_admin = _creer_utilisateur(db_session, RoleEnum.admin, "autre-admin@test.dev", nom="Bis", prenom="Admin")
    resp = client.delete(f"/admin/utilisateurs/{autre_admin.id}", headers=auth_headers(admin))
    assert resp.status_code == 400


def test_proprietaire_ne_peut_pas_appeler_la_suppression_admin(client, proprietaire, locataire, chambre_occupee):
    resp = client.delete(f"/admin/utilisateurs/{locataire.id}", headers=auth_headers(proprietaire))
    assert resp.status_code == 403


def test_admin_modifie_un_proprietaire(client, admin, proprietaire):
    resp = client.patch(
        f"/admin/utilisateurs/{proprietaire.id}", headers=auth_headers(admin),
        json={"telephone": "0700000000", "nom": "Diallo-Corrigé"},
    )
    assert resp.status_code == 200
    assert resp.json()["telephone"] == "0700000000"
    assert resp.json()["nom"] == "Diallo-Corrigé"


def test_admin_ne_peut_pas_modifier_un_locataire(client, admin, locataire, chambre_occupee):
    """§3, §8 : l'admin ne gère que le compte propriétaire."""
    resp = client.patch(f"/admin/utilisateurs/{locataire.id}", headers=auth_headers(admin), json={"nom": "Hack"})
    assert resp.status_code == 404


def test_admin_ne_peut_pas_reutiliser_un_email_existant(client, admin, proprietaire, autre_proprietaire):
    resp = client.patch(
        f"/admin/utilisateurs/{proprietaire.id}", headers=auth_headers(admin),
        json={"email": autre_proprietaire.email},
    )
    assert resp.status_code == 400


def test_proprietaire_ne_peut_pas_appeler_la_modification_admin(client, proprietaire):
    resp = client.patch(
        f"/admin/utilisateurs/{proprietaire.id}", headers=auth_headers(proprietaire), json={"nom": "Hack"}
    )
    assert resp.status_code == 403


def test_utilisateurs_expose_archive_le(client, admin, proprietaire, locataire, chambre_occupee):
    client.post(f"/proprietaires/moi/locataires/{locataire.id}/archiver", headers=auth_headers(proprietaire))

    resp = client.get("/admin/utilisateurs", headers=auth_headers(admin))
    assert resp.status_code == 200
    fiche = next(u for u in resp.json() if u["id"] == locataire.id)
    assert fiche["archive_le"] is not None
