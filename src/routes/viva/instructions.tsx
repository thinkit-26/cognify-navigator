import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Button from "@/components/viva/Button";
import { Mic, Clock, BrainCircuit, CheckCircle2, ShieldCheck } from "lucide-react";
import { startViva } from "@/lib/viva/api";
import { enterFullscreen, useExamLock } from "@/lib/viva/useExamLock";
import { requireVivaAccess } from "@/lib/viva/guard";
import { Eyebrow, VivaError, VivaShell, vivaCard } from "@/components/viva/Shell";
import { niceTopic } from "@/lib/viva/dashboardData";

export const Route = createFileRoute("/viva/instructions")({
  ssr: false, // the token lives in sessionStorage, so the check must run in the browser
  beforeLoad: requireVivaAccess,
  head: () => ({ meta: [{ title: "Instructions, AI Oral Viva" }] }),
  component: InstructionsPage,
});

function InstructionsPage() {
  const navigate = useNavigate();
  const { lockExam } = useExamLock();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [topics, setTopics] = useState<string[]>([]);

  const rules = [
    { icon: <Mic className="h-5 w-5" />, text: "Allow microphone access when prompted. Recording starts automatically for each question." },
    { icon: <Clock className="h-5 w-5" />, text: "Each question is read aloud, then recording begins." },
    { icon: <BrainCircuit className="h-5 w-5" />, text: "You have up to 45 seconds to answer. Click Next when you're done, or it advances automatically." },
    { icon: <CheckCircle2 className="h-5 w-5" />, text: "Speak clearly. Your responses are evaluated automatically." },
    { icon: <ShieldCheck className="h-5 w-5" />, text: "Stay on this tab and in full screen. Leaving it, or pasting text, is noted for your teacher." },
  ];

  // Nothing selected (opened directly, or the picks were cleared after a finished viva): start over at the chapters.
  useEffect(() => {
    const picked = (key: string) => JSON.parse(localStorage.getItem(key) || "[]").length > 0;
    if (!picked("selectedChapters") || !picked("selectedTopics")) navigate({ to: "/viva/select", replace: true });
    else setTopics(JSON.parse(localStorage.getItem("selectedTopics") || "[]"));
  }, [navigate]);

  async function handleStart() {
    enterFullscreen(); // must come before the waits below, or the browser refuses it
    const leaveFullscreen = () => document.fullscreenElement && void document.exitFullscreen().catch(() => {});
    setStarting(true);
    setError(null);

    const chapters = JSON.parse(
      localStorage.getItem("selectedChapters") || "[]"
    );

    const topics = JSON.parse(
      localStorage.getItem("selectedTopics") || "[]"
    );

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      leaveFullscreen();
      setStarting(false);
      setError("Microphone access is required. Please allow microphone access and try again.");
      return;
    }

    try {
      const session = await startViva(chapters, topics);

      localStorage.setItem("sessionId", session.session_id);
      lockExam();
      navigate({ to: "/viva/viva" });
    } catch {
      leaveFullscreen();
      setStarting(false);
      setError("We couldn't start the viva. Check your internet connection and try again.");
    }
  }

  return (
    <VivaShell step={2} back={{ to: "/viva/select-topic" }} wide compact>
      <Eyebrow>STEP 3 OF 4</Eyebrow>
      <h1 className="mt-2 text-balance text-3xl font-extrabold leading-[1.05] text-navy dark:text-cream md:text-5xl">
        Before you <span className="text-gradient-warm">begin.</span>
      </h1>
      <p className="mt-2 max-w-xl text-muted-foreground md:text-lg">Five things to know. The viva takes a few minutes.</p>
      {topics.length > 0 && (
        <p className="mt-2 line-clamp-2 text-sm font-semibold text-navy/70 dark:text-cream/70" title={topics.map(niceTopic).join(", ")}>
          Topics: {topics.map(niceTopic).join(", ")}
        </p>
      )}

      <div className="mt-4 grid gap-2 md:mt-6 md:grid-cols-2 md:gap-3 lg:grid-cols-3">
        {rules.map((rule, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            className={`${vivaCard} flex items-start gap-3 p-3 md:p-4`}
          >
            <span className="grid h-8 w-8 shrink-0 md:h-10 md:w-10 place-items-center rounded-tl-xl rounded-br-xl bg-orange/10 text-orange">{rule.icon}</span>
            <span className="text-sm leading-relaxed text-navy dark:text-cream md:text-base">{rule.text}</span>
          </motion.div>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3 md:mt-6 sm:flex-row sm:items-center sm:justify-end">
        {error && <VivaError className="sm:flex-1">{error}</VivaError>}
        <Button onClick={handleStart} disabled={starting} className="shrink-0 px-9 py-3.5">
          {starting ? "Starting..." : "Begin the viva"}
        </Button>
      </div>
    </VivaShell>
  );
}
