"""Tests du dossier d'entrée locative complet (formulaire « Nouveau locataire ») :
identité, conditions locatives (mise à jour de la chambre), et propagation
des champs de dossier de l'invitation vers le User à l'activation."""
from app.models.user import User
from tests.conftest import auth_headers

PAYLOAD_DOSSIER = {
    "nom": "Traore",
    "prenom": "Fatou",
    "email": "dossier@test.dev",
    "telephone": "0700000000",
    "date_naissance": "1995-04-12",
    "lieu_naissance": "Abidjan",
    "nationalite": "Ivoirienne",
    "date_entree": "2026-09-01",
    "date_debut_contrat": "2026-09-01",
    "date_fin_contrat": "2027-08-31",
    "notes": "Garant : père, 07xxxxxxxx.",
    "loyer_mensuel": 135000,
    "charges": 15000,
    "caution": 135000,
    "echeance_jour_du_mois": 3,
}


def test_inviter_met_a_jour_la_chambre_avec_les_conditions_locatives(client, proprietaire, chambre_libre, db_session):
    resp = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json=PAYLOAD_DOSSIER,
    )
    assert resp.status_code == 201

    db_session.refresh(chambre_libre)
    assert chambre_libre.loyer_mensuel == 135000
    assert chambre_libre.charges == 15000
    assert chambre_libre.caution == 135000
    assert chambre_libre.echeance_jour_du_mois == 3


def test_dossier_propage_a_lactivation(client, proprietaire, chambre_libre, db_session):
    invitation = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json=PAYLOAD_DOSSIER,
    ).json()

    resp = client.post(
        "/auth/activation",
        json={
            "code": invitation["code"],
            "nom": "Traore", "prenom": "Fatou", "email": "dossier@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )
    assert resp.status_code == 201

    locataire = db_session.query(User).filter(User.email == "dossier@test.dev").first()
    assert str(locataire.date_naissance) == "1995-04-12"
    assert locataire.lieu_naissance == "Abidjan"
    assert locataire.nationalite == "Ivoirienne"
    assert str(locataire.date_entree) == "2026-09-01"
    assert str(locataire.date_debut_contrat) == "2026-09-01"
    assert str(locataire.date_fin_contrat) == "2027-08-31"
    assert locataire.notes == "Garant : père, 07xxxxxxxx."


def test_locataires_liste_expose_le_dossier(client, proprietaire, chambre_libre):
    invitation = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json=PAYLOAD_DOSSIER,
    ).json()
    client.post(
        "/auth/activation",
        json={
            "code": invitation["code"],
            "nom": "Traore", "prenom": "Fatou", "email": "dossier@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )

    liste = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()
    fiche = next(l for l in liste if l["email"] == "dossier@test.dev")
    assert fiche["nationalite"] == "Ivoirienne"
    assert fiche["charges"] == "15000.00"
