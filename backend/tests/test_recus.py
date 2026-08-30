"""Tests de la génération automatique des reçus de paiement (§16-17) :
PDF + email + notification déclenchés sans action du propriétaire, jamais
bloquants en cas d'échec d'envoi, et correctement affectés par échéance
pour un paiement partiel ou couvrant plusieurs mois."""
from datetime import date, timedelta

from app.models.notification import Notification
from tests.conftest import auth_headers

PERIODE_COURANTE = date.today().replace(day=1)


def _annee_mois(d: date) -> dict:
    return {"annee": d.year, "mois": d.month}


def _echeance_courante(client, proprietaire):
    return client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params=_annee_mois(PERIODE_COURANTE)
    ).json()[0]


def _email_indisponible(*args, **kwargs):
    raise RuntimeError("SMTP indisponible")


def _payer(client, proprietaire, locataire, montant, echeance_id, mode="Virement"):
    return client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": montant, "date_paiement": str(date.today()),
            "mode_paiement": mode, "echeance_id": echeance_id,
        },
    )


def test_paiement_complet_genere_un_recu(client, proprietaire, locataire, chambre_occupee):
    echeance = _echeance_courante(client, proprietaire)
    _payer(client, proprietaire, locataire, 120000, echeance["id"])

    recus = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(proprietaire)).json()
    assert len(recus) == 1
    recu = recus[0]
    assert recu["numero_unique"].startswith(f"REC-{date.today().year}-")
    assert recu["locataire_nom"] == locataire.nom
    assert recu["bien_nom"] and recu["chambre_numero"]
    assert recu["montant_paye"] == "120000.00"
    assert recu["montant_restant"] == "0.00"
    assert recu["statut_envoi"] == "SENT"
    assert recu["date_envoi"] is not None


def test_paiement_partiel_recu_indique_le_reste(client, proprietaire, locataire, chambre_occupee):
    echeance = _echeance_courante(client, proprietaire)
    _payer(client, proprietaire, locataire, 50000, echeance["id"], mode="Espèces")

    recu = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(proprietaire)).json()[0]
    assert recu["montant_paye"] == "50000.00"
    assert recu["montant_restant"] == "70000.00"


def test_paiement_plusieurs_mois_genere_un_recu_par_mois(client, db_session, proprietaire, locataire, chambre_occupee):
    from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum

    mois_suivant = (PERIODE_COURANTE.replace(day=28) + timedelta(days=7)).replace(day=1)
    echeance_suivante = EcheanceLoyer(
        locataire_id=locataire.id, chambre_id=chambre_occupee.id, proprietaire_id=proprietaire.id,
        periode=mois_suivant, montant_attendu=120000, date_echeance=mois_suivant.replace(day=5),
        statut=StatutEcheanceEnum.a_venir,
    )
    db_session.add(echeance_suivante)
    db_session.commit()

    echeance = _echeance_courante(client, proprietaire)
    _payer(client, proprietaire, locataire, 130000, echeance["id"])

    recus = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(proprietaire)).json()
    assert len(recus) == 2
    par_periode = {r["periode"]: r for r in recus}
    assert par_periode[str(PERIODE_COURANTE)]["montant_paye"] == "120000.00"
    assert par_periode[str(PERIODE_COURANTE)]["montant_restant"] == "0.00"
    assert par_periode[str(mois_suivant)]["montant_paye"] == "10000.00"
    assert par_periode[str(mois_suivant)]["montant_restant"] == "110000.00"
    # Numérotation séquentielle sur l'année, jamais réutilisée.
    assert {r["numero_unique"] for r in recus} == {
        f"REC-{date.today().year}-00001", f"REC-{date.today().year}-00002",
    }


def test_email_echoue_paiement_et_recu_restent_enregistres(client, monkeypatch, proprietaire, locataire, chambre_occupee):
    monkeypatch.setattr("app.services.email_service._send", _email_indisponible)
    echeance = _echeance_courante(client, proprietaire)
    resp = _payer(client, proprietaire, locataire, 120000, echeance["id"])
    assert resp.status_code == 201  # le paiement reste enregistré malgré l'échec d'envoi

    recu = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(proprietaire)).json()[0]
    assert recu["statut_envoi"] == "FAILED"
    assert recu["date_envoi"] is None


def test_renvoyer_recu_apres_echec(client, monkeypatch, db_session, proprietaire, locataire, chambre_occupee):
    monkeypatch.setattr("app.services.email_service._send", _email_indisponible)
    echeance = _echeance_courante(client, proprietaire)
    _payer(client, proprietaire, locataire, 120000, echeance["id"])
    recu = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(proprietaire)).json()[0]
    assert recu["statut_envoi"] == "FAILED"

    # Le SMTP est de nouveau disponible : on remplace le mock d'échec par un mock de succès
    # (monkeypatch.undo() reviendrait aussi sur les mocks MinIO du fixture client, partagé).
    monkeypatch.setattr("app.services.email_service._send", lambda *a, **k: None)
    resp = client.post(f"/recus/{recu['id']}/renvoyer", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert resp.json()["statut_envoi"] == "SENT"
    assert resp.json()["date_envoi"] is not None


def test_notification_creee_a_la_generation(client, db_session, proprietaire, locataire, chambre_occupee):
    echeance = _echeance_courante(client, proprietaire)
    _payer(client, proprietaire, locataire, 120000, echeance["id"])

    notification = db_session.query(Notification).filter(Notification.user_id == locataire.id).first()
    assert notification is not None
    assert notification.type == "recu"
    assert notification.lu is False
    assert notification.lien == "/locataire/recus"


def test_locataire_voit_ses_propres_recus(client, proprietaire, locataire, chambre_occupee):
    echeance = _echeance_courante(client, proprietaire)
    _payer(client, proprietaire, locataire, 120000, echeance["id"])

    resp = client.get("/locataires/moi/recus", headers=auth_headers(locataire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    recu_id = resp.json()[0]["id"]
    telechargement = client.get(f"/locataires/moi/recus/{recu_id}/telecharger", headers=auth_headers(locataire))
    assert telechargement.status_code == 200
    assert telechargement.headers["content-type"] == "application/pdf"


def test_idor_autre_proprietaire_ne_peut_pas_lister_les_recus(client, autre_proprietaire, proprietaire, locataire, chambre_occupee):
    echeance = _echeance_courante(client, proprietaire)
    _payer(client, proprietaire, locataire, 120000, echeance["id"])

    resp = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_telecharger_ni_renvoyer(client, autre_proprietaire, proprietaire, locataire, chambre_occupee):
    echeance = _echeance_courante(client, proprietaire)
    _payer(client, proprietaire, locataire, 120000, echeance["id"])
    recu_id = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(proprietaire)).json()[0]["id"]

    assert client.get(f"/recus/{recu_id}/telecharger", headers=auth_headers(autre_proprietaire)).status_code == 404
    assert client.post(f"/recus/{recu_id}/renvoyer", headers=auth_headers(autre_proprietaire)).status_code == 404
