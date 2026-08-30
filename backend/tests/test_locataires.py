"""Tests de la fonctionnalité 'gestion des locataires' côté propriétaire :
invitation + chambre occupée, upload/permissions des documents, cycle de
vie du contrat (génération / pas d'envoi auto / envoi manuel)."""
from tests.conftest import auth_headers

PDF_VALIDE = b"%PDF-1.4\n%fake-mais-signature-valide\n"


def _inviter(client, chambre_id, proprietaire, email="nouveau@test.dev"):
    return client.post(
        f"/proprietaires/moi/chambres/{chambre_id}/inviter-locataire",
        headers=auth_headers(proprietaire),
        json={"nom": "Traore", "prenom": "Fatou", "email": email, "telephone": None},
    )


# ---------------------------------------------------------------- Invitation


def test_creer_locataire_chambre_libre(client, proprietaire, chambre_libre):
    resp = _inviter(client, chambre_libre.id, proprietaire)
    assert resp.status_code == 201
    body = resp.json()
    assert body["code"].startswith("KZL-")
    assert body["email"] == "nouveau@test.dev"


def test_chambre_deja_occupee_rejetee(client, proprietaire, chambre_occupee):
    resp = _inviter(client, chambre_occupee.id, proprietaire)
    assert resp.status_code == 400
    assert "occup" in resp.json()["detail"].lower()


def test_inviter_sur_chambre_dun_autre_proprietaire_404(client, autre_proprietaire, chambre_libre):
    resp = _inviter(client, chambre_libre.id, autre_proprietaire)
    assert resp.status_code == 404


# ----------------------------------------------------------------- Documents


def test_upload_piece_identite_sur_invitation(client, proprietaire, chambre_libre):
    invitation = _inviter(client, chambre_libre.id, proprietaire).json()

    resp = client.post(
        f"/invitations/{invitation['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "CNI"},
        files={"fichier": ("carte.pdf", PDF_VALIDE, "application/pdf")},
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["type_document"] == "CNI"
    assert body["invitation_id"] == invitation["id"]
    # Le compte locataire (en attente d'activation) existe déjà à
    # l'invitation : le document lui est rattaché immédiatement.
    assert body["locataire_id"] is not None


def test_upload_justificatif_complementaire(client, proprietaire, chambre_libre):
    invitation = _inviter(client, chambre_libre.id, proprietaire).json()
    resp = client.post(
        f"/invitations/{invitation['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "Bulletin de salaire"},
        files={"fichier": ("bulletin.pdf", PDF_VALIDE, "application/pdf")},
    )
    assert resp.status_code == 201
    assert resp.json()["type_document"] == "Bulletin de salaire"


def test_upload_type_fichier_invalide_rejete(client, proprietaire, chambre_libre):
    """Le contenu réel n'est PAS un PDF/JPG/PNG/WEBP, même avec un nom en .pdf
    et un Content-Type déclaré application/pdf : doit être rejeté sur la
    signature binaire réelle, pas sur ce que le client prétend."""
    invitation = _inviter(client, chambre_libre.id, proprietaire).json()
    resp = client.post(
        f"/invitations/{invitation['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "CNI"},
        files={"fichier": ("carte.pdf", b"ceci n'est pas un vrai pdf", "application/pdf")},
    )
    assert resp.status_code == 400


def test_upload_fichier_trop_volumineux_rejete(client, proprietaire, chambre_libre):
    invitation = _inviter(client, chambre_libre.id, proprietaire).json()
    trop_gros = PDF_VALIDE + b"0" * (10 * 1024 * 1024 + 1)
    resp = client.post(
        f"/invitations/{invitation['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "CNI"},
        files={"fichier": ("carte.pdf", trop_gros, "application/pdf")},
    )
    assert resp.status_code == 400
    assert "volumineux" in resp.json()["detail"].lower()


def test_proprietaire_accede_a_son_document(client, proprietaire, locataire):
    client.post(
        f"/locataires/{locataire.id}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "CNI"},
        files={"fichier": ("carte.pdf", PDF_VALIDE, "application/pdf")},
    )
    resp = client.get(f"/locataires/{locataire.id}/documents", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_idor_autre_proprietaire_ne_peut_pas_lister(client, proprietaire, autre_proprietaire, locataire):
    """Un propriétaire ne doit jamais pouvoir lister/consulter les documents
    d'un locataire qui n'est pas le sien — pas par simple connaissance de l'ID."""
    resp = client.get(f"/locataires/{locataire.id}/documents", headers=auth_headers(autre_proprietaire))
    assert resp.status_code == 404


def test_idor_autre_proprietaire_ne_peut_pas_telecharger(client, proprietaire, autre_proprietaire, locataire):
    upload = client.post(
        f"/locataires/{locataire.id}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "CNI"},
        files={"fichier": ("carte.pdf", PDF_VALIDE, "application/pdf")},
    ).json()

    resp = client.get(
        f"/locataires/{locataire.id}/documents/{upload['id']}/telecharger",
        headers=auth_headers(autre_proprietaire),
    )
    assert resp.status_code == 404


def test_documents_migres_vers_lutilisateur_a_lactivation(client, db_session, proprietaire, chambre_libre):
    """Un document déposé à l'invitation est déjà rattaché au compte locataire
    en attente, et le reste (même User, même id) une fois le compte activé."""
    invitation = _inviter(client, chambre_libre.id, proprietaire, email="active-moi@test.dev").json()
    client.post(
        f"/invitations/{invitation['id']}/documents",
        headers=auth_headers(proprietaire),
        data={"type_document": "CNI"},
        files={"fichier": ("carte.pdf", PDF_VALIDE, "application/pdf")},
    )

    resp = client.post(
        "/auth/activation",
        json={
            "code": invitation["code"],
            "nom": "Traore", "prenom": "Fatou", "email": "active-moi@test.dev",
            "password": "NouveauPass123!", "confirm_password": "NouveauPass123!",
        },
    )
    assert resp.status_code == 201

    from app.models.user import User
    from app.models.document import Document

    nouveau_locataire = db_session.query(User).filter(User.email == "active-moi@test.dev").first()
    assert nouveau_locataire is not None

    document = db_session.query(Document).filter(Document.invitation_id == invitation["id"]).first()
    assert document.locataire_id == nouveau_locataire.id


# ------------------------------------------------------------------- Contrat


def test_generer_contrat(client, proprietaire, locataire, chambre_occupee, sent_emails):
    resp = client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id})
    assert resp.status_code == 201
    body = resp.json()
    assert body["statut"] == "Généré"
    assert body["chemin_pdf"]
    assert body["date_envoi"] is None
    # La génération ne doit JAMAIS déclencher un envoi d'e-mail.
    assert sent_emails == []


