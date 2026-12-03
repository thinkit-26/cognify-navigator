"""Who is calling: the student's own Supabase sign-in (Google or email), checked with Supabase.

The browser sends its Supabase access token as "Authorization: Bearer <token>". Supabase confirms it
and says which user it belongs to; the answer is cached for a few minutes so a viva does not ask
Supabase on every request. No shared secret with the website is needed."""

import logging
import threading
import time

import requests
from fastapi import Header, HTTPException

from core.logging import get_logger, log_event, redact
from core.supabase import supabase_conf

log = get_logger("auth")

CACHE_SECONDS = 300
MAX_CACHED = 5000
_cache: dict[str, tuple[str, float]] = {}
_lock = threading.Lock()


def _ask_supabase(token: str) -> str | None:
    conf = supabase_conf()
    if not conf:  # main.py refuses to start without it; this only guards other entry points
        raise HTTPException(status_code=503, detail="Sign-in checks are not configured.")
    url, key = conf
    try:
        response = requests.get(
            f"{url}/auth/v1/user",
            headers={"apikey": key, "Authorization": f"Bearer {token}"},
            timeout=10,
        )
    except requests.RequestException as e:
        log_event(log, "auth_check_failed", level=logging.ERROR, error=redact(str(e)))
        raise HTTPException(status_code=503, detail="Could not check your sign-in. Try again.")
    if response.status_code != 200:
        return None
    return response.json().get("id")


def user_for_token(token: str) -> str | None:
    now = time.monotonic()
    with _lock:
        hit = _cache.get(token)
    if hit and hit[1] > now:
        return hit[0]

    user_id = _ask_supabase(token)
    if user_id:
        with _lock:
            if len(_cache) >= MAX_CACHED:
                _cache.clear()  # shortcut: drop everything rather than track ages; fine at school scale
            _cache[token] = (user_id, now + CACHE_SECONDS)
    return user_id


def current_student(authorization: str = Header(default="")) -> str:
    """FastAPI dependency: the signed-in user's id, or 401."""
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 4096:
        raise HTTPException(status_code=401, detail="Sign in to use the viva.")
    user_id = user_for_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Your sign-in has expired. Sign in again.")
    return user_id
