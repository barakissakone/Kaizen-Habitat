"""Tests de la refonte Incidents & Interventions : priorité, archivage,
interventions, dépenses liées, historique, notifications, filtres et
permissions (IDOR/BOLA)."""
from app.models.notification import Notification

from tests.conftest import auth_headers

PNG_VALIDE = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20


def _signaler(client, locataire, titre="Fuite d'eau", categorie="Fuite d'eau", priorite="Normale"):
    return client.post(
        "/incidents",
        headers=auth_headers(locataire),
        json={"categorie": categorie, "titre": titre, "description": "Sous l'évier.", "priorite": priorite},
    )


def _resoudre(client, proprietaire, incident_id):
    return client.post(f"/incidents/{incident_id}/statut", headers=auth_headers(proprietaire), json={"statut": "RESOLU"})


# --- Priorité ----------------------------------------------------------

def test_signaler_avec_priorite(client, locataire, chambre_occupee):
    resp = _signaler(client, locataire, priorite="Urgente")
    assert resp.status_code == 201
    assert resp.json()["priorite"] == "Urgente"


def test_priorite_par_defaut_normale(client, locataire, chambre_occupee):
    resp = client.post(
        "/incidents", headers=auth_headers(locataire), json={"categorie": "Fuite d'eau", "titre": "Fuite"}
    )
    assert resp.json()["priorite"] == "Normale"


def test_proprietaire_change_la_priorite(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/priorite", headers=auth_headers(proprietaire), json={"priorite": "Urgente"}
    )
    assert resp.status_code == 200
    assert resp.json()["priorite"] == "Urgente"


def test_idor_autre_proprietaire_ne_peut_pas_changer_la_priorite(client, autre_proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/priorite", headers=auth_headers(autre_proprietaire), json={"priorite": "Urgente"}
    )
    assert resp.status_code == 404


def test_nouvelles_categories_incident(client, locataire, chambre_occupee):
    for categorie in ["Wi-Fi", "Serrure", "Fenêtre", "Parties communes"]:
        resp = _signaler(client, locataire, categorie=categorie)
        assert resp.status_code == 201, categorie


# --- Historique / timeline ----------------------------------------------

