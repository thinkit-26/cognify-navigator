import { useEffect, useState } from "react";
import { SkeletonRows } from "@/components/Skeleton";
import { derivationFileUrl, listDerivations } from "@/lib/derivations";

type Item = Awaited<ReturnType<typeof listDerivations>>[number];

// Opens in the page's own viewer; a modified click (new tab, new window) still goes to the file itself.
const plain = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export function DerivationList({
  cls,
  subject,
  chapter,
  onOpen,
}: {
  cls: number;
  subject: string;
  chapter: string;
  onOpen: (path: string, title: string) => void;
}) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setItems(null);
    setFailed(false);
    listDerivations(cls, subject, chapter).then(setItems, () => setFailed(true));
  }, [cls, subject, chapter]);

  if (failed) return <p className="mt-3 text-muted-foreground">Could not load derivations. Please try again.</p>;
  if (!items) return <SkeletonRows className="mt-4 space-y-3" />;
  if (items.length === 0) return <p className="mt-3 text-muted-foreground">Derivations for this chapter are coming soon.</p>;

  return (
    <ul className="mt-4 space-y-3 text-left">
      {items.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 dark:border-white/10">
          <span className="min-w-0 font-bold text-navy dark:text-cream">{d.title}</span>
          <a
            href={derivationFileUrl(d.file_path)}
            onClick={(e) => plain(e) && (e.preventDefault(), onOpen(d.file_path, d.title))}
            className="shrink-0 rounded-full border-2 border-navy/30 px-4 py-1 text-xs font-bold text-navy transition hover:border-navy dark:text-cream"
          >
            Open
          </a>
        </li>
      ))}
    </ul>
  );
}
