// The viva pages' calls, served by the website's own server functions (viva.functions.ts). The
// student's Supabase sign-in is attached to every call by the global auth middleware.
import {
  vivaAnswer,
  vivaChapters,
  vivaEvaluation,
  vivaFollowUp,
  vivaQuestion,
  vivaStart,
  vivaTopics,
  vivaTranscribe,
} from "@/lib/viva/viva.functions";

export const getChapters = () => vivaChapters();

export const getTopics = (chapters: number[]) => vivaTopics({ data: { chapters } });

export const startViva = (chapters: number[], topics: string[]) => vivaStart({ data: { chapters, topics } });

export const getQuestion = (sessionId: string) => vivaQuestion({ data: { sessionId } });

// "already_answered" means the server already has this answer (a retry or a double click): the page
// reloads where the viva is.
export const submitAnswer = (sessionId: string, questionId: number, answer: string) =>
  vivaAnswer({ data: { sessionId, questionId, answer } });

export const submitFollowUp = (sessionId: string, questionId: number, reply: string) =>
  vivaFollowUp({ data: { sessionId, questionId, reply } });

export const getEvaluation = (sessionId: string) => vivaEvaluation({ data: { sessionId } });

/** `hint` is the question on screen: its words help speech-to-text spell subject terms right. */
export async function transcribeAudio(blob: Blob, hint = ""): Promise<string> {
  const form = new FormData();
  form.append("file", blob, "recording.webm");
  form.append("hint", hint.slice(0, 500));
  const { transcript } = await vivaTranscribe({ data: form });
  return transcript;
}