def test_generer_contrat_sans_locataire_rejete(client, proprietaire, chambre_libre):
    resp = client.post("/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_libre.id})
    assert resp.status_code == 400


def test_envoyer_contrat_est_une_action_separee(client, proprietaire, locataire, chambre_occupee, sent_emails):
    contrat = client.post(
        "/contrats", headers=auth_headers(proprietaire), json={"chambre_id": chambre_occupee.id}
    ).json()
    assert sent_emails == []  # toujours rien avant l'action explicite

    resp = client.post(f"/contrats/{contrat['id']}/envoyer", headers=auth_headers(proprietaire))
    assert resp.status_code == 200
    body = resp.json()
    assert body["statut"] == "Envoyé"
    assert body["date_envoi"] is not None

    assert len(sent_emails) == 1
    assert sent_emails[0]["to"] == locataire.email
    assert sent_emails[0]["attachments"]  # le PDF est bien joint


def test_envoyer_contrat_inexistant_404(client, proprietaire):
    resp = client.post("/contrats/999/envoyer", headers=auth_headers(proprietaire))
    assert resp.status_code == 404


# ---------------------------------------------------------------- Permissions


def test_locataire_ne_peut_pas_inviter(client, locataire, chambre_libre):
    resp = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        headers=auth_headers(locataire),
        json={"nom": "X", "prenom": "Y", "email": "z@test.dev"},
    )
    assert resp.status_code == 403


def test_acces_sans_authentification_refuse(client, chambre_libre):
    resp = client.post(
        f"/proprietaires/moi/chambres/{chambre_libre.id}/inviter-locataire",
        json={"nom": "X", "prenom": "Y", "email": "z@test.dev"},
    )
    assert resp.status_code == 401
