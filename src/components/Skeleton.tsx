// Grey placeholder blocks shown while content loads, shaped like what is coming so the page doesn't jump.

export const shimmer = "animate-pulse bg-navy/10 motion-reduce:animate-none dark:bg-white/10";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`${shimmer} ${className}`} />;
}

/** `count` placeholder rows. Screen readers hear "Loading" once instead of nothing. */
export function SkeletonRows({ count = 3, row = "h-14 rounded-2xl", className = "space-y-3" }: { count?: number; row?: string; className?: string }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">Loading…</span>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={row} />
      ))}
    </div>
  );
}

/** Whole-page placeholder while a page checks the sign-in or fetches what it needs to draw. */
export function PageSkeleton() {
  return (
    <div role="status" className="min-h-screen bg-background">
      <span className="sr-only">Loading…</span>
      <div className="flex items-center justify-between border-b border-border/60 px-5 py-4 md:px-8">
        <Skeleton className="h-12 w-12 rounded-xl" />
        <Skeleton className="hidden h-7 w-80 rounded-full md:block" />
        <Skeleton className="h-9 w-24 rounded-full" />
      </div>
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <Skeleton className="h-10 w-2/3 rounded-xl md:h-12" />
        <Skeleton className="mt-3 h-5 w-1/3 rounded-lg" />
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-tl-[2rem] rounded-br-[2rem] rounded-tr-md rounded-bl-md" />
          ))}
        </div>
      </div>
    </div>
  );
}
