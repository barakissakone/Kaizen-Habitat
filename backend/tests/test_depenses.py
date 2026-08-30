"""Tests des dépenses (§13) : CRUD, justificatifs, filtres et permissions."""
from datetime import date

from tests.conftest import auth_headers

PDF_VALIDE = b"%PDF-1.4\n%fake-mais-signature-valide\n"


def test_creer_et_lister_une_depense(client, proprietaire, bien):
    resp = client.post(
        "/depenses",
        headers=auth_headers(proprietaire),
        json={
            "bien_id": bien.id, "categorie": "Plomberie", "montant": 45000,
            "date_depense": str(date.today()), "description": "Fuite réparée",
        },
    )
    assert resp.status_code == 201
    assert resp.json()["categorie"] == "Plomberie"
    assert resp.json()["bien_nom"] == bien.nom

    liste = client.get("/depenses", headers=auth_headers(proprietaire))
    assert liste.status_code == 200
    assert len(liste.json()) == 1


def test_depense_avec_chambre(client, proprietaire, bien, chambre_libre):
    resp = client.post(
        "/depenses",
        headers=auth_headers(proprietaire),
        json={
            "bien_id": bien.id, "chambre_id": chambre_libre.id, "categorie": "Réparation",
            "montant": 15000, "date_depense": str(date.today()),
        },
    )
    assert resp.status_code == 201
    assert resp.json()["chambre_numero"] == chambre_libre.numero


def test_depense_chambre_dun_autre_bien_refusee(client, proprietaire, bien, chambre_libre, db_session):
    from app.models.bien import Bien, TypeBienEnum

    autre_bien = Bien(nom="Autre bien", type_bien=TypeBienEnum.appartement, proprietaire_id=proprietaire.id)
    db_session.add(autre_bien)
    db_session.commit()

    resp = client.post(
        "/depenses",
        headers=auth_headers(proprietaire),
        json={
            "bien_id": autre_bien.id, "chambre_id": chambre_libre.id, "categorie": "Autre",
            "montant": 1000, "date_depense": str(date.today()),
        },
    )
    assert resp.status_code == 404


def test_filtres_annee_mois_bien_categorie(client, proprietaire, bien):
    client.post(
        "/depenses", headers=auth_headers(proprietaire),
        json={"bien_id": bien.id, "categorie": "Travaux", "montant": 100000, "date_depense": "2025-01-15"},
    )
    client.post(
        "/depenses", headers=auth_headers(proprietaire),
        json={"bien_id": bien.id, "categorie": "Entretien", "montant": 20000, "date_depense": str(date.today())},
    )

    par_annee = client.get("/depenses?annee=2025", headers=auth_headers(proprietaire)).json()
    assert len(par_annee) == 1
    assert par_annee[0]["categorie"] == "Travaux"

    par_categorie = client.get("/depenses?categorie=Entretien", headers=auth_headers(proprietaire)).json()
    assert len(par_categorie) == 1


def test_upload_justificatif_depense(client, proprietaire, bien):
    depense = client.post(
        "/depenses", headers=auth_headers(proprietaire),
        json={"bien_id": bien.id, "categorie": "Travaux", "montant": 50000, "date_depense": str(date.today())},
    ).json()

    upload = client.post(
        f"/depenses/{depense['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Facture"},
        files={"fichier": ("facture.pdf", PDF_VALIDE, "application/pdf")},
    )
    assert upload.status_code == 201

    fiche = next(d for d in client.get("/depenses", headers=auth_headers(proprietaire)).json() if d["id"] == depense["id"])
    assert fiche["nb_justificatifs"] == 1

    telechargement = client.get(
        f"/depenses/{depense['id']}/documents/{upload.json()['id']}/telecharger", headers=auth_headers(proprietaire)
    )
    assert telechargement.status_code == 200


def test_supprimer_une_depense(client, proprietaire, bien):
    depense = client.post(
        "/depenses", headers=auth_headers(proprietaire),
        json={"bien_id": bien.id, "categorie": "Autre", "montant": 1000, "date_depense": str(date.today())},
    ).json()

    resp = client.delete(f"/depenses/{depense['id']}", headers=auth_headers(proprietaire))
    assert resp.status_code == 204
    assert client.get("/depenses", headers=auth_headers(proprietaire)).json() == []


def test_idor_autre_proprietaire_ne_peut_pas_creer_sur_un_bien_dun_autre(client, autre_proprietaire, bien):
    resp = client.post(
        "/depenses", headers=auth_headers(autre_proprietaire),
        json={"bien_id": bien.id, "categorie": "Autre", "montant": 1000, "date_depense": str(date.today())},
    )
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_voit_pas_les_depenses(client, autre_proprietaire, proprietaire, bien):
    client.post(
        "/depenses", headers=auth_headers(proprietaire),
        json={"bien_id": bien.id, "categorie": "Autre", "montant": 1000, "date_depense": str(date.today())},
    )
    resp = client.get("/depenses", headers=auth_headers(autre_proprietaire))
    assert resp.json() == []


def test_idor_autre_proprietaire_ne_peut_pas_supprimer(client, autre_proprietaire, proprietaire, bien):
    depense = client.post(
        "/depenses", headers=auth_headers(proprietaire),
        json={"bien_id": bien.id, "categorie": "Autre", "montant": 1000, "date_depense": str(date.today())},
    ).json()
    resp = client.delete(f"/depenses/{depense['id']}", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404
