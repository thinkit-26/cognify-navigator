// The real students: everyone with a login who is not a teacher, with what their viva results say.

import { classKey } from "@/lib/classes";

export interface RosterStudent {
  id: string;
  name: string;
  classKey: string | null;
  vivas: number; // finished vivas
  avg: number | null; // average score of finished vivas
  last: string | null; // when they last started a viva
}

type ProfileRow = { id: string; full_name: string | null; class_level: string | null };
type SessionRow = {
  user_id: string;
  status: string;
  overall_score: number | string | null;
  started_at: string;
};

export function buildRoster(
  profiles: ProfileRow[],
  adminIds: Set<string>,
  sessions: SessionRow[],
): RosterStudent[] {
  const by = new Map<string, SessionRow[]>();
  for (const s of sessions) (by.get(s.user_id) ?? by.set(s.user_id, []).get(s.user_id)!).push(s);
  return profiles
    .filter((p) => !adminIds.has(p.id))
    .map((p) => {
      const mine = by.get(p.id) ?? [];
      const scores = mine
        .filter((s) => s.status === "completed" && s.overall_score != null)
        .map((s) => Number(s.overall_score));
      return {
        id: p.id,
        name: p.full_name?.trim() || "Unnamed student",
        classKey: classKey(p.class_level),
        vivas: scores.length,
        avg: scores.length ? scores.reduce((t, x) => t + x, 0) / scores.length : null,
        last: mine.reduce<string | null>(
          (m, s) => (!m || s.started_at > m ? s.started_at : m),
          null,
        ),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const studentStatus = (avg: number | null) =>
  avg == null ? "No viva yet" : avg >= 80 ? "On track" : avg >= 60 ? "Watch" : "At risk";

/** Students of one class ("9".."12"), or those with no class when key is null. */
export const inClass = (roster: RosterStudent[], key: string | null) =>
  roster.filter((s) => s.classKey === key);
