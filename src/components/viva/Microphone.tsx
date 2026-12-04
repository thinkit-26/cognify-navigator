"use client";

import { motion } from "framer-motion";
import { Mic, Square } from "lucide-react";

type Phase = "reading" | "recording" | "processing";

interface Props {
  phase: Phase;
  transcript: string;
  error: string | null;
  liveSupported: boolean;
}

const STATUS: Record<Phase, string> = {
  reading: "Get ready",
  recording: "Listening, speak clearly",
  processing: "Transcribing...",
};

/** The spoken answer: a small mic that pulses while recording, and the words heard so far. */
export default function Microphone({ phase, transcript, error, liveSupported }: Props) {
  const listening = phase === "recording";

  return (
    <div className="flex flex-col">
      <div className="mb-2 flex h-7 items-center gap-2">
        <span className="relative grid h-7 w-7 shrink-0 place-items-center">
          {listening && (
            <motion.span
              animate={{ scale: [1, 1.6, 1], opacity: [0.6, 0.15, 0.6] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="absolute inset-0 rounded-full bg-orange/30"
            />
          )}
          <span
            className={`relative grid h-7 w-7 place-items-center rounded-full text-white ${
              listening ? "bg-rose-600" : "bg-gradient-to-br from-[#E2740A] to-[#FBBF24]"
            }`}
          >
            {listening ? <Square size={12} /> : <Mic size={14} />}
          </span>
        </span>
        <span className="text-xs font-extrabold tracking-widest text-orange">YOUR ANSWER</span>
        <span className="ml-auto text-xs font-bold text-navy/60 dark:text-cream/60" aria-live="polite">
          {STATUS[phase]}
        </span>
      </div>

      <div className="h-28 overflow-y-auto rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-border bg-secondary/60 p-4 md:h-36">
        <p className="leading-relaxed text-navy dark:text-cream">
          {transcript || (
            <span className="italic text-navy/40">
              {liveSupported ? "Your words will appear here as you speak..." : "Your spoken answer will appear here when you finish..."}
            </span>
          )}
        </p>
      </div>

      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  );
}
