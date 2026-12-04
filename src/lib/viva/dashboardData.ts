import type { Tables } from "@/integrations/supabase/types";

// Pure maths for the Viva report dashboard. No React, no Supabase: everything here is a function of
// the rows, so it can be checked on its own.

export type Session = Tables<"viva_sessions">;
export type SlimAnswer = Pick<Tables<"viva_answers">, "id" | "session_id" | "user_id" | "topic" | "is_correct">;

export const PASS_MARK = 60;
export const WEAK_TOPIC_BELOW = 60;

const BAD: [number, number, number] = [209, 36, 47];
const MID: [number, number, number] = [154, 103, 0];
const GOOD: [number, number, number] = [26, 127, 55];

/** Red at 0, amber at 50, green at 100: the same anchors as the dashboard's colour tokens. */
export function scoreColor(pct: number): string {
  const s = Math.max(0, Math.min(100, pct));
  const [a, b, t] = s <= 50 ? [BAD, MID, s / 50] : [MID, GOOD, (s - 50) / 50];
  const c = [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/** Smooth, non-overshooting path through the points (monotone cubic, Fritsch-Carlson). */
export function monotonePath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M${pts[0].x},${pts[0].y}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    m.push((pts[i + 1].y - pts[i].y) / dx[i]);
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const h = Math.hypot(a, b);
    if (h > 3) {
      t[i] = (3 * a * m[i]) / h;
      t[i + 1] = (3 * b * m[i]) / h;
    }
  }
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const c1x = pts[i].x + dx[i] / 3;
    const c2x = pts[i + 1].x - dx[i] / 3;
    d += ` C${c1x},${pts[i].y + (t[i] * dx[i]) / 3} ${c2x},${pts[i + 1].y - (t[i + 1] * dx[i]) / 3} ${pts[i + 1].x},${pts[i + 1].y}`;
  }
  return d;
}

const doneSessions = (sessions: Session[]) =>
  sessions
    .filter((s) => s.status === "completed" && s.overall_score != null)
    .sort((a, b) => (a.completed_at ?? a.started_at).localeCompare(b.completed_at ?? b.started_at));

export interface TopicStat {
  topic: string;
  correct: number;
  total: number;
  accuracy: number;
  flagged: number; // vivas in which the student got this topic wrong at least once
}

export function topicStats(answers: SlimAnswer[], doneIds: Set<string>): TopicStat[] {
  const m = new Map<string, { correct: number; total: number; flagged: Set<string> }>();
  for (const a of answers) {
    if (!a.topic || a.is_correct == null || !doneIds.has(a.session_id)) continue;
    const e = m.get(a.topic) ?? { correct: 0, total: 0, flagged: new Set<string>() };
    e.total++;
    if (a.is_correct) e.correct++;
    else e.flagged.add(a.session_id);
    m.set(a.topic, e);
  }
  return [...m.entries()]
    .map(([topic, e]) => ({ topic, correct: e.correct, total: e.total, accuracy: (e.correct / e.total) * 100, flagged: e.flagged.size }))
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);
}

