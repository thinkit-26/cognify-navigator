import { supabase } from "@/integrations/supabase/client";
import { byChapterOrder, type ChapterOption } from "@/lib/chapters";

export async function listSolutions(cls: number, subject: string, chapter?: string) {
  let q = supabase.from("narrated_solutions").select("*").eq("class_level", cls).eq("subject", subject);
  if (chapter) q = q.eq("chapter", chapter);
  const { data, error } = await q.order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

/** The chapters that have at least one narrated solution, for a class and subject, in book order. */
export async function listSolutionChapters(cls: number, subject: string): Promise<ChapterOption[]> {
  const seen = new Map<string, ChapterOption>();
  for (const s of await listSolutions(cls, subject)) if (!seen.has(s.chapter)) seen.set(s.chapter, { no: s.chapter_no, name: s.chapter });
  return [...seen.values()].sort(byChapterOrder);
}
