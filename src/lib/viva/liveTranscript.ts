// Shows the student's words while they speak, using the browser's own speech recognition (Chrome,
// Edge, Safari). It is only a preview and a backup: the recorded audio, transcribed on the server,
// stays the answer whenever that transcription works.

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}

type RecognitionCtor = new () => Recognition;

export function liveTranscriptSupported(): boolean {
  return typeof window !== "undefined" && !!recognitionCtor() && !isIOS();
}

// On iPhone and iPad (every browser there is Safari underneath) the page gets one microphone at a
// time: starting speech recognition takes it from the recorder, which then stops or records
// silence mid-answer. So the recording, which is what gets marked, keeps the mic there.
const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function recognitionCtor(): RecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** Starts listening and calls onText with everything heard so far. Returns stop, or null if unsupported. */
export function startLiveTranscript(onText: (text: string) => void): (() => void) | null {
  const Ctor = recognitionCtor();
  if (!Ctor || !liveTranscriptSupported()) return null;

  let stopped = false;
  let heard = ""; // finished phrases, kept across restarts
  let rec: Recognition | null = null;

  const begin = () => {
    rec = new Ctor();
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      if (stopped) return; // the answer window has closed; what was shown is what was heard
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) heard += `${r[0].transcript.trim()} `;
        else interim += r[0].transcript;
      }
      onText(`${heard}${interim}`.trim());
    };
    // Browsers end recognition after a pause; keep the mic open for the whole answer window.
    rec.onend = () => {
      if (!stopped) setTimeout(() => !stopped && safeStart(), 250);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") stopped = true;
    };
    rec.start();
  };

  const safeStart = () => {
    try {
      begin();
    } catch {
      stopped = true;
    }
  };

  safeStart();
  if (stopped) return null;

  return () => {
    stopped = true;
    try {
      rec?.stop();
    } catch {
      // already stopped
    }
  };
}