export interface StudentReport {
  done: Session[];
  scores: number[];
  count: number;
  avg: number;
  best: number;
  passed: number;
  /** label is the date; topic is what the viva covered. */
  trend: { id: string; label: string; topic: string; score: number }[];
  topics: TopicStat[];
  weak: TopicStat[]; // topics under the 75% threshold, weakest first
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function buildStudentReport(sessions: Session[], answers: SlimAnswer[]): StudentReport {
  const done = doneSessions(sessions);
  const scores = done.map((s) => Number(s.overall_score));
  const topics = topicStats(answers, new Set(done.map((s) => s.session_id)));
  return {
    done,
    scores,
    count: done.length,
    avg: scores.length ? scores.reduce((t, x) => t + x, 0) / scores.length : 0,
    best: scores.length ? Math.max(...scores) : 0,
    passed: scores.filter((x) => x >= PASS_MARK).length,
    trend: done.slice(-10).map((s) => ({
      id: s.session_id,
      label: shortDate(s.completed_at ?? s.started_at),
      topic: paperName(s),
      score: Number(s.overall_score),
    })),
    topics,
    weak: topics.filter((t) => t.accuracy < ACCURACY_THRESHOLD).slice(0, 12), // topics is already weakest first
  };
}

export const ACCURACY_THRESHOLD = 75;

/** "BEFORE OHM'S LAW" -> "Before Ohm's Law": topic names are stored in capitals. */
export const niceTopic = (t: string) => t.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

/** The paper a viva was on: its topics, else its chapters. */
export const paperName = (s: Pick<Session, "topics" | "chapters">) =>
  s.topics?.length ? s.topics.map(niceTopic).join(", ") : s.chapters?.length ? `Chapter ${s.chapters.join(", ")}` : "Viva";

const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * A short, honest diagnosis in 2-3 sentences: standing (vs the class when given), strength, weakness
 * below the threshold, trend, and one next step. `name` null means the reader is the student.
 * `classAvg` is the mean of every student's average; students cannot read other students' rows, so only admins pass it.
 */
export function prognosis(r: StudentReport, name: string | null, classAvg: number | null = null): string {
  if (!r.count) return name ? `${name} has not taken a viva yet.` : "You have not taken a viva yet. Your report will appear after your first one.";
  const who = name ?? "You";
  const be = name ? "is" : "are";
  const poss = name ? "Their" : "Your";
  const avg = Math.round(r.avg);

  let standing = `${who} ${be} averaging ${avg}% across ${r.count} viva${r.count === 1 ? "" : "s"}`;
  if (classAvg != null) {
    const d = Math.round(r.avg - classAvg);
    standing += d === 0 ? ", level with the class average" : `, ${Math.abs(d)} point${Math.abs(d) === 1 ? "" : "s"} ${d > 0 ? "above" : "below"} the class average`;
  }
  const out = [standing + "."];
  if (r.count < 2) return [...out, "Not enough data yet to call a trend."].join(" ");

  const rated = r.topics.filter((t) => t.total >= 2); // sorted weakest first
  const best = rated[rated.length - 1];
  const weak = rated.filter((t) => t.accuracy < ACCURACY_THRESHOLD).slice(0, 3);
  const parts: string[] = [];
  if (best && best.accuracy >= ACCURACY_THRESHOLD) parts.push(`${who} ${be} strongest in ${niceTopic(best.topic)} (${Math.round(best.accuracy)}%)`);
  if (weak.length) parts.push(`${parts.length ? "but " : `${who} `}${name ? "loses" : "lose"} marks in ${list(weak.map((t) => `${niceTopic(t.topic)} (${Math.round(t.accuracy)}%)`))}`);
  if (parts.length) out.push(parts.join(", ") + ".");
  if (!weak.length && rated.length) out.push(`No topic is below ${ACCURACY_THRESHOLD}%, so keep the difficulty up.`);

  const recent = r.scores.slice(-3);
  const before = r.scores.slice(0, -recent.length);
  const mean = (a: number[]) => a.reduce((t, x) => t + x, 0) / a.length;
  const d = mean(recent) - mean(before.length ? before : r.scores.slice(0, 1));
  const trend = d >= 5 ? "are improving" : d <= -5 ? "are slipping" : "are holding steady";
  out.push(`${poss} recent scores ${trend}${weak[0] ? `; next practice: ${niceTopic(weak[0].topic)}` : ""}.`);
  return out.join(" ");
}

export interface ClassRow {
  userId: string;
  count: number;
  avg: number;
  best: number;
}

export interface ClassReport {
  rows: ClassRow[]; // best average first
  attempts: number;
  students: number;
  classAvg: number | null; // mean of each student's own average, so every student weighs the same
  bands: number[]; // students per 10% band, 100% counts in the last band
  struggling: StrugglingTopic[]; // class-wide topics under the threshold, worst first
}

/** A class-wide weak topic, with who is below the threshold on it. */
export interface StrugglingTopic extends TopicStat {
  students: number; // students who answered it in a finished viva
  weak: string[]; // their user ids, when their own accuracy on it is under WEAK_TOPIC_BELOW
}

export function buildClassReport(sessions: Session[], answers: SlimAnswer[]): ClassReport {
  const byUser = new Map<string, Session[]>();
  for (const s of sessions) (byUser.get(s.user_id) ?? byUser.set(s.user_id, []).get(s.user_id)!).push(s);
  const rows: ClassRow[] = [];
  for (const [userId, ss] of byUser) {
    const scores = doneSessions(ss).map((s) => Number(s.overall_score));
    if (!scores.length) continue;
    rows.push({ userId, count: scores.length, avg: scores.reduce((t, x) => t + x, 0) / scores.length, best: Math.max(...scores) });
  }
  rows.sort((a, b) => b.avg - a.avg);
  const bands = Array<number>(10).fill(0);
  for (const r of rows) bands[Math.min(9, Math.floor(r.avg / 10))]++;
  const doneIds = new Set(doneSessions(sessions).map((s) => s.session_id));
  // topic -> student -> their own marks on it
  const perUser = new Map<string, Map<string, { correct: number; total: number }>>();
  for (const a of answers) {
    if (!a.topic || a.is_correct == null || !doneIds.has(a.session_id)) continue;
    const users = perUser.get(a.topic) ?? perUser.set(a.topic, new Map()).get(a.topic)!;
    const e = users.get(a.user_id) ?? { correct: 0, total: 0 };
    users.set(a.user_id, { correct: e.correct + (a.is_correct ? 1 : 0), total: e.total + 1 });
  }
  return {
    rows,
    attempts: sessions.length,
    students: byUser.size,
    classAvg: rows.length ? rows.reduce((t, r) => t + r.avg, 0) / rows.length : null,
    bands,
    struggling: topicStats(answers, doneIds)
      .filter((t) => t.accuracy < WEAK_TOPIC_BELOW && t.total >= 3)
      .map((t) => {
        const users = perUser.get(t.topic) ?? new Map<string, { correct: number; total: number }>();
        const weak = [...users].filter(([, e]) => (e.correct / e.total) * 100 < WEAK_TOPIC_BELOW).map(([u]) => u);
        return { ...t, students: users.size, weak };
      }),
  };
}

// ---- one answer's result, for the results page and the dashboard ----

export type Verdict = "correct" | "partly" | "incorrect";
export const VERDICT_TEXT: Record<Verdict, string> = { correct: "Correct", partly: "Partly correct", incorrect: "Incorrect" };

export const verdictOf = (a: { is_correct: boolean | null; score: number | null }): Verdict =>
  a.is_correct ? "correct" : (a.score ?? 0) > 0 ? "partly" : "incorrect";

/** What the follow-up did to the mark. The server only ever raises it, and records the mark before. */
export function followUpOutcome(a: { follow_up_answer?: string | null; score_before_follow_up?: number | null; score: number | null }): string {
  const now = a.score ?? 0;
  if (a.score_before_follow_up != null) return `Your reply raised the mark from ${a.score_before_follow_up} to ${now}/10.`;
  if (a.follow_up_answer?.trim()) return `Your reply didn't add enough, so the mark stayed at ${now}/10.`;
  return `No reply was recorded, so the mark stayed at ${now}/10.`;
}

/** Marks per topic in one viva, weakest first. */
export function topicResults(qs: { topic?: string | null; score: number | null }[]): { topic: string; asked: number; pct: number }[] {
  const by = new Map<string, { asked: number; marks: number }>();
  for (const q of qs) {
    const t = q.topic || "Other";
    const r = by.get(t) ?? { asked: 0, marks: 0 };
    by.set(t, { asked: r.asked + 1, marks: r.marks + (q.score ?? 0) });
  }
  return [...by].map(([topic, r]) => ({ topic, asked: r.asked, pct: (r.marks / (r.asked * 10)) * 100 })).sort((a, b) => a.pct - b.pct);
}

// ---- integrity flags across the class ----

export interface FlagStudent {
  userId: string;
  total: number;
  kinds: Record<string, number>; // flag kind -> how many
  flaggedVivas: number; // vivas with at least one flag
  vivas: number; // all their vivas in the list
  last: string; // latest flag time
}

/** Students with integrity flags, most flags first. Flags are notes for the teacher, not penalties. */
export function flagSummary(sessions: Pick<Session, "session_id" | "user_id">[], flags: Record<string, { kind: string; at: string }[]>): FlagStudent[] {
  const userOf = new Map(sessions.map((s) => [s.session_id, s.user_id]));
  const vivas = new Map<string, number>();
  for (const s of sessions) vivas.set(s.user_id, (vivas.get(s.user_id) ?? 0) + 1);
  const out = new Map<string, FlagStudent>();
  for (const [sessionId, list] of Object.entries(flags)) {
    const userId = userOf.get(sessionId);
    if (!userId || !list.length) continue;
    const r = out.get(userId) ?? { userId, total: 0, kinds: {}, flaggedVivas: 0, vivas: vivas.get(userId) ?? 0, last: "" };
    r.total += list.length;
    r.flaggedVivas++;
    for (const f of list) {
      r.kinds[f.kind] = (r.kinds[f.kind] ?? 0) + 1;
      if (f.at > r.last) r.last = f.at;
    }
    out.set(userId, r);
  }
  return [...out.values()].sort((a, b) => b.total - a.total || b.last.localeCompare(a.last));
}

// ---- practice viva on weak topics ----

/** The weakest topics (up to `max`) that are still in the question bank, with the chapters they sit in. */
export function practicePlan(weakTopics: string[], chapters: { chapter_no: number; topics: string[] }[], max = 4) {
  const chapterOf = new Map<string, number>();
  for (const c of chapters) for (const t of c.topics) if (!chapterOf.has(t)) chapterOf.set(t, c.chapter_no);
  const topics = weakTopics.filter((t) => chapterOf.has(t)).slice(0, max);
  return { topics, chapters: [...new Set(topics.map((t) => chapterOf.get(t)!))].sort((a, b) => a - b) };
}
