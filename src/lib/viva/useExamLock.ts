import { useCallback } from "react";

const FLAG = "viva_test_active";

// Keys that belong to the viva session
const VIVA_KEYS = [
  "sessionId",
  "selectedChapters",
  "selectedTopics",
  FLAG,
];

/** Full screen needs the student's click, so call this first thing in the click, before any wait:
 *  after a mic prompt or a server call the browser refuses it. Fails quietly where unsupported (iPhone). */
export function enterFullscreen() {
  if (document.fullscreenElement) return;
  document.documentElement.requestFullscreen?.().catch(() => {});
}

function clearAll() {
  VIVA_KEYS.forEach((k) => localStorage.removeItem(k));

  try {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    }
  } catch {
    /* ignore */
  }
}

/**
 * Returns lock/unlock/terminate helpers for the exam flow.
 *
 * - `lockExam()`     – sets the flag (full screen is entered on the click, see enterFullscreen)
 * - `unlockExam()`   – clears all viva state, exits fullscreen
 * - `terminateExam()` – clears state, exits fullscreen, hard-navigates to gate
 */
export function useExamLock() {
  const lockExam = useCallback(() => {
    localStorage.setItem(FLAG, "1");
  }, []);

  const unlockExam = useCallback(() => {
    clearAll();
  }, []);

  const terminateExam = useCallback(() => {
    clearAll();
    window.location.href = "/viva/gate";
  }, []);

  return { lockExam, unlockExam, terminateExam };
}

export function isExamLocked(): boolean {
  return localStorage.getItem(FLAG) === "1";
}
