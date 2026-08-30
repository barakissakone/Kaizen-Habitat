"""Tests du suivi des loyers : échéances, paiements, allocations, retards,
avances, et permissions (§2-14, §24)."""
from datetime import date, timedelta

from tests.conftest import auth_headers

PERIODE_COURANTE = date.today().replace(day=1)


def _annee_mois(d: date) -> dict:
    return {"annee": d.year, "mois": d.month}


def test_echeance_creee_a_la_volee(client, proprietaire, locataire, chambre_occupee):
    resp = client.get("/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE))
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["locataire_id"] == locataire.id
    assert body[0]["montant_attendu"] == "120000.00"
    assert body[0]["statut"] in ("À venir", "En retard")  # selon la date du jour vs échéance


def test_paiement_complet_statut_paye(client, proprietaire, locataire, chambre_occupee):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]

    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id,
            "montant": 120000,
            "date_paiement": str(date.today()),
            "mode_paiement": "Virement",
            "echeance_id": echeance["id"],
        },
    )
    assert resp.status_code == 201
    assert resp.json()["affectations"][0]["montant_affecte"] == "120000.00"

    echeance_maj = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]
    assert echeance_maj["statut"] == "Payé"
    assert echeance_maj["montant_restant"] == "0.00"


def test_paiement_partiel_statut_partiel(client, proprietaire, locataire, chambre_occupee):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]

    client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": 50000, "date_paiement": str(date.today()),
            "mode_paiement": "Espèces", "echeance_id": echeance["id"],
        },
    )
    echeance_maj = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]
    assert echeance_maj["statut"] == "Partiel"
    assert echeance_maj["montant_paye"] == "50000.00"
    assert echeance_maj["montant_restant"] == "70000.00"


def test_plusieurs_paiements_sur_une_echeance(client, proprietaire, locataire, chambre_occupee):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]

    for montant in (40000, 30000, 50000):
        client.post(
            "/proprietaires/moi/paiements",
            headers=auth_headers(proprietaire),
            json={
                "locataire_id": locataire.id, "montant": montant, "date_paiement": str(date.today()),
                "mode_paiement": "Espèces", "echeance_id": echeance["id"],
            },
        )
    paiements = client.get(
        f"/proprietaires/moi/locataires/{locataire.id}/paiements", headers=auth_headers(proprietaire)
    ).json()
    assert len(paiements) == 3

    echeance_maj = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]
    assert echeance_maj["statut"] == "Payé"  # 40+30+50 = 120 = montant attendu


def test_echeance_en_retard(client, db_session, proprietaire, locataire, chambre_occupee):
    """Échéance du mois dernier, jamais payée : doit être EN RETARD, pas À VENIR."""
    from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum

    mois_dernier = (PERIODE_COURANTE - timedelta(days=1)).replace(day=1)
    echeance = EcheanceLoyer(
        locataire_id=locataire.id, chambre_id=chambre_occupee.id, proprietaire_id=proprietaire.id,
        periode=mois_dernier, montant_attendu=120000, date_echeance=mois_dernier.replace(day=5),
        statut=StatutEcheanceEnum.a_venir,
    )
    db_session.add(echeance)
    db_session.commit()

    resp = client.get(
        f"/proprietaires/moi/locataires/{locataire.id}/loyers", headers=auth_headers(proprietaire)
    )
    trouvee = next(e for e in resp.json() if e["id"] == echeance.id)
    assert trouvee["statut"] == "En retard"


def test_paiement_en_avance_couvre_echeance_suivante(client, db_session, proprietaire, locataire, chambre_occupee):
    """1300 pour un loyer de 120000/mois ne doit jamais faire perdre l'excédent :
    le mois courant est payé, le surplus part sur le mois suivant."""
    from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum

    mois_suivant = (PERIODE_COURANTE.replace(day=28) + timedelta(days=7)).replace(day=1)
    echeance_suivante = EcheanceLoyer(
        locataire_id=locataire.id, chambre_id=chambre_occupee.id, proprietaire_id=proprietaire.id,
        periode=mois_suivant, montant_attendu=120000, date_echeance=mois_suivant.replace(day=5),
        statut=StatutEcheanceEnum.a_venir,
    )
    db_session.add(echeance_suivante)
    db_session.commit()

    echeance_courante = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]

    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": 180000, "date_paiement": str(date.today()),
            "mode_paiement": "Virement", "echeance_id": echeance_courante["id"],
        },
    )
    assert resp.status_code == 201
    affectations = resp.json()["affectations"]
    assert len(affectations) == 2  # 120000 sur le mois courant, 60000 en avance sur le suivant

    loyers = client.get(
        f"/proprietaires/moi/locataires/{locataire.id}/loyers", headers=auth_headers(proprietaire)
    ).json()
    suivante_maj = next(e for e in loyers if e["id"] == echeance_suivante.id)
    assert suivante_maj["statut"] == "Partiel"
    assert suivante_maj["montant_paye"] == "60000.00"


def test_marquer_paye_calcule_le_solde_exact(client, proprietaire, locataire, chambre_occupee):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]
    client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": 20000, "date_paiement": str(date.today()),
            "mode_paiement": "Espèces", "echeance_id": echeance["id"],
        },
    )

    resp = client.post(
        f"/proprietaires/moi/loyers/{echeance['id']}/marquer-paye",
        headers=auth_headers(proprietaire),
        json={"date_paiement": str(date.today()), "mode_paiement": "Virement"},
    )
    assert resp.status_code == 201
    assert resp.json()["montant"] == "100000.00"  # 120000 - 20000 déjà payés


def test_marquer_paye_sur_echeance_deja_payee_rejete(client, proprietaire, locataire, chambre_occupee):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]
    client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": 120000, "date_paiement": str(date.today()),
            "mode_paiement": "Virement", "echeance_id": echeance["id"],
        },
    )
    resp = client.post(
        f"/proprietaires/moi/loyers/{echeance['id']}/marquer-paye",
        headers=auth_headers(proprietaire),
        json={"date_paiement": str(date.today()), "mode_paiement": "Virement"},
    )
    assert resp.status_code == 400


def test_montant_paiement_negatif_rejete(client, proprietaire, locataire, chambre_occupee):
    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": -100, "date_paiement": str(date.today()),
            "mode_paiement": "Virement",
        },
    )
    assert resp.status_code == 400


def test_idor_autre_proprietaire_ne_peut_pas_voir_loyers_locataire(
    client, proprietaire, autre_proprietaire, locataire, chambre_occupee
):
    client.get("/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE))
    resp = client.get(
        f"/proprietaires/moi/locataires/{locataire.id}/loyers", headers=auth_headers(autre_proprietaire)
    )
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_enregistrer_paiement(
    client, autre_proprietaire, locataire, chambre_occupee
):
    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(autre_proprietaire),
        json={
            "locataire_id": locataire.id, "montant": 1000, "date_paiement": str(date.today()),
            "mode_paiement": "Virement",
        },
    )
    assert resp.status_code == 404


def test_locataire_voit_ses_propres_loyers(client, locataire, chambre_occupee):
    resp = client.get("/locataires/moi/loyers", headers=auth_headers(locataire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["locataire_id"] == locataire.id


def test_locataire_ne_peut_pas_enregistrer_de_paiement(client, locataire, chambre_occupee):
    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(locataire),
        json={
            "locataire_id": locataire.id, "montant": 1000, "date_paiement": str(date.today()),
            "mode_paiement": "Virement",
        },
    )
    assert resp.status_code == 403
