import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Json } from "@/integrations/supabase/types";
import { selectQuestions } from "@/lib/viva/select";
import { keyTerms } from "@/lib/viva/grader";
import { gradeAnswer, gradeWithFollowUp, summarise } from "@/lib/viva/marking";
import type { Chapter, Evaluation, VivaQuestion } from "@/lib/viva/types";

/**
 * The AI Oral Viva, run by the website's own server (Cloudflare). This replaced the separate Python
 * backend. Every call needs the student's Supabase sign-in; each viva belongs to the student who
 * started it. The answer key, marking and saving all happen here with the service role key
 * (SUPABASE_SERVICE_ROLE_KEY, a Cloudflare secret); students can only read their own rows.
 * Progress lives on the viva_sessions row, because the server keeps no memory between requests.
 */

function db() {
  const url = process.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set on the server.");
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
type Db = ReturnType<typeof db>;
type Session = Database["public"]["Tables"]["viva_sessions"]["Row"];
type AnswerRow = Database["public"]["Tables"]["viva_answers"]["Insert"];

const PUBLIC_FIELDS = "id, chapter_no, chapter, topic, question, diagram_required";
const PAGE = 1000; // PostgREST returns at most this many rows per request

/** The first answer, marked, while its one follow-up waits for a reply. Never holds the answer key. */
interface Pending extends AnswerRow {
  status: string;
  follow_up: string;
}

async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error("Couldn't load the question bank.");
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

async function loadSession(d: Db, sessionId: string, userId: string): Promise<Session> {
  const { data } = await d.from("viva_sessions").select("*").eq("session_id", sessionId).eq("user_id", userId).maybeSingle();
  // Another student's viva looks the same as a missing one.
  if (!data) throw new Error("Session not found");
  return data;
}

async function publicQuestion(d: Db, id: number): Promise<VivaQuestion> {
  const { data } = await d.from("viva_questions").select(PUBLIC_FIELDS).eq("id", id).single();
  if (!data) throw new Error("Question not found");
  return data;
}

async function answerKey(d: Db, id: number) {
  const { data } = await d.from("viva_questions").select("question, answer, topic, chapter").eq("id", id).single();
  if (!data) throw new Error("Question not found");
  return data;
}

// ---- chapters and topics (names only) ----

export const vivaChapters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<Chapter[]> => {
    const d = db();
    const rows = await allRows<{ chapter_no: number; chapter: string; topic: string }>((from, to) =>
      d.from("viva_questions").select("chapter_no, chapter, topic").eq("active", true).order("id").range(from, to),
    );
    const chapters = new Map<number, { chapter: string; topics: Set<string> }>();
    for (const r of rows) {
      const c = chapters.get(r.chapter_no) ?? { chapter: r.chapter, topics: new Set<string>() };
      c.topics.add(r.topic);
      chapters.set(r.chapter_no, c);
    }
    return [...chapters]
      .sort(([a], [b]) => a - b)
      .map(([chapter_no, c]) => ({ chapter_no, chapter: c.chapter, topics: [...c.topics].sort() }));
  });

const Chapters = z.object({ chapters: z.array(z.number().int()).min(1).max(100) });

export const vivaTopics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Chapters.parse(data))
  .handler(async ({ data }): Promise<string[]> => {
    const d = db();
    const rows = await allRows<{ topic: string }>((from, to) =>
      d.from("viva_questions").select("topic").eq("active", true).in("chapter_no", data.chapters).order("id").range(from, to),
    );
    return [...new Set(rows.map((r) => r.topic))].sort();
  });

// ---- one viva ----

const Start = Chapters.extend({ topics: z.array(z.string().max(300)).min(1).max(200) });

export const vivaStart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Start.parse(data))
  .handler(async ({ data, context }) => {
    const d = db();
    const pool = await allRows<{ id: number; chapter_no: number; topic: string; concept: string | null }>((from, to) =>
      d
        .from("viva_questions")
        .select("id, chapter_no, topic, concept")
        .eq("active", true)
        .in("chapter_no", data.chapters)
        .in("topic", data.topics)
        .order("id")
        .range(from, to),
    );
    const picked = selectQuestions(pool, data.chapters, data.topics);
    if (!picked.length) throw new Error("No questions are available for the selected topics.");

    const sessionId = crypto.randomUUID();
    const { error } = await d.from("viva_sessions").insert({
      user_id: context.userId,
      session_id: sessionId,
      chapters: data.chapters,
      topics: data.topics,
      total_questions: picked.length,
      question_ids: picked.map((q) => q.id),
      current_index: 0,
    });
    if (error) throw new Error("Couldn't start the viva. Try again.");
    console.log("viva start", { sessionId, questions: picked.length, topics: data.topics.length });
    return { session_id: sessionId, total_questions: picked.length, status: "running" as const };
  });

