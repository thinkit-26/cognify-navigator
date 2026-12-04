// Reads viva questions aloud with the browser's own voices. Pitch and rate stay at 1: lowering them
// only makes a voice sound robotic.

// Novelty and old robotic macOS voices; never used for an exam.
const NOVELTY =
  /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|grandma|grandpa|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy)\b/i;

type Voice = Pick<SpeechSynthesisVoice, "name" | "lang">;

function rank(v: Voice): number {
  if (/natural|neural|online/i.test(v.name)) return 0; // Edge
  if (/google/i.test(v.name)) return 1; // Chrome
  if (/premium|enhanced/i.test(v.name)) return 2; // Apple
  return 3;
}

/** The most natural voice for the language, preferring an Indian English accent among equals. */
export function pickVoice<V extends Voice>(voices: V[], lang = "en"): V | null {
  const fits = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(lang) && !NOVELTY.test(v.name));
  const indian = (v: Voice) => (/-in$/i.test(v.lang.replace("_", "-")) ? 0 : 1);
  return fits.sort((a, b) => rank(a) - rank(b) || indian(a) - indian(b))[0] ?? null;
}

function voicesReady(): Promise<SpeechSynthesisVoice[]> {
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  // Chrome fills the list a moment after the page loads.
  return new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1000);
  });
}

/**
 * Speaks the text and calls onDone(true) when it ends, or onDone(false) when this browser cannot
 * speak it. A timer also ends it, so the exam never waits forever on a voice that stalls.
 * Returns a function that stops the speech without calling onDone.
 */
export function speak(text: string, onDone: (spoke: boolean) => void): () => void {
  let finished = false;
  const finish = (spoke: boolean) => {
    if (finished) return;
    finished = true;
    clearTimeout(guard);
    onDone(spoke);
  };
  const words = text.trim().split(/\s+/).length;
  const guard = setTimeout(() => finish(true), 4000 + words * 600);

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    finish(false);
    return () => {};
  }

  void voicesReady().then((voices) => {
    if (finished) return;
    const voice = pickVoice(voices);
    if (!voice) return finish(false);
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 1;
    u.pitch = 1;
    u.onend = () => finish(true);
    // "not-allowed" when the page was reloaded and the student has not clicked yet.
    u.onerror = () => finish(false);
    speechSynthesis.cancel(); // a stuck earlier utterance would hold this one in the queue
    speechSynthesis.speak(u);
  });

  return () => {
    finished = true;
    clearTimeout(guard);
    if (typeof window !== "undefined" && "speechSynthesis" in window) speechSynthesis.cancel();
  };
}
