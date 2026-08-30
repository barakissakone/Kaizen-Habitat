"""Notifications & Automatisations : centre de notifications (filtres,
marquage, préférences), vérifications planifiées (loyers, factures, comptes
locataires, contrats à échéance), anti-duplication générique (§13), incident
urgent immédiat (§9), notification de paiement au propriétaire (§3), et
isolation stricte par utilisateur (§17, IDOR/BOLA)."""
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum
from app.models.facture import CategorieFactureEnum, Facture, StatutFactureEnum
from app.models.notification import Notification
from app.services import notification_service, verification_service
from tests.conftest import _creer_utilisateur, auth_headers

MONTANT_LOYER = Decimal("120000")


def _creer_echeance(db_session, *, locataire, chambre, proprietaire, date_echeance, periode=None):
    echeance = EcheanceLoyer(
        locataire_id=locataire.id,
        chambre_id=chambre.id,
        proprietaire_id=proprietaire.id,
        periode=periode or date.today().replace(day=1),
        montant_attendu=chambre.loyer_mensuel,
        date_echeance=date_echeance,
        statut=StatutEcheanceEnum.a_venir,
    )
    db_session.add(echeance)
    db_session.commit()
    db_session.refresh(echeance)
    return echeance


def _creer_facture(db_session, *, proprietaire, bien, date_echeance, statut=StatutFactureEnum.a_payer, montant_paye=Decimal("0")):
    facture = Facture(
        proprietaire_id=proprietaire.id,
        bien_id=bien.id,
        fournisseur="EDF",
        categorie=CategorieFactureEnum.electricite,
        periode=date.today().replace(day=1),
        date_echeance=date_echeance,
        montant=Decimal("300"),
        montant_paye=montant_paye,
        statut=statut,
    )
    db_session.add(facture)
    db_session.commit()
    db_session.refresh(facture)
    return facture


# --- Centre de notifications : filtres, marquage ------------------------

def test_filtre_notifications_tous_non_lues_lues(client, db_session, proprietaire):
    notification_service.notifier(db_session, user_id=proprietaire.id, type="incident", titre="A", message="a")
    lue = notification_service.notifier(db_session, user_id=proprietaire.id, type="incident", titre="B", message="b")
    notification_service.marquer_lu(db_session, lue, lu=True)

    tous = client.get("/notifications?statut=tous", headers=auth_headers(proprietaire)).json()
    non_lues = client.get("/notifications?statut=non_lues", headers=auth_headers(proprietaire)).json()
    lues = client.get("/notifications?statut=lues", headers=auth_headers(proprietaire)).json()

    assert len(tous) == 2
    assert len(non_lues) == 1 and non_lues[0]["titre"] == "A"
    assert len(lues) == 1 and lues[0]["titre"] == "B"


