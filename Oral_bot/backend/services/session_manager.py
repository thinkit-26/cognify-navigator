import threading
from uuid import uuid4
from datetime import datetime

from services.question_selector import select_questions


class VivaSession:

    def __init__(self, questions):

        self.session_id = str(uuid4())

        self.questions = questions

        self.current_index = 0

        self.answers = []

        self.started_at = datetime.now()

        self.status = "running"

        self.evaluation = None

        # The marked first answer while its one follow-up question waits for a reply.
        self.pending = None

        # The Supabase user who started this viva, looked up once when the first answer is saved.
        self.user_id = None

        # One answer at a time per sitting, so a double click cannot record a question twice.
        self.lock = threading.Lock()

    def get_current_question(self):

        if self.current_index >= len(self.questions):
            return None

        q = self.questions[self.current_index]

        # Never expose the answer to frontend
        return {
            "id": q["id"],
            "chapter": q["chapter"],
            "chapter_no": q["chapter_no"],
            "topic": q["topic"],
            "question": q["question"],
            "diagram_required": q["diagram_required"]
        }

    def submit_answer(self, answer, grade):
        """Records the marked answer. Returns the follow-up question to ask, or None after moving on."""

        question = self.questions[self.current_index]
        mark = grade(question["question"], question["answer"], answer)

        record = {
            "question_id": question["id"],
            "question": question["question"],
            "topic": question["topic"],
            "chapter": question.get("chapter"),
            "question_number": self.current_index + 1,
            "correct_answer": question["answer"],
            "student_answer": answer,
            "status": mark["status"],
            "score": mark["score"],
            "feedback": mark["feedback"],
            "grader": mark["grader"],
        }

        if mark.get("follow_up"):
            # Not advanced yet: the reply to this follow-up still belongs to the same question.
            self.pending = {**record, "follow_up": mark["follow_up"]}
            return mark["follow_up"]

        self._record(record)
        return None

    def submit_follow_up(self, reply, grade_combined):
        """Marks the first answer and the reply together. The mark can only go up."""

        first = self.pending
        self.pending = None
        record = {**first, "follow_up_answer": reply}

        if reply.strip():
            mark = grade_combined(first["question"], first["correct_answer"],
                                  first["student_answer"], first["follow_up"], reply)
            if mark["score"] > first["score"]:
                record.update(
                    status=mark["status"],
                    score=mark["score"],
                    feedback=mark["feedback"],
                    grader=mark["grader"],
                    score_before_follow_up=first["score"],
                )

        self._record(record)

    def _record(self, record):

        self.answers.append(record)

        self.current_index += 1

        if self.current_index >= len(self.questions):
            self.status = "completed"

    def is_completed(self):
        return self.status == "completed"

    def set_evaluation(self, evaluation):
        self.evaluation = evaluation


class SessionManager:

    def __init__(self):

        self.sessions = {}

    def create_session(self, all_questions, chapters, topics, question_count=None):
        """Build a balanced, concept-unique question set for this attempt."""

        selected = select_questions(
            all_questions,
            chapters,
            topics,
            limit=question_count,
        )

        session = VivaSession(selected)

        # An empty selection is invalid, so it is not kept around. The API
        # returns a clear 400 instead of handing back a session that cannot ask
        # a single question.
        if selected:
            self.sessions[session.session_id] = session

        return session

    def get_session(self, session_id):

        return self.sessions.get(session_id)


session_manager = SessionManager()