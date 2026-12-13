import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { youtubeWatchUrl } from "@/lib/youtube";

// Plays a YouTube video over the page, so the student never leaves their place in the list.
export function VideoViewer({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[100] flex flex-col bg-background/95 backdrop-blur">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-8">
        <h2 className="min-w-0 truncate text-sm font-extrabold text-navy dark:text-cream md:text-base">{title}</h2>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={youtubeWatchUrl(id)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border-2 border-navy/30 px-4 py-1 text-xs font-bold text-navy transition hover:border-navy dark:text-cream"
          >
            YouTube
          </a>
          <button
            ref={closeBtn}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full bg-navy text-white transition hover:bg-navy/90 dark:bg-cream dark:text-navy"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>
      <div className="flex flex-1 items-center justify-center p-4">
        {/* No autoplay: YouTube counts a view only when its own play button is pressed. */}
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?rel=0`}
          title={title}
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="aspect-video w-full max-w-4xl rounded-2xl bg-black"
        />
      </div>
    </div>
  );
}
