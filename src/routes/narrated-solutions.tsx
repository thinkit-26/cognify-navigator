import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { PyqPick as Pick } from "@/components/PyqPick";
import { SkeletonRows } from "@/components/Skeleton";
import { VideoViewer } from "@/components/VideoViewer";
import { PYQ_SUBJECTS } from "@/data/pyqSubjects";
import type { ChapterOption } from "@/lib/chapters";
import { listSolutionChapters, listSolutions } from "@/lib/narratedSolutions";
import { text } from "@/lib/search";
import { isYoutubeId, youtubeWatchUrl } from "@/lib/youtube";

type SolutionSearch = { cls?: number; subject?: string; chapter?: string; play?: string; title?: string };
type Item = Awaited<ReturnType<typeof listSolutions>>[number];

export const Route = createFileRoute("/narrated-solutions")({
  // The choices and the open video live in the address, so Back closes it and a refresh keeps your place.
  validateSearch: (s: Record<string, unknown>): SolutionSearch => ({
    cls: Number(s.cls) || undefined,
    subject: text(s.subject),
    chapter: text(s.chapter),
    play: text(s.play),
    title: text(s.title),
  }),
  head: () => ({
    meta: [
      { title: "Narrated Solutions, Cognify Institute" },
      { name: "description", content: "Video explanations of derivations and problems for Classes IX–XII at Cognify Institute." },
    ],
  }),
  component: NarratedSolutions,
});

// Opens in the page's own player; a modified click (new tab, new window) still goes to YouTube.
const plain = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

function SolutionList({ cls, subject, chapter, onPlay }: { cls: number; subject: string; chapter: string; onPlay: (id: string, title: string) => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stale = false;
    setItems(null);
    setFailed(false);
    listSolutions(cls, subject, chapter).then(
      (x) => !stale && setItems(x),
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [cls, subject, chapter]);

  if (failed) return <p className="mt-3 text-muted-foreground">Could not load the videos. Please try again.</p>;
  if (!items) return <SkeletonRows className="mt-4 space-y-3" />;

  return (
    <ul className="mt-4 space-y-3 text-left">
      {items.map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 dark:border-white/10">
          <span className="min-w-0 font-bold text-navy dark:text-cream">{s.title}</span>
          <a
            href={youtubeWatchUrl(s.youtube_id)}
            onClick={(e) => plain(e) && (e.preventDefault(), onPlay(s.youtube_id, s.title))}
            className="shrink-0 rounded-full border-2 border-navy/30 px-4 py-1 text-xs font-bold text-navy transition hover:border-navy dark:text-cream"
          >
            Watch
          </a>
        </li>
      ))}
    </ul>
  );
}

function NarratedSolutions() {
  const { cls, subject, chapter, play, title } = Route.useSearch();
  const navigate = Route.useNavigate();
  const openedHere = useRef(false);
  const [chapters, setChapters] = useState<ChapterOption[] | null>(null);
  const [failed, setFailed] = useState(false);

  const subjects = cls ? (PYQ_SUBJECTS[cls] ?? []) : [];
  const validSubject = subject && subjects.includes(subject) ? subject : undefined;
  const validChapter = chapter && chapters?.some((c) => c.name === chapter) ? chapter : undefined;

  // Only chapters that already have a video are offered.
  useEffect(() => {
    let stale = false;
    setChapters(null);
    setFailed(false);
    if (!cls || !validSubject) return;
    listSolutionChapters(cls, validSubject).then(
      (x) => !stale && setChapters(x),
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [cls, validSubject]);

  const open = (id: string, label: string) => {
    openedHere.current = true;
    void navigate({ search: (prev) => ({ ...prev, play: id, title: label }) });
  };
  const close = useCallback(() => {
    if (openedHere.current) {
      openedHere.current = false;
      window.history.back(); // the entry added by open()
    } else {
      void navigate({ search: (prev) => ({ ...prev, play: undefined, title: undefined }), replace: true });
    }
  }, [navigate]);

  return (
    <div className="bg-background">
      <section className="pt-36 pb-24">
        <div className="mx-auto max-w-5xl px-6 text-center">
          <div className="mb-4 inline-flex items-center gap-2 text-xs font-bold tracking-[0.25em] text-orange">
            <span className="h-px w-8 bg-orange" /> WATCH <span className="h-px w-8 bg-orange" />
          </div>
          <h1 className="text-balance text-5xl font-extrabold leading-[1.05] text-navy md:text-6xl">
            Narrated <span className="text-gradient-warm">Solutions</span>
          </h1>

          <div className="mt-12 flex flex-col gap-4 sm:flex-row">
            <Pick
              label="CLASS"
              placeholder="Select class"
              value={cls ? String(cls) : null}
              options={[9, 10, 11, 12].map((c) => ({ value: String(c), label: `Class ${c}` }))}
              onChange={(v) => navigate({ search: (prev) => ({ ...prev, cls: Number(v), subject: undefined, chapter: undefined }), replace: true })}
            />
            <Pick
              label="SUBJECT"
              placeholder="Select subject"
              disabled={!cls}
              value={validSubject ?? null}
              options={subjects.map((x) => ({ value: x, label: x }))}
              onChange={(v) => navigate({ search: (prev) => ({ ...prev, subject: v, chapter: undefined }), replace: true })}
            />
            <Pick
              label="CHAPTER"
              placeholder={validSubject && chapters?.length === 0 ? "Coming soon" : "Select chapter"}
              disabled={!validSubject || !chapters?.length}
              value={validChapter ?? null}
              options={(chapters ?? []).map((c) => ({ value: c.name, label: c.name }))}
              onChange={(v) => navigate({ search: (prev) => ({ ...prev, chapter: v }), replace: true })}
            />
          </div>

          {failed && <p className="mt-8 text-muted-foreground">Could not load chapters. Please try again.</p>}
          {validSubject && chapters?.length === 0 && <p className="mt-8 text-muted-foreground">Narrated solutions for this subject are coming soon.</p>}

          {cls && validSubject && validChapter && (
            <div className="mx-auto mt-12 max-w-2xl rounded-[2rem] border border-border bg-white px-6 py-8 shadow-soft dark:border-white/10 dark:bg-white/5">
              <p className="text-sm font-bold text-orange">
                Class {cls} › {validSubject} › {validChapter}
              </p>
              <SolutionList cls={cls} subject={validSubject} chapter={validChapter} onPlay={open} />
            </div>
          )}
        </div>
      </section>

      {/* The id comes from the address bar, so it is checked before it goes into the player. */}
      {play && isYoutubeId(play) && <VideoViewer key={play} id={play} title={title ?? "Narrated solution"} onClose={close} />}
    </div>
  );
}