const SessionId = z.object({ sessionId: z.string().uuid() });

/** Ends the viva once every answer is saved: score from the stored marks, plus a short summary. */
async function finish(d: Db, s: Session) {
  const { data: rows } = await d.from("viva_answers").select("topic, question, score, is_correct").eq("session_id", s.session_id);
  const answers = rows ?? [];
  const total = answers.reduce((n, a) => n + (a.score ?? 0), 0);
  const overall = answers.length ? Math.round((total / (10 * answers.length)) * 100) : 0;
  await d
    .from("viva_sessions")
    .update({
      status: "completed",
      overall_score: overall,
      correct_count: answers.filter((a) => a.is_correct).length,
      overall_feedback: await summarise(answers),
      completed_at: new Date().toISOString(),
    })
    .eq("session_id", s.session_id)
    .eq("status", "in_progress");
}

/** Saves a finished question (after its follow-up, if any) and moves on. */
async function record(d: Db, s: Session, row: AnswerRow) {
  // The unique (session_id, question_id) makes a repeat or a double click a no-op.
  const { data: saved } = await d
    .from("viva_answers")
    .upsert(row, { onConflict: "session_id,question_id", ignoreDuplicates: true })
    .select("id");
  if (!saved?.length) return { status: "already_answered" as const };

  const next = s.current_index + 1;
  await d.from("viva_sessions").update({ current_index: next }).eq("session_id", s.session_id).eq("current_index", s.current_index);

  const total = s.question_ids?.length ?? 0;
  if (next >= total) {
    await finish(d, s);
    return { status: "completed" as const, total_answers: total };
  }
  return {
    status: "running" as const,
    next_question: await publicQuestion(d, s.question_ids![next]),
    question_number: next + 1,
    total_questions: total,
  };
}

export const vivaQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => SessionId.parse(data))
  .handler(async ({ data, context }) => {
    const d = db();
    const s = await loadSession(d, data.sessionId, context.userId);
    const ids = s.question_ids ?? [];
    if (s.status === "completed") return { status: "completed" as const };
    if (s.current_index >= ids.length) {
      await finish(d, s); // every answer was saved but the summary step was cut off
      return { status: "completed" as const };
    }
    return {
      status: "running" as const,
      question: await publicQuestion(d, ids[s.current_index]),
      question_number: s.current_index + 1,
      total_questions: ids.length,
      // Set when the page lost the follow-up response and reloads: ask it again.
      follow_up: (s.pending as Pending | null)?.follow_up ?? null,
    };
  });

const Answer = SessionId.extend({ questionId: z.number().int(), answer: z.string().max(5000) });

export const vivaAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Answer.parse(data))
  .handler(async ({ data, context }) => {
    const d = db();
    const s = await loadSession(d, data.sessionId, context.userId);
    const ids = s.question_ids ?? [];
    if (s.status === "completed" || s.pending || ids[s.current_index] !== data.questionId) {
      return { status: "already_answered" as const };
    }

    const q = await answerKey(d, data.questionId);
    const m = await gradeAnswer(q.question, q.answer, data.answer);
    const row: AnswerRow = {
      user_id: context.userId,
      session_id: s.session_id,
      question_id: data.questionId,
      question_number: s.current_index + 1,
      question: q.question,
      topic: q.topic,
      chapter: q.chapter,
      student_answer: data.answer,
      score: m.score,
      is_correct: m.status === "correct",
      feedback: m.feedback,
      grader: m.grader,
    };
    console.log("viva answer marked", { sessionId: s.session_id, questionId: data.questionId, status: m.status, grader: m.grader, followUp: !!m.follow_up });

    if (m.follow_up) {
      // Hold the question for one more answer window; claiming it only once stops double clicks.
      const pending: Pending = { ...row, status: m.status, follow_up: m.follow_up };
      const { data: claimed } = await d
        .from("viva_sessions")
        .update({ pending: pending as unknown as Json })
        .eq("session_id", s.session_id)
        .eq("current_index", s.current_index)
        .is("pending", null)
        .select("id");
      if (!claimed?.length) return { status: "already_answered" as const };
      return {
        status: "follow_up" as const,
        follow_up: m.follow_up,
        question_id: data.questionId,
        question_number: s.current_index + 1,
        total_questions: ids.length,
      };
    }
    return record(d, s, row);
  });

