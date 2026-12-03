import logging
import time

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from core.loader import load_questions
from core.auth import current_student
from core.results import save_answer, save_result, save_start
from core.logging import get_logger, log_event, redact
from models.schemas import VivaRequest, AnswerRequest, FollowUpRequest
from services.session_manager import session_manager
from services.gemini_evaluator import (
    build_final_evaluation,
    grade_answer,
    grade_with_follow_up,
    summarise,
)

log = get_logger("viva")

router = APIRouter(
    prefix="/viva",
    tags=["Viva"],
)


def _run_evaluation(session_id: str) -> None:
    """
    Runs after the last answer's response has been sent. Every answer is already
    marked; this only writes the summary, so the page's "pending" poll is short.
    """
    session = session_manager.get_session(session_id)
    if session is None:
        log_event(
            log,
            "evaluation_session_missing",
            level=logging.WARNING,
            session_id=session_id,
        )
        return

    started = time.perf_counter()
    log_event(
        log,
        "evaluation_started",
        session_id=session_id,
        total_answers=len(session.answers),
    )

    try:
        final_eval = build_final_evaluation(session.answers, summarise(session.answers))
        session.set_evaluation(final_eval)
        save_result(session, final_eval)
        log_event(
            log,
            "evaluation_finished",
            session_id=session_id,
            elapsed_ms=round((time.perf_counter() - started) * 1000),
            overall_score=final_eval.get("overall_score"),
            total_questions=final_eval.get("total_questions"),
        )
    except Exception as e:
        session.set_evaluation({"error": f"Evaluation failed: {str(e)}"})
        log_event(
            log,
            "evaluation_failed",
            level=logging.ERROR,
            session_id=session_id,
            elapsed_ms=round((time.perf_counter() - started) * 1000),
            error_type=type(e).__name__,
            error=redact(str(e)),
        )


@router.post("/start")
def start_viva(request: VivaRequest, background_tasks: BackgroundTasks, user_id: str = Depends(current_student)):

    questions = load_questions()

    session = session_manager.create_session(
        questions,
        request.chapters,
        request.topics,
        question_count=request.question_count,
    )

    if not session.questions:
        log_event(
            log,
            "session_empty",
            level=logging.WARNING,
            chapters=request.chapters,
            topics=request.topics,
        )
        raise HTTPException(
            status_code=400,
            detail="No questions are available for the selected topics.",
        )

    # The viva belongs to the signed-in student; only they can answer it or see its result.
    session.user_id = user_id
    background_tasks.add_task(save_start, session, request.chapters, request.topics)

    selected_topics = sorted({q["topic"] for q in session.questions})
    selected_concepts = len({q.get("concept") or q["id"] for q in session.questions})
    missing_topics = sorted(set(request.topics) - set(selected_topics))

    log_event(
        log,
        "session_created",
        session_id=session.session_id,
        chapters=len(request.chapters),
        topics=len(request.topics),
        total_questions=len(session.questions),
        selected_topics=len(selected_topics),
        selected_concepts=selected_concepts,
        missing_topics=missing_topics,
    )

    if missing_topics:
        log_event(
            log,
            "session_topics_missing",
            level=logging.WARNING,
            session_id=session.session_id,
            missing_topics=missing_topics,
        )

    return {
        "session_id": session.session_id,
        "total_questions": len(session.questions),
        "status": session.status
    }


@router.get("/question/{session_id}")
def get_question(session_id: str, user_id: str = Depends(current_student)):

    session = _session_or_404(session_id, user_id)

    if session.is_completed():
        return {"status": "completed"}

    question = session.get_current_question()

    return {
        "question_number": session.current_index + 1,
        "total_questions": len(session.questions),
        "question": question,
        # Set when the page lost the follow-up response and reloads: ask it again.
        "follow_up": session.pending["follow_up"] if session.pending else None,
    }


def _next_step(session, session_id: str, background_tasks: BackgroundTasks) -> dict:
    # The question just finished (with its follow-up, if any): store its mark. Runs before the
    # end-of-viva task below, which BackgroundTasks keeps in order.
    background_tasks.add_task(save_answer, session, session.answers[-1])

    if session.is_completed():
        log_event(
            log,
            "session_completed",
            session_id=session_id,
            total_answers=len(session.answers),
        )
        # Handled after the response is sent — see _run_evaluation.
        background_tasks.add_task(_run_evaluation, session_id)

        return {
            "status": "completed",
            "total_answers": len(session.answers)
        }

    return {
        "status": "running",
        "next_question": session.get_current_question(),
        "question_number": session.current_index + 1,
        "total_questions": len(session.questions)
    }


def _without_follow_up(question: str, expected: str, answer: str) -> dict:
    return {**grade_answer(question, expected, answer), "follow_up": None}


def _session_or_404(session_id: str, user_id: str):
    session = session_manager.get_session(session_id)
    # Another student's viva looks the same as a missing one.
    if session is None or session.user_id != user_id:
        log_event(log, "answer_session_missing", level=logging.WARNING, session_id=session_id)
        raise HTTPException(status_code=404, detail="Session not found")
    return session


@router.post("/answer")
def submit_answer(request: AnswerRequest, background_tasks: BackgroundTasks, user_id: str = Depends(current_student)):

    session = _session_or_404(request.session_id, user_id)

    with session.lock:
        current = session.get_current_question()
        if (
            current is None
            or session.pending is not None
            or (request.question_id is not None and request.question_id != current["id"])
        ):
            # Already answered (a retry or a double click): the page moves on to the current state.
            raise HTTPException(status_code=409, detail="This question was already answered.")

        # Only pages that send question_id know how to ask a follow-up; older pages get none.
        grade = grade_answer if request.question_id is not None else _without_follow_up
        follow_up = session.submit_answer(request.answer, grade)
        mark = session.pending or session.answers[-1]
        log_event(
            log,
            "answer_marked",
            session_id=request.session_id,
            question_id=current["id"],
            status=mark["status"],
            grader=mark["grader"],
            follow_up=follow_up is not None,
        )

        if follow_up:
            return {
                "status": "follow_up",
                "follow_up": follow_up,
                "question_id": current["id"],
                "question_number": session.current_index + 1,
                "total_questions": len(session.questions),
            }

        return _next_step(session, request.session_id, background_tasks)


@router.post("/follow-up")
def submit_follow_up(request: FollowUpRequest, background_tasks: BackgroundTasks, user_id: str = Depends(current_student)):

    session = _session_or_404(request.session_id, user_id)

    with session.lock:
        # Only a reply to the follow-up this server offered, once.
        if session.pending is None or session.pending["question_id"] != request.question_id:
            raise HTTPException(status_code=409, detail="No follow-up is waiting for this question.")

        session.submit_follow_up(request.reply, grade_with_follow_up)
        mark = session.answers[-1]
        log_event(
            log,
            "follow_up_marked",
            session_id=request.session_id,
            question_id=request.question_id,
            status=mark["status"],
            raised=mark.get("score_before_follow_up") is not None,
        )

        return _next_step(session, request.session_id, background_tasks)


@router.get("/evaluation/{session_id}")
def get_evaluation(session_id: str, user_id: str = Depends(current_student)):
    # Polled every 2s by the frontend, so deliberately not logged.

    session = _session_or_404(session_id, user_id)

    if session.evaluation is None:
        return {"status": "pending"}

    return {
        "status": "ready",
        "evaluation": session.evaluation
    }
