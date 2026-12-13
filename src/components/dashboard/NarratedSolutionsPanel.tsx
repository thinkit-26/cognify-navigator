import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SkeletonRows } from "@/components/Skeleton";
import { AdminGate } from "@/components/dashboard/AdminGate";
import { PyqPick as Pick } from "@/components/PyqPick";
import { PYQ_SUBJECTS } from "@/data/pyqSubjects";
import { chapterOptions, type ChapterOption } from "@/lib/chapters";
import { listSolutions } from "@/lib/narratedSolutions";
import { withTimeout } from "@/lib/withTimeout";
import { youtubeId, youtubeWatchUrl } from "@/lib/youtube";

type Item = Awaited<ReturnType<typeof listSolutions>>[number];

const input =
  "h-12 w-full rounded-full border-2 border-navy/30 bg-white px-5 text-sm font-bold text-navy focus:border-navy focus:outline-none dark:bg-white/5 dark:text-cream";
const label = "mb-2 block text-xs font-bold tracking-[0.2em] text-orange";
const key = (o: ChapterOption) => (o.no != null ? `n:${o.no}` : `x:${o.name}`);

function SolutionsForm() {
  const [cls, setCls] = useState<number | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [chapter, setChapter] = useState("");
  const [chapterNo, setChapterNo] = useState<number | null>(null); // its place in the book; null for a chapter typed by hand
  const [typing, setTyping] = useState(false);
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState<Item[]>([]);
  const [listing, setListing] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let stale = false;
    setExisting([]);
    if (!cls || !subject) return;
    setListing(true);
    listSolutions(cls, subject)
      .then(
        (x) => !stale && setExisting(x),
        () => !stale && setMsg("Could not load the uploaded videos."),
      )
      .finally(() => !stale && setListing(false));
    return () => {
      stale = true;
    };
  }, [cls, subject, reload]);

  const options = useMemo(() => chapterOptions(cls, subject, existing), [cls, subject, existing]);
  const resetChapter = () => {
    setChapter("");
    setChapterNo(null);
    setTyping(false);
    setMsg("");
  };
  const pickChapter = (v: string) => {
    resetChapter();
    if (v === "new") return setTyping(true);
    const o = options.find((x) => key(x) === v);
    if (!o) return;
    setChapter(o.name);
    setChapterNo(o.no);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cls || !subject || !chapter.trim() || !title.trim() || !link.trim()) return setMsg("Fill every field.");
    const youtube_id = youtubeId(link);
    if (!youtube_id) return setMsg("That is not a YouTube video link.");
    setBusy(true);
    setMsg("");
    try {
      const { error } = await withTimeout(
        supabase.from("narrated_solutions").insert({ class_level: cls, subject, chapter: chapter.trim(), chapter_no: chapterNo, title: title.trim(), youtube_id }),
        30000,
        "Saving timed out. Check the list below before trying again.",
      );
      if (error) throw error;
      setMsg("Added. It is now live on the Narrated Solutions page.");
      setTitle("");
      setLink("");
      setReload((n) => n + 1);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : (err as { message?: string }).message ?? "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (s: Item) => {
    if (!window.confirm(`Delete "${s.title}"?`)) return;
    const { error } = await supabase.from("narrated_solutions").delete().eq("id", s.id);
    if (error) setMsg(error.message);
    setReload((n) => n + 1);
  };

  return (
    <div className="w-full max-w-5xl space-y-8">
      <form onSubmit={submit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Pick
            label="CLASS"
            placeholder="Select class"
            value={cls ? String(cls) : null}
            options={[9, 10, 11, 12].map((c) => ({ value: String(c), label: `Class ${c}` }))}
            onChange={(v) => {
              setCls(Number(v));
              setSubject(null);
              resetChapter();
            }}
          />
          <Pick
            label="SUBJECT"
            placeholder="Select subject"
            disabled={!cls}
            value={subject}
            options={(cls ? PYQ_SUBJECTS[cls] : []).map((x) => ({ value: x, label: x }))}
            onChange={(v) => {
              setSubject(v);
              resetChapter();
            }}
          />
          <Pick
            label="CHAPTER"
            placeholder={subject ? "Select chapter" : "Select a subject first"}
            disabled={!subject}
            value={typing ? "new" : chapterNo != null ? `n:${chapterNo}` : chapter ? `x:${chapter}` : null}
            options={[
              ...options.map((o) => ({ value: key(o), label: `${o.no != null ? `${o.no}. ` : ""}${o.name}` })),
              { value: "new", label: "+ Another chapter…" },
            ]}
            onChange={pickChapter}
          />
          {typing && (
            <div>
              <label className={label} htmlFor="ns-chapter">CHAPTER NAME</label>
              <input id="ns-chapter" className={input} value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="Type the chapter's name" />
            </div>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="ns-title">DERIVATION OR PROBLEM</label>
            <input id="ns-title" className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Resistors in series" />
          </div>
          <div>
            <label className={label} htmlFor="ns-link">YOUTUBE LINK</label>
            <input id="ns-link" className={input} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" inputMode="url" />
          </div>
        </div>
        <button disabled={busy} className="h-12 rounded-full bg-gradient-to-r from-[#E2740A] to-[#FBBF24] px-10 text-sm font-bold text-white shadow-sm disabled:opacity-50">
          {busy ? "Saving…" : "Add video"}
        </button>
        {msg && <p className="text-sm font-semibold text-navy dark:text-cream">{msg}</p>}
      </form>

      {cls && subject && (
        <section className="space-y-2">
          <h2 className="text-lg font-black text-navy dark:text-cream">Uploaded ({existing.length})</h2>
          {listing && <SkeletonRows count={4} row="h-10 rounded-2xl" className="space-y-2" />}
          {!listing &&
            options.map((o) => {
              const items = existing.filter((s) => (o.no != null ? s.chapter_no === o.no : s.chapter_no == null && s.chapter === o.name));
              if (!items.length) return null;
              return (
                <div key={key(o)} className="rounded-2xl border border-border px-4 py-2 dark:border-white/10">
                  <h3 className="text-sm font-black text-navy dark:text-cream">{`${o.no != null ? `${o.no}. ` : ""}${o.name}`}</h3>
                  <ul className="mt-2 space-y-1">
                    {items.map((s) => (
                      <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm hover:bg-navy/[0.04] dark:hover:bg-white/[0.05]">
                        <span className="min-w-0 font-bold text-navy dark:text-cream">{s.title}</span>
                        <span className="flex shrink-0 items-center gap-3">
                          <a href={youtubeWatchUrl(s.youtube_id)} target="_blank" rel="noreferrer" className="text-xs font-bold text-orange hover:underline">
                            Watch
                          </a>
                          <button type="button" onClick={() => remove(s)} className="text-xs font-bold text-rose-500">
                            Delete
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
        </section>
      )}
    </div>
  );
}

export function NarratedSolutionsPanel() {
  return (
    <AdminGate reason="add narrated solutions">
      <SolutionsForm />
    </AdminGate>
  );
}
