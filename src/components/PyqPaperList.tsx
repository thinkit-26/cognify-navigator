import { useEffect, useState } from "react";
import { SkeletonRows } from "@/components/Skeleton";
import { listPapers, pyqFileUrl } from "@/lib/pyqPapers";

type Paper = Awaited<ReturnType<typeof listPapers>>[number];

// Opens in the page's own viewer; a modified click (new tab, new window) still goes to the file itself.
const plain = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export function PyqPaperList({
  cls,
  subject,
  year,
  onOpen,
}: {
  cls: number;
  subject: string;
  year: string;
  onOpen: (path: string, title: string) => void;
}) {
  const [papers, setPapers] = useState<Paper[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setPapers(null);
    setFailed(false);
    listPapers(cls, subject, year).then(setPapers, () => setFailed(true));
  }, [cls, subject, year]);

  if (failed) return <p className="mt-3 text-muted-foreground">Could not load papers. Please try again.</p>;
  if (!papers) return <SkeletonRows className="mt-4 space-y-3" />;
  if (papers.length === 0)
    return <p className="mt-3 text-muted-foreground">Papers for this year are coming soon.</p>;

  const btn = "rounded-full border-2 border-navy/30 px-4 py-1 text-xs font-bold text-navy transition hover:border-navy dark:text-cream";
  return (
    <ul className="mt-4 space-y-3 text-left">
      {papers.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 dark:border-white/10">
          <span className="font-bold text-navy dark:text-cream">
            {p.exam} · {p.year}
          </span>
          <span className="flex gap-2">
            <a
              href={pyqFileUrl(p.paper_path)}
              onClick={(e) => plain(e) && (e.preventDefault(), onOpen(p.paper_path, `${p.exam} · ${p.year} · Paper`))}
              className={btn}
            >
              Paper
            </a>
            {p.solution_path && (
              <a
                href={pyqFileUrl(p.solution_path)}
                onClick={(e) => plain(e) && (e.preventDefault(), onOpen(p.solution_path!, `${p.exam} · ${p.year} · Solution`))}
                className={btn}
              >
                Solution
              </a>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
