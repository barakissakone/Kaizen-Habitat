"""Tests de la séparation des rôles finalisée (§11, §13) :
- cycle de vie du compte propriétaire côté admin (désactiver/réactiver,
  archiver/restaurer, visibilité des archivés) ;
- l'admin n'a AUCUN accès aux routes métier (biens, locataires, paiements,
  documents, incidents...), même en connaissant un ID valide ;
- le propriétaire garde l'accès à ses propres locataires ;
- IDOR déjà couverts ailleurs (propriétaire<->propriétaire, locataire<->locataire)."""
from datetime import date

from tests.conftest import auth_headers


def test_admin_desactive_puis_reactive_un_proprietaire(client, admin, proprietaire):
    resp = client.patch(f"/admin/utilisateurs/{proprietaire.id}/desactiver", headers=auth_headers(admin))
    assert resp.status_code == 200
    assert resp.json()["is_active"] is False

    login_refuse = client.post(
        "/auth/login",
        json={"email": proprietaire.email, "password": "Password123!", "role_attendu": "proprietaire"},
    )
    assert login_refuse.status_code == 403

    resp2 = client.patch(f"/admin/utilisateurs/{proprietaire.id}/activer", headers=auth_headers(admin))
    assert resp2.status_code == 200
    assert resp2.json()["is_active"] is True

    login_ok = client.post(
        "/auth/login",
        json={"email": proprietaire.email, "password": "Password123!", "role_attendu": "proprietaire"},
    )
    assert login_ok.status_code == 200


def test_desactivation_ne_supprime_aucune_donnee(client, db_session, admin, proprietaire, bien):
    client.patch(f"/admin/utilisateurs/{proprietaire.id}/desactiver", headers=auth_headers(admin))

    from app.models.bien import Bien

    # Le bien doit toujours exister en base, intact, malgré la désactivation.
    toujours_present = db_session.query(Bien).filter(Bien.id == bien.id).first()
    assert toujours_present is not None
    assert toujours_present.proprietaire_id == proprietaire.id


def test_admin_archive_un_proprietaire(client, admin, proprietaire):
    resp = client.post(f"/admin/utilisateurs/{proprietaire.id}/archiver", headers=auth_headers(admin))
    assert resp.status_code == 200
    assert resp.json()["archive_le"] is not None
    assert resp.json()["is_active"] is False


def test_admin_voit_les_proprietaires_archives_dans_la_liste(client, admin, proprietaire):
    client.post(f"/admin/utilisateurs/{proprietaire.id}/archiver", headers=auth_headers(admin))

    resp = client.get("/admin/proprietaires", headers=auth_headers(admin))
    assert resp.status_code == 200
    fiche = next(p for p in resp.json() if p["id"] == proprietaire.id)
    assert fiche["archive_le"] is not None


def test_admin_restaure_un_proprietaire_archive(client, admin, proprietaire):
    client.post(f"/admin/utilisateurs/{proprietaire.id}/archiver", headers=auth_headers(admin))

    resp = client.post(f"/admin/utilisateurs/{proprietaire.id}/restaurer", headers=auth_headers(admin))
    assert resp.status_code == 200
    assert resp.json()["archive_le"] is None
    assert resp.json()["is_active"] is True


def test_archiver_restaurer_refuses_pour_un_locataire(client, admin, locataire, chambre_occupee):
    assert client.post(f"/admin/utilisateurs/{locataire.id}/archiver", headers=auth_headers(admin)).status_code == 404
    assert client.post(f"/admin/utilisateurs/{locataire.id}/restaurer", headers=auth_headers(admin)).status_code == 404


def test_dashboard_admin_expose_la_repartition_proprietaires(client, admin, proprietaire, autre_proprietaire):
    client.patch(f"/admin/utilisateurs/{proprietaire.id}/desactiver", headers=auth_headers(admin))
    client.post(f"/admin/utilisateurs/{autre_proprietaire.id}/archiver", headers=auth_headers(admin))

    resp = client.get("/admin/dashboard", headers=auth_headers(admin))
    assert resp.status_code == 200
    body = resp.json()
    assert body["nb_proprietaires"] == 2
    assert body["nb_proprietaires_desactives"] == 1
    assert body["nb_proprietaires_archives"] == 1
    assert body["nb_proprietaires_actifs"] == 0
    # Jamais de chiffres financiers/métier dans ce tableau de bord.
    assert "loyers" not in body
    assert "paiements" not in body
    assert "revenus" not in body


# ------------------------------------------------------ Admin exclu des routes métier


def test_admin_ne_peut_pas_lister_les_biens(client, admin, proprietaire, bien):
    resp = client.get("/biens", headers=auth_headers(admin))
    assert resp.status_code == 403


def test_admin_ne_peut_pas_lister_les_locataires_dun_proprietaire(client, admin, proprietaire, locataire, chambre_occupee):
    resp = client.get("/proprietaires/moi/locataires", headers=auth_headers(admin))
    assert resp.status_code == 403


def test_admin_ne_peut_pas_voir_les_loyers(client, admin, proprietaire, locataire, chambre_occupee):
    resp = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(admin),
        params={"annee": date.today().year, "mois": date.today().month},
    )
    assert resp.status_code == 403


def test_admin_ne_peut_pas_voir_les_paiements_dun_locataire(client, admin, proprietaire, locataire, chambre_occupee):
    resp = client.get(f"/proprietaires/moi/locataires/{locataire.id}/paiements", headers=auth_headers(admin))
    assert resp.status_code == 403


def test_admin_ne_peut_pas_voir_les_documents_prives(client, admin, proprietaire, locataire, chambre_occupee):
    resp = client.get(f"/locataires/{locataire.id}/documents", headers=auth_headers(admin))
    assert resp.status_code == 403


def test_admin_ne_peut_pas_voir_les_recus(client, admin, proprietaire, locataire, chambre_occupee):
    resp = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(admin))
    assert resp.status_code == 403


def test_admin_ne_peut_pas_voir_les_incidents(client, admin, proprietaire, locataire, chambre_occupee):
    resp = client.get("/incidents", headers=auth_headers(admin))
    assert resp.status_code == 403


def test_admin_ne_peut_pas_voir_les_contrats(client, admin, proprietaire, locataire, chambre_occupee):
    resp = client.get(f"/contrats?chambre_id={chambre_occupee.id}", headers=auth_headers(admin))
    assert resp.status_code == 403


def test_admin_ne_peut_pas_archiver_un_locataire_via_lespace_proprietaire(
    client, admin, proprietaire, locataire, chambre_occupee
):
    """§8 : aucune action métier locataire, même en visant l'endpoint du propriétaire."""
    resp = client.post(f"/proprietaires/moi/locataires/{locataire.id}/archiver", headers=auth_headers(admin))
    assert resp.status_code == 403


def test_admin_ne_peut_pas_enregistrer_un_paiement(client, admin, proprietaire, locataire, chambre_occupee):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire),
        params={"annee": date.today().year, "mois": date.today().month},
    ).json()[0]
    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(admin),
        json={
            "locataire_id": locataire.id, "montant": 50000, "date_paiement": str(date.today()),
            "mode_paiement": "Espèces", "echeance_id": echeance["id"],
        },
    )
    assert resp.status_code == 403


# ------------------------------------------------------ Le propriétaire garde ses accès


def test_proprietaire_gere_toujours_ses_propres_locataires(client, proprietaire, locataire, chambre_occupee):
    resp = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_locataire_accede_uniquement_a_son_propre_espace(client, locataire, chambre_occupee):
    resp = client.get("/locataires/moi/logement", headers=auth_headers(locataire))
    assert resp.status_code == 200
