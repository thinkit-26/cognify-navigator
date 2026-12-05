// Marking rules that need no AI (ported from the old Python backend): the keyword grader used when
// Gemini fails or has no key, the follow-up leak check, and how a verdict turns into points.

export type Verdict = "correct" | "partially_correct" | "incorrect";

// The verdict sets the points, never the model's own number.
export const POINTS: Record<Verdict, number> = { correct: 10, partially_correct: 5, incorrect: 0 };

export const GENERIC_FOLLOW_UP = "You're on the right track. Can you tell me a bit more, and say why?";

const STOP_WORDS = new Set(
  `a an the is are was were be been being am of to in on at by for with from as and or but not no
  it its this that these those there their they them he she his her we our you your i me my
  which who whom whose what when where why how than then so such also too very can could will would
  shall should may might must do does did done has have had having into onto over under about
  between through during before after above below up down out off again further once here all any
  both each few more most other some own same only just like e g eg ie etc`.split(/\s+/),
);

// Words that make an answer read like sentences rather than a recited list of terms.
const CONNECTORS = new Set([...STOP_WORDS, "because", "therefore", "hence", "thus", "since", "while", "if", "whereas"]);

const EXPLAINERS = ["because", "therefore", "so that", "due to", "which means", "this is why", "as a result", "hence", "since"];

// Marking notes in an answer key, not subject words: "(any two)", "(2 marks)", "e.g.".
const KEY_NOTES = new Set(["eg", "example", "examples", "ans", "answer"]);
const NOTE_RE = /\((?:any|\d+\s*marks?|marks?)[^)]*\)/gi;

// Everyday asking words a follow-up needs; finding one in the answer key is not a leak.
const ASKING_WORDS = new Set([
  "tell", "explain", "say", "describe", "think", "mean", "happen", "give", "example", "know", "show",
  "little", "bit", "more", "right", "track", "said", "answer", "idea", "part", "word", "own",
]);

// Plural and singular count as the same word ("reactions" / "reaction").
const stem = (w: string) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** Lower-case words. Punctuation and symbols become spaces; letters, digits and combining marks
 *  stay, so Hindi vowel signs are not deleted. */
export function tokens(text: string): string[] {
  return (text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .split(" ")
    .filter(Boolean)
    .map(stem);
}

/** Subject words from the expected answer, minus words the question already says (unless that
 *  leaves nothing). Short subject words (sun, gas) are kept. */
export function keywords(expected: string, question = ""): string[] {
  const asked = new Set(tokens(question));
  const seen: string[] = [];
  for (const w of tokens((expected ?? "").replace(NOTE_RE, " "))) {
    if (STOP_WORDS.has(w) || KEY_NOTES.has(w) || w.length < 2 || seen.includes(w)) continue;
    seen.push(w);
  }
  const kept = seen.filter((w) => !asked.has(w));
  return kept.length ? kept : seen;
}

export function keywordGrade(question: string, expected: string, answer: string): { status: Verdict; feedback: string } {
  const words = tokens(answer);
  if (words.length < 3) return { status: "incorrect", feedback: "Not quite this time. Let's keep going." };

  const said = new Set(words);
  const keys = keywords(expected, question);
  const matched = keys.filter((k) => said.has(k));
  const coverage = keys.length ? matched.length / keys.length : 0;
  const lower = (answer ?? "").toLowerCase();
  const score = 0.85 * coverage + (EXPLAINERS.some((p) => lower.includes(p)) ? 0.15 : 0);
  const sentenceLike = words.filter((w) => CONNECTORS.has(w)).length / words.length >= 0.2;
  const terms = matched.slice(0, 3).join(", ");

  if (score >= 0.6 && sentenceLike) {
    return { status: "correct", feedback: `Well done! That's right, and you explained ${terms} clearly.` };
  }
  if (score >= 0.25) {
    // includes a recited list of the right terms
    return {
      status: "partially_correct",
      feedback: terms
        ? `Good start. You mentioned ${terms}, but the answer needed a little more.`
        : "Good start, but the answer needed a little more.",
    };
  }
  return { status: "incorrect", feedback: "Not quite this time. Let's keep going." };
}

/** A follow-up must not hand the student the answer: if it uses a word from the answer key that the
 *  student did not say and the question does not contain, the generic one is used instead. */
export function safeFollowUp(followUp: string | null | undefined, question: string, expected: string, answer: string): string {
  const text = (followUp ?? "").trim();
  if (!text || text.split(/\s+/).length > 25) return GENERIC_FOLLOW_UP;
  const keyWords = new Set([
    ...keywords(expected, question),
    ...tokens(expected).filter((w) => !STOP_WORDS.has(w) && w.length >= 3),
  ]);
  const allowed = new Set([...tokens(answer), ...tokens(question)]);
  const leaked = tokens(text).some((w) => keyWords.has(w) && !allowed.has(w) && !ASKING_WORDS.has(w));
  return leaked ? GENERIC_FOLLOW_UP : text;
}

// Words that set a question up rather than name its subject.
const QUESTION_WORDS = new Set(["explain", "following", "terms", "term", "example", "examples", "give", "describe", "state", "write", "name", "define", "kept"]);

/** Subject words from a question (4+ letters, distinct, at most 30), sent to speech-to-text as
 *  spelling hints. Deepgram allows 500 tokens of key terms per request. */
export function keyTerms(question: string): string[] {
  const out = new Set<string>();
  for (const w of (question ?? "").toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []) {
    if (!STOP_WORDS.has(w) && !QUESTION_WORDS.has(w)) out.add(w);
  }
  return [...out].slice(0, 30);
}
