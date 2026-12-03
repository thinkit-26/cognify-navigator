import os

import core.results as results
from services.session_manager import VivaSession


class Resp:
    def __init__(self, data=None, status=200):
        self.data, self.status_code = data, status

    def json(self):
        return self.data

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")


def setup(monkeypatch, calls, fail_posts=0):
    monkeypatch.setenv("SUPABASE_URL", "http://db")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service")
    monkeypatch.setattr(results.time, "sleep", lambda s: None)
    left = {"fail": fail_posts}

    def post(url, params, json, headers, timeout):
        calls.append(("POST", url, json))
        if left["fail"]:
            left["fail"] -= 1
            return Resp(status=503)
        return Resp()

    def patch(url, params, json, headers, timeout):
        calls.append(("PATCH", url, params, json))
        return Resp()

    monkeypatch.setattr(results.requests, "post", post)
    monkeypatch.setattr(results.requests, "patch", patch)


RECORD = {"question_id": 7, "question_number": 2, "question": "Q", "topic": "T", "chapter": "C",
          "student_answer": "A", "status": "partially_correct", "score": 5, "feedback": "F", "grader": "llm",
          "follow_up": "Why?", "follow_up_answer": "", "score_before_follow_up": None}


def _session():
    s = VivaSession([{"id": 1}])
    s.user_id = "student-1"
    return s


def test_start_creates_the_attempt_for_the_student(monkeypatch):
    calls = []
    setup(monkeypatch, calls)
    s = _session()
    results.save_start(s, [1], ["T"])
    (_, url, row), = calls
    assert url.endswith("/viva_sessions") and row["user_id"] == "student-1" and row["total_questions"] == 1


def test_answer_saved_with_marks_and_retried(monkeypatch):
    calls = []
    setup(monkeypatch, calls, fail_posts=1)
    results.save_answer(_session(), RECORD)
    assert len(calls) == 2  # one retry after a 503
    row = calls[-1][2]
    assert row["user_id"] == "student-1" and row["score"] == 5 and row["is_correct"] is False
    assert row["follow_up_question"] == "Why?" and row["question_number"] == 2


def test_result_marks_attempt_completed(monkeypatch):
    calls = []
    setup(monkeypatch, calls)
    s = VivaSession([])
    results.save_result(s, {"overall_score": 75, "correct_count": 3, "total_questions": 4, "overall_feedback": "Good"})
    (_, _, params, body), = calls
    assert params == {"session_id": f"eq.{s.session_id}"}
    assert body["status"] == "completed" and body["overall_score"] == 75


def test_no_supabase_configured_is_a_no_op(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.setattr(results.requests, "post", lambda *a, **k: (_ for _ in ()).throw(AssertionError("called")))
    results.save_answer(VivaSession([]), RECORD)
