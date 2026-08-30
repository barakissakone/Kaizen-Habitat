"""Tests de la refonte Espace Locataire : dashboard (données), mon profil,
mon contrat (filtrage brouillon/envoyé), mes documents, notification de
retard, et isolation stricte entre locataires (IDOR/BOLA)."""
from datetime import date

from app.models.user import RoleEnum
from app.models.notification import Notification
from tests.conftest import _creer_utilisateur, auth_headers

PDF_VALIDE = b"%PDF-1.4\n%fake-mais-signature-valide\n"


def _autre_locataire(db_session, chambre):
    return _creer_utilisateur(
        db_session, RoleEnum.locataire, "autre-loc-espace@test.dev", nom="Kone", prenom="Awa",
        chambre_id=chambre.id,
    )


# --- Mon profil --------------------------------------------------------

def test_mon_profil(client, locataire, chambre_occupee, bien):
    resp = client.get("/locataires/moi/profil", headers=auth_headers(locataire))
    assert resp.status_code == 200
    body = resp.json()
    assert body["nom"] == locataire.nom
    assert body["prenom"] == locataire.prenom
    assert body["email"] == locataire.email
    assert body["bien_nom"] == bien.nom
    assert body["chambre_numero"] == chambre_occupee.numero


def test_mon_profil_sans_logement_refuse(client, db_session):
    sans_chambre = _creer_utilisateur(db_session, RoleEnum.locataire, "sans-chambre@test.dev")
    resp = client.get("/locataires/moi/profil", headers=auth_headers(sans_chambre))
    assert resp.status_code == 404


# --- Mon contrat : filtrage brouillon/envoyé ---------------------------

def test_contrat_non_envoye_invisible_au_locataire(client, proprietaire, locataire, chambre_occupee):
    client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id})
    resp = client.get("/contrats/moi", headers=auth_headers(locataire))
    assert resp.status_code == 200
    assert resp.json() == []


def test_contrat_envoye_visible_et_enrichi(client, proprietaire, locataire, chambre_occupee, bien):
    contrat = client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}).json()
    client.post(f"/contrats/{contrat['id']}/envoyer", headers=auth_headers(proprietaire))

    resp = client.get("/contrats/moi", headers=auth_headers(locataire))
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["statut"] == "Envoyé"
    assert body[0]["bien_nom"] == bien.nom
    assert body[0]["chambre_numero"] == chambre_occupee.numero
    assert "montant_charges" in body[0]


def test_envoi_contrat_notifie_le_locataire(client, db_session, proprietaire, locataire, chambre_occupee):
    contrat = client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}).json()
    client.post(f"/contrats/{contrat['id']}/envoyer", headers=auth_headers(proprietaire))

    notif = (
        db_session.query(Notification)
        .filter(Notification.user_id == locataire.id, Notification.type == "contrat")
        .first()
    )
    assert notif is not None
    assert "transmis" in notif.titre.lower()


def test_telecharger_contrat_non_envoye_refuse(client, proprietaire, locataire, chambre_occupee):
    contrat = client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}).json()
    resp = client.get(f"/contrats/moi/{contrat['id']}/telecharger", headers=auth_headers(locataire))
    assert resp.status_code == 404


def test_telecharger_contrat_envoye_ok(client, proprietaire, locataire, chambre_occupee):
    contrat = client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}).json()
    client.post(f"/contrats/{contrat['id']}/envoyer", headers=auth_headers(proprietaire))
    resp = client.get(f"/contrats/moi/{contrat['id']}/telecharger", headers=auth_headers(locataire))
    assert resp.status_code == 200


# --- Mes documents -------------------------------------------------------

def test_locataire_voit_ses_documents(client, proprietaire, locataire, chambre_occupee):
    client.post(
        f"/locataires/{locataire.id}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Pièce d'identité"},
        files={"fichier": ("cni.pdf", PDF_VALIDE, "application/pdf")},
    )
    resp = client.get("/locataires/moi/documents", headers=auth_headers(locataire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["type_document"] == "Pièce d'identité"


def test_locataire_telecharge_son_document(client, proprietaire, locataire, chambre_occupee):
    doc = client.post(
        f"/locataires/{locataire.id}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Pièce d'identité"},
        files={"fichier": ("cni.pdf", PDF_VALIDE, "application/pdf")},
    ).json()
    resp = client.get(f"/locataires/moi/documents/{doc['id']}/telecharger", headers=auth_headers(locataire))
    assert resp.status_code == 200


def test_idor_locataire_ne_voit_pas_les_documents_dun_autre(client, proprietaire, locataire, chambre_occupee, chambre_libre, db_session):
    autre = _autre_locataire(db_session, chambre_libre)
    client.post(
        f"/locataires/{locataire.id}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Pièce d'identité"},
        files={"fichier": ("cni.pdf", PDF_VALIDE, "application/pdf")},
    )
    resp = client.get("/locataires/moi/documents", headers=auth_headers(autre))
    assert resp.json() == []


