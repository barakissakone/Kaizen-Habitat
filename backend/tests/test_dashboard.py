"""Tests du tableau de bord propriétaire (§1) : agrégation biens/chambres/
loyers du mois et section « à traiter »."""
from datetime import date

from tests.conftest import auth_headers

PDF_VALIDE = b"%PDF-1.4\n%fake-mais-signature-valide\n"


def test_tableau_de_bord_biens_et_chambres(client, proprietaire, bien, chambre_libre, chambre_occupee, locataire):
    resp = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    body = resp.json()
    assert body["nb_biens"] == 1
    assert body["nb_chambres"] == 2
    assert body["nb_chambres_occupees"] == 1
    assert body["nb_chambres_disponibles"] == 1
    assert body["nb_locataires"] == 1


def test_tableau_de_bord_loyers_du_mois(client, proprietaire, locataire, chambre_occupee):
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

    resp = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire))
    body = resp.json()
    assert body["loyers_attendus"] == "120000.00"
    assert body["loyers_encaisses"] == "50000.00"
    assert body["loyers_restants"] == "70000.00"
    assert body["nb_partiels"] == 1
    assert any(a["type"] == "paiement_partiel" for a in body["a_traiter"])


def test_tableau_de_bord_dossier_incomplet_et_contrat_en_attente(client, proprietaire, locataire, chambre_occupee):
    resp = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire))
    body = resp.json()
    assert body["nb_dossiers_incomplets"] == 1
    assert body["nb_contrats_en_attente"] == 1
    assert any(a["type"] == "document_manquant" for a in body["a_traiter"])

    client.post(
        f"/locataires/{locataire.id}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Pièce d'identité"},
        files={"fichier": ("cni.pdf", PDF_VALIDE, "application/pdf")},
    )
    resp2 = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire))
    assert resp2.json()["nb_dossiers_incomplets"] == 0


def test_tableau_de_bord_contrat_genere_pas_envoye(client, proprietaire, locataire, chambre_occupee):
    client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id})
    resp = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire))
    body = resp.json()
    assert body["nb_contrats_en_attente"] == 0
    assert any(a["type"] == "contrat_a_envoyer" for a in body["a_traiter"])


def test_tableau_de_bord_incident_nouveau(client, proprietaire, locataire, chambre_occupee):
    client.post(
        "/incidents",
        headers=auth_headers(locataire),
        json={"categorie": "Fuite d'eau", "titre": "Fuite d'eau", "description": None},
    )
    resp = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire))
    body = resp.json()
    assert body["nb_incidents_ouverts"] == 1
    assert any(a["type"] == "incident" for a in body["a_traiter"])


def test_tableau_de_bord_scope_uniquement_ce_proprietaire(client, autre_proprietaire, proprietaire, locataire, chambre_occupee):
    resp = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(autre_proprietaire))
    body = resp.json()
    assert body["nb_biens"] == 0
    assert body["nb_locataires"] == 0
