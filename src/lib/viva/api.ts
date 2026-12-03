import { supabase } from "@/integrations/supabase/client";

export const API_BASE =
  (import.meta.env.VITE_ORALBOT_BACKEND as string | undefined) ??
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : "https://api.cognifyinstitute.com");

const TIMEOUT_MS = 30_000;

async function timedFetch(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  const headers = new Headers(init?.headers);
  // /chapters and /topics stay open, so no sign-in (and no extra CORS preflight) for them.
  // Everything else carries the student's Supabase sign-in, which the backend checks with Supabase.
  const needsToken = url.startsWith(`${API_BASE}/viva/`) || url.startsWith(`${API_BASE}/transcribe`);
  if (needsToken && typeof window !== "undefined") {
    // getSession refreshes an expired access token first.
    const { data } = await supabase.auth.getSession();
    if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  }

  try {
    const response = await fetch(url, { ...init, headers, signal: controller.signal });
    if (needsToken && response.status === 401 && typeof window !== "undefined") {
      // The backend did not accept the sign-in: sign out here too (so the gate does not send the
      // student straight back) and ask them to sign in again.
      await supabase.auth.signOut();
      window.location.assign("/viva/gate");
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

export async function getChapters() {
  const response = await timedFetch(`${API_BASE}/chapters`);

  if (!response.ok) {
    throw new Error(`Failed to fetch chapters (${response.status})`);
  }

  return response.json();
}

export async function getTopics(chapters: number[]) {
  const params = new URLSearchParams();

  chapters.forEach((chapter) =>
    params.append("chapters", chapter.toString())
  );

  const response = await timedFetch(
    `${API_BASE}/topics?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch topics (${response.status})`);
  }

  return response.json();
}

export async function startViva(
  chapters: number[],
  topics: string[]
) {
  const response = await timedFetch(`${API_BASE}/viva/start`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      chapters,
      topics,
    }),
  });

  if (!response.ok) {
    throw new Error(`Unable to start viva (${response.status})`);
  }

  return response.json();
}

export async function getQuestion(sessionId: string) {
  const response = await timedFetch(
    `${API_BASE}/viva/question/${sessionId}`
  );

  if (!response.ok) {
    throw new Error(`Unable to fetch question (${response.status})`);
  }

  return response.json();
}

async function postAnswer(path: string, body: object) {
  const response = await timedFetch(`${API_BASE}/viva/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  // The server already has this answer (a retry after a lost response): reload where the sitting is.
  if (response.status === 409) return { status: "already_answered" as const };

  if (!response.ok) {
    throw new Error(`Unable to submit answer (${response.status})`);
  }

  return response.json();
}

export function submitAnswer(sessionId: string, questionId: number, answer: string) {
  return postAnswer("answer", { session_id: sessionId, question_id: questionId, answer });
}

export function submitFollowUp(sessionId: string, questionId: number, reply: string) {
  return postAnswer("follow-up", { session_id: sessionId, question_id: questionId, reply });
}

export async function transcribeAudio(blob: Blob, responseId?: string): Promise<string> {
  const formData = new FormData();
  formData.append("file", blob, "recording.webm");

  const response = await timedFetch(`${API_BASE}/transcribe/`, {
    method: "POST",
    body: formData,
    // Correlates this upload with the frontend's [viva-diag] line. /transcribe
    // already sends Authorization, which preflights, so this costs nothing extra.
    headers: responseId ? { "X-Viva-Response-Id": responseId } : undefined,
  });

  if (!response.ok) {
    throw new Error(`Transcription request failed (${response.status})`);
  }

  const data = await response.json();

  if (!data.success) {
    throw new Error("Transcription failed");
  }

  return data.transcript || "";
}

export async function getEvaluation(sessionId: string) {
  const response = await timedFetch(`${API_BASE}/viva/evaluation/${sessionId}`);

  if (!response.ok) {
    throw new Error(`Unable to fetch evaluation (${response.status})`);
  }

  return response.json();
}
