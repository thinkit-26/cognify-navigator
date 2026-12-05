import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import Button from "@/components/viva/Button";
import MicrophoneContainer, { RecordingPhase } from "@/components/viva/MicrophoneContainer";
import { getQuestion, submitAnswer, submitFollowUp } from "@/lib/viva/api";
import { logFlag, type FlagKind } from "@/lib/viva/log";
import { speak } from "@/lib/viva/speech";
import { beginResponse, endResponse, noteStopReason, noteSubmit } from "@/lib/viva/diagnostics";
import type { VivaQuestion } from "@/lib/viva/types";
import { requireVivaAccess } from "@/lib/viva/guard";
import { Eyebrow, VivaError, VivaShell, vivaCard } from "@/components/viva/Shell";
import { Skeleton, SkeletonRows } from "@/components/Skeleton";

export const Route = createFileRoute("/viva/viva")({
  ssr: false, // the token lives in sessionStorage, so the check must run in the browser
  beforeLoad: requireVivaAccess,
  head: () => ({ meta: [{ title: "AI Oral Viva, Cognify Institute" }] }),
  component: VivaPage,
});

const ANSWER_TIME = 45;
const MIN_READING_TIME = 3;
const MAX_READING_TIME = 8;

function computeReadingTime(questionText: string): number {
  const wordCount = questionText.trim().split(/\s+/).length;
  return Math.min(MAX_READING_TIME, Math.max(MIN_READING_TIME, Math.ceil(wordCount * 0.5)));
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function VivaPage() {
  const navigate = useNavigate();

  const [question, setQuestion] = useState<VivaQuestion | null>(null);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(0);

  const [phase, setPhase] = useState<RecordingPhase>("reading");
  const [timeLeft, setTimeLeft] = useState(MIN_READING_TIME);

  const transcriptRef = useRef("");
  // Typed instead of (or as well as) speaking. Typed text wins over the transcript.
  const [typed, setTyped] = useState("");
  const typedRef = useRef("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  // An answer that transcribes to nothing (muted mic, silence) gets one retry per question.
  const emptyRetriedFor = useRef<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The server's one follow-up question for a partly right answer. The reply goes to /viva/follow-up.
  const [followUp, setFollowUp] = useState<string | null>(null);
  // True while the question is read aloud; recording waits for it so the mic never hears the bot.
  const [speaking, setSpeaking] = useState(false);
  const voiceWarned = useRef(false);
  // A request that failed: the question didn't load, or the answer didn't reach the server (kept for the retry).
  const [problem, setProblem] = useState<
    { kind: "load" } | { kind: "submit"; answer: string } | null
  >(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setSessionId(localStorage.getItem("sessionId"));
  }, []);

  function resetToReading(questionText: string) {
    transcriptRef.current = "";
    setTyped("");
    typedRef.current = "";
    setPhase("reading");
    setTimeLeft(computeReadingTime(questionText));
  }

  // Opens the diagnostic record for the question about to be answered. The
  // reading window logged here is what the UI actually promised the student.
  function beginQuestionLog(q: VivaQuestion, number: number) {
    if (!sessionId) return;
    beginResponse({
      sessionId,
      questionNumber: number,
      questionId: q.id,
      readingConfiguredMs: computeReadingTime(q.question) * 1000,
    });
  }

  async function loadQuestion() {
    if (!sessionId) return;
    setProblem(null);

    try {
      const data = await getQuestion(sessionId);

      if (data.status === "completed") {
        navigate({ to: "/viva/evaluating" });
        return;
      }

      setQuestion(data.question);
      setQuestionNumber(data.question_number);
      setTotalQuestions(data.total_questions);
      setFollowUp(data.follow_up ?? null);
      beginQuestionLog(data.question, data.question_number);
      resetToReading(data.follow_up ?? data.question.question);
    } catch {
      setProblem({ kind: "load" });
    }
  }

  useEffect(() => {
    if (sessionId) loadQuestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  // Integrity flags for the teacher (not penalties): leaving the tab, leaving full screen, pasting.
  const questionNumberRef = useRef(1);
  questionNumberRef.current = questionNumber;

  // Leaving the tab while a question is on screen ends that answer: only what was said before
  // leaving is marked, so a student can't look answers up and keep talking (the mic keeps
  // recording in the background on phones). Nothing new starts until they're back.
  const [hidden, setHidden] = useState(false);
  const left = useRef(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const onLeave = useRef(() => {});
  onLeave.current = () => {
    if (!question || isSubmitting || left.current) return;
    if (phaseRef.current === "recording") {
      left.current = true;
      noteStopReason("left_tab");
      setPhase("processing"); // stops the recorder; what was heard so far is marked
    } else if (phaseRef.current === "reading") {
      left.current = true;
      void submit(followUp ? "" : "No answer recorded");
    }
  };
  useEffect(() => {
    if (!sessionId) return;
    let sent = 0;
    const flag = (kind: FlagKind, detail?: string) => {
      if (sent++ < 200) void logFlag(sessionId, kind, questionNumberRef.current, detail);
    };
    const onVisibility = () => {
      const away = document.visibilityState === "hidden";
      setHidden(away);
      if (away) {
        flag("tab_hidden");
        onLeave.current();
      }
    };
    const onFullscreen = () => !document.fullscreenElement && flag("left_fullscreen");
    // Only the length is kept, never the pasted text.
    const onPaste = (e: ClipboardEvent) =>
      flag("paste", `${e.clipboardData?.getData("text").length ?? 0} characters`);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("paste", onPaste);
    };
  }, [sessionId]);

  // Read the question (or follow-up) aloud each time a reading phase starts.
  const spokenText = followUp ?? question?.question;
  useEffect(() => {
    if (phase !== "reading" || !spokenText) return;
    setSpeaking(true);
    return speak(spokenText, (spoke) => {
      setSpeaking(false);
      if (!spoke && !voiceWarned.current) {
        voiceWarned.current = true;
        setNotice("This browser can't read questions aloud, so please read each one on screen.");
      }
    });
  }, [phase, spokenText, question?.id]);

  // Master countdown — advances phase automatically when it hits 0
  useEffect(() => {
    if (phase === "processing" || hidden) return;

    if (timeLeft <= 0) {
      if (phase === "reading") {
        if (speaking) return; // still reading the question aloud
        setPhase("recording");
        setTimeLeft(ANSWER_TIME);
      } else if (phase === "recording") {
        // The 45s cap stopping capture. Recorded so a mid-sentence cutoff is
        // attributable from the log alone.
        noteStopReason("timer");
        setPhase("processing");
      }
      return;
    }

    const timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, phase, speaking, hidden]);

  function handleTranscriptChange(text: string) {
    transcriptRef.current = text;
  }

  async function handleTranscriptionDone() {
    if (!sessionId || !question || isSubmitting) return;

    const spoken = typedRef.current.trim() || transcriptRef.current.trim();

    // An empty reply to a follow-up just keeps the first mark, so it is not asked again.
    if (!left.current && !followUp && !spoken && emptyRetriedFor.current !== questionNumber) {
      emptyRetriedFor.current = questionNumber;
      setNotice("We couldn't hear your answer. Check your microphone and try again.");
      handleTranscriptionFailed();
      return;
    }
    await submit(followUp ? spoken : spoken || "No answer recorded");
  }

  async function submit(answerToSubmit: string) {
    if (!sessionId || !question) return;
    setIsSubmitting(true);
    setProblem(null);

    try {
      const submitStartedAt = performance.now();
      const response = followUp
        ? await submitFollowUp(sessionId, question.id, answerToSubmit)
        : await submitAnswer(sessionId, question.id, answerToSubmit);
      noteSubmit(true, performance.now() - submitStartedAt);

      // Close this answer's diagnostic line before the next question opens one.
      endResponse();
      setNotice(left.current ? "You left the viva tab, so that answer ended there." : null);
      left.current = false;

      if (response.status === "already_answered") {
        await loadQuestion();
        return;
      }

      if (response.status === "completed") {
        navigate({ to: "/viva/evaluating" });
        return;
      }

      if (response.status === "follow_up") {
        // Same question, one more answer window; the first mark stays hidden like every mark.
        setFollowUp(response.follow_up);
        beginQuestionLog(question, questionNumber);
        resetToReading(response.follow_up);
        return;
      }

      setFollowUp(null);
      setQuestion(response.next_question);
      setQuestionNumber(response.question_number);
      setTotalQuestions(response.total_questions);
      beginQuestionLog(response.next_question, response.question_number);
      resetToReading(response.next_question.question);
    } catch {
      // The answer may not have reached the server. Keep it and let the student retry: a repeat is safe,
      // because the server answers "already_answered" for anything it has saved.
      noteSubmit(false, null);
      endResponse();
      setProblem({ kind: "submit", answer: answerToSubmit });
    } finally {
      setIsSubmitting(false);
    }
  }

  // Transcription failed, so the server never saw this answer and the same
  // question is still current. Close the failed attempt, open a fresh record
  // and return to reading so the student answers again instead of sitting on a
  // permanently disabled "Processing" screen.
  function handleTranscriptionFailed() {
    // The audio could not be transcribed, but a typed answer does not need it. After leaving the
    // tab there is no second try either: the answer is what was heard before leaving.
    if (typedRef.current.trim() || left.current) {
      void handleTranscriptionDone();
      return;
    }
    endResponse();
    if (sessionId && question) {
      beginQuestionLog(question, questionNumber);
    }
    resetToReading(followUp ?? question?.question ?? "");
  }

  function handleManualAdvance() {
    if (phase !== "recording") return;
    noteStopReason("manual");
    setPhase("processing");
  }

  function retry() {
    if (problem?.kind === "submit") void submit(problem.answer);
    else void loadQuestion();
  }

  if (!question) {
    return (
      <VivaShell step={3} wide compact>
        {problem ? (
          <VivaError onRetry={retry}>
            We couldn't load the question. Check your internet connection and try again.
          </VivaError>
        ) : (
          <div role="status">
            <span className="sr-only">Loading question…</span>
            <Skeleton className="mb-4 h-4 w-40 rounded-full" />
            <div className={`${vivaCard} p-5 md:p-8`}>
              <div className="flex items-start gap-6">
                <div className="flex-1 space-y-3">
                  <Skeleton className="h-7 w-11/12 rounded-lg" />
                  <Skeleton className="h-7 w-2/3 rounded-lg" />
                </div>
                <Skeleton className="h-20 w-20 rounded-full md:h-24 md:w-24" />
              </div>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <Skeleton className="h-28 rounded-2xl md:h-36" />
                <Skeleton className="h-28 rounded-2xl md:h-36" />
              </div>
              <div className="mt-6 flex justify-end border-t border-border pt-4">
                <Skeleton className="h-11 w-40 rounded-full" />
              </div>
            </div>
          </div>
        )}
      </VivaShell>
    );
  }

  const shownText = followUp ?? question.question;
  const phaseTotal = phase === "reading" ? computeReadingTime(shownText) : ANSWER_TIME;
  const fraction = phase === "processing" ? 0 : Math.max(0, Math.min(1, timeLeft / phaseTotal));
  const RING = 2 * Math.PI * 44;

  return (
    <VivaShell step={3} wide compact>
      <div className="mb-4 flex items-center justify-between gap-4">
        <Eyebrow>
          QUESTION {questionNumber} OF {totalQuestions}
        </Eyebrow>
        <div className="flex flex-1 max-w-xs items-center gap-1.5" aria-hidden>
          {Array.from({ length: totalQuestions }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i < questionNumber ? "bg-orange" : "bg-navy/15"}`}
            />
          ))}
        </div>
      </div>

      <motion.div
        key={`${question.id}-${followUp ? "follow-up" : "question"}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={`${vivaCard} p-5 md:p-8`}
      >
        <div className="flex items-start gap-4 md:gap-8">
          <div className="min-w-0 flex-1">
            {followUp && (
              <div className="mb-2">
                <Eyebrow>FOLLOW-UP QUESTION</Eyebrow>
                <p className="mt-1 text-sm font-semibold text-navy/50 dark:text-cream/50">
                  {question.question}
                </p>
              </div>
            )}
            <h2 className="text-balance text-xl font-extrabold leading-snug text-navy dark:text-cream md:text-3xl">
              {shownText}
            </h2>
          </div>

          <div className="relative grid h-20 w-20 shrink-0 place-items-center md:h-24 md:w-24">
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                strokeWidth="6"
                className="stroke-navy/10"
              />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                strokeWidth="6"
                strokeLinecap="round"
                className={phase === "recording" ? "stroke-orange" : "stroke-navy"}
                strokeDasharray={RING}
                strokeDashoffset={RING * (1 - fraction)}
                style={{ transition: "stroke-dashoffset 1s linear" }}
              />
            </svg>
            <div className="text-center">
              <div className="font-mono text-lg font-black text-navy dark:text-cream md:text-xl">
                {formatTime(timeLeft)}
              </div>
              <div className="text-[9px] font-extrabold tracking-widest text-navy/50 dark:text-cream/50">
                {phase === "reading" ? (speaking ? "SPEAKING" : "READING") : "LEFT"}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:mt-6 md:grid-cols-2">
          <MicrophoneContainer
            phase={phase}
            onTranscriptChange={handleTranscriptChange}
            onTranscriptionDone={handleTranscriptionDone}
            onTranscriptionFailed={handleTranscriptionFailed}
            answerTyped={() => !!typedRef.current.trim()}
            hint={shownText}
          />
          <label className="flex flex-col">
            <span className="mb-2 flex h-7 items-center text-xs font-extrabold tracking-widest text-navy/50 dark:text-cream/50">
              OR TYPE YOUR ANSWER
            </span>
            <textarea
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                typedRef.current = e.target.value;
              }}
              disabled={phase !== "recording"}
              maxLength={2000}
              placeholder={
                phase === "recording"
                  ? "Type here if you can't speak. Typed text is used instead of speech."
                  : "You can type once the timer starts."
              }
              className="h-28 w-full resize-none rounded-2xl border border-border bg-background p-4 text-navy outline-none focus:border-orange disabled:opacity-50 dark:text-cream md:h-36"
            />
          </label>
        </div>

        {problem ? (
          <VivaError className="mt-5 md:mt-6" onRetry={retry} retrying={isSubmitting}>
            {problem.kind === "submit"
              ? "We couldn't save your answer. Check your internet connection, then try again. Your answer is kept."
              : "We couldn't load the next question. Check your internet connection and try again."}
          </VivaError>
        ) : (
          <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between md:mt-6">
            <div className="text-sm font-semibold text-navy/60 dark:text-cream/60">
              {phase === "reading" &&
                (notice ? (
                  <span className="text-orange">{notice}</span>
                ) : followUp ? (
                  "Answer the follow-up. Recording starts automatically."
                ) : (
                  "Read the question. Recording starts automatically."
                ))}
              {phase === "recording" && "Recording your answer..."}
              {phase === "processing" && "Marking your answer..."}
            </div>
            <Button
              onClick={handleManualAdvance}
              disabled={phase !== "recording" || isSubmitting}
              className="shrink-0 px-8 py-3"
            >
              {phase === "processing"
                ? "Marking..."
                : questionNumber === totalQuestions
                  ? "Finish viva"
                  : "Next question"}
            </Button>
          </div>
        )}
      </motion.div>
    </VivaShell>
  );
}