def test_idor_locataire_ne_peut_pas_telecharger_le_document_dun_autre(client, proprietaire, locataire, chambre_occupee, chambre_libre, db_session):
    autre = _autre_locataire(db_session, chambre_libre)
    doc = client.post(
        f"/locataires/{locataire.id}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Pièce d'identité"},
        files={"fichier": ("cni.pdf", PDF_VALIDE, "application/pdf")},
    ).json()
    resp = client.get(f"/locataires/moi/documents/{doc['id']}/telecharger", headers=auth_headers(autre))
    assert resp.status_code == 404


# --- Notification de retard --------------------------------------------

def test_notification_retard_envoyee_une_seule_fois(client, db_session, proprietaire, locataire, chambre_occupee):
    from app.models.echeance_loyer import EcheanceLoyer

    # Fait apparaître l'échéance du mois courant, puis la fait passer en retard.
    client.get("/locataires/moi/loyers", headers=auth_headers(locataire))
    echeance = db_session.query(EcheanceLoyer).filter(EcheanceLoyer.locataire_id == locataire.id).first()
    echeance.date_echeance = date(2000, 1, 1)
    db_session.commit()

    client.get("/locataires/moi/loyers", headers=auth_headers(locataire))
    notifs = (
        db_session.query(Notification)
        .filter(Notification.user_id == locataire.id, Notification.type == "loyer_retard")
        .all()
    )
    assert len(notifs) == 1
    assert "retard" in notifs[0].message.lower()

    # Une deuxième consultation ne doit pas renvoyer de notification.
    client.get("/locataires/moi/loyers", headers=auth_headers(locataire))
    notifs_apres = (
        db_session.query(Notification)
        .filter(Notification.user_id == locataire.id, Notification.type == "loyer_retard")
        .all()
    )
    assert len(notifs_apres) == 1


def test_pas_de_notification_retard_si_a_jour(client, db_session, proprietaire, locataire, chambre_occupee):
    from datetime import timedelta

    from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum

    # L'échéance par défaut (jour 5 du mois) peut déjà être dans le passé
    # selon la date réelle du jour — on en crée une directement avec une
    # date future, sans passer par l'endpoint (qui la créerait paresseusement
    # avec le jour 5 par défaut et déclencherait la notification avant même
    # qu'on ait pu fixer la date), pour un cas "à jour" déterministe.
    periode = date.today().replace(day=1)
    echeance = EcheanceLoyer(
        locataire_id=locataire.id,
        chambre_id=chambre_occupee.id,
        proprietaire_id=proprietaire.id,
        periode=periode,
        montant_attendu=chambre_occupee.loyer_mensuel,
        date_echeance=date.today() + timedelta(days=10),
        statut=StatutEcheanceEnum.a_venir,
    )
    db_session.add(echeance)
    db_session.commit()

    client.get("/locataires/moi/loyers", headers=auth_headers(locataire))
    notifs = (
        db_session.query(Notification)
        .filter(Notification.user_id == locataire.id, Notification.type == "loyer_retard")
        .all()
    )
    assert notifs == []


# --- IDOR / isolation globale (loyers, reçus, incidents) -------------------

def test_idor_loyers_locataire_ne_voit_que_les_siens(client, locataire, chambre_occupee, chambre_libre, db_session):
    autre = _autre_locataire(db_session, chambre_libre)
    resp_locataire = client.get("/locataires/moi/loyers", headers=auth_headers(locataire))
    resp_autre = client.get("/locataires/moi/loyers", headers=auth_headers(autre))
    ids_locataire = {e["id"] for e in resp_locataire.json()}
    ids_autre = {e["id"] for e in resp_autre.json()}
    assert ids_locataire.isdisjoint(ids_autre)


def test_idor_recus_locataire_ne_voit_que_les_siens(client, proprietaire, locataire, chambre_occupee, chambre_libre, db_session):
    autre = _autre_locataire(db_session, chambre_libre)
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire),
        params={"annee": date.today().year, "mois": date.today().month},
    ).json()[0]
    client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": 120000, "date_paiement": str(date.today()),
            "mode_paiement": "Espèces", "echeance_id": echeance["id"],
        },
    )
    resp_autre = client.get("/locataires/moi/recus", headers=auth_headers(autre))
    assert resp_autre.json() == []


def test_idor_incidents_locataire_ne_voit_que_les_siens(client, locataire, chambre_occupee, chambre_libre, db_session):
    autre = _autre_locataire(db_session, chambre_libre)
    client.post(
        "/incidents", headers=auth_headers(locataire),
        json={"categorie": "Fuite d'eau", "titre": "Fuite", "priorite": "Normale"},
    )
    resp_autre = client.get("/incidents/moi", headers=auth_headers(autre))
    assert resp_autre.json() == []
