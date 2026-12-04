"""Saves marked answers and final results to Supabase with the service role key.

Students cannot write attempts or scores themselves (the database only lets this server do it), so
every mark a teacher or student sees comes from here. The student is known from their Supabase
sign-in (core/auth.py), so each row is saved under the right account."""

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


def save_start(session, chapters: list[int], topics: list[str]) -> None:
    """Creates the attempt row for the signed-in student. Runs right after /viva/start answers."""
    conf = supabase_conf()
    if not conf:
        return
    url, key = conf
    _with_retries("start_save_failed", session.session_id, lambda: requests.post(
        f"{url}/rest/v1/viva_sessions",
        params={"on_conflict": "session_id"},
        json={
            "user_id": session.user_id,
            "session_id": session.session_id,
            "chapters": chapters,
            "topics": topics,
            "total_questions": len(session.questions),
        },
        headers={**rest_headers(key), "Prefer": "resolution=ignore-duplicates,return=minimal"},
        timeout=10,
    ))


def save_answer(session, record: dict) -> None:
    """Upserts one marked answer (after its follow-up, if any). Runs after the response is sent."""
    conf = supabase_conf()
    if not conf:
        return
    url, key = conf
    row = {
        "user_id": session.user_id,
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
