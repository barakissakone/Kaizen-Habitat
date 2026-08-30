"""Tests de finalisation de l'espace propriétaire : liste globale des reçus
avec filtres, détail chambre (paiement/date d'entrée), revenus d'un bien,
compteur de comptes locataires en attente, archives locataires, et les
notifications événementielles (contrat généré, compte activé)."""
from datetime import date

from app.models.notification import Notification
from tests.conftest import auth_headers


def _payer_echeance_courante(client, proprietaire, locataire, montant=120000):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire),
        params={"annee": date.today().year, "mois": date.today().month},
    ).json()[0]
    return client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": montant, "date_paiement": str(date.today()),
            "mode_paiement": "Virement", "echeance_id": echeance["id"],
        },
    ).json()


# ------------------------------------------------------ Reçus : liste globale + filtres


def test_lister_tous_mes_recus(client, proprietaire, locataire, chambre_occupee):
    _payer_echeance_courante(client, proprietaire, locataire)
    resp = client.get("/recus", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_filtrer_recus_par_bien_et_annee(client, proprietaire, locataire, chambre_occupee, bien):
    _payer_echeance_courante(client, proprietaire, locataire)

    par_bien = client.get(f"/recus?bien_id={bien.id}", headers=auth_headers(proprietaire)).json()
    assert len(par_bien) == 1

    par_annee_absente = client.get("/recus?annee=1999", headers=auth_headers(proprietaire)).json()
    assert par_annee_absente == []

    par_chambre = client.get(f"/recus?chambre_id={chambre_occupee.id}", headers=auth_headers(proprietaire)).json()
    assert len(par_chambre) == 1


def test_idor_autre_proprietaire_ne_voit_pas_les_recus_globaux(client, autre_proprietaire, proprietaire, locataire, chambre_occupee):
    _payer_echeance_courante(client, proprietaire, locataire)
    resp = client.get("/recus", headers=auth_headers(autre_proprietaire))
    assert resp.json() == []


# ------------------------------------------------------ Chambres : détail enrichi


def test_chambre_expose_date_entree_et_statut_paiement(client, proprietaire, locataire, chambre_occupee, bien):
    resp = client.get(f"/biens/{bien.id}/chambres", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    fiche = next(c for c in resp.json() if c["id"] == chambre_occupee.id)
    assert fiche["statut_paiement_actuel"] in ("À venir", "En retard")

    _payer_echeance_courante(client, proprietaire, locataire)
    resp2 = client.get(f"/biens/{bien.id}/chambres", headers=auth_headers(proprietaire))
    fiche2 = next(c for c in resp2.json() if c["id"] == chambre_occupee.id)
    assert fiche2["statut_paiement_actuel"] == "Payé"


def test_bien_expose_les_revenus_mensuels_attendus(client, proprietaire, chambre_occupee, chambre_libre, bien):
    resp = client.get("/biens", headers=auth_headers(proprietaire))
    fiche = next(b for b in resp.json() if b["id"] == bien.id)
    # Seule la chambre occupée compte dans les revenus attendus.
    assert fiche["revenus_mensuels_attendus"] == "120000.00"


# ------------------------------------------------------ Dashboard : comptes en attente


def test_dashboard_compte_les_locataires_en_attente(client, proprietaire, chambre_libre):
    client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={"nom": "Traore", "prenom": "Fatou", "email": "attente@test.dev", "telephone": None},
    )
    resp = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire))
    body = resp.json()
    assert body["nb_locataires_en_attente"] == 1
    assert any(a["type"] == "compte_en_attente" for a in body["a_traiter"])


# ------------------------------------------------------ Archives locataires


def test_locataire_archive_apparait_dans_les_archives(client, proprietaire, chambre_libre):
    # Un vrai locataire de production passe toujours par le flux d'invitation
    # (contrairement à la fixture `locataire`, créée directement) — c'est ce
    # chemin qu'on vérifie ici, puisque invitation_id conditionne les archives.
    invitation = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={"nom": "Dupont", "prenom": "Jean", "email": "jean-archive@test.dev", "telephone": None},
    ).json()
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]
    client.post(
        "/auth/activation",
        json={
            "code": invitation["code"],
            "nom": "Dupont", "prenom": "Jean", "email": "jean-archive@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )

    client.post(f"/proprietaires/moi/locataires/{locataire_id}/archiver", headers=auth_headers(proprietaire))

    resp = client.get("/proprietaires/moi/locataires/archives", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["id"] == locataire_id

    actifs = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()
    assert actifs == []


def test_locataire_archive_sans_historique_apparait_aussi(client, proprietaire, chambre_libre):
    invitation = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={"nom": "Kone", "prenom": "Awa", "email": "vide@test.dev", "telephone": None},
    ).json()
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]
    client.post(f"/proprietaires/moi/locataires/{locataire_id}/archiver", headers=auth_headers(proprietaire))

    resp = client.get("/proprietaires/moi/locataires/archives", headers=auth_headers(proprietaire))
    assert len(resp.json()) == 1


def test_idor_autre_proprietaire_ne_voit_pas_les_locataires_archives(client, autre_proprietaire, proprietaire, chambre_libre):
    client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={"nom": "Kone", "prenom": "Awa", "email": "idor-archive@test.dev", "telephone": None},
    )
    locataire_id = client.get("/proprietaires/moi/locataires", headers=auth_headers(proprietaire)).json()[0]["id"]
    client.post(f"/proprietaires/moi/locataires/{locataire_id}/archiver", headers=auth_headers(proprietaire))

    resp = client.get("/proprietaires/moi/locataires/archives", headers=auth_headers(autre_proprietaire))
    assert resp.json() == []
    # Vérifie aussi que ce n'est pas juste "vide pour tout le monde" :
    # le propriétaire légitime, lui, le voit toujours.
    resp_legitime = client.get("/proprietaires/moi/locataires/archives", headers=auth_headers(proprietaire))
    assert len(resp_legitime.json()) == 1


def test_fiche_locataire_archive_reste_consultable(client, proprietaire, locataire, chambre_occupee):
    _payer_echeance_courante(client, proprietaire, locataire)
    client.post(f"/proprietaires/moi/locataires/{locataire.id}/archiver", headers=auth_headers(proprietaire))

    paiements = client.get(f"/proprietaires/moi/locataires/{locataire.id}/paiements", headers=auth_headers(proprietaire))
    assert paiements.status_code == 200
    assert len(paiements.json()) == 1

    recus = client.get(f"/recus/locataires/{locataire.id}", headers=auth_headers(proprietaire))
    assert recus.status_code == 200
    assert len(recus.json()) == 1


# ------------------------------------------------------ Notifications événementielles


def test_notification_contrat_genere(client, db_session, proprietaire, locataire, chambre_occupee):
    client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id})

    notif = (
        db_session.query(Notification)
        .filter(Notification.user_id == proprietaire.id, Notification.type == "contrat")
        .first()
    )
    assert notif is not None
    assert "prêt à envoyer" in notif.titre.lower()
    assert notif.lien == "/proprietaire/locataires"


def test_notification_compte_active(client, db_session, proprietaire, chambre_libre):
    invitation = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={"nom": "Traore", "prenom": "Fatou", "email": "notif-activ@test.dev", "telephone": None},
    ).json()

    client.post(
        "/auth/activation",
        json={
            "code": invitation["code"],
            "nom": "Traore", "prenom": "Fatou", "email": "notif-activ@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )

    notif = (
        db_session.query(Notification)
        .filter(Notification.user_id == proprietaire.id, Notification.type == "compte_active")
        .first()
    )
    assert notif is not None
    assert "Fatou" in notif.titre
