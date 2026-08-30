"""Fixtures partagées : base SQLite en mémoire (jamais la vraie base Postgres
de dev), services externes (MinIO, SMTP, génération PDF) mockés."""
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient

from app.database import Base, get_db
from app.main import app
from app.models.user import User, RoleEnum
from app.models.bien import Bien, TypeBienEnum
from app.models.chambre import Chambre, StatutChambreEnum
from app.security import hash_password, create_access_token

engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture()
def db_session():
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def sent_emails():
    return []


@pytest.fixture()
def client(db_session, sent_emails, monkeypatch):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    # Jamais de vrai appel MinIO ou SMTP pendant les tests.
    monkeypatch.setattr("app.routers.documents.upload_bytes", lambda key, data, ct: key)
    monkeypatch.setattr("app.routers.documents.download_bytes", lambda key: b"contenu-de-test")
    monkeypatch.setattr("app.routers.documents.delete_object", lambda key: None)
    monkeypatch.setattr("app.routers.contrats.upload_bytes", lambda key, data, ct: key)
    monkeypatch.setattr("app.routers.contrats.download_bytes", lambda key: b"%PDF-1.4 fake contract")
    monkeypatch.setattr(
        "app.services.contrat_service.generer_contrat_pdf",
        lambda **kwargs: b"%PDF-1.4 fake contract",
    )
    monkeypatch.setattr("app.services.recu_service.upload_bytes", lambda key, data, ct: key)
    monkeypatch.setattr("app.services.recu_service.download_bytes", lambda key: b"%PDF-1.4 fake recu")
    monkeypatch.setattr("app.routers.recus.download_bytes", lambda key: b"%PDF-1.4 fake recu")
    monkeypatch.setattr("app.routers.locataires.download_bytes", lambda key: b"%PDF-1.4 fake recu")
    monkeypatch.setattr(
        "app.services.recu_pdf_service.generer_recu_pdf",
        lambda **kwargs: b"%PDF-1.4 fake recu",
    )
    # Le rate-limiting (auth.py) s'appuie sur le vrai Redis, avec un état qui
    # survit d'une exécution de pytest à l'autre (fenêtre de 10 min) — jamais
    # mocké ailleurs dans ce fichier par accident, donc explicite ici aussi.
    monkeypatch.setattr("app.routers.auth.enforce_rate_limit", lambda *a, **k: None)

    def fake_send(to_email, subject, html_body, attachments=None):
        sent_emails.append({"to": to_email, "subject": subject, "attachments": attachments})

    monkeypatch.setattr("app.services.email_service._send", fake_send)

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()


def _creer_utilisateur(db, role: RoleEnum, email: str, **kwargs) -> User:
    user = User(
        nom=kwargs.get("nom", "Test"),
        prenom=kwargs.get("prenom", "Utilisateur"),
        email=email,
        password_hash=hash_password("Password123!"),
        role=role,
        is_active=True,
        chambre_id=kwargs.get("chambre_id"),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def auth_headers(user: User) -> dict:
    token = create_access_token({"sub": str(user.id), "role": user.role.value})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def admin(db_session):
    return _creer_utilisateur(db_session, RoleEnum.admin, "admin@test.dev", nom="Admin", prenom="Kaizen")


@pytest.fixture()
def proprietaire(db_session):
    return _creer_utilisateur(db_session, RoleEnum.proprietaire, "proprio@test.dev", nom="Diallo", prenom="Awa")


@pytest.fixture()
def autre_proprietaire(db_session):
    return _creer_utilisateur(db_session, RoleEnum.proprietaire, "autre.proprio@test.dev", nom="Kone", prenom="Ibrahim")


@pytest.fixture()
def bien(db_session, proprietaire):
    b = Bien(nom="Villa Test", type_bien=TypeBienEnum.maison, proprietaire_id=proprietaire.id, ville="Abidjan")
    db_session.add(b)
    db_session.commit()
    db_session.refresh(b)
    return b


@pytest.fixture()
def chambre_libre(db_session, bien):
    c = Chambre(bien_id=bien.id, numero="101", loyer_mensuel=100000, statut=StatutChambreEnum.libre)
    db_session.add(c)
    db_session.commit()
    db_session.refresh(c)
    return c


@pytest.fixture()
def chambre_occupee(db_session, bien):
    c = Chambre(bien_id=bien.id, numero="102", loyer_mensuel=120000, statut=StatutChambreEnum.occupee)
    db_session.add(c)
    db_session.commit()
    db_session.refresh(c)
    return c


@pytest.fixture()
def locataire(db_session, chambre_occupee):
    return _creer_utilisateur(
        db_session, RoleEnum.locataire, "locataire@test.dev", nom="Yao", prenom="Kouassi",
        chambre_id=chambre_occupee.id,
    )
