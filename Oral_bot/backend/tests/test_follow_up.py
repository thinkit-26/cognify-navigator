import os

os.environ.pop("GEMINI_API_KEY", None)  # keyword grader only

from services.grader import (
    CORRECT, GENERIC_FOLLOW_UP, INCORRECT, PARTIAL, keyword_grade, keywords, safe_follow_up, tokens,
)
from services.session_manager import VivaSession

Q = "What is a balanced chemical equation?"
KEY = "A balanced chemical equation has an equal number of atoms of each element on both the reactant and product sides."


def test_tokens_keep_hindi_vowel_signs():
    assert tokens("प्रकाश-संश्लेषण!") == ["प्रकाश", "संश्लेषण"]


def test_keywords_skip_question_words_and_marking_notes():
    ks = keywords("Sun and gas (any two) give heat", "What gives heat?")
    assert "sun" in ks and "gas" in ks and "any" not in ks and "heat" not in ks


def test_whole_words_only():
    # "ant" must not match "important"
    assert keyword_grade("Name an insect.", "ant", "this is an important thing")["status"] == INCORRECT


def test_short_answer_is_incorrect():
    assert keyword_grade(Q, KEY, "atoms equal")["status"] == INCORRECT


def test_full_sentence_answer_is_correct():
    answer = "It is an equation where the number of atoms of each element is equal on the reactant side and the product side."
    assert keyword_grade(Q, KEY, answer)["status"] == CORRECT


def test_recited_keyword_list_gets_partial_at_most():
    assert keyword_grade(Q, KEY, "equal number atoms element reactant product sides")["status"] == PARTIAL


def test_follow_up_leaking_the_key_is_replaced():
    said = "it has the same atoms"
    assert safe_follow_up("Where are the reactant atoms?", Q, KEY, said) == GENERIC_FOLLOW_UP
    assert safe_follow_up("Why must the atoms stay the same?", Q, KEY, said) == "Why must the atoms stay the same?"
    assert safe_follow_up("", Q, KEY, said) == GENERIC_FOLLOW_UP
    # "tell" is in this key, but it is an asking word, not part of the answer
    assert safe_follow_up("Can you tell me why?", Q, KEY + " It does not tell us.", said) == "Can you tell me why?"


def _session():
    s = VivaSession([
        {"id": 1, "question": Q, "answer": KEY, "topic": "T", "chapter": "C", "chapter_no": 1, "diagram_required": False},
        {"id": 2, "question": "Q2", "answer": "A2", "topic": "T", "chapter": "C", "chapter_no": 1, "diagram_required": False},
    ])
    s.user_id = "student-1"
    return s


def _client(as_user="student-1"):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from api.viva import router
    from core.auth import current_student

    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[current_student] = lambda: as_user
    return TestClient(app)


def partial(*_):
    return {"status": PARTIAL, "score": 5, "feedback": "first", "grader": "llm", "follow_up": "Why?"}


def test_follow_up_holds_the_question_and_mark_only_goes_up():
    s = _session()
    assert s.submit_answer("half answer", partial) == "Why?"
    assert s.current_index == 0 and s.answers == []

    s.submit_follow_up("worse reply", lambda *a: {"status": INCORRECT, "score": 0, "feedback": "x", "grader": "llm"})
    a = s.answers[0]
    assert (a["score"], a["feedback"], a["follow_up_answer"]) == (5, "first", "worse reply")
    assert "score_before_follow_up" not in a and s.current_index == 1


def test_better_reply_raises_the_mark_and_keeps_the_old_one():
    s = _session()
    s.submit_answer("half answer", partial)
    s.submit_follow_up("good reply", lambda *a: {"status": CORRECT, "score": 10, "feedback": "y", "grader": "llm"})
    a = s.answers[0]
    assert (a["score"], a["status"], a["score_before_follow_up"]) == (10, CORRECT, 5)


def test_empty_reply_keeps_first_mark_without_grading():
    s = _session()
    s.submit_answer("half answer", partial)
    s.submit_follow_up("  ", lambda *a: (_ for _ in ()).throw(AssertionError("graded")))
    assert s.answers[0]["score"] == 5


def test_api_follow_up_flow():
    from services.session_manager import session_manager

    s = _session()
    session_manager.sessions[s.session_id] = s
    c = _client()
    sid = s.session_id

    # Another signed-in student cannot touch this viva.
    other = _client("student-2")
    assert other.get(f"/viva/question/{sid}").status_code == 404
    assert other.post("/viva/answer", json={"session_id": sid, "question_id": 1, "answer": "x"}).status_code == 404

    assert c.post("/viva/follow-up", json={"session_id": sid, "question_id": 1, "reply": "x"}).status_code == 409

    r = c.post("/viva/answer", json={"session_id": sid, "question_id": 1,
                                     "answer": "equal number atoms element reactant product sides"}).json()
    assert r["status"] == "follow_up" and r["follow_up"] == GENERIC_FOLLOW_UP
    # A repeat of the first answer is refused; the page reloads and is asked the follow-up again.
    assert c.post("/viva/answer", json={"session_id": sid, "question_id": 1, "answer": "again"}).status_code == 409
    assert c.get(f"/viva/question/{sid}").json()["follow_up"] == GENERIC_FOLLOW_UP

    reply = "the number of atoms of each element is the same on the reactant side and the product side"
    r = c.post("/viva/follow-up", json={"session_id": sid, "question_id": 1, "reply": reply}).json()
    assert r["status"] == "running" and r["next_question"]["id"] == 2 and "answer" not in r["next_question"]
    assert s.answers[0]["score_before_follow_up"] == 5 and s.answers[0]["score"] == 10

    assert c.post("/viva/follow-up", json={"session_id": sid, "question_id": 1, "reply": reply}).status_code == 409
    assert c.post("/viva/answer", json={"session_id": sid, "question_id": 2, "answer": ""}).json()["status"] == "completed"
    ev = c.get(f"/viva/evaluation/{sid}").json()["evaluation"]
    assert (ev["overall_score"], ev["correct_count"], ev["questions"][0]["follow_up"]) == (50, 1, GENERIC_FOLLOW_UP)


def test_older_pages_without_question_id_never_get_a_follow_up():
    from services.session_manager import session_manager

    s = _session()
    session_manager.sessions[s.session_id] = s
    r = _client().post("/viva/answer", json={"session_id": s.session_id,
                                                   "answer": "equal number atoms element reactant product sides"}).json()
    assert r["status"] == "running" and r["next_question"]["id"] == 2
    assert s.answers[0]["status"] == "partially_correct" and s.pending is None
