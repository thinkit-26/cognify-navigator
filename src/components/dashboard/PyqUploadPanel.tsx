import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { FileViewer } from "@/components/FileViewer";
import { supabase } from "@/integrations/supabase/client";
import { SkeletonRows } from "@/components/Skeleton";
import { withTimeout } from "@/lib/withTimeout";
import { AdminGate } from "@/components/dashboard/AdminGate";
import { FilePill } from "@/components/dashboard/FilePill";
import { PyqPick as Pick } from "@/components/PyqPick";
import { PYQ_SUBJECTS } from "@/data/pyqSubjects";
import { PYQ_SESSIONS } from "@/data/pyqYears";
import { listPapers, pyqFileUrl } from "@/lib/pyqPapers";

type Paper = Awaited<ReturnType<typeof listPapers>>[number];

const ext = (f: File) => f.name.split(".").pop()?.toLowerCase() ?? "pdf";

function PyqUploadForm() {
  const [cls, setCls] = useState<number | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [exam, setExam] = useState("");
  const [year, setYear] = useState("");
  const [paper, setPaper] = useState<File | null>(null);
  const [solution, setSolution] = useState<File | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState<Paper[]>([]);

  const subjects = cls ? PYQ_SUBJECTS[cls] : [];

  const [view, setView] = useState<{ path: string; title: string } | null>(null);
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const [listMsg, setListMsg] = useState("");

  const [listing, setListing] = useState(false);
  const refresh = () => {
    if (!cls || !subject || !year) return setExisting([]);
    setListing(true);
    listPapers(cls, subject, year)
      .then(setExisting, () => setExisting([]))
      .finally(() => setListing(false));
  };
  useEffect(refresh, [cls, subject, year]);

  const upload = async (file: File, folder: string) => {
    const path = `${folder}/${crypto.randomUUID()}.${ext(file)}`;
    const { error } = await withTimeout(
      supabase.storage.from("pyqs").upload(path, file, { contentType: file.type }),
      180000,
      "The upload is taking too long. Check your connection and try again.",
    );
    if (error) throw error;
    return path;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cls || !subject || !paper || !exam.trim() || !year) return setMsg("Fill every field and choose the paper file.");
    setBusy(true);
    setMsg("");
    try {
      const folder = `${cls}/${subject}`.replace(/[^\w/-]+/g, "_");
      const paper_path = await upload(paper, folder);
      const solution_path = solution ? await upload(solution, folder) : null;
      const { error } = await withTimeout(
        supabase.from("pyq_papers").insert({ class_level: cls, subject, exam: exam.trim(), year, paper_path, solution_path, title: title.trim() || null }),
        30000,
        "Saving the paper timed out. Check the list below before trying again.",
      );
      if (error) throw error;
      setMsg("Uploaded. It is now live on the Previous Year Papers page.");
      setTitle("");
      setPaper(null);
      setSolution(null);
      refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: Paper) => {
    await supabase.storage.from("pyqs").remove([p.paper_path, ...(p.solution_path ? [p.solution_path] : [])]);
    await supabase.from("pyq_papers").delete().eq("id", p.id);
    refresh();
  };

  const saveTitle = async () => {
    if (!editing) return;
    setListMsg("");
    // A save the database refuses changes no row and returns no error, so ask for the changed row back.
    const { data, error } = await supabase.from("pyq_papers").update({ title: editing.title.trim() || null }).eq("id", editing.id).select("id");
    if (error || !data?.length) return setListMsg(error?.message ?? "The title was not saved. Sign in as an admin and try again.");
    setEditing(null);
    refresh();
  };

  const action = "text-xs font-bold text-orange hover:underline";
  const input = "h-12 w-full rounded-full border-2 border-navy/30 bg-white px-5 text-sm font-bold text-navy focus:border-navy focus:outline-none dark:bg-white/5 dark:text-cream";
  const label = "mb-2 block text-xs font-bold tracking-[0.2em] text-orange";
  return (
    <>
    <form onSubmit={submit} className="w-full max-w-5xl space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick label="CLASS" placeholder="Select class" value={cls ? String(cls) : null}
          options={[9, 10, 11, 12].map((c) => ({ value: String(c), label: `Class ${c}` }))}
          onChange={(v) => { setCls(Number(v)); setSubject(null); }} />
        <Pick label="SUBJECT" placeholder="Select subject" disabled={!cls} value={subject}
          options={subjects.map((x) => ({ value: x, label: x }))}
          onChange={setSubject} />
      </div>
      <div><label className={label} htmlFor="pyq-title">TITLE (OPTIONAL)</label>
        <input id="pyq-title" className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Set 2, Delhi" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className={label}>EXAM</label>
          <input className={input} value={exam} onChange={(e) => setExam(e.target.value)} placeholder="e.g. CBSE Board" /></div>
        <Pick label="YEAR" placeholder="Select year" value={year || null}
          options={PYQ_SESSIONS.map((y) => ({ value: y, label: y }))} onChange={setYear} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FilePill label="QUESTION PAPER (PDF)" file={paper} onPick={setPaper} />
        <FilePill label="SOLUTION (PDF, OPTIONAL)" file={solution} onPick={setSolution} />
      </div>
      <button disabled={busy} className="h-12 rounded-full bg-gradient-to-r from-[#E2740A] to-[#FBBF24] px-10 text-sm font-bold text-white shadow-sm disabled:opacity-50">
        {busy ? "Uploading…" : "Upload"}
      </button>
      {msg && <p className="text-sm font-semibold text-navy dark:text-cream">{msg}</p>}

      {listing && <SkeletonRows count={2} row="h-10 rounded-2xl" className="space-y-2 pt-4" />}
      {!listing && existing.length > 0 && (
        <ul className="space-y-2 pt-4">
          {existing.map((p) => {
            const name = p.title || `${p.exam} · ${p.year}`;
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border px-4 py-2 text-sm dark:border-white/10">
                {editing?.id === p.id ? (
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <input
                      autoFocus
                      className="min-w-0 flex-1 rounded-full border-2 border-navy/20 bg-white px-4 py-1.5 text-sm text-navy focus:border-navy focus:outline-none dark:bg-white/5 dark:text-cream"
                      value={editing.title}
                      onChange={(e) => setEditing({ id: p.id, title: e.target.value })}
                      // Enter saves the title; without this it would submit the upload form around the list.
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          saveTitle();
                        }
                        if (e.key === "Escape") setEditing(null);
                      }}
                      placeholder="e.g. Set 2, Delhi"
                      aria-label={`Title of ${name}`}
                    />
                    <button type="button" onClick={saveTitle} className={action}>Save</button>
                    <button type="button" onClick={() => setEditing(null)} className={action}>Cancel</button>
                  </span>
                ) : (
                  <span className="min-w-0 font-bold text-navy dark:text-cream">{p.title ? `${p.title} · ` : ""}{p.exam} · {p.year}{p.solution_path ? " · with solution" : ""}</span>
                )}
                <span className="flex shrink-0 items-center gap-3">
                  <button type="button" onClick={() => setView({ path: p.paper_path, title: `${name} · Paper` })} className={action}>Preview paper</button>
                  {p.solution_path && (
                    <button type="button" onClick={() => setView({ path: p.solution_path!, title: `${name} · Solution` })} className={action}>Preview solution</button>
                  )}
                  <button type="button" onClick={() => { setListMsg(""); setEditing({ id: p.id, title: p.title ?? "" }); }} className={action}>Edit title</button>
                  <button type="button" onClick={() => remove(p)} className="text-xs font-bold text-rose-500">Delete</button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {listMsg && <p className="text-sm font-semibold text-rose-500">{listMsg}</p>}
    </form>
      <AnimatePresence>{view && <FileViewer key={view.path} url={pyqFileUrl(view.path)} title={view.title} onClose={() => setView(null)} />}</AnimatePresence>
    </>
  );
}

export function PyqUploadPanel() {
  return (
    <AdminGate reason="upload papers">
      <PyqUploadForm />
    </AdminGate>
  );
}
