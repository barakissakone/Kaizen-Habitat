"""Rate limiting simple (fenêtre fixe, Redis) pour les endpoints sensibles (§25)."""
import redis
from fastapi import HTTPException, status

from app.redis_client import redis_client


def enforce_rate_limit(key: str, max_attempts: int, window_seconds: int) -> None:
    """
    Lève 429 si `key` a dépassé `max_attempts` dans la fenêtre `window_seconds`.
    Fail-open si Redis est indisponible : on ne bloque jamais l'authentification
    à cause d'une panne d'infrastructure annexe.
    """
    full_key = f"ratelimit:{key}"
    try:
        attempts = redis_client.incr(full_key)
        if attempts == 1:
            redis_client.expire(full_key, window_seconds)
    except redis.RedisError:
        return

    if attempts > max_attempts:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Trop de tentatives. Réessayez plus tard.",
        )
