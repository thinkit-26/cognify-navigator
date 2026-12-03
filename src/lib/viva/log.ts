import { supabase } from "@/integrations/supabase/client";

// Records integrity flags. The attempt, answers, marks and results are saved by the backend under the
// signed-in student, never from the browser (the database refuses those writes from students).
// Logging must never break the exam, so errors are reported to the console and swallowed.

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
