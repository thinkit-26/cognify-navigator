import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { buildRoster, type RosterStudent } from "@/lib/roster";

/** The real students and their viva results. Teachers only: row level security gives other
 *  students' rows only to an admin session. */
export function useRoster() {
  const [students, setStudents] = useState<RosterStudent[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    const [p, r, s] = await Promise.all([
      supabase.from("profiles").select("id, full_name, class_level").limit(5000),
      supabase.from("user_roles").select("user_id").eq("role", "admin").limit(1000),
      supabase
        .from("viva_sessions")
        .select("user_id, status, overall_score, started_at")
        .limit(5000),
    ]);
    if (p.error || r.error || s.error) return setError("Couldn't load the students. Try again.");
    setStudents(
      buildRoster(p.data ?? [], new Set((r.data ?? []).map((x) => x.user_id)), s.data ?? []),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Sets a student's class ("9".."12", or "" to clear it). Returns an error message, or null. */
  const setClass = async (id: string, value: string) => {
    const { error: e } = await supabase
      .from("profiles")
      .update({ class_level: value || null })
      .eq("id", id);
    if (e) return "Couldn't save the class. Try again.";
    setStudents(
      (list) => list && list.map((s) => (s.id === id ? { ...s, classKey: value || null } : s)),
    );
    return null;
  };

  return { students, error, reload: load, setClass };
}

export type Roster = ReturnType<typeof useRoster>;
