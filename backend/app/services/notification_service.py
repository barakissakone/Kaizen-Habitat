"""Notifications & Automatisations : point d'entrée unique pour créer une
notification in-app, avec deux responsabilités ajoutées par cette section :

- Idempotence (§13) : `cle_dedup`, quand fournie, garantit qu'un même
  événement (« échéance #42 en retard », « rappel J-7 échéance #42 ») ne
  produit jamais deux lignes, qu'il soit déclenché depuis un endpoint
  consulté par l'utilisateur ou depuis la tâche planifiée (voir
  verification_service). C'est la SEULE logique anti-duplication du projet
  — on ne garde jamais un mécanisme concurrent (booléen ad hoc, etc.).
- Email conditionnel (§10/§11) : un appelant peut fournir `email_fn` (une
  fonction sans argument qui envoie l'e-mail) et `categorie` — l'e-mail n'est
  déclenché que si une notification a réellement été créée (jamais sur un
  doublon ignoré) ET si l'utilisateur n'a pas désactivé le canal email pour
  cette catégorie. Les flux existants qui envoient déjà un e-mail par leur
  propre logique (reçu, contrat, invitation) restent inchangés : ce
  mécanisme ne sert qu'aux nouveaux événements automatiques de cette
  section (retard de loyer, incident urgent)."""
from typing import Callable

from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.user import User

def _preference_active(db: Session, user_id: int, categorie: str, canal: str) -> bool:
    """Défaut = activé : l'absence de préférence explicite ne doit jamais
    faire taire une notification importante."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return True
    prefs = user.preferences_notifications or {}
    categorie_prefs = prefs.get(categorie)
    if not isinstance(categorie_prefs, dict):
        return True
    valeur = categorie_prefs.get(canal)
    return True if valeur is None else bool(valeur)


def notifier(
    db: Session,
    *,
    user_id: int,
    type: str,
    titre: str,
    message: str,
    lien: str | None = None,
    cle_dedup: str | None = None,
    categorie: str | None = None,
    email_fn: Callable[[], None] | None = None,
) -> Notification | None:
    """Retourne None (sans rien créer) si `cle_dedup` correspond à une
    notification déjà émise — c'est ce que testent les scénarios
    anti-duplication (§13/§20)."""
    if cle_dedup and db.query(Notification).filter(Notification.cle_dedup == cle_dedup).first():
        return None

    notification = Notification(
        user_id=user_id, type=type, titre=titre, message=message, lien=lien, cle_dedup=cle_dedup
    )
    db.add(notification)
    db.commit()
    db.refresh(notification)

    if email_fn and categorie and _preference_active(db, user_id, categorie, "email"):
        try:
            email_fn()
        except Exception:
            # Un e-mail qui échoue ne doit jamais faire perdre la
            # notification in-app déjà enregistrée (même convention que
            # recu_service._envoyer_email).
            pass

    return notification


def marquer_lu(db: Session, notification: Notification, lu: bool = True) -> Notification:
    notification.lu = lu
    db.commit()
    db.refresh(notification)
    return notification


def marquer_toutes_lues(db: Session, user_id: int) -> int:
    nb = (
        db.query(Notification)
        .filter(Notification.user_id == user_id, Notification.lu.is_(False))
        .update({"lu": True})
    )
    db.commit()
    return nb
