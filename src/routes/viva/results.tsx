import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Button from "@/components/viva/Button";
import { getEvaluation } from "@/lib/viva/api";
import { useExamLock, isExamLocked } from "@/lib/viva/useExamLock";
import type { Evaluation, QuestionResult } from "@/lib/viva/types";
import jsPDF from "jspdf";
import { requireVivaAccess } from "@/lib/viva/guard";
import { Eyebrow, VivaShell, vivaCard } from "@/components/viva/Shell";
import { Skeleton } from "@/components/Skeleton";
import { VERDICT_TEXT, followUpOutcome, niceTopic, topicResults, verdictOf, type Verdict } from "@/lib/viva/dashboardData";

export const Route = createFileRoute("/viva/results")({
  ssr: false, // the token lives in sessionStorage, so the check must run in the browser
  beforeLoad: requireVivaAccess,
  head: () => ({ meta: [{ title: "Results, AI Oral Viva" }] }),
  component: ResultsPage,
});

function performanceLabel(score: number) {
  if (score >= 80) return { label: "Excellent performance", color: "bg-emerald-100 text-emerald-800" };
  if (score >= 60) return { label: "Good performance", color: "bg-lime-100 text-lime-800" };
  if (score >= 40) return { label: "Needs improvement", color: "bg-amber-100 text-amber-800" };
  return { label: "Needs a lot of practice", color: "bg-rose-100 text-rose-800" };
}

const verdict = (q: QuestionResult) => VERDICT_TEXT[verdictOf(q)];

const VERDICT_STYLE: Record<Verdict, string> = {
  correct: "bg-emerald-100 text-emerald-800",
  partly: "bg-amber-100 text-amber-800",
  incorrect: "bg-rose-100 text-rose-800",
};
const BAR: Record<Verdict, string> = { correct: "bg-emerald-500", partly: "bg-amber-500", incorrect: "bg-rose-500" };
const topicVerdict = (pct: number): Verdict => (pct >= 70 ? "correct" : pct > 0 ? "partly" : "incorrect");

