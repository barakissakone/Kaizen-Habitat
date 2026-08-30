"""Tests de la Rentabilité & pilotage financier : calculs (revenu net, taux
d'occupation, taux d'encaissement), agrégation multi-biens, historique
(éléments archivés inclus), précision décimale et isolation entre
propriétaires (IDOR/BOLA)."""
from datetime import date, timedelta

from tests.conftest import auth_headers

ANNEE = date.today().year
MOIS = date.today().month
PERIODE = date(ANNEE, MOIS, 1).isoformat()


def _payer_echeance(client, proprietaire, locataire, montant):
    echeance = client.get(
        "/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS}
    ).json()[0]
    client.post(
        "/proprietaires/moi/paiements",
        headers=auth_headers(proprietaire),
        json={
            "locataire_id": locataire.id, "montant": montant, "date_paiement": str(date.today()),
            "mode_paiement": "Espèces", "echeance_id": echeance["id"],
        },
    )
    return echeance


def _creer_facture(client, proprietaire, bien_id, montant, **overrides):
    data = {
        "bien_id": bien_id, "fournisseur": "EDF", "categorie": "Électricité",
        "periode": PERIODE, "date_echeance": PERIODE, "montant": montant,
    }
    data.update(overrides)
    return client.post("/factures", headers=auth_headers(proprietaire), json=data).json()


def _creer_depense(client, proprietaire, bien_id, montant):
    return client.post(
        "/depenses", headers=auth_headers(proprietaire),
        json={"bien_id": bien_id, "categorie": "Réparation", "montant": montant, "date_depense": str(date.today())},
    ).json()


def test_rentabilite_globale_calcul_complet(client, proprietaire, bien, chambre_occupee, locataire):
    _payer_echeance(client, proprietaire, locataire, 120000)  # loyer intégral
    _creer_facture(client, proprietaire, bien.id, 15000)
    _creer_depense(client, proprietaire, bien.id, 5000)

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    assert resp.status_code == 200
    body = resp.json()
    assert body["nb_biens"] == 1
    assert body["revenus_attendus"] == "120000.00"
    assert body["revenus_encaisses"] == "120000.00"
    assert body["loyers_restants"] == "0.00"
    assert body["charges"] == "15000.00"
    assert body["depenses"] == "5000.00"
    assert body["revenu_net"] == "100000.00"  # 120000 - 15000 - 5000
    assert body["taux_encaissement"] == "100.0"


def test_taux_occupation_avec_plusieurs_chambres(client, proprietaire, bien, chambre_libre, chambre_occupee, locataire):
    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert body["biens"][0]["nb_chambres"] == 2
    assert body["biens"][0]["nb_chambres_occupees"] == 1
    assert body["biens"][0]["nb_chambres_libres"] == 1
    assert body["taux_occupation"] == "50.0"


def test_taux_encaissement_paiement_partiel(client, proprietaire, bien, chambre_occupee, locataire):
    _payer_echeance(client, proprietaire, locataire, 60000)  # moitié des 120000 attendus

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert body["revenus_encaisses"] == "60000.00"
    assert body["taux_encaissement"] == "50.0"


