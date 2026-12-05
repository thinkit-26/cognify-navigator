"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReactMediaRecorder } from "react-media-recorder";
import Microphone from "./Microphone";
import { transcribeAudio } from "@/lib/viva/api";
import { liveTranscriptSupported, startLiveTranscript } from "@/lib/viva/liveTranscript";
import {
  abortResponse,
  noteBlob,
  noteRecordingStart,
  noteRecordingStartFailed,
  noteRecordingStop,
  noteTranscribe,
  type TranscribeStatus,
} from "@/lib/viva/diagnostics";

export type RecordingPhase = "reading" | "recording" | "processing";

interface Props {
  phase: RecordingPhase;
  onTranscriptChange: (transcript: string) => void;
  onTranscriptionDone?: () => void;
  /**
   * Transcription (or capture start) failed. Without this the page sat on
   * "Processing" forever with the student's answer silently lost.
   */
  onTranscriptionFailed?: () => void;
  /** True when the student typed an answer: typed text wins, so the audio is not sent to Deepgram. */
  answerTyped?: () => boolean;
  /** The question on screen, sent with the audio as spelling hints. */
  hint?: string;
}

/** Maps a thrown transcription error onto the status we log. */
function classifyTranscribeError(err: unknown): TranscribeStatus {
  if (err instanceof Error && err.name === "AbortError") return "timeout";
  if (err instanceof Error && /request failed \(\d+\)/.test(err.message)) return "http_error";
  if (err instanceof Error && err.message === "Transcription failed") return "http_error";
  return "network";
}

export default function MicrophoneContainer({
  phase,
  onTranscriptChange,
  onTranscriptionDone,
  onTranscriptionFailed,
  answerTyped,
  hint,
}: Props) {
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const prevPhase = useRef<RecordingPhase>(phase);
  // What the browser heard live. Shown while speaking, and used if the server transcription fails.
  const liveRef = useRef("");
  const stopLive = useRef<(() => void) | null>(null);
  // Set when capture really began; a refused mic never fires onStop, so stopping must not wait for it.
  const started = useRef(false);
  const [liveSupported] = useState(liveTranscriptSupported);

  const handleStop = useCallback(
    async (_blobUrl: string, blob: Blob) => {
      setError(null);
      noteBlob(blob.size);

      if (answerTyped?.()) {
        // The typed answer is what gets marked, so transcribing the audio would only cost money.
        noteTranscribe("typed", "");
        onTranscriptChange(liveRef.current);
        onTranscriptionDone?.();
        return;
      }

      try {
        // No audio at all (the mic was taken away mid-answer): nothing to send.
        if (!blob.size) throw new Error("Empty recording");
        const text = await transcribeAudio(blob, hint);
        noteTranscribe(text.trim() ? "ok" : "empty", text);
        const answer = text.trim() ? text : liveRef.current;
        setTranscript(answer);
        onTranscriptChange(answer);
        onTranscriptionDone?.();
      } catch (err) {
        noteTranscribe(classifyTranscribeError(err), "");
        if (liveRef.current.trim()) {
          // The server could not transcribe, but the browser heard the answer: keep it.
          onTranscriptChange(liveRef.current);
          onTranscriptionDone?.();
          return;
        }
        console.error(err);
        setError("We couldn't turn your speech into text. Answer again, or type your answer.");
        onTranscriptionFailed?.();
      }
    },
    [onTranscriptChange, onTranscriptionDone, onTranscriptionFailed, answerTyped, hint]
  );

  const { startRecording, stopRecording, error: micError } = useReactMediaRecorder({
    audio: true,
    onStart: () => {
      started.current = true;
    },
    onStop: handleStop,
  });

  // Automatically start/stop recording as `phase` changes, driven by the parent page
  useEffect(() => {
    const wasRecording = prevPhase.current === "recording";
    const isRecording = phase === "recording";

    if (!wasRecording && isRecording) {
      setTranscript("");
      setError(null);
      onTranscriptChange("");
      liveRef.current = "";
      started.current = false;
      stopLive.current = startLiveTranscript((text) => {
        liveRef.current = text;
        setTranscript(text);
      });
      // startRecording() awaits getUserMedia, so stamp capture time when it
      // actually resolves rather than when we asked for it.
      void Promise.resolve(startRecording()).then(
        () => noteRecordingStart(),
        (err: unknown) => {
          noteRecordingStartFailed();
          console.error(err);
          setError("We can't use your microphone. Allow microphone access in your browser, or type your answer.");
          onTranscriptionFailed?.();
        }
      );
    }

    if (wasRecording && !isRecording) {
      stopLive.current?.();
      stopLive.current = null;
      noteRecordingStop();
      if (started.current) {
        stopRecording();
      } else {
        // The mic never started (refused or missing), so no audio will arrive. Go on with what
        // the page has: a typed answer, or nothing (the page then asks once more).
        onTranscriptChange(liveRef.current);
        onTranscriptionDone?.();
      }
    }

    prevPhase.current = phase;
  }, [phase, startRecording, stopRecording, onTranscriptChange, onTranscriptionDone, onTranscriptionFailed]);

  // Capture still live when this recorder goes away: record why and flush, so
  // the loss shows up as an anomaly instead of vanishing. No-op once closed.
  useEffect(
    () => () => {
      stopLive.current?.();
      abortResponse("unmount");
    },
    [],
  );

  const shownError =
    error ?? (micError ? "We can't use your microphone. Please type your answer in the typing box." : null);

  return <Microphone phase={phase} transcript={transcript} error={shownError} liveSupported={liveSupported} />;
}
