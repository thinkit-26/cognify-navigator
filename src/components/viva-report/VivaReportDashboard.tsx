import { Children, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { getChapters } from "@/lib/viva/api";
import { Skeleton, SkeletonRows } from "@/components/Skeleton";
import { CLASS_OPTIONS, classKey, classLabel } from "@/lib/classes";
import type { Tables } from "@/integrations/supabase/types";
import { downloadVivaReport } from "@/lib/viva/report";
import {
  PASS_MARK,
  WEAK_TOPIC_BELOW,
  buildClassReport,
  buildStudentReport,
  flagSummary,
  monotonePath,
  VERDICT_TEXT,
  followUpOutcome,
  niceTopic,
  paperName,
  practicePlan,
  verdictOf,
  prognosis,
  scoreColor,
  type Session,
  type SlimAnswer,
  type StudentReport,
} from "@/lib/viva/dashboardData";
import "./report.css";

type Answer = Tables<"viva_answers">;
type MarkChange = Tables<"viva_mark_changes">;
type Flag = Pick<Tables<"viva_flags">, "session_id" | "kind" | "question_number" | "detail" | "at">;

const FLAG_TEXT: Record<string, string> = {
  tab_hidden: "left the viva tab",
  left_fullscreen: "left full screen",
  paste: "pasted text",
};
type ChangeMark = (a: Answer, score: number, reason: string) => Promise<string | null>;
type Profile = { full_name: string; class_level: string | null };

const pct = (n: number) => `${Math.round(n)}%`;
const VERDICT_COLOR = { correct: "var(--good)", partly: "var(--mid)", incorrect: "var(--bad)" } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { timeStyle: "short" });

// Adds the "in" class once the card scrolls into view, which starts its entrance animation.
function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return setSeen(true);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`card ${seen ? "in" : ""} ${className}`}>
      {title && <h3>{title}</h3>}
      {children}
    </div>
  );
}

function Stat({ value, label, color }: { value: string | number; label: string; color?: string }) {
  return (
    <Card>
      <div className="num" style={color ? { color } : undefined}>{value}</div>
      <div className="label">{label}</div>
    </Card>
  );
}