def test_montant_en_retard_et_nb_loyers_en_retard(client, proprietaire, bien, chambre_occupee, locataire, db_session):
    """Une échéance non payée dont la date d'échéance est dans le passé doit
    apparaître comme en retard — même logique que le Dashboard existant."""
    from app.models.echeance_loyer import EcheanceLoyer

    # Fait exister l'échéance du mois courant puis la fait passer en retard
    # en reculant sa date d'échéance (le statut est recalculé à la lecture).
    client.get("/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    echeance = db_session.query(EcheanceLoyer).filter(EcheanceLoyer.locataire_id == locataire.id).first()
    echeance.date_echeance = date(2000, 1, 1)
    db_session.commit()

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert body["nb_loyers_en_retard"] == 1
    assert body["montant_en_retard"] == "120000.00"


def test_facture_annulee_exclue_des_charges(client, proprietaire, bien):
    facture = _creer_facture(client, proprietaire, bien.id, 15000)
    client.post(f"/factures/{facture['id']}/annuler", headers=auth_headers(proprietaire))

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    assert resp.json()["charges"] == "0.00"


def test_facture_archivee_reste_comptee_dans_lhistorique(client, proprietaire, bien):
    """§12 : l'archivage ne doit jamais fausser l'historique — une facture
    archivée reste une charge réelle pour la période où elle a existé."""
    facture = _creer_facture(client, proprietaire, bien.id, 15000)
    client.post(f"/factures/{facture['id']}/archiver", headers=auth_headers(proprietaire))

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    assert resp.json()["charges"] == "15000.00"


def test_bien_archive_exclu_de_la_vue_globale_mais_present_dans_le_detail(client, proprietaire, bien):
    client.post(f"/biens/{bien.id}/archiver", headers=auth_headers(proprietaire))

    globale = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    assert globale.json()["nb_biens"] == 0

    detail = client.get(f"/rentabilite/biens/{bien.id}", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    assert detail.status_code == 200
    assert detail.json()["bien_nom"] == bien.nom


def test_agregation_plusieurs_biens(client, proprietaire, bien, chambre_occupee, locataire, db_session):
    from app.models.bien import Bien, TypeBienEnum
    from app.models.chambre import Chambre, StatutChambreEnum

    autre_bien = Bien(nom="Deuxième bien", type_bien=TypeBienEnum.maison, proprietaire_id=proprietaire.id)
    db_session.add(autre_bien)
    db_session.commit()
    db_session.add(Chambre(bien_id=autre_bien.id, numero="A1", loyer_mensuel=50000, statut=StatutChambreEnum.libre))
    db_session.commit()

    _payer_echeance(client, proprietaire, locataire, 120000)
    _creer_facture(client, proprietaire, bien.id, 10000)
    _creer_facture(client, proprietaire, autre_bien.id, 2000)

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert body["nb_biens"] == 2
    assert body["charges"] == "12000.00"
    assert body["revenus_encaisses"] == "120000.00"
    noms = {b["bien_nom"]: b for b in body["biens"]}
    assert noms["Villa Test"]["charges"] == "10000.00"
    assert noms["Deuxième bien"]["charges"] == "2000.00"


def test_evolution_6mois_longueur_et_libelles(client, proprietaire, bien):
    resp = client.get("/rentabilite/evolution", headers=auth_headers(proprietaire), params={"periode": "6mois"})
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 6
    assert body[-1]["annee"] == ANNEE
    assert body[-1]["mois"] == MOIS


def test_evolution_annee_douze_mois(client, proprietaire, bien):
    resp = client.get("/rentabilite/evolution", headers=auth_headers(proprietaire), params={"periode": "annee", "annee": ANNEE})
    body = resp.json()
    assert len(body) == 12
    assert [p["mois"] for p in body] == list(range(1, 13))


def test_evolution_libelles_tous_distincts(client, proprietaire, bien):
    """Juin et Juillet ne doivent jamais être confondus (les deux se
    tronquaient en « Jui » avec un slicing naïf des trois premiers caractères)."""
    resp = client.get("/rentabilite/evolution", headers=auth_headers(proprietaire), params={"periode": "annee", "annee": ANNEE})
    libelles = [p["libelle"] for p in resp.json()]
    assert len(set(libelles)) == len(libelles)
    assert f"Jun {ANNEE}" in libelles
    assert f"Jul {ANNEE}" in libelles


def test_evolution_filtree_par_bien(client, proprietaire, bien, db_session):
    from app.models.bien import Bien, TypeBienEnum

    autre_bien = Bien(nom="Autre bien évolution", type_bien=TypeBienEnum.maison, proprietaire_id=proprietaire.id)
    db_session.add(autre_bien)
    db_session.commit()

    _creer_facture(client, proprietaire, bien.id, 1000)
    _creer_facture(client, proprietaire, autre_bien.id, 9000)

    resp = client.get(
        "/rentabilite/evolution", headers=auth_headers(proprietaire),
        params={"periode": "annee", "annee": ANNEE, "bien_id": bien.id},
    )
    mois_courant = next(p for p in resp.json() if p["mois"] == MOIS)
    assert mois_courant["charges"] == "1000.00"


def test_precision_decimale_pas_de_float(client, proprietaire, bien, chambre_occupee, locataire):
    _payer_echeance(client, proprietaire, locataire, "33333.33")
    _creer_facture(client, proprietaire, bien.id, "111.11")
    _creer_depense(client, proprietaire, bien.id, "22.22")

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert body["revenus_encaisses"] == "33333.33"
    assert body["revenu_net"] == "33200.00"  # 33333.33 - 111.11 - 22.22


def test_dashboard_expose_le_revenu_net_estime(client, proprietaire, bien, chambre_occupee, locataire):
    _payer_echeance(client, proprietaire, locataire, 120000)
    _creer_facture(client, proprietaire, bien.id, 15000)
    _creer_depense(client, proprietaire, bien.id, 5000)

    resp = client.get(
        "/proprietaires/moi/tableau-de-bord", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS}
    )
    body = resp.json()
    assert body["depenses_du_mois"] == "5000.00"
    assert body["revenu_net_estime"] == "100000.00"


# --- IDOR / BOLA -----------------------------------------------------------

def test_idor_isolation_vue_globale(client, autre_proprietaire, proprietaire, bien, chambre_occupee, locataire):
    _payer_echeance(client, proprietaire, locataire, 120000)
    _creer_facture(client, proprietaire, bien.id, 15000)

    resp = client.get("/rentabilite", headers=auth_headers(autre_proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert body["nb_biens"] == 0
    assert body["revenus_encaisses"] == "0.00"
    assert body["charges"] == "0.00"


def test_idor_detail_bien_dun_autre_proprietaire(client, autre_proprietaire, bien):
    resp = client.get(f"/rentabilite/biens/{bien.id}", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404


def test_idor_evolution_filtree_par_bien_dun_autre_proprietaire(client, autre_proprietaire, bien):
    resp = client.get(
        "/rentabilite/evolution", headers=auth_headers(autre_proprietaire), params={"bien_id": bien.id}
    )
    assert resp.status_code == 404


# --- Pilotage & rentabilité : nouveaux champs ------------------------------

def test_aucun_bien_du_tout_aucune_donnee_inventee(client, proprietaire):
    """Propriétaire sans le moindre bien : tout doit être à zéro, jamais
    une erreur ni une valeur inventée (§29)."""
    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    assert resp.status_code == 200
    body = resp.json()
    assert body["nb_biens"] == 0
    assert body["revenus_attendus"] == "0.00"
    assert body["taux_occupation"] == "0.0"
    assert body["performance_nette"] == "0.0"
    assert body["biens"] == []
    assert body["loyers_en_retard"] == []


def test_performance_nette_formule(client, proprietaire, bien, chambre_occupee, locataire):
    """performance_nette = revenu_net / revenus_attendus (§16)."""
    _payer_echeance(client, proprietaire, locataire, 120000)
    _creer_facture(client, proprietaire, bien.id, 15000)
    _creer_depense(client, proprietaire, bien.id, 5000)

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    # net = 120000 - 15000 - 5000 = 100000 ; attendu = 120000 -> 83.3%
    assert body["performance_nette"] == "83.3"


def test_charges_et_depenses_par_categorie(client, proprietaire, bien, chambre_occupee, locataire):
    _creer_facture(client, proprietaire, bien.id, 15000, categorie="Électricité")
    _creer_facture(client, proprietaire, bien.id, 8000, fournisseur="Véolia", categorie="Eau")
    _creer_depense(client, proprietaire, bien.id, 5000)

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert body["charges_par_categorie"]["Électricité"] == "15000.00"
    assert body["charges_par_categorie"]["Eau"] == "8000.00"
    assert body["depenses_par_categorie"]["Réparation"] == "5000.00"

    detail = client.get(
        f"/rentabilite/biens/{bien.id}", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS}
    ).json()
    assert detail["charges_par_categorie"]["Électricité"] == "15000.00"


def test_loyers_en_retard_liste_detaillee(client, proprietaire, bien, chambre_occupee, locataire, db_session):
    from app.models.echeance_loyer import EcheanceLoyer

    client.get("/proprietaires/moi/loyers", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    echeance = db_session.query(EcheanceLoyer).filter(EcheanceLoyer.locataire_id == locataire.id).first()
    echeance.date_echeance = date.today() - timedelta(days=5)
    db_session.commit()

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert len(body["loyers_en_retard"]) == 1
    ligne = body["loyers_en_retard"][0]
    assert ligne["locataire_nom"] == locataire.nom
    assert ligne["bien_nom"] == bien.nom
    assert ligne["chambre_numero"] == chambre_occupee.numero
    assert ligne["montant_restant"] == "120000.00"
    assert ligne["jours_retard"] == 5


def test_occupation_exclut_les_chambres_indisponibles(client, proprietaire, bien, chambre_occupee, db_session):
    from app.models.chambre import Chambre, StatutChambreEnum

    db_session.add(Chambre(bien_id=bien.id, numero="T1", loyer_mensuel=100000, statut=StatutChambreEnum.en_travaux))
    db_session.commit()

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()["biens"][0]
    # 1 occupée + 1 en travaux (jamais comptée comme "libre" ni au dénominateur) :
    # taux d'occupation = 1 / 1 = 100 %, pas 1 / 2 = 50 %.
    assert body["nb_chambres"] == 2
    assert body["nb_chambres_occupees"] == 1
    assert body["nb_chambres_libres"] == 0
    assert body["nb_chambres_indisponibles"] == 1
    assert body["taux_occupation"] == "100.0"


def test_evolution_inclut_revenus_attendus(client, proprietaire, bien, chambre_occupee, locataire):
    _payer_echeance(client, proprietaire, locataire, 60000)  # partiel : 60000 / 120000

    resp = client.get(
        "/rentabilite/evolution", headers=auth_headers(proprietaire), params={"periode": "annee", "annee": ANNEE}
    )
    mois_courant = next(p for p in resp.json() if p["mois"] == MOIS)
    assert mois_courant["revenus_attendus"] == "120000.00"
    assert mois_courant["revenus"] == "60000.00"


def test_coherence_avec_correction_date_debut_loyer(client, proprietaire, bien, chambre_occupee, db_session):
    """§33 : un locataire dont le loyer ne démarre que le mois prochain ne
    doit jamais apparaître comme un revenu attendu ce mois-ci, ni comme un
    retard — la rentabilité réutilise loyer_service sans le contourner."""
    from app.models.user import PremierLoyerModeEnum, RoleEnum
    from tests.conftest import _creer_utilisateur

    debut_prochain_mois = (date(ANNEE, MOIS, 28) + timedelta(days=10)).replace(day=1)
    loc = _creer_utilisateur(db_session, RoleEnum.locataire, "loc-futur@test.dev", chambre_id=chambre_occupee.id)
    loc.date_entree = date.today()
    loc.date_debut_loyer = debut_prochain_mois
    loc.premier_loyer_mode = PremierLoyerModeEnum.mois_suivant
    db_session.commit()

    resp = client.get("/rentabilite", headers=auth_headers(proprietaire), params={"annee": ANNEE, "mois": MOIS})
    body = resp.json()
    assert body["revenus_attendus"] == "0.00"
    assert body["nb_loyers_en_retard"] == 0
    assert body["loyers_en_retard"] == []
