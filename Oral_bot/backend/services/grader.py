"""Marking rules that need no AI: the keyword grader (fallback when Gemini fails or has no key),
the follow-up leak check, and how a verdict turns into points."""

from __future__ import annotations

import re
import unicodedata

CORRECT = "correct"
PARTIAL = "partially_correct"
INCORRECT = "incorrect"

# The verdict sets the points, never the model's own number.
POINTS = {CORRECT: 10, PARTIAL: 5, INCORRECT: 0}

GENERIC_FOLLOW_UP = "You're on the right track. Can you tell me a bit more, and say why?"

STOP_WORDS = set(
    """a an the is are was were be been being am of to in on at by for with from as and or but not no
    it its this that these those there their they them he she his her we our you your i me my
    which who whom whose what when where why how than then so such also too very can could will would
    shall should may might must do does did done has have had having into onto over under about
    between through during before after above below up down out off again further once here all any
    both each few more most other some own same only just like e g eg ie etc i.e""".split()
)

# Words that make an answer read like sentences rather than a recited list of terms.
CONNECTORS = STOP_WORDS | {"because", "therefore", "hence", "thus", "since", "while", "if", "whereas"}

EXPLAINERS = ("because", "therefore", "so that", "due to", "which means", "this is why", "as a result", "hence", "since")

# Marking notes in an answer key, not subject words: "(any two)", "(2 marks)", "e.g.".
KEY_NOTES = {"eg", "example", "examples", "ans", "answer"}
NOTE_RE = re.compile(r"\((?:any|\d+\s*marks?|marks?)[^)]*\)", re.IGNORECASE)


def _stem(word: str) -> str:
    # Plural and singular count as the same word ("reactions" / "reaction").
    return word[:-1] if len(word) > 3 and word.endswith("s") and not word.endswith("ss") else word


def tokens(text: str) -> list[str]:
    """Lower-case words. Punctuation and symbols become spaces; letters, digits and combining
    marks stay, so Hindi vowel signs are not deleted the way [^\\w\\s] would."""
    cleaned = "".join(
        ch if unicodedata.category(ch)[0] in "LNM" else " " for ch in (text or "").lower()
    )
    return [_stem(w) for w in cleaned.split()]


def keywords(expected: str, question: str = "") -> list[str]:
    """Subject words from the expected answer. Words the question already says are left out, so
    repeating the question earns nothing; short subject words (sun, gas) are kept."""
    asked = set(tokens(question))
    seen: list[str] = []
    for w in tokens(NOTE_RE.sub(" ", expected or "")):
        if w in STOP_WORDS or w in KEY_NOTES or len(w) < 2 or w in seen:
            continue
        seen.append(w)
    kept = [w for w in seen if w not in asked]
    return kept or seen


def keyword_grade(question: str, expected: str, answer: str) -> dict:
    words = tokens(answer)
    if len(words) < 3:
        return {"status": INCORRECT, "feedback": "Not quite this time. Let's keep going.", "matched": []}

    said = set(words)
    keys = keywords(expected, question)
    matched = [k for k in keys if k in said]
    coverage = len(matched) / len(keys) if keys else 0.0
    lower = (answer or "").lower()
    explains = any(p in lower for p in EXPLAINERS)
    score = 0.85 * coverage + (0.15 if explains else 0.0)
    sentence_like = sum(w in CONNECTORS for w in words) / len(words) >= 0.2

    terms = ", ".join(matched[:3])
    if score >= 0.6 and sentence_like:
        status = CORRECT
        feedback = f"Well done! That's right, and you explained {terms} clearly."
    elif score >= 0.25:  # includes a recited list of the right terms
        status = PARTIAL
        feedback = (
            f"Good start. You mentioned {terms}, but the answer needed a little more."
            if terms
            else "Good start, but the answer needed a little more."
        )
    else:
        status = INCORRECT
        feedback = "Not quite this time. Let's keep going."
    return {"status": status, "feedback": feedback, "matched": matched}


# Everyday asking words a follow-up needs; finding one in the answer key is not a leak.
ASKING_WORDS = {
    "tell", "explain", "say", "describe", "think", "mean", "happen", "give", "example", "know", "show",
    "little", "bit", "more", "right", "track", "said", "answer", "idea", "part", "word", "own",
}


def safe_follow_up(follow_up: str | None, question: str, expected: str, answer: str) -> str:
    """The follow-up must not hand the student the answer: if it uses any word from the answer key
    that the student did not say and the question does not contain, use the generic one instead."""
    text = (follow_up or "").strip()
    if not text or len(text.split()) > 25:
        return GENERIC_FOLLOW_UP
    key_words = set(keywords(expected, question)) | {
        w for w in tokens(expected) if w not in STOP_WORDS and len(w) >= 3
    }
    allowed = set(tokens(answer)) | set(tokens(question))
    leaked = [w for w in tokens(text) if w in key_words and w not in allowed and w not in ASKING_WORDS]
    return GENERIC_FOLLOW_UP if leaked else text
