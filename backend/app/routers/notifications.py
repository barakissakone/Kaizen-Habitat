"""Cahier des charges §15 + Notifications & Automatisations §2/§11/§14/§17 :
notifications in-app (liste filtrable, marquer lu/non lu, tout marquer lu) et
préférences app/email par catégorie. Toujours scopées à l'utilisateur
connecté — jamais d'accès par simple ID (IDOR : 404, jamais 403)."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.notification import Notification
from app.models.user import User
from app.schemas.notification import (
    NotificationOut,
    NotificationPreferencesOut,
    NotificationPreferencesUpdate,
    StatutFiltre,
)
from app.services import notification_service

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=list[NotificationOut])
def lister_mes_notifications(
    statut: StatutFiltre = "tous",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if statut == "non_lues":
        query = query.filter(Notification.lu.is_(False))
    elif statut == "lues":
        query = query.filter(Notification.lu.is_(True))
    return query.order_by(Notification.date_creation.desc()).all()


def _get_notification_accessible(db: Session, notification_id: int, current_user: User) -> Notification:
    notification = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notification:
        raise HTTPException(status_code=404, detail="Notification introuvable.")
    return notification


@router.post("/{notification_id}/lu", response_model=NotificationOut)
def marquer_comme_lu(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notification = _get_notification_accessible(db, notification_id, current_user)
    return notification_service.marquer_lu(db, notification, lu=True)


@router.post("/{notification_id}/non-lu", response_model=NotificationOut)
def marquer_comme_non_lu(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notification = _get_notification_accessible(db, notification_id, current_user)
    return notification_service.marquer_lu(db, notification, lu=False)


@router.post("/lu-toutes")
def marquer_toutes_comme_lues(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    nb = notification_service.marquer_toutes_lues(db, current_user.id)
    return {"nb_marquees": nb}


@router.get("/preferences", response_model=NotificationPreferencesOut)
def obtenir_mes_preferences(current_user: User = Depends(get_current_user)):
    return NotificationPreferencesOut(**(current_user.preferences_notifications or {}))


@router.put("/preferences", response_model=NotificationPreferencesOut)
def modifier_mes_preferences(
    payload: NotificationPreferencesUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    actuelles = NotificationPreferencesOut(**(current_user.preferences_notifications or {})).model_dump()
    changements = payload.model_dump(exclude_unset=True, exclude_none=True)
    actuelles.update(changements)
    current_user.preferences_notifications = actuelles
    db.commit()
    db.refresh(current_user)
    return NotificationPreferencesOut(**current_user.preferences_notifications)
