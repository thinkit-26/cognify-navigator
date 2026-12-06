import { useState } from "react";
import {
  AlertTriangle,
  ChevronRight,
  GraduationCap,
  TrendingUp,
  Users,
  ClipboardList,
  Award,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GlassCard } from "@/components/dashboard/GlassCard";
import { SkeletonRows } from "@/components/Skeleton";
import { CLASS_OPTIONS, classLabel } from "@/lib/classes";
import { inClass, studentStatus, type RosterStudent } from "@/lib/roster";
import type { Roster } from "@/lib/useRoster";

const ORANGE = "#E2740A";
const GLOW = "#FBBF24";
const TEAL = "#0EA5A4";
const VIOLET = "#7C5CFF";
const ROSE = "#F43F5E";
const GREEN = "#22C55E";

const tooltipStyle = {
  background: "#fff",
  border: "2px solid #112D57",
  borderRadius: 0,
  fontSize: 12,
};
const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "-";
const pct = (n: number) => `${Math.round(n)}%`;

function Empty({ text }: { text: string }) {
  return (
    <div className="border-2 border-dashed border-navy/20 px-6 py-8 text-center text-sm text-navy/55 dark:border-white/15 dark:text-cream/55">
      {text}
    </div>
  );
}

function Loading({ roster }: { roster: Roster }) {
  if (roster.error)
    return (
      <div className="flex flex-wrap items-center gap-3 border-2 border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">
        {roster.error}
        <button
          type="button"
          onClick={roster.reload}
          className="rounded-full border border-rose-300 bg-white px-3 py-1 text-xs font-bold"
        >
          Try again
        </button>
      </div>
    );
  return (
    <SkeletonRows
      count={4}
      row="h-24 rounded-none"
      className="grid gap-3 sm:grid-cols-2 md:grid-cols-4"
    />
  );
}

function StatTile({
  icon,
  label,
  value,
  sub,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  color: string;
}) {
  return (
    <div className="border-2 border-navy/15 bg-white p-4 dark:border-white/15 dark:bg-white/5">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-black uppercase tracking-wider text-navy/55 dark:text-cream/55">
          {label}
        </div>
        <div
          className="grid h-7 w-7 place-items-center text-white"
          style={{ backgroundColor: color }}
        >
          {icon}
        </div>
      </div>
      <div className="mt-1 text-2xl font-black text-navy dark:text-cream sm:text-3xl">{value}</div>
      <div className="text-[11px] text-navy/55 dark:text-cream/55">{sub}</div>
    </div>
  );
}

function StatusBadge({ avg }: { avg: number | null }) {
  const s = studentStatus(avg);
  const tone =
    s === "On track"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
      : s === "Watch"
        ? "bg-orange/15 text-orange"
        : s === "At risk"
          ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
          : "bg-navy/10 text-navy/60 dark:bg-white/10 dark:text-cream/60";
  return (
    <span
      className={`inline-block whitespace-nowrap px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${tone}`}
    >
      {s}
    </span>
  );
}