def test_marquer_non_lu(client, db_session, proprietaire):
    n = notification_service.notifier(db_session, user_id=proprietaire.id, type="incident", titre="A", message="a")
    client.post(f"/notifications/{n.id}/lu", headers=auth_headers(proprietaire))

    resp = client.post(f"/notifications/{n.id}/non-lu", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert resp.json()["lu"] is False


def test_marquer_toutes_lues(client, db_session, proprietaire):
    notification_service.notifier(db_session, user_id=proprietaire.id, type="incident", titre="A", message="a")
    notification_service.notifier(db_session, user_id=proprietaire.id, type="incident", titre="B", message="b")

    resp = client.post("/notifications/lu-toutes", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert resp.json()["nb_marquees"] == 2

    non_lues = client.get("/notifications?statut=non_lues", headers=auth_headers(proprietaire)).json()
    assert non_lues == []


def test_idor_liste_notifications_scopee_a_lutilisateur(client, db_session, proprietaire, autre_proprietaire):
    notification_service.notifier(db_session, user_id=proprietaire.id, type="incident", titre="A", message="a")
    notification_service.notifier(db_session, user_id=autre_proprietaire.id, type="incident", titre="B", message="b")

    mes_notifs = client.get("/notifications", headers=auth_headers(proprietaire)).json()
    assert len(mes_notifs) == 1
    assert mes_notifs[0]["titre"] == "A"


def test_idor_marquer_lu_notification_dun_autre_refuse(client, db_session, proprietaire, autre_proprietaire):
    n = notification_service.notifier(db_session, user_id=autre_proprietaire.id, type="incident", titre="A", message="a")
    resp = client.post(f"/notifications/{n.id}/lu", headers=auth_headers(proprietaire))
    assert resp.status_code == 404


def test_idor_notifications_locataire_vs_proprietaire(client, db_session, locataire, proprietaire):
    n_prop = notification_service.notifier(db_session, user_id=proprietaire.id, type="incident", titre="P", message="p")
    resp = client.post(f"/notifications/{n_prop.id}/lu", headers=auth_headers(locataire))
    assert resp.status_code == 404


# --- Préférences ----------------------------------------------------------

def test_preferences_defaut_tout_active(client, proprietaire):
    resp = client.get("/notifications/preferences", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    body = resp.json()
    for categorie in ("loyers", "factures", "incidents", "contrats", "locataires"):
        assert body[categorie] == {"app": True, "email": True}


def test_preferences_mise_a_jour_partielle(client, proprietaire):
    resp = client.put(
        "/notifications/preferences",
        headers=auth_headers(proprietaire),
        json={"loyers": {"app": True, "email": False}},
    )
    assert resp.status_code == 200
    assert resp.json()["loyers"] == {"app": True, "email": False}
    assert resp.json()["factures"] == {"app": True, "email": True}

    relu = client.get("/notifications/preferences", headers=auth_headers(proprietaire)).json()
    assert relu["loyers"]["email"] is False


def test_preferences_independantes_par_utilisateur(client, proprietaire, autre_proprietaire):
    client.put(
        "/notifications/preferences",
        headers=auth_headers(proprietaire),
        json={"incidents": {"app": False, "email": False}},
    )
    autre = client.get("/notifications/preferences", headers=auth_headers(autre_proprietaire)).json()
    assert autre["incidents"] == {"app": True, "email": True}


# --- Anti-duplication générique (notification_service.notifier) ----------

def test_notifier_dedup_ignore_doublon(db_session, proprietaire):
    premiere = notification_service.notifier(
        db_session, user_id=proprietaire.id, type="incident", titre="A", message="a", cle_dedup="evt:1"
    )
    doublon = notification_service.notifier(
        db_session, user_id=proprietaire.id, type="incident", titre="A bis", message="a bis", cle_dedup="evt:1"
    )
    assert premiere is not None
    assert doublon is None
    assert db_session.query(Notification).filter(Notification.cle_dedup == "evt:1").count() == 1


# --- verifier_loyers --------------------------------------------------

def test_verifier_loyers_retard_notifie_locataire_et_proprietaire(db_session, locataire, chambre_occupee, proprietaire):
    _creer_echeance(
        db_session, locataire=locataire, chambre=chambre_occupee, proprietaire=proprietaire,
        date_echeance=date.today() - timedelta(days=2),
    )
    resultat = verification_service.verifier_loyers(db_session)
    assert resultat["retards"] == 1

    notifs_locataire = db_session.query(Notification).filter(Notification.user_id == locataire.id, Notification.type == "loyer_retard").all()
    notifs_prop = db_session.query(Notification).filter(Notification.user_id == proprietaire.id, Notification.type == "loyer_retard").all()
    assert len(notifs_locataire) == 1
    assert len(notifs_prop) == 1
    assert "Jean Dupont" not in notifs_prop[0].message  # sanity: pas de fausse donnée codée en dur
    assert locataire.nom in notifs_prop[0].message


def test_verifier_loyers_retard_pas_de_doublon_sur_deuxieme_appel(db_session, locataire, chambre_occupee, proprietaire):
    _creer_echeance(
        db_session, locataire=locataire, chambre=chambre_occupee, proprietaire=proprietaire,
        date_echeance=date.today() - timedelta(days=2),
    )
    verification_service.verifier_loyers(db_session)
    resultat_2 = verification_service.verifier_loyers(db_session)
    assert resultat_2["retards"] == 0

    total = db_session.query(Notification).filter(Notification.type == "loyer_retard").count()
    assert total == 2  # une pour le locataire, une pour le propriétaire — jamais plus


def test_verifier_loyers_rappel_j7(db_session, locataire, chambre_occupee, proprietaire):
    _creer_echeance(
        db_session, locataire=locataire, chambre=chambre_occupee, proprietaire=proprietaire,
        date_echeance=date.today() + timedelta(days=7),
    )
    resultat = verification_service.verifier_loyers(db_session)
    assert resultat["rappels"] == 1
    notif = db_session.query(Notification).filter(Notification.user_id == locataire.id, Notification.type == "loyer_rappel").first()
    assert "7 jours" in notif.message


def test_verifier_loyers_rappel_j3(db_session, locataire, chambre_occupee, proprietaire):
    _creer_echeance(
        db_session, locataire=locataire, chambre=chambre_occupee, proprietaire=proprietaire,
        date_echeance=date.today() + timedelta(days=3),
    )
    verification_service.verifier_loyers(db_session)
    notif = db_session.query(Notification).filter(Notification.user_id == locataire.id, Notification.type == "loyer_rappel").first()
    assert "3 jours" in notif.message


def test_verifier_loyers_rappel_jour_j(db_session, locataire, chambre_occupee, proprietaire):
    _creer_echeance(
        db_session, locataire=locataire, chambre=chambre_occupee, proprietaire=proprietaire,
        date_echeance=date.today(),
    )
    verification_service.verifier_loyers(db_session)
    notif = db_session.query(Notification).filter(Notification.user_id == locataire.id, Notification.type == "loyer_rappel").first()
    assert "aujourd'hui" in notif.message


def test_verifier_loyers_pas_de_rappel_hors_fenetre(db_session, locataire, chambre_occupee, proprietaire):
    _creer_echeance(
        db_session, locataire=locataire, chambre=chambre_occupee, proprietaire=proprietaire,
        date_echeance=date.today() + timedelta(days=10),
    )
    resultat = verification_service.verifier_loyers(db_session)
    assert resultat["rappels"] == 0
    assert db_session.query(Notification).count() == 0


def test_verifier_loyers_email_envoye_au_locataire_en_retard(client, db_session, locataire, chambre_occupee, proprietaire, sent_emails):
    _creer_echeance(
        db_session, locataire=locataire, chambre=chambre_occupee, proprietaire=proprietaire,
        date_echeance=date.today() - timedelta(days=1),
    )
    verification_service.verifier_loyers(db_session)
    assert any(e["to"] == locataire.email for e in sent_emails)


def test_verifier_loyers_email_non_envoye_si_preference_desactivee(client, db_session, locataire, chambre_occupee, proprietaire, sent_emails):
    client.put(
        "/notifications/preferences",
        headers=auth_headers(locataire),
        json={"loyers": {"app": True, "email": False}},
    )
    _creer_echeance(
        db_session, locataire=locataire, chambre=chambre_occupee, proprietaire=proprietaire,
        date_echeance=date.today() - timedelta(days=1),
    )
    verification_service.verifier_loyers(db_session)
    assert not any(e["to"] == locataire.email for e in sent_emails)
    # La notification in-app reste créée même sans e-mail.
    assert db_session.query(Notification).filter(Notification.user_id == locataire.id, Notification.type == "loyer_retard").count() == 1


# --- verifier_factures --------------------------------------------------

def test_verifier_factures_retard(db_session, proprietaire, bien):
    _creer_facture(db_session, proprietaire=proprietaire, bien=bien, date_echeance=date.today() - timedelta(days=3))
    resultat = verification_service.verifier_factures(db_session)
    assert resultat["retards"] == 1
    notif = db_session.query(Notification).filter(Notification.type == "facture_retard").first()
    assert "EDF" in notif.titre


def test_verifier_factures_rappel_j7(db_session, proprietaire, bien):
    _creer_facture(db_session, proprietaire=proprietaire, bien=bien, date_echeance=date.today() + timedelta(days=7))
    resultat = verification_service.verifier_factures(db_session)
    assert resultat["rappels"] == 1
    notif = db_session.query(Notification).filter(Notification.type == "facture_rappel").first()
    assert "7 jours" in notif.message


def test_verifier_factures_pas_de_doublon(db_session, proprietaire, bien):
    _creer_facture(db_session, proprietaire=proprietaire, bien=bien, date_echeance=date.today() - timedelta(days=1))
    verification_service.verifier_factures(db_session)
    resultat_2 = verification_service.verifier_factures(db_session)
    assert resultat_2["retards"] == 0
    assert db_session.query(Notification).filter(Notification.type == "facture_retard").count() == 1


def test_verifier_factures_annulee_ignoree(db_session, proprietaire, bien):
    _creer_facture(
        db_session, proprietaire=proprietaire, bien=bien,
        date_echeance=date.today() - timedelta(days=5), statut=StatutFactureEnum.annulee,
    )
    resultat = verification_service.verifier_factures(db_session)
    assert resultat["retards"] == 0
    assert db_session.query(Notification).count() == 0


# --- verifier_comptes_locataires --------------------------------------

def _inviter_locataire(client, proprietaire, chambre_libre, email="pending@test.dev"):
    return client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={"nom": "Kone", "prenom": "Ibrahim", "email": email},
    )


def test_verifier_comptes_locataires_notifie_apres_seuil(client, db_session, proprietaire, chambre_libre):
    from app.models.user import User

    _inviter_locataire(client, proprietaire, chambre_libre)
    locataire = db_session.query(User).filter(User.email == "pending@test.dev").first()
    locataire.date_creation = datetime.now(timezone.utc) - timedelta(days=5)
    db_session.commit()

    resultat = verification_service.verifier_comptes_locataires(db_session)
    assert resultat["notifies"] == 1
    notif = db_session.query(Notification).filter(Notification.user_id == proprietaire.id, Notification.type == "compte_inactif").first()
    assert "Ibrahim" in notif.titre or "Kone" in notif.titre

    # Pas de doublon à la relance.
    verification_service.verifier_comptes_locataires(db_session)
    assert db_session.query(Notification).filter(Notification.type == "compte_inactif").count() == 1


def test_verifier_comptes_locataires_pas_notifie_avant_seuil(client, db_session, proprietaire, chambre_libre):
    _inviter_locataire(client, proprietaire, chambre_libre)
    resultat = verification_service.verifier_comptes_locataires(db_session)
    assert resultat["notifies"] == 0


def test_verifier_comptes_locataires_pas_notifie_si_actif(client, db_session, proprietaire, chambre_libre):
    from app.models.user import User

    _inviter_locataire(client, proprietaire, chambre_libre)
    locataire = db_session.query(User).filter(User.email == "pending@test.dev").first()
    locataire.date_creation = datetime.now(timezone.utc) - timedelta(days=5)
    locataire.password_hash = "hash-simule"
    db_session.commit()

    resultat = verification_service.verifier_comptes_locataires(db_session)
    assert resultat["notifies"] == 0


# --- verifier_contrats_echeance ----------------------------------------

def test_verifier_contrats_echeance_dans_la_fenetre(db_session, locataire, proprietaire):
    locataire.date_fin_contrat = date.today() + timedelta(days=15)
    db_session.commit()

    resultat = verification_service.verifier_contrats_echeance(db_session)
    assert resultat["notifies"] == 1
    notif = db_session.query(Notification).filter(Notification.user_id == proprietaire.id, Notification.type == "contrat_echeance").first()
    assert notif is not None

    # Pas de doublon si la date ne change pas.
    verification_service.verifier_contrats_echeance(db_session)
    assert db_session.query(Notification).filter(Notification.type == "contrat_echeance").count() == 1


def test_verifier_contrats_echeance_hors_fenetre(db_session, locataire, proprietaire):
    locataire.date_fin_contrat = date.today() + timedelta(days=90)
    db_session.commit()
    resultat = verification_service.verifier_contrats_echeance(db_session)
    assert resultat["notifies"] == 0


def test_verifier_contrats_echeance_sans_date(db_session, locataire, proprietaire):
    resultat = verification_service.verifier_contrats_echeance(db_session)
    assert resultat["notifies"] == 0


# --- Incident urgent (immédiat) ------------------------------------------

def test_incident_urgent_notifie_immediatement_avec_email(client, proprietaire, locataire, chambre_occupee, sent_emails):
    resp = client.post(
        "/incidents",
        headers=auth_headers(locataire),
        json={"categorie": "Fuite d'eau", "titre": "Fuite majeure", "priorite": "Urgente"},
    )
    assert resp.status_code == 201

    notifs_urgentes = client.get("/notifications", headers=auth_headers(proprietaire)).json()
    types = [n["type"] for n in notifs_urgentes]
    assert "incident_urgent" in types
    assert "incident" in types  # la notification "nouveau problème" existe aussi, en plus
    assert any(e["to"] == proprietaire.email for e in sent_emails)


def test_incident_normal_pas_de_notification_urgente(client, proprietaire, locataire, chambre_occupee, sent_emails):
    client.post(
        "/incidents",
        headers=auth_headers(locataire),
        json={"categorie": "Fuite d'eau", "titre": "Petite fuite", "priorite": "Basse"},
    )
    notifs = client.get("/notifications", headers=auth_headers(proprietaire)).json()
    types = [n["type"] for n in notifs]
    assert "incident_urgent" not in types
    assert not any(e["to"] == proprietaire.email for e in sent_emails)


# --- Paiement enregistré (propriétaire) -----------------------------------

def test_paiement_enregistre_notifie_proprietaire(client, proprietaire, locataire, chambre_occupee):
    client.get("/proprietaires/moi/loyers", headers=auth_headers(proprietaire))
    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": str(chambre_occupee.loyer_mensuel),
            "date_paiement": str(date.today()), "mode_paiement": "Espèces",
        },
    )
    assert resp.status_code == 201

    notifs = client.get("/notifications", headers=auth_headers(proprietaire)).json()
    paiement_notifs = [n for n in notifs if n["type"] == "paiement_enregistre"]
    assert len(paiement_notifs) == 1
    assert paiement_notifs[0]["titre"] == "Paiement enregistré"


def test_paiement_partiel_notifie_proprietaire_avec_libelle_partiel(client, proprietaire, locataire, chambre_occupee):
    client.get("/proprietaires/moi/loyers", headers=auth_headers(proprietaire))
    resp = client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": "1000",
            "date_paiement": str(date.today()), "mode_paiement": "Espèces",
        },
    )
    assert resp.status_code == 201

    notifs = client.get("/notifications", headers=auth_headers(proprietaire)).json()
    paiement_notifs = [n for n in notifs if n["type"] == "paiement_enregistre"]
    assert len(paiement_notifs) == 1
    assert paiement_notifs[0]["titre"] == "Paiement partiel enregistré"