const Reply = SessionId.extend({ questionId: z.number().int(), reply: z.string().max(5000) });

export const vivaFollowUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Reply.parse(data))
  .handler(async ({ data, context }) => {
    const d = db();
    const s = await loadSession(d, data.sessionId, context.userId);
    const p = s.pending as Pending | null;
    // Only a reply to the follow-up this server offered, once.
    if (!p || p.question_id !== data.questionId) return { status: "already_answered" as const };
    const { data: claimed } = await d
      .from("viva_sessions")
      .update({ pending: null })
      .eq("session_id", s.session_id)
      .eq("pending->>question_id", String(data.questionId))
      .select("id");
    if (!claimed?.length) return { status: "already_answered" as const };

    const { status: _status, follow_up, ...first } = p;
    const row: AnswerRow = { ...first, follow_up_question: follow_up, follow_up_answer: data.reply };
    if (data.reply.trim()) {
      const q = await answerKey(d, data.questionId);
      const m = await gradeWithFollowUp(q.question, q.answer, p.student_answer, follow_up, data.reply);
      // The mark can only go up.
      if (m.score > (p.score ?? 0)) {
        Object.assign(row, { score: m.score, is_correct: m.status === "correct", feedback: m.feedback, grader: m.grader, score_before_follow_up: p.score });
      }
    }
    return record(d, s, row);
  });

export const vivaEvaluation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => SessionId.parse(data))
  .handler(async ({ data, context }) => {
    const d = db();
    const s = await loadSession(d, data.sessionId, context.userId);
    if (s.status !== "completed") return { status: "pending" as const };
    const { data: rows } = await d.from("viva_answers").select("*").eq("session_id", s.session_id).order("question_number");
    const evaluation: Evaluation = {
      overall_score: Number(s.overall_score ?? 0),
      overall_feedback: s.overall_feedback ?? "",
      total_questions: s.total_questions ?? rows?.length ?? 0,
      correct_count: s.correct_count ?? 0,
      questions: (rows ?? []).map((a) => ({
        question_id: a.question_id,
        question: a.question,
        topic: a.topic,
        student_answer: a.student_answer,
        score: Number(a.score ?? 0),
        is_correct: !!a.is_correct,
        status: a.is_correct ? "correct" : Number(a.score ?? 0) > 0 ? "partially_correct" : "incorrect",
        feedback: a.feedback ?? "",
        grader: (a.grader ?? undefined) as "llm" | "keywords" | "rules" | undefined,
        follow_up: a.follow_up_question,
        follow_up_answer: a.follow_up_answer,
        score_before_follow_up: a.score_before_follow_up,
      })),
    };
    return { status: "ready" as const, evaluation };
  });

// ---- speech to text ----

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 45 s of speech is well under 1 MB

export const vivaTranscribe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error("Expected form data.");
    const file = data.get("file");
    if (!(file instanceof Blob) || file.size === 0) throw new Error("Empty audio file received.");
    if (file.size > MAX_AUDIO_BYTES) throw new Error("The recording is too long.");
    const hint = data.get("hint");
    return { file, hint: typeof hint === "string" ? hint : "" };
  })
  .handler(async ({ data: { file, hint } }): Promise<{ transcript: string }> => {
    const key = process.env.DEEPGRAM_API_KEY;
    if (!key) throw new Error("DEEPGRAM_API_KEY is not set on the server.");
    // DEEPGRAM_API_BASE exists so tests can point this at a stand-in; production leaves it unset.
    const base = process.env.DEEPGRAM_API_BASE || "https://api.deepgram.com";
    // Indian English, plus the question's own words as key terms so subject words ("chlorophyll",
    // "iodine") are spelled right. Only the question: the answer key must not steer what is heard.
    const params = new URLSearchParams({ model: "nova-3", language: "en-IN", smart_format: "true", punctuate: "true" });
    for (const term of keyTerms(hint)) params.append("keyterm", term);
    const res = await fetch(`${base}/v1/listen?${params}`, {
      method: "POST",
      headers: { Authorization: `Token ${key}`, "Content-Type": file.type || "audio/webm" },
      body: file,
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      console.error("viva transcribe: Deepgram answered", res.status, file.type, file.size, detail);
      throw new Error("Transcription failed");
    }
    const json = (await res.json()) as { results?: { channels?: { alternatives?: { transcript?: string }[] }[] } };
    // Silence or an unreadable file comes back with no alternatives: an empty transcript, not an error.
    return { transcript: (json.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "").trim() };
  });

