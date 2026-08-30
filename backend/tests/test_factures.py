"""Tests des factures/charges (refonte espace propriétaire §9-16) : CRUD,
statuts, paiements partiels, récurrence, archivage, justificatifs, filtres
et permissions (IDOR/BOLA)."""
from datetime import date, timedelta

from tests.conftest import auth_headers

PDF_VALIDE = b"%PDF-1.4\n%fake-mais-signature-valide\n"


def _payload(bien_id, **overrides):
    data = {
        "bien_id": bien_id,
        "fournisseur": "EDF",
        "categorie": "Électricité",
        "periode": "2026-08-01",
        "date_echeance": "2026-09-05",
        "montant": 300,
    }
    data.update(overrides)
    return data


def test_creer_et_lister_une_facture(client, proprietaire, bien):
    resp = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id))
    assert resp.status_code == 201
    body = resp.json()
    assert body["fournisseur"] == "EDF"
    assert body["bien_nom"] == bien.nom
    assert body["statut"] == "À payer"
    assert body["montant_restant"] == "300.00"

    liste = client.get("/factures", headers=auth_headers(proprietaire))
    assert liste.status_code == 200
    assert len(liste.json()) == 1


def test_facture_avec_chambre(client, proprietaire, bien, chambre_libre):
    resp = client.post(
        "/factures", headers=auth_headers(proprietaire), json=_payload(bien.id, chambre_id=chambre_libre.id)
    )
    assert resp.status_code == 201
    assert resp.json()["chambre_numero"] == chambre_libre.numero


def test_chambre_dun_autre_bien_refusee(client, proprietaire, bien, chambre_libre, db_session):
    from app.models.bien import Bien, TypeBienEnum

    autre_bien = Bien(nom="Autre bien", type_bien=TypeBienEnum.appartement, proprietaire_id=proprietaire.id)
    db_session.add(autre_bien)
    db_session.commit()

    resp = client.post(
        "/factures",
        headers=auth_headers(proprietaire),
        json=_payload(autre_bien.id, chambre_id=chambre_libre.id),
    )
    assert resp.status_code == 404


def test_bien_dun_autre_proprietaire_refuse(client, autre_proprietaire, bien):
    resp = client.post("/factures", headers=auth_headers(autre_proprietaire), json=_payload(bien.id))
    assert resp.status_code == 404


def test_recurrente_sans_frequence_refusee(client, proprietaire, bien):
    resp = client.post(
        "/factures", headers=auth_headers(proprietaire), json=_payload(bien.id, is_recurring=True)
    )
    assert resp.status_code == 400