def test_historique_incident_conserve_les_evenements(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    client.post(f"/incidents/{incident['id']}/priorite", headers=auth_headers(proprietaire), json={"priorite": "Haute"})
    client.post(f"/incidents/{incident['id']}/statut", headers=auth_headers(proprietaire), json={"statut": "PRIS_EN_CHARGE"})

    detail = client.get(f"/incidents/{incident['id']}", headers=auth_headers(proprietaire)).json()
    types = [e["type"] for e in detail["evenements"]]
    assert types == ["creation", "priorite", "statut"]


# --- Archivage ------------------------------------------------------------

def test_archiver_incident_non_resolu_refuse(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(f"/incidents/{incident['id']}/archiver", headers=auth_headers(proprietaire))
    assert resp.status_code == 400


def test_archiver_et_restaurer_incident_resolu(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    _resoudre(client, proprietaire, incident["id"])

    archiver = client.post(f"/incidents/{incident['id']}/archiver", headers=auth_headers(proprietaire))
    assert archiver.status_code == 200
    assert archiver.json()["archive_le"] is not None

    actifs = client.get("/incidents", headers=auth_headers(proprietaire)).json()
    assert actifs == []
    archives = client.get("/incidents/archives", headers=auth_headers(proprietaire)).json()
    assert len(archives) == 1

    restaurer = client.post(f"/incidents/{incident['id']}/restaurer", headers=auth_headers(proprietaire))
    assert restaurer.status_code == 200
    assert restaurer.json()["archive_le"] is None
    assert len(client.get("/incidents", headers=auth_headers(proprietaire)).json()) == 1


def test_incident_archive_reste_consultable_en_detail(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    _resoudre(client, proprietaire, incident["id"])
    client.post(f"/incidents/{incident['id']}/archiver", headers=auth_headers(proprietaire))

    detail = client.get(f"/incidents/{incident['id']}", headers=auth_headers(proprietaire))
    assert detail.status_code == 200


# --- Interventions ----------------------------------------------------------

def test_creer_intervention(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/interventions",
        headers=auth_headers(proprietaire),
        json={"prestataire": "Plombier Martin", "date_prevue": "2026-09-01", "description": "Remplacement du joint."},
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["prestataire"] == "Plombier Martin"
    assert body["statut"] == "Planifiée"


def test_intervention_sans_date_reste_a_planifier(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/interventions", headers=auth_headers(proprietaire), json={"prestataire": "Electricien"}
    )
    assert resp.json()["statut"] == "À planifier"


def test_intervention_notifie_le_locataire(client, db_session, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    client.post(
        f"/incidents/{incident['id']}/interventions",
        headers=auth_headers(proprietaire),
        json={"prestataire": "Plombier Martin", "date_prevue": "2026-09-01"},
    )
    notif = (
        db_session.query(Notification)
        .filter(Notification.user_id == locataire.id, Notification.type == "incident")
        .order_by(Notification.id.desc())
        .first()
    )
    assert notif is not None
    assert "intervention" in notif.titre.lower()


def test_intervention_ajoutee_dans_lhistorique(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    client.post(
        f"/incidents/{incident['id']}/interventions", headers=auth_headers(proprietaire), json={"prestataire": "Plombier"}
    )
    detail = client.get(f"/incidents/{incident['id']}", headers=auth_headers(proprietaire)).json()
    assert any(e["type"] == "intervention" for e in detail["evenements"])


def test_modifier_statut_intervention(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    intervention = client.post(
        f"/incidents/{incident['id']}/interventions", headers=auth_headers(proprietaire), json={"prestataire": "Plombier"}
    ).json()

    resp = client.patch(
        f"/interventions/{intervention['id']}", headers=auth_headers(proprietaire), json={"statut": "Terminée"}
    )
    assert resp.status_code == 200
    assert resp.json()["statut"] == "Terminée"


def test_locataire_peut_consulter_les_interventions(client, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    client.post(
        f"/incidents/{incident['id']}/interventions", headers=auth_headers(proprietaire), json={"prestataire": "Plombier"}
    )
    resp = client.get(f"/incidents/{incident['id']}/interventions", headers=auth_headers(locataire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_locataire_ne_peut_pas_creer_dintervention(client, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/interventions", headers=auth_headers(locataire), json={"prestataire": "Plombier"}
    )
    assert resp.status_code == 403


def test_idor_autre_proprietaire_ne_peut_pas_creer_dintervention(client, autre_proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    resp = client.post(
        f"/incidents/{incident['id']}/interventions",
        headers=auth_headers(autre_proprietaire),
        json={"prestataire": "Plombier"},
    )
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_modifier_lintervention(client, autre_proprietaire, proprietaire, locataire, chambre_occupee):
    incident = _signaler(client, locataire).json()
    intervention = client.post(
        f"/incidents/{incident['id']}/interventions", headers=auth_headers(proprietaire), json={"prestataire": "Plombier"}
    ).json()
    resp = client.patch(
        f"/interventions/{intervention['id']}", headers=auth_headers(autre_proprietaire), json={"statut": "Terminée"}
    )
    assert resp.status_code == 404


# --- Dépense liée à une intervention ----------------------------------------

def test_depense_liee_a_intervention_et_incident(client, proprietaire, locataire, chambre_occupee, bien):
    incident = _signaler(client, locataire).json()
    intervention = client.post(
        f"/incidents/{incident['id']}/interventions", headers=auth_headers(proprietaire), json={"prestataire": "Plombier Martin"}
    ).json()

    resp = client.post(
        "/depenses",
        headers=auth_headers(proprietaire),
        json={
            "bien_id": bien.id,
            "chambre_id": chambre_occupee.id,
            "categorie": "Plomberie",
            "montant": 25000,
            "date_depense": "2026-09-01",
            "description": "Remplacement du joint",
            "incident_id": incident["id"],
            "intervention_id": intervention["id"],
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["incident_id"] == incident["id"]
    assert body["incident_titre"] == incident["titre"]
    assert body["intervention_id"] == intervention["id"]

    # visible depuis la liste des dépenses filtrée par intervention
    liste = client.get(f"/depenses?intervention_id={intervention['id']}", headers=auth_headers(proprietaire)).json()
    assert len(liste) == 1

    # tracée dans l'historique de l'incident
    detail = client.get(f"/incidents/{incident['id']}", headers=auth_headers(proprietaire)).json()
    assert any(e["type"] == "depense" for e in detail["evenements"])


def test_depense_intervention_incoherente_avec_incident_refusee(client, proprietaire, locataire, chambre_occupee, chambre_libre, bien, db_session):
    from tests.conftest import _creer_utilisateur
    from app.models.user import RoleEnum

    incident_a = _signaler(client, locataire).json()

    autre_locataire = _creer_utilisateur(
        db_session, RoleEnum.locataire, "autre-loc-intervention@test.dev", nom="Kone", prenom="Awa",
        chambre_id=chambre_libre.id,
    )
    incident_b = _signaler(client, autre_locataire, titre="Chauffage").json()
    intervention_b = client.post(
        f"/incidents/{incident_b['id']}/interventions", headers=auth_headers(proprietaire), json={"prestataire": "Chauffagiste"}
    ).json()

    resp = client.post(
        "/depenses",
        headers=auth_headers(proprietaire),
        json={
            "bien_id": bien.id,
            "categorie": "Réparation",
            "montant": 100,
            "date_depense": "2026-09-01",
            "incident_id": incident_a["id"],
            "intervention_id": intervention_b["id"],
        },
    )
    assert resp.status_code == 400


def test_idor_depense_ne_peut_pas_etre_liee_a_lincident_dun_autre_proprietaire(client, autre_proprietaire, proprietaire, locataire, chambre_occupee, db_session):
    from app.models.bien import Bien, TypeBienEnum

    incident = _signaler(client, locataire).json()
    autre_bien = Bien(nom="Bien B", type_bien=TypeBienEnum.appartement, proprietaire_id=autre_proprietaire.id)
    db_session.add(autre_bien)
    db_session.commit()

    resp = client.post(
        "/depenses",
        headers=auth_headers(autre_proprietaire),
        json={
            "bien_id": autre_bien.id,
            "categorie": "Réparation",
            "montant": 100,
            "date_depense": "2026-09-01",
            "incident_id": incident["id"],
        },
    )
    assert resp.status_code == 404


# --- Rentabilité : la dépense d'intervention doit être comptée -------------

def test_depense_intervention_comptee_dans_la_rentabilite(client, proprietaire, locataire, chambre_occupee, bien):
    from datetime import date

    incident = _signaler(client, locataire).json()
    intervention = client.post(
        f"/incidents/{incident['id']}/interventions", headers=auth_headers(proprietaire), json={"prestataire": "Plombier"}
    ).json()
    aujourdhui = date.today()
    client.post(
        "/depenses",
        headers=auth_headers(proprietaire),
        json={
            "bien_id": bien.id,
            "categorie": "Plomberie",
            "montant": 25000,
            "date_depense": str(aujourdhui),
            "incident_id": incident["id"],
            "intervention_id": intervention["id"],
        },
    )
    resp = client.get(
        "/rentabilite", headers=auth_headers(proprietaire), params={"annee": aujourdhui.year, "mois": aujourdhui.month}
    )
    assert resp.json()["depenses"] == "25000.00"


# --- Filtres ------------------------------------------------------------

def test_filtre_priorite(client, proprietaire, locataire, chambre_occupee):
    _signaler(client, locataire, titre="Fuite", priorite="Basse")
    _signaler(client, locataire, titre="Incendie", priorite="Urgente")

    resp = client.get("/incidents?priorite=Urgente", headers=auth_headers(proprietaire))
    assert len(resp.json()) == 1
    assert resp.json()[0]["titre"] == "Incendie"


def test_filtre_bien_id(client, proprietaire, locataire, chambre_occupee, bien):
    _signaler(client, locataire)
    resp = client.get(f"/incidents?bien_id={bien.id}", headers=auth_headers(proprietaire))
    assert len(resp.json()) == 1


def test_filtre_recherche_texte(client, proprietaire, locataire, chambre_occupee):
    _signaler(client, locataire, titre="Fuite d'eau salle de bain")
    _signaler(client, locataire, titre="Wifi en panne", categorie="Wi-Fi")

    resp = client.get("/incidents?recherche=wifi", headers=auth_headers(proprietaire))
    assert len(resp.json()) == 1
    assert "Wifi" in resp.json()[0]["titre"]


# --- Dashboard --------------------------------------------------------------

def test_dashboard_compte_les_incidents_urgents_et_en_cours(client, proprietaire, locataire, chambre_occupee):
    urgent = _signaler(client, locataire, titre="Incendie", priorite="Urgente").json()
    en_cours = _signaler(client, locataire, titre="Fuite").json()
    client.post(f"/incidents/{en_cours['id']}/statut", headers=auth_headers(proprietaire), json={"statut": "EN_COURS"})

    resp = client.get("/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire))
    body = resp.json()
    assert body["nb_incidents_urgents"] == 1
    assert body["nb_incidents_en_cours"] == 1
    assert any(a["type"] == "incident_urgent" for a in body["a_traiter"])