function ResultsPage() {
  const navigate = useNavigate();
  const { unlockExam } = useExamLock();
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sessionId =
      typeof window !== "undefined" ? localStorage.getItem("sessionId") : null;

    if (!sessionId || !isExamLocked()) {
      navigate({ to: "/viva/gate" });
      return;
    }

    async function load() {
      try {
        const data = await getEvaluation(sessionId as string);

        if (data.status !== "ready") {
          navigate({ to: "/viva/evaluating" });
          return;
        }

        setEvaluation(data.evaluation);
        unlockExam();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load results");
      }
    }

    load();
  }, [navigate]);

  function handleDownload() {
    if (!evaluation) return;

    const doc = new jsPDF();
    let y = 20;

    doc.setFontSize(18);
    doc.text("AI Oral Viva - Report", 14, y);
    y += 12;

    doc.setFontSize(12);
    doc.text(`Overall Score: ${evaluation.overall_score}%`, 14, y);
    y += 8;
    doc.text(`Correct Answers: ${evaluation.correct_count} / ${evaluation.total_questions}`, 14, y);
    y += 12;

    doc.setFontSize(14);
    doc.text("Summary", 14, y);
    y += 8;
    doc.setFontSize(11);
    const summaryLines = doc.splitTextToSize(evaluation.overall_feedback, 180);
    doc.text(summaryLines, 14, y);
    y += summaryLines.length * 6 + 8;

    doc.setFontSize(14);
    doc.text("Question Breakdown", 14, y);
    y += 8;

    evaluation.questions.forEach((q, i) => {
      if (y > 260) {
        doc.addPage();
        y = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      const qLines = doc.splitTextToSize(`${i + 1}. ${q.question}`, 180);
      doc.text(qLines, 14, y);
      y += qLines.length * 6 + 2;

      if (y > 260) {
        doc.addPage();
        y = 20;
      }

      doc.setFont("helvetica", "italic");
      doc.setFontSize(10);
      const answerLines = doc.splitTextToSize(
        `Your answer: ${q.student_answer || "No answer recorded"}`,
        180
      );
      doc.text(answerLines, 14, y);
      y += answerLines.length * 5 + 4;

      if (q.follow_up) {
        const followLines = doc.splitTextToSize(
          `Follow-up: ${q.follow_up}  Your reply: ${q.follow_up_answer || "No reply"}`,
          180
        );
        doc.text(followLines, 14, y);
        y += followLines.length * 5 + 4;
      }

      if (y > 260) {
        doc.addPage();
        y = 20;
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.text(`Result: ${verdict(q)} (Score: ${q.score}/10)${q.follow_up ? ` ${followUpOutcome(q)}` : ""}`, 14, y);
      y += 6;

      const feedbackLines = doc.splitTextToSize(q.feedback, 180);
      doc.text(feedbackLines, 14, y);
      y += feedbackLines.length * 6 + 8;
    });

    doc.save("viva-report.pdf");
  }

  if (error) {
    return (
      <VivaShell>
        <div className={`${vivaCard} mx-auto max-w-xl p-10 text-center`}>
          <p className="font-bold text-rose-600">{error}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={() => navigate({ to: "/viva/history" })}>Dashboard</Button>
            <Button variant="outline" onClick={() => navigate({ to: "/" })}>Return home</Button>
          </div>
        </div>
      </VivaShell>
    );
  }

  if (!evaluation) {
    return (
      <VivaShell>
        <div role="status">
          <span className="sr-only">Loading results…</span>
          <Skeleton className="h-[260px] rounded-tl-[2.5rem] rounded-br-[2.5rem] rounded-tr-md rounded-bl-md" />
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <Skeleton className="h-40 rounded-tl-[2rem] rounded-br-[2rem] rounded-tr-md rounded-bl-md" />
            <Skeleton className="h-40 rounded-tl-[2rem] rounded-br-[2rem] rounded-tr-md rounded-bl-md" />
          </div>
          <Skeleton className="mt-12 h-7 w-56 rounded-lg" />
          <div className="mt-5 space-y-5">
            <Skeleton className="h-44 rounded-tl-[2rem] rounded-br-[2rem] rounded-tr-md rounded-bl-md" />
            <Skeleton className="h-44 rounded-tl-[2rem] rounded-br-[2rem] rounded-tr-md rounded-bl-md" />
          </div>
        </div>
      </VivaShell>
    );
  }

  const performance = performanceLabel(evaluation.overall_score);
  const RING = 2 * Math.PI * 54;
  const counts = { correct: 0, partly: 0, incorrect: 0 };
  evaluation.questions.forEach((q) => counts[verdictOf(q)]++);
  const topics = topicResults(evaluation.questions);

  return (
    <VivaShell>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-tl-[2.5rem] rounded-br-[2.5rem] rounded-tr-md rounded-bl-md bg-navy p-8 text-white shadow-soft md:p-12"
      >
        <div className="grid items-center gap-8 md:grid-cols-[auto_1fr]">
          <div className="relative mx-auto grid h-44 w-44 place-items-center">
            <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="60" cy="60" r="54" fill="none" strokeWidth="9" stroke="rgba(255,255,255,0.15)" />
              <motion.circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                stroke="#FBBF24"
                strokeDasharray={RING}
                initial={{ strokeDashoffset: RING }}
                animate={{ strokeDashoffset: RING * (1 - Math.min(100, evaluation.overall_score) / 100) }}
                transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <div className="text-center">
              <div className="text-5xl font-black">{evaluation.overall_score}%</div>
              <div className="text-[10px] font-extrabold tracking-[0.25em] text-white/60">OVERALL</div>
            </div>
          </div>
          <div>
            <Eyebrow className="!text-orange-glow">YOUR VIVA RESULT</Eyebrow>
            <div className={`mt-3 inline-block rounded-full px-4 py-1.5 text-sm font-bold ${performance.color}`}>{performance.label}</div>
            <p className="mt-4 text-lg text-white/80">
              {evaluation.correct_count} of {evaluation.total_questions} answers correct.
            </p>
            {evaluation.overall_feedback && <p className="mt-3 leading-relaxed text-white/65">{evaluation.overall_feedback}</p>}
          </div>
        </div>
      </motion.div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <div className={`${vivaCard} p-6`}>
          <Eyebrow>AT A GLANCE</Eyebrow>
          <p className="mt-3 text-sm font-semibold text-navy/70 dark:text-cream/70">
            {counts.correct} correct · {counts.partly} partly correct · {counts.incorrect} incorrect
          </p>
          <div className="mt-4 flex flex-wrap gap-2" aria-label="Jump to a question">
            {evaluation.questions.map((q, i) => (
              <button
                type="button"
                key={q.question_id}
                onClick={() => document.getElementById(`q-${i + 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                title={`Q${i + 1}: ${verdict(q)}, ${q.score}/10`}
                aria-label={`Question ${i + 1}: ${verdict(q)}, ${q.score} out of 10`}
                className={`grid h-10 w-10 place-items-center rounded-xl text-sm font-extrabold transition hover:-translate-y-0.5 ${VERDICT_STYLE[verdictOf(q)]}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Tap a number to jump to that question.</p>
        </div>

        {topics.length > 0 && (
          <div className={`${vivaCard} p-6`}>
            <Eyebrow>BY TOPIC</Eyebrow>
            <ul className="mt-4 space-y-3">
              {topics.map((t) => (
                <li key={t.topic}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-semibold text-navy dark:text-cream" title={niceTopic(t.topic)}>
                      {niceTopic(t.topic)}
                    </span>
                    <span className="shrink-0 font-bold text-navy/70 dark:text-cream/70">
                      {Math.round(t.pct)}% · {t.asked} question{t.asked === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-navy/10">
                    <div className={`h-full rounded-full ${BAR[topicVerdict(t.pct)]}`} style={{ width: `${Math.max(3, t.pct)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <h3 className="mb-5 mt-12 text-2xl font-extrabold text-navy dark:text-cream">Question by question</h3>
      <div className="space-y-5">
        {evaluation.questions.map((q, i) => (
          <motion.div
            id={`q-${i + 1}`}
            key={q.question_id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            className={`${vivaCard} scroll-mt-24 p-6`}
          >
            {q.topic && (
              <p className="mb-2 text-xs font-extrabold tracking-widest text-navy/45 dark:text-cream/45">{niceTopic(q.topic).toUpperCase()}</p>
            )}
            <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
              <div className="flex-1 font-bold text-navy dark:text-cream">
                <span className="mr-2 text-orange">Q{i + 1}.</span>
                {q.question}
              </div>
              <span className={`shrink-0 self-start rounded-full px-4 py-1.5 text-sm font-bold ${VERDICT_STYLE[verdictOf(q)]}`}>
                {verdict(q)} · {q.score}/10
              </span>
            </div>
            <div className="mt-4 rounded-2xl bg-secondary/70 p-4 text-sm text-navy/80 dark:text-cream/80">
              <span className="font-extrabold text-navy dark:text-cream">Your answer: </span>
              {q.student_answer || <span className="italic text-navy/40">No answer recorded</span>}
            </div>
            {q.follow_up && (
              <div className="mt-3 rounded-2xl border border-orange/30 p-4 text-sm text-navy/80 dark:text-cream/80">
                <p>
                  <span className="font-extrabold text-orange">Follow-up: </span>
                  {q.follow_up}
                </p>
                <p className="mt-2">
                  <span className="font-extrabold text-navy dark:text-cream">Your reply: </span>
                  {q.follow_up_answer || <span className="italic text-navy/40">No reply</span>}
                </p>
                <p className={`mt-2 font-bold ${q.score_before_follow_up != null ? "text-emerald-700" : "text-navy/60 dark:text-cream/60"}`}>
                  {followUpOutcome(q)}
                </p>
              </div>
            )}
            {q.feedback && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{q.feedback}</p>}
          </motion.div>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap justify-center gap-4">
        <Button onClick={handleDownload}>Download report</Button>
        <Button variant="outline" onClick={() => navigate({ to: "/viva/history" })}>Dashboard</Button>
        <Button variant="outline" onClick={() => navigate({ to: "/" })}>Return home</Button>
      </div>
    </VivaShell>
  );
}