/* ---------------- OVERVIEW ---------------- */
export function OverviewPanel({
  roster,
  openReport,
  goToStudents,
}: {
  roster: Roster;
  openReport: (id: string) => void;
  goToStudents: () => void;
}) {
  const students = roster.students;
  if (!students) return <Loading roster={roster} />;

  const rated = students.filter((s) => s.avg != null);
  const classAvg = rated.length
    ? rated.reduce((t, s) => t + (s.avg as number), 0) / rated.length
    : null;
  const attention = rated
    .filter((s) => (s.avg as number) < 60)
    .sort((a, b) => (a.avg as number) - (b.avg as number));
  const noClass = inClass(students, null).length;
  const bars = [...rated]
    .sort((a, b) => (b.avg as number) - (a.avg as number))
    .map((s) => ({ name: s.name.split(" ")[0], score: Math.round(s.avg as number) }));
  const byClass = [
    ...CLASS_OPTIONS.map((c) => ({ key: c as string | null, count: inClass(students, c).length })),
    { key: null, count: noClass },
  ];
  const most = Math.max(1, ...byClass.map((c) => c.count));

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <StatTile
          color={ORANGE}
          icon={<Users className="h-4 w-4" />}
          label="Students"
          value={String(students.length)}
          sub={noClass ? `${noClass} without a class` : "all have a class"}
        />
        <StatTile
          color={VIOLET}
          icon={<ClipboardList className="h-4 w-4" />}
          label="Vivas taken"
          value={String(students.reduce((t, s) => t + s.vivas, 0))}
          sub={`${rated.length} student${rated.length === 1 ? "" : "s"} took one`}
        />
        <StatTile
          color={TEAL}
          icon={<TrendingUp className="h-4 w-4" />}
          label="Class avg"
          value={classAvg == null ? "-" : pct(classAvg)}
          sub="average viva score"
        />
        <StatTile
          color={ROSE}
          icon={<AlertTriangle className="h-4 w-4" />}
          label="Need attention"
          value={String(attention.length)}
          sub="average below 60%"
        />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <GlassCard
          title="Students by class"
          icon={<GraduationCap className="h-4 w-4 text-orange" />}
        >
          {students.length === 0 ? (
            <Empty text="No students have signed up yet." />
          ) : (
            <div className="space-y-3">
              {byClass.map((c) => (
                <div key={c.key ?? "none"}>
                  <div className="flex items-center justify-between text-sm font-bold text-navy dark:text-cream">
                    <span>{classLabel(c.key)}</span>
                    <span>{c.count}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden bg-navy/10 dark:bg-white/10">
                    <div
                      className={`h-full ${c.key ? "bg-orange" : "bg-navy/30"}`}
                      style={{ width: `${(c.count / most) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={goToStudents}
                className="pt-1 text-xs font-bold text-orange underline"
              >
                Open the class roster
              </button>
            </div>
          )}
        </GlassCard>

        <GlassCard
          className="lg:col-span-2"
          title="Average viva score, by student"
          icon={<Award className="h-4 w-4 text-orange" />}
        >
          {bars.length === 0 ? (
            <Empty text="No finished vivas yet. Scores appear here once students complete one." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bars} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(17,45,87,0.08)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="name"
                    stroke="currentColor"
                    className="text-navy/50 dark:text-cream/40"
                    fontSize={10}
                  />
                  <YAxis
                    stroke="currentColor"
                    className="text-navy/50 dark:text-cream/40"
                    fontSize={11}
                    domain={[0, 100]}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="score">
                    {bars.map((b, i) => (
                      <Cell key={i} fill={b.score >= 80 ? GREEN : b.score >= 60 ? GLOW : ROSE} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassCard>
      </div>

      <div className="mt-5">
        <GlassCard
          title="Needs attention"
          subtitle="Average viva score below 60%"
          icon={<AlertTriangle className="h-4 w-4 text-orange" />}
        >
          {attention.length === 0 ? (
            <Empty text="Nobody is below 60% right now." />
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {attention.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openReport(s.id)}
                  className="group flex items-center justify-between gap-2 border-2 border-navy/10 bg-white p-2.5 text-left transition hover:border-orange dark:border-white/10 dark:bg-white/5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-navy dark:text-cream">
                      {s.name}
                    </div>
                    <div className="text-[10px] font-bold text-navy/55 dark:text-cream/55">
                      {classLabel(s.classKey)} · {pct(s.avg as number)}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-navy/30 group-hover:text-orange" />
                </button>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </>
  );
}

/* ---------------- STUDENTS, class by class ---------------- */
function ClassSelect({ student, roster }: { student: RosterStudent; roster: Roster }) {
  const [msg, setMsg] = useState("");
  return (
    <div>
      <select
        aria-label={`Class for ${student.name}`}
        value={student.classKey ?? ""}
        onChange={async (e) => setMsg((await roster.setClass(student.id, e.target.value)) ?? "")}
        className="border-2 border-navy/20 bg-white px-2 py-1 text-xs font-bold text-navy dark:border-white/20 dark:bg-white/5 dark:text-cream"
      >
        <option value="">No class</option>
        {CLASS_OPTIONS.map((c) => (
          <option key={c} value={c}>{`Class ${c}`}</option>
        ))}
      </select>
      {msg && <div className="mt-1 text-[10px] font-bold text-rose-600">{msg}</div>}
    </div>
  );
}

export function StudentsPanel({
  roster,
  openReport,
}: {
  roster: Roster;
  openReport: (id: string) => void;
}) {
  const students = roster.students;
  if (!students) return <Loading roster={roster} />;
  if (students.length === 0)
    return (
      <Empty text="No students have signed up yet. They appear here as soon as they create an account." />
    );

  const groups = [...CLASS_OPTIONS.map((c) => c as string | null), null]
    .map((key) => ({ key, list: inClass(students, key) }))
    .filter((g) => g.list.length);

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <GlassCard
          key={g.key ?? "none"}
          title={classLabel(g.key)}
          subtitle={`${g.list.length} student${g.list.length === 1 ? "" : "s"}${g.key ? "" : ", set their class so they show up in the right group"}`}
          icon={<GraduationCap className="h-4 w-4 text-orange" />}
        >
          <div className="divide-y divide-navy/10 dark:divide-white/10">
            {g.list.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                <div className="min-w-[10rem] flex-1">
                  <div className="font-extrabold text-navy dark:text-cream">{s.name}</div>
                  <div className="text-[11px] text-navy/55 dark:text-cream/55">
                    {s.vivas} viva{s.vivas === 1 ? "" : "s"} finished · last {day(s.last)}
                  </div>
                </div>
                <div className="flex w-32 items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden bg-navy/10 dark:bg-white/10">
                    <div className="h-full bg-orange" style={{ width: `${s.avg ?? 0}%` }} />
                  </div>
                  <span className="w-9 text-right text-sm font-bold text-navy dark:text-cream">
                    {s.avg == null ? "-" : pct(s.avg)}
                  </span>
                </div>
                <StatusBadge avg={s.avg} />
                <ClassSelect student={s} roster={roster} />
                <button
                  type="button"
                  onClick={() => openReport(s.id)}
                  className="inline-flex items-center gap-1 border-2 border-navy/20 px-3 py-1 text-xs font-bold text-navy transition hover:border-orange dark:border-white/20 dark:text-cream"
                >
                  Viva report <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </GlassCard>
      ))}
    </div>
  );
}
