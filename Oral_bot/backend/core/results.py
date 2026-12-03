"""Saves marked answers and final results to Supabase with the service role key.

Students cannot write scores themselves (the database only lets this server do it), so every mark a
teacher or student sees comes from here. The browser still creates the viva_sessions row when the
viva starts, which ties the backend session id to the signed-in student."""

import logging
import time
from datetime import datetime, timezone

import requests

from core.logging import get_logger, log_event, redact
from core.supabase import rest_headers, supabase_conf

log = get_logger("results")

ATTEMPTS = 3


def _with_retries(event: str, session_id: str, call) -> bool:
    for attempt in range(1, ATTEMPTS + 1):
        try:
            response = call()
            response.raise_for_status()
            return True
        except Exception as e:
            log_event(log, event, level=logging.WARNING if attempt < ATTEMPTS else logging.ERROR,
                      session_id=session_id, attempt=attempt, error=redact(str(e)))
            if attempt < ATTEMPTS:
                time.sleep(attempt)
    return False


def _owner(url: str, key: str, session) -> str | None:
    """The student who started this viva, from the row their browser created. Cached on the session."""
    if session.user_id:
        return session.user_id
    for attempt in range(ATTEMPTS):
        try:
            response = requests.get(
                f"{url}/rest/v1/viva_sessions",
                params={"select": "user_id", "session_id": f"eq.{session.session_id}"},
                headers=rest_headers(key),
                timeout=10,
            )
            response.raise_for_status()
            rows = response.json()
            if rows:
                session.user_id = rows[0]["user_id"]
                return session.user_id
        except Exception as e:
            log_event(log, "owner_lookup_failed", level=logging.WARNING, session_id=session.session_id, error=redact(str(e)))
        time.sleep(attempt + 1)  # the browser's insert may still be on its way
    log_event(log, "owner_missing", level=logging.ERROR, session_id=session.session_id)
    return None


def save_answer(session, record: dict) -> None:
    """Upserts one marked answer (after its follow-up, if any). Runs after the response is sent."""
    conf = supabase_conf()
    if not conf:
        return
    url, key = conf
    user_id = _owner(url, key, session)
    if not user_id:
        return
    row = {
        "user_id": user_id,
        "session_id": session.session_id,
        "question_id": record["question_id"],
        "question_number": record["question_number"],
        "question": record["question"],
        "topic": record["topic"],
        "chapter": record.get("chapter"),
        "student_answer": record["student_answer"],
        "score": record["score"],
        "is_correct": record["status"] == "correct",
        "feedback": record["feedback"],
        "grader": record["grader"],
        "follow_up_question": record.get("follow_up"),
        "follow_up_answer": record.get("follow_up_answer"),
        "score_before_follow_up": record.get("score_before_follow_up"),
    }
    _with_retries("answer_save_failed", session.session_id, lambda: requests.post(
        f"{url}/rest/v1/viva_answers",
        params={"on_conflict": "session_id,question_id"},
        json=row,
        headers={**rest_headers(key), "Prefer": "resolution=merge-duplicates,return=minimal"},
        timeout=10,
    ))


def save_result(session, evaluation: dict) -> None:
    """Marks the attempt completed with its score, computed here from the stored marks."""
    conf = supabase_conf()
    if not conf:
        return
    url, key = conf
    _with_retries("result_save_failed", session.session_id, lambda: requests.patch(
        f"{url}/rest/v1/viva_sessions",
        params={"session_id": f"eq.{session.session_id}"},
        json={
            "status": "completed",
            "overall_score": evaluation["overall_score"],
            "correct_count": evaluation["correct_count"],
            "total_questions": evaluation["total_questions"],
            "overall_feedback": evaluation["overall_feedback"],
            "completed_at": datetime.now(timezone.utc).isoformat(),
        },
        headers={**rest_headers(key), "Prefer": "return=minimal"},
        timeout=10,
    ))