def test_modifier_une_facture(client, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.patch(
        f"/factures/{facture['id']}", headers=auth_headers(proprietaire), json={"montant": 350, "fournisseur": "Orange"}
    )
    assert resp.status_code == 200
    assert resp.json()["montant"] == "350.00"
    assert resp.json()["fournisseur"] == "Orange"


def test_paiement_partiel_ne_bascule_pas_en_paye(client, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.post(
        f"/factures/{facture['id']}/payer", headers=auth_headers(proprietaire), json={"montant_paye": 150}
    )
    assert resp.status_code == 200
    assert resp.json()["statut"] == "À payer"
    assert resp.json()["montant_restant"] == "150.00"


def test_paiement_integral_bascule_en_payee(client, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.post(
        f"/factures/{facture['id']}/payer", headers=auth_headers(proprietaire), json={"montant_paye": 300}
    )
    assert resp.status_code == 200
    assert resp.json()["statut"] == "Payée"
    assert resp.json()["montant_restant"] == "0.00"


def test_facture_en_retard_detectee_automatiquement(client, proprietaire, bien):
    hier = str(date.today() - timedelta(days=1))
    facture = client.post(
        "/factures", headers=auth_headers(proprietaire), json=_payload(bien.id, date_echeance=hier)
    ).json()
    liste = client.get("/factures", headers=auth_headers(proprietaire)).json()
    assert liste[0]["statut"] == "En retard"
    assert liste[0]["id"] == facture["id"]


def test_annuler_une_facture(client, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.post(f"/factures/{facture['id']}/annuler", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert resp.json()["statut"] == "Annulée"

    # Une facture annulée ne doit plus pouvoir être payée.
    payer = client.post(
        f"/factures/{facture['id']}/payer", headers=auth_headers(proprietaire), json={"montant_paye": 300}
    )
    assert payer.status_code == 400


def test_generer_prochaine_echeance_facture_recurrente(client, proprietaire, bien):
    facture = client.post(
        "/factures",
        headers=auth_headers(proprietaire),
        json=_payload(bien.id, is_recurring=True, frequence="Mensuelle"),
    ).json()

    resp = client.post(f"/factures/{facture['id']}/generer-prochaine-echeance", headers=auth_headers(proprietaire))
    assert resp.status_code == 201
    nouvelle = resp.json()
    assert nouvelle["id"] != facture["id"]
    assert nouvelle["periode"] == "2026-09-01"
    assert nouvelle["statut"] == "À payer"
    assert nouvelle["montant_paye"] == "0.00"

    liste = client.get("/factures", headers=auth_headers(proprietaire)).json()
    assert len(liste) == 2


def test_generer_prochaine_echeance_sur_facture_non_recurrente_refuse(client, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.post(f"/factures/{facture['id']}/generer-prochaine-echeance", headers=auth_headers(proprietaire))
    assert resp.status_code == 400


def test_archiver_et_restaurer_une_facture(client, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()

    archiver = client.post(f"/factures/{facture['id']}/archiver", headers=auth_headers(proprietaire))
    assert archiver.status_code == 200
    assert archiver.json()["archive_le"] is not None

    active = client.get("/factures", headers=auth_headers(proprietaire)).json()
    assert active == []
    archives = client.get("/factures/archives", headers=auth_headers(proprietaire)).json()
    assert len(archives) == 1

    restaurer = client.post(f"/factures/{facture['id']}/restaurer", headers=auth_headers(proprietaire))
    assert restaurer.status_code == 200
    assert restaurer.json()["archive_le"] is None
    assert len(client.get("/factures", headers=auth_headers(proprietaire)).json()) == 1


def test_filtres_annee_mois_bien_categorie_statut_fournisseur(client, proprietaire, bien):
    client.post(
        "/factures", headers=auth_headers(proprietaire),
        json=_payload(bien.id, fournisseur="EDF", categorie="Électricité", periode="2025-01-01", date_echeance="2025-01-10"),
    )
    client.post(
        "/factures", headers=auth_headers(proprietaire),
        json=_payload(bien.id, fournisseur="Orange", categorie="Internet / Wi-Fi", periode="2026-08-01", date_echeance="2026-09-05"),
    )

    par_annee = client.get("/factures?annee=2025", headers=auth_headers(proprietaire)).json()
    assert len(par_annee) == 1
    assert par_annee[0]["fournisseur"] == "EDF"

    par_categorie = client.get("/factures?categorie=Internet / Wi-Fi", headers=auth_headers(proprietaire)).json()
    assert len(par_categorie) == 1

    par_recherche = client.get("/factures?fournisseur=oran", headers=auth_headers(proprietaire)).json()
    assert len(par_recherche) == 1
    assert par_recherche[0]["fournisseur"] == "Orange"


def test_supprimer_une_facture(client, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.delete(f"/factures/{facture['id']}", headers=auth_headers(proprietaire))
    assert resp.status_code == 204
    assert client.get("/factures", headers=auth_headers(proprietaire)).json() == []


def test_upload_et_telecharger_justificatif_facture(client, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()

    upload = client.post(
        f"/factures/{facture['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Facture"},
        files={"fichier": ("facture.pdf", PDF_VALIDE, "application/pdf")},
    )
    assert upload.status_code == 201

    detail = client.get(f"/factures/{facture['id']}", headers=auth_headers(proprietaire)).json()
    assert detail["nb_justificatifs"] == 1

    telechargement = client.get(
        f"/factures/{facture['id']}/documents/{upload.json()['id']}/telecharger", headers=auth_headers(proprietaire)
    )
    assert telechargement.status_code == 200


def test_dashboard_expose_les_charges(client, proprietaire, bien):
    hier = str(date.today() - timedelta(days=1))
    client.post(
        "/factures", headers=auth_headers(proprietaire),
        json=_payload(bien.id, periode="2026-08-01", date_echeance=hier),
    )
    resp = client.get("/proprietaires/moi/tableau-de-bord?annee=2026&mois=8", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    body = resp.json()
    assert body["charges_du_mois"] == "300.00"
    assert body["montant_factures_en_retard"] == "300.00"
    assert any(a["type"] == "facture_en_retard" for a in body["a_traiter"])


# --- IDOR / BOLA -----------------------------------------------------------

def test_idor_autre_proprietaire_ne_voit_pas_les_factures(client, autre_proprietaire, proprietaire, bien):
    client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id))
    resp = client.get("/factures", headers=auth_headers(autre_proprietaire))
    assert resp.json() == []


def test_idor_autre_proprietaire_ne_peut_pas_voir_le_detail(client, autre_proprietaire, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.get(f"/factures/{facture['id']}", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_modifier(client, autre_proprietaire, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.patch(
        f"/factures/{facture['id']}", headers=auth_headers(autre_proprietaire), json={"montant": 999}
    )
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_payer(client, autre_proprietaire, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.post(
        f"/factures/{facture['id']}/payer", headers=auth_headers(autre_proprietaire), json={"montant_paye": 300}
    )
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_archiver(client, autre_proprietaire, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.post(f"/factures/{facture['id']}/archiver", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_supprimer(client, autre_proprietaire, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    resp = client.delete(f"/factures/{facture['id']}", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_voir_le_justificatif(client, autre_proprietaire, proprietaire, bien):
    facture = client.post("/factures", headers=auth_headers(proprietaire), json=_payload(bien.id)).json()
    upload = client.post(
        f"/factures/{facture['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Facture"},
        files={"fichier": ("facture.pdf", PDF_VALIDE, "application/pdf")},
    ).json()

    resp = client.get(
        f"/factures/{facture['id']}/documents/{upload['id']}/telecharger", headers=auth_headers(autre_proprietaire)
    )
    assert resp.status_code == 404


def test_idor_facture_associee_a_un_bien_dun_autre_proprietaire(client, autre_proprietaire, bien):
    """§13 : une facture ne peut jamais être créée sur un bien qui n'appartient
    pas au propriétaire connecté, même en connaissant simplement son ID."""
    resp = client.post("/factures", headers=auth_headers(autre_proprietaire), json=_payload(bien.id))
    assert resp.status_code == 404
