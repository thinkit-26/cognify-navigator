import { supabase } from "@/integrations/supabase/client";

// Ties a viva to the signed-in student and records integrity flags. Answers, marks and results are
// saved by the backend, never from the browser (the database refuses score writes from students).
// Logging must never break the exam, so errors are reported to the console and swallowed.

async function currentUserId() {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function logSessionStart(sessionId: string, chapters: number[], topics: string[], totalQuestions?: number) {
  try {
    const userId = await currentUserId();
    if (!userId) return;
    const { error } = await supabase
      .from("viva_sessions")
      .insert({ user_id: userId, session_id: sessionId, chapters, topics, total_questions: totalQuestions ?? null });
    if (error) throw error;
  } catch (err) {
    console.error("viva log: session start failed", err);
  }
}

export type FlagKind = "tab_hidden" | "left_fullscreen" | "paste";

// An integrity flag for the teacher. Uses the local session (no network round trip for the user).
export async function logFlag(sessionId: string, kind: FlagKind, questionNumber: number, detail?: string) {
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    const { error } = await supabase
      .from("viva_flags")
      .insert({ session_id: sessionId, user_id: userId, kind, question_number: questionNumber, detail: detail ?? null });
    if (error) throw error;
  } catch (err) {
    console.error("viva log: flag failed", err);
  }
}