/** Shows `rows` entries; the rest scroll inside the list. Heights are measured, so rows may differ. */
function ScrollList({ children, rows = 4, className = "" }: { children: ReactNode; rows?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [max, setMax] = useState<number>();
  const count = Children.count(children);
  useLayoutEffect(() => {
    const measure = () => {
      const kids = ref.current?.children as HTMLCollectionOf<HTMLElement> | undefined;
      setMax(kids && kids.length > rows ? kids[rows].offsetTop - kids[0].offsetTop : undefined);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [count, rows]);
  return (
    <>
      <div ref={ref} className={`scroll ${className}`} style={max ? { maxHeight: max } : undefined}>
        {children}
      </div>
      {count > rows && <p className="more">Scroll for {count - rows} more</p>}
    </>
  );
}

// First topic plus how many more, wrapped onto two lines that fit under its point; the full name is in the hover box.
function topicLines(topic: string, max: number): string[] {
  const [first, ...rest] = topic.split(", ");
  const words = (rest.length ? `${first} +${rest.length}` : first).split(" ");
  const lines = [""];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (!cur || `${cur} ${w}`.length <= max) lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
    else lines.push(w);
  }
  const out = lines.slice(0, 2).map((l) => (l.length > max ? `${l.slice(0, max - 1)}…` : l));
  if (lines.length > 2 && !out[1].endsWith("…")) out[1] = `${out[1].slice(0, max - 1)}…`;
  return out;
}

function TrendChart({ trend }: { trend: StudentReport["trend"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 1000, H = 250, L = 30, R = 12, T = 14, B = 40;
  const PAD = 50; // room for the first and last topic labels
  const step = trend.length > 1 ? (W - L - R - 2 * PAD) / (trend.length - 1) : W - L - R;
  const x = (i: number) => (trend.length === 1 ? (L + W - R) / 2 : L + PAD + i * step);
  const y = (v: number) => H - B - (v / 100) * (H - B - T);
  const pts = trend.map((t, i) => ({ x: x(i), y: y(t.score) }));
  const maxChars = Math.max(6, Math.floor(step / 6.4));
  const h = hover == null ? null : trend[hover];
  return (
    <div className="trend-scroll">
    <div className="trend" onMouseLeave={() => setHover(null)}>
    <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Score trend over the last viva attempts, by topic">
      {[0, 25, 50, 75, 100].map((g) => (
        <g key={g}>
          <line className="grid-l" x1={L} x2={W - R} y1={y(g)} y2={y(g)} />
          <text className="axis" x={L - 6} y={y(g) + 3} textAnchor="end">{g}</text>
        </g>
      ))}
      <line className="pass" x1={L} x2={W - R} y1={y(PASS_MARK)} y2={y(PASS_MARK)} />
      <text className="axis" x={W - R} y={y(PASS_MARK) - 4} textAnchor="end" style={{ fill: "var(--good)" }}>PASS {PASS_MARK}</text>
      {hover != null && <line className="guide" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />}
      <g className="reveal">
        <path className="line" d={monotonePath(pts)} />
        {trend.map((t, i) => (
          <circle key={t.id} className="dot" cx={pts[i].x} cy={pts[i].y} r={hover === i ? 6.5 : 4.5} fill={scoreColor(t.score)} stroke="#fff" strokeWidth={2} />
        ))}
      </g>
      {trend.map((t, i) => (
        <text key={t.id} className="axis" x={x(i)} y={H - B + 16} textAnchor="middle">
          {topicLines(t.topic, maxChars).map((line, n) => (
            <tspan key={n} x={x(i)} dy={n ? 12 : 0}>{line}</tspan>
          ))}
        </text>
      ))}
      {/* One hover (or tap, or focus) zone per attempt, as wide as the gap between points. */}
      {trend.map((t, i) => (
        <rect
          key={t.id}
          className="hit"
          x={x(i) - step / 2}
          y={T}
          width={step}
          height={H - T}
          tabIndex={0}
          aria-label={`${t.topic}, ${t.label}: ${Math.round(t.score)}%`}
          onMouseEnter={() => setHover(i)}
          onFocus={() => setHover(i)}
          onBlur={() => setHover(null)}
          onClick={() => setHover(i)}
        />
      ))}
    </svg>
      {h && hover != null && (
        <div
          className={`tip ${h.score > 70 ? "below" : ""}`}
          style={{ left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%`, top: `${(y(h.score) / H) * 100}%` }}
          aria-hidden
        >
          <b style={{ color: scoreColor(h.score) }}>{pct(h.score)}</b>
          <span>{h.topic}</span>
          <small>{h.label}</small>
        </div>
      )}
    </div>
    </div>
  );
}

function Prognosis({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <p key={text} className="prog" aria-label={text} style={{ ["--step" as string]: `${Math.min(0.14, 1.4 / words.length)}s` }}>
      {words.map((w, i) => (
        <span key={i} aria-hidden style={{ ["--i" as string]: i }}>{w}&nbsp;</span>
      ))}
    </p>
  );
}

// Admin only: change one answer's mark with a reason the student will see.
function MarkEditor({ a, onSave }: { a: Answer; onSave: ChangeMark }) {
  const [open, setOpen] = useState(false);
  const [score, setScore] = useState(String(a.score ?? 0));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!open) {
    return <button type="button" className="linkbtn" onClick={() => setOpen(true)}>Change mark</button>;
  }
  return (
    <form
      className="markedit"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const failed = await onSave(a, Number(score), reason);
        setBusy(false);
        if (failed) return setErr(failed);
        setOpen(false);
        setReason("");
        setErr("");
      }}
    >
      <select value={score} onChange={(e) => setScore(e.target.value)} aria-label="New mark out of 10">
        {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i} / 10</option>)}
      </select>
      <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required placeholder="Reason (the student sees this)" aria-label="Reason for the change" />
      <button type="submit" className="btn" disabled={busy || !reason.trim()}>{busy ? "Saving..." : "Save"}</button>
      <button type="button" className="btn" onClick={() => { setOpen(false); setErr(""); }}>Cancel</button>
      {err && <p className="fb" style={{ color: "var(--bad)", flexBasis: "100%" }}>{err}</p>}
    </form>
  );
}

function Attempt({ s, answers, onOpen, onChangeMark, flags }: {
  s: Session;
  answers: Answer[] | undefined;
  onOpen: () => void;
  onChangeMark?: ChangeMark;
  flags?: Flag[];
}) {
  const score = s.overall_score != null ? Number(s.overall_score) : null;
  return (
    <details onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && onOpen()}>
      <summary>
        <span className="grow">
          <span className="name" title={paperName(s)}>{paperName(s)}</span>
          <small>
            {s.status === "completed" ? `${s.correct_count ?? 0} of ${s.total_questions ?? "?"} correct` : "In progress"}
            {flags?.length ? <span style={{ color: "var(--bad)" }}> · {flags.length} integrity flag{flags.length === 1 ? "" : "s"}</span> : null}
          </small>
        </span>
        <span className="when">{day(s.started_at)}<small>{clock(s.started_at)}</small></span>
        <b className="mono" style={{ color: score == null ? "var(--faint)" : scoreColor(score) }}>{score == null ? "-" : pct(score)}</b>
      </summary>
      <div style={{ paddingBottom: 12 }}>
        {s.overall_feedback && <p className="q">{s.overall_feedback}</p>}
        {!!flags?.length && (
          <div className="q">
            <p><b>Integrity flags</b> (notes, not penalties)</p>
            <ul className="log">
              {flags.map((f, i) => (
                <li key={i}>
                  {f.question_number ? `Q${f.question_number}: ` : ""}{FLAG_TEXT[f.kind] ?? f.kind}{f.detail ? ` (${f.detail})` : ""}
                  <small>{clock(f.at)}</small>
                </li>
              ))}
            </ul>
          </div>
        )}
        {!answers && <SkeletonRows count={2} row="h-16 rounded-[10px]" className="space-y-2 pb-2" />}
        {answers?.length === 0 && <p className="empty">No answers saved for this attempt.</p>}
        {answers?.map((a) => (
          <div key={a.id} className="q">
            <p><b>{a.question_number ? `Q${a.question_number}. ` : ""}{a.question}</b></p>
            <p style={{ color: "var(--soft)" }}>{a.student_answer}</p>
            {a.follow_up_question && (
              <>
                <p><b>Follow-up:</b> {a.follow_up_question}</p>
                <p style={{ color: "var(--soft)" }}>{a.follow_up_answer || "No reply"}</p>
                <p className="fb" style={{ color: a.score_before_follow_up != null ? "var(--good)" : "var(--soft)" }}>{followUpOutcome(a)}</p>
              </>
            )}
            {a.score != null && (
              <p className="fb" style={{ color: VERDICT_COLOR[verdictOf(a)] }}>
                {VERDICT_TEXT[verdictOf(a)]} · {a.score}/10{a.feedback ? ` - ${a.feedback}` : ""}
              </p>
            )}
            {a.teacher_reason && (
              <p className="fb teacher">
                Mark changed by teacher{a.score_before_teacher != null ? ` from ${a.score_before_teacher}` : ""}: {a.teacher_reason}
              </p>
            )}
            {onChangeMark && <MarkEditor a={a} onSave={onChangeMark} />}
          </div>
        ))}
      </div>
    </details>
  );
}

type Practice = { start: (topics: string[]) => void; busy: boolean; message: string };

function StudentView({ name, classAvg, sessions, slim, loadAnswers, cache, onChangeMark, flags, practice }: {
  name: string | null;
  classAvg: number | null;
  sessions: Session[];
  slim: SlimAnswer[];
  loadAnswers: (sessionId: string) => void;
  cache: Record<string, Answer[]>;
  onChangeMark?: ChangeMark;
  flags?: Record<string, Flag[]>;
  practice?: Practice; // the student's own dashboard only
}) {
  const r = useMemo(() => buildStudentReport(sessions, slim), [sessions, slim]);
  const attempts = [...sessions].sort((a, b) => b.started_at.localeCompare(a.started_at));
  return (
    <>
      <div className="grid stats">
        <Stat value={r.count} label="Vivas taken" />
        <Stat value={r.count ? pct(r.avg) : "-"} label="Average" color={r.count ? scoreColor(r.avg) : undefined} />
        <Stat value={r.count ? pct(r.best) : "-"} label="Best" color={r.count ? scoreColor(r.best) : undefined} />
        <Stat value={r.count ? `${r.passed}/${r.count}` : "-"} label={`Passed (${PASS_MARK}%+)`} />
      </div>
      <Card title="Prognosis"><Prognosis text={prognosis(r, name, classAvg)} /></Card>
      <div className="stack">
        <Card title="Score trend">
          {r.trend.length ? <TrendChart trend={r.trend} /> : <p className="empty">No finished vivas yet.</p>}
        </Card>
        <Card title="Topic accuracy">
          {r.topics.length ? (
            <ScrollList className="bars">
              {r.topics.map((t) => (
                <div className="row" key={t.topic}>
                  <span className="name" title={niceTopic(t.topic)}>{niceTopic(t.topic)}</span>
                  <b style={{ color: scoreColor(t.accuracy) }}>{pct(t.accuracy)}</b>
                  <div className="track"><div className="fill" style={{ ["--w" as string]: `${t.accuracy}%`, background: scoreColor(t.accuracy) }} /></div>
                </div>
              ))}
            </ScrollList>
          ) : <p className="empty">Topics appear after a finished viva.</p>}
        </Card>
        <Card title="Fix it first">
          {r.weak.length ? (
            <ScrollList className="bars">
              {r.weak.map((t) => (
                <div className="row" key={t.topic}>
                  <span className="name" title={niceTopic(t.topic)}>{niceTopic(t.topic)}</span>
                  <b style={{ color: scoreColor(t.accuracy) }}>{pct(t.accuracy)}</b>
                </div>
              ))}
            </ScrollList>
          ) : <p className="empty">No topic is under 75%.</p>}
          {practice && r.weak.length > 0 && (
            <div className="practice">
              <button type="button" className="btn" disabled={practice.busy} onClick={() => practice.start(r.weak.map((t) => t.topic))}>
                {practice.busy ? "Setting up..." : "Practise these topics"}
              </button>
              <span>A short viva on your weakest topics (up to 4).</span>
              {practice.message && <p role="alert">{practice.message}</p>}
            </div>
          )}
        </Card>
        <Card title="Attempts">
          {attempts.length === 0 ? (
            <p className="empty">No attempts yet.</p>
          ) : (
            <ScrollList>
              {attempts.map((s) => (
                <Attempt key={s.id} s={s} answers={cache[s.session_id]} onOpen={() => loadAnswers(s.session_id)} onChangeMark={onChangeMark} flags={flags?.[s.session_id]} />
              ))}
            </ScrollList>
          )}
        </Card>
      </div>
    </>
  );
}

function ClassView({ sessions, slim, names, pick, changes, flags }: {
  sessions: Session[];
  slim: SlimAnswer[];
  names: Record<string, Profile>;
  pick: (id: string) => void;
  changes: MarkChange[];
  flags: Record<string, Flag[]>;
}) {
  const c = useMemo(() => buildClassReport(sessions, slim), [sessions, slim]);
  const flagged = useMemo(() => flagSummary(sessions, flags), [sessions, flags]);
  const nameOf = (id: string) => names[id]?.full_name || "Unnamed student";
  const max = Math.max(1, ...c.bands);
  const medals = ["m1", "m2", "m3"];
  return (
    <>
      <div className="grid stats">
        <Stat value={c.students} label="Students" />
        <Stat value={c.attempts} label="Attempts" />
        <Stat value={c.classAvg == null ? "-" : pct(c.classAvg)} label="Class average" color={c.classAvg == null ? undefined : scoreColor(c.classAvg)} />
        <Stat value={c.rows.filter((r) => r.avg >= PASS_MARK).length} label={`Averaging ${PASS_MARK}%+`} />
      </div>
      <div className="grid two">
        <Card title="Spread of student averages">
          {c.rows.length ? (
            <div className="hist" role="img" aria-label="Number of students in each 10 percent score band">
              {c.bands.map((n, i) => (
                <div className="col" key={i} title={`${i * 10}-${i === 9 ? 100 : i * 10 + 9}%: ${n}`}>
                  {n || ""}
                  <i style={{ ["--h" as string]: `${(n / max) * 100}px`, ["--i" as string]: i, background: scoreColor(i * 10 + 5), opacity: n ? 1 : 0.15 }} />
                  {i * 10}
                </div>
              ))}
            </div>
          ) : <p className="empty">No finished vivas yet.</p>}
        </Card>
        <Card title="Where the class struggles">
          {c.struggling.length ? (
            <ScrollList className="bars">
              {c.struggling.map((t) => (
                <div className="row" key={t.topic}>
                  <span className="name" title={niceTopic(t.topic)}>{niceTopic(t.topic)}</span>
                  <b style={{ color: scoreColor(t.accuracy) }}>{pct(t.accuracy)}</b>
                  <div className="track"><div className="fill" style={{ ["--w" as string]: `${t.accuracy}%`, background: scoreColor(t.accuracy) }} /></div>
                  {/* Who is below the line on this topic; a name opens that student's report. */}
                  <details className="who">
                    <summary>{t.weak.length} of {t.students} student{t.students === 1 ? "" : "s"} under {WEAK_TOPIC_BELOW}%</summary>
                    <span className="names">
                      {t.weak.map((id) => (
                        <button type="button" key={id} onClick={() => pick(id)}>{nameOf(id)}</button>
                      ))}
                    </span>
                  </details>
                </div>
              ))}
            </ScrollList>
          ) : <p className="empty">No topic is under {PASS_MARK}% yet.</p>}
        </Card>
      </div>
      <div style={{ marginTop: 14 }}>
        <Card title="Integrity flags">
          <p className="sub-note">
            Notes, not penalties: leaving the viva tab, leaving full screen, or pasting text. {flagged.length} of {c.students} student
            {c.students === 1 ? "" : "s"} {flagged.length === 1 ? "has" : "have"} any.
          </p>
          {flagged.length === 0 ? (
            <p className="empty">No integrity flags yet.</p>
          ) : (
            <ScrollList className="flags">
              {flagged.map((f) => (
                <div className="flag" key={f.userId}>
                  <button type="button" onClick={() => pick(f.userId)}>{nameOf(f.userId)}</button>
                  <span className="mono" style={{ color: "var(--soft)" }}>
                    {f.flaggedVivas} of {f.vivas} viva{f.vivas === 1 ? "" : "s"} · last {day(f.last)}
                  </span>
                  <b className="mono" style={{ color: "var(--bad)" }} title="Flags in all">{f.total}</b>
                  <span className="kinds">
                    {Object.entries(f.kinds).map(([kind, n]) => (
                      <span key={kind} className="kind">{n} × {FLAG_TEXT[kind] ?? kind}</span>
                    ))}
                  </span>
                </div>
              ))}
            </ScrollList>
          )}
        </Card>
      </div>
      <div style={{ marginTop: 14 }}>
        <Card title="Leaderboard">
          {c.rows.length === 0 && <p className="empty">No finished vivas yet.</p>}
          <ol className="lb">
            {c.rows.map((r, i) => (
              <li key={r.userId}>
                <span className="rank">{i < 3 ? <span className={`medal ${medals[i]}`}>{i + 1}</span> : i + 1}</span>
                <button type="button" onClick={() => pick(r.userId)}>{names[r.userId]?.full_name || "Unnamed student"}</button>
                <span className="mono" style={{ color: "var(--soft)" }}>{r.count} viva{r.count === 1 ? "" : "s"}</span>
                <b className="mono" style={{ color: scoreColor(r.avg) }}>{pct(r.avg)}</b>
              </li>
            ))}
          </ol>
        </Card>
      </div>
      <div style={{ marginTop: 14 }}>
        <Card title="Recent mark changes">
          {changes.length === 0 && <p className="empty">No marks changed yet.</p>}
          <ul className="log">
            {changes.map((m) => (
              <li key={m.id}>
                {names[m.changed_by]?.full_name || "A teacher"} changed {names[m.student_id]?.full_name || "a student"}'s mark from {m.old_score ?? "-"} to {m.new_score}: {m.reason}
                <small>{day(m.changed_at)} {clock(m.changed_at)} · {m.question}</small>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

// mode "student": the signed-in student's own results. mode "admin": every student (row level
// security only returns other students' rows to an admin session) with a picker for one student.
export function VivaReportDashboard({ mode, initialStudent = null }: { mode: "student" | "admin"; initialStudent?: string | null }) {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [slim, setSlim] = useState<SlimAnswer[]>([]);
  const [names, setNames] = useState<Record<string, Profile>>({});
  const [cache, setCache] = useState<Record<string, Answer[]>>({});
  const [sel, setSel] = useState(initialStudent ?? "all");
  // Teachers can look at one class at a time: "all", "9".."12", or "none" (no class set yet).
  const [cls, setCls] = useState("all");
  const [me, setMe] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [changes, setChanges] = useState<MarkChange[]>([]);
  const [flags, setFlags] = useState<Record<string, Flag[]>>({});
  const navigate = useNavigate();
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [practiceMessage, setPracticeMessage] = useState("");

  // A practice viva goes through the normal start: the picks are saved, then the instructions page starts it.
  const startPractice = async (weakTopics: string[]) => {
    setPracticeBusy(true);
    setPracticeMessage("");
    try {
      const plan = practicePlan(weakTopics, await getChapters());
      if (!plan.topics.length) {
        setPracticeMessage("These topics aren't in the question bank any more. Pick topics from a new viva instead.");
        return;
      }
      localStorage.setItem("selectedChapters", JSON.stringify(plan.chapters));
      localStorage.setItem("selectedTopics", JSON.stringify(plan.topics));
      navigate({ to: "/viva/instructions" });
    } catch {
      setPracticeMessage("We couldn't set up the practice viva. Check your internet connection and try again.");
    } finally {
      setPracticeBusy(false);
    }
  };

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getSession();
      const user = auth.session?.user;
      if (!user) return setError("Sign in to see your results.");
      let q = supabase.from("viva_sessions").select("*").order("started_at", { ascending: false }).limit(500);
      if (mode === "student") q = q.eq("user_id", user.id);
      const { data, error: sErr } = await q;
      if (sErr) return setError("Couldn't load viva results. Try again.");
      setSessions(data ?? []);
      const log =
        mode === "admin"
          ? (await supabase.from("viva_mark_changes").select("*").order("changed_at", { ascending: false }).limit(20)).data ?? []
          : [];
      setChanges(log);
      const ids = [...new Set([...(data ?? []).map((s) => s.user_id), ...log.map((m) => m.changed_by), user.id])];
      const [profs, ans] = await Promise.all([
        supabase.from("profiles").select("id, full_name, class_level").in("id", ids),
        data?.length
          ? supabase.from("viva_answers").select("id, session_id, user_id, topic, is_correct").in("session_id", data.map((s) => s.session_id)).limit(5000)
          : Promise.resolve({ data: [] as SlimAnswer[] }),
      ]);
      if (mode === "admin" && data?.length) {
        const { data: f } = await supabase
          .from("viva_flags")
          .select("session_id, kind, question_number, detail, at")
          .in("session_id", data.map((s) => s.session_id))
          .order("at", { ascending: true })
          .limit(5000);
        const bySession: Record<string, Flag[]> = {};
        for (const row of f ?? []) (bySession[row.session_id] ??= []).push(row);
        setFlags(bySession);
      }
      const map = Object.fromEntries((profs.data ?? []).map((p) => [p.id, { full_name: p.full_name, class_level: p.class_level }]));
      setNames(map);
      setSlim((ans.data ?? []) as SlimAnswer[]);
      setMe({ id: user.id, name: map[user.id]?.full_name || (user.user_metadata?.full_name as string | undefined) || "Student" });
    })();
  }, [mode]);

  const loadAnswers = async (sessionId: string) => {
    if (cache[sessionId]) return;
    const { data } = await supabase.from("viva_answers").select("*").eq("session_id", sessionId).order("question_number", { ascending: true });
    setCache((c) => ({ ...c, [sessionId]: data ?? [] }));
  };

  // Goes through the viva_change_mark database function, which checks the caller is an admin,
  // logs the change and recalculates the attempt. Returns an error message, or null when saved.
  const changeMark: ChangeMark = async (a, score, reason) => {
    const { data, error: rpcErr } = await supabase.rpc("viva_change_mark", { p_answer_id: a.id, p_score: score, p_reason: reason });
    if (rpcErr) return rpcErr.message || "Couldn't save the mark. Try again.";
    const totals = data as { overall_score: number; correct_count: number };
    const isCorrect = score >= 7;
    setCache((c) => ({
      ...c,
      [a.session_id]: (c[a.session_id] ?? []).map((x) =>
        x.id === a.id
          ? { ...x, score, is_correct: isCorrect, teacher_reason: reason.trim(), score_before_teacher: x.score_before_teacher ?? x.score }
          : x,
      ),
    }));
    setSlim((list) => list.map((x) => (x.id === a.id ? { ...x, is_correct: isCorrect } : x)));
    setSessions((list) => list && list.map((s) => (s.session_id === a.session_id ? { ...s, ...totals } : s)));
    setChanges((list) => [
      {
        id: crypto.randomUUID(),
        answer_id: a.id,
        session_id: a.session_id,
        student_id: a.user_id,
        question: a.question,
        changed_by: me?.id ?? "",
        old_score: a.score,
        new_score: score,
        reason: reason.trim(),
        changed_at: new Date().toISOString(),
      },
      ...list,
    ]);
    return null;
  };

  const userId = mode === "student" ? me?.id : sel === "all" ? null : sel;
  const mine = useMemo(() => (userId ? (sessions ?? []).filter((s) => s.user_id === userId) : []), [sessions, userId]);
  const mineSlim = useMemo(() => (userId ? slim.filter((a) => a.user_id === userId) : []), [slim, userId]);

  const classAvg = useMemo(() => (mode === "admin" && sessions ? buildClassReport(sessions, []).classAvg : null), [mode, sessions]);

  const pdf = async () => {
    if (!userId) return;
    setPdfBusy(true);
    try {
      await downloadVivaReport(
        { name: names[userId]?.full_name || me?.name || "Student", id: userId.slice(0, 8).toUpperCase(), classLevel: names[userId]?.class_level ?? null },
        mine,
        mineSlim,
      );
    } catch {
      setError("Couldn't make the report. Try again.");
    } finally {
      setPdfBusy(false);
    }
  };

  const shownName = mode === "student" ? null : userId ? names[userId]?.full_name || "This student" : null;
  const inClassFilter = (id: string) => cls === "all" || (cls === "none" ? classKey(names[id]?.class_level) === null : classKey(names[id]?.class_level) === cls);
  const students = [...new Set((sessions ?? []).map((s) => s.user_id))]
    .filter((id) => inClassFilter(id) || id === sel)
    .sort((a, b) => (names[a]?.full_name ?? "").localeCompare(names[b]?.full_name ?? ""));
  const classSessions = useMemo(() => (sessions ?? []).filter((s) => inClassFilter(s.user_id)), [sessions, cls, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const classSlim = useMemo(() => slim.filter((a) => inClassFilter(a.user_id)), [slim, cls, names]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="vr">
      <div className="bar">
        <div className="head">
          <h2 className="title">{mode === "student" ? (me ? `${me.name}'s report` : "") : userId ? `${shownName}'s report` : `Viva report, ${cls === "all" ? "all students" : cls === "none" ? "students with no class" : classLabel(cls)}`}</h2>
          {mode === "admin" && !userId && <p className="sub">Latest 500 attempts</p>}
          {userId && (
            <button type="button" className="btn" onClick={pdf} disabled={pdfBusy || !mine.some((s) => s.status === "completed")}>
              {pdfBusy ? "Making report..." : "Download report (PDF)"}
            </button>
          )}
        </div>
        {mode === "admin" && sessions && (
          <div className="tools">
            <select value={cls} onChange={(e) => { setCls(e.target.value); setSel("all"); }} aria-label="Class">
              <option value="all">All classes</option>
              {CLASS_OPTIONS.map((c) => (
                <option key={c} value={c}>{`Class ${c}`}</option>
              ))}
              <option value="none">No class set</option>
            </select>
            <select value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Student">
              <option value="all">{cls === "all" ? "All students" : `All of ${cls === "none" ? "no class" : classLabel(cls)}`}</option>
              {students.map((id) => (
                <option key={id} value={id}>{`${names[id]?.full_name || "Unnamed student"} (${classLabel(names[id]?.class_level)})`}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && <p className="empty" style={{ color: "var(--bad)" }}>{error}</p>}
      {!error && sessions === null && (
        // The report's own layout: four numbers, the prognosis, then cards.
        <div role="status">
          <span className="sr-only">Loading results…</span>
          <div className="grid stats">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[88px] rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-28 rounded-xl" />
          <div className="mt-[14px] grid gap-[14px]">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
        </div>
      )}
      {sessions && (mode === "admin" || me) && (mode === "admin" && !userId ? (
        <ClassView sessions={classSessions} slim={classSlim} names={names} pick={setSel} changes={changes} flags={flags} />
      ) : (
        <StudentView
          name={shownName}
          classAvg={classAvg}
          sessions={mine}
          slim={mineSlim}
          loadAnswers={loadAnswers}
          cache={cache}
          onChangeMark={mode === "admin" ? changeMark : undefined}
          flags={mode === "admin" ? flags : undefined}
          practice={mode === "student" ? { start: startPractice, busy: practiceBusy, message: practiceMessage } : undefined}
        />
      ))}
    </div>
  );
}
