"""
Kaizen Habitat — Création du premier compte administrateur.
Usage (une seule fois) :
    docker compose exec backend python -m app.scripts.seed_admin
"""
import getpass

from app.database import SessionLocal
from app.models.user import User, RoleEnum
from app.security import hash_password


def main():
    db = SessionLocal()
    try:
        if db.query(User).filter(User.role == RoleEnum.admin).first():
            print("Un compte administrateur existe déjà.")
            return

        print("Création du premier compte administrateur Kaizen Habitat")
        nom = input("Nom : ").strip()
        prenom = input("Prénom : ").strip()
        email = input("Email : ").strip()
        password = getpass.getpass("Mot de passe (8+ caractères) : ")

        if len(password) < 8:
            print("Mot de passe trop court.")
            return

        admin = User(
            nom=nom,
            prenom=prenom,
            email=email,
            password_hash=hash_password(password),
            role=RoleEnum.admin,
        )
        db.add(admin)
        db.commit()
        print(f"✅ Compte administrateur créé pour {email}.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
