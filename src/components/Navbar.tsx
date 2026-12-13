import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LogoFull } from "./Logo";
import { Menu, X, Mic2 } from "lucide-react";
import { ThemeToggle } from "@/components/dashboard/ThemeToggle";

const links = [
  { to: "/", label: "Home", hash: "" },
  { to: "/", label: "Approach", hash: "approach" },
  { to: "/", label: "Programs", hash: "programs" },
  { to: "/", label: "Why Cognify", hash: "why" },
  { to: "/derivations", label: "Derivations", hash: "" },
  { to: "/narrated-solutions", label: "Narrated Solutions", hash: "" },
  { to: "/testimonials", label: "Testimonials", hash: "" },
  { to: "/contact", label: "Contact", hash: "" },
];

const pill =
  "rounded-full border-2 border-navy/30 px-4 py-1 text-center text-[0.78rem] font-bold text-navy transition hover:border-navy dark:text-cream whitespace-nowrap max-[359px]:px-2.5 max-[359px]:text-[0.7rem]";

const rowPill = `${pill} flex items-center justify-center leading-tight !whitespace-normal !px-2`;

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { location } = useRouterState();
  const isHome = location.pathname === "/";

  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 24);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);

  useEffect(() => setOpen(false), [location.pathname]);

  const solid = scrolled || !isHome;

  return (
    <header
      className={`absolute inset-x-0 top-0 z-50 transition-all duration-300 ${
        solid
          ? "bg-[var(--cream)]/95 backdrop-blur border-b border-[var(--border)] dark:bg-[#0a1224]/95 dark:border-white/10"
          : "bg-transparent"
      }`}
    >
      <div className="mx-auto max-w-7xl px-5 py-4 md:px-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-[360px]:gap-3">
            <button
              onClick={() => setOpen((v) => !v)}
              className="grid h-10 w-10 place-items-center rounded-full border-2 border-navy/30 bg-transparent text-navy transition hover:border-navy"
              aria-label="Menu"
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <Link to="/" className="flex shrink-0 items-center" aria-label="Cognify">
              <LogoFull className="h-[46px] w-[46px] opacity-95 md:h-16 md:w-16 dark:brightness-0 dark:invert" />
            </Link>
          </div>

          <div className="flex items-center gap-2 md:gap-3">
            <Link to="/pyqs" className={`${pill} hidden lg:inline-block`}>
              Previous Year Papers
            </Link>
            <Link to="/derivations" className={`${pill} hidden lg:inline-block`}>
              Derivations
            </Link>
            <Link to="/narrated-solutions" className={`${pill} hidden lg:inline-block`}>
              Narrated Solutions
            </Link>
            <Link
              to="/viva/gate"
              className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-1.5 text-[0.78rem] font-bold text-white shadow-sm whitespace-nowrap max-[359px]:px-2.5 max-[359px]:text-[0.7rem] transition hover:bg-navy/90 dark:bg-cream dark:text-navy dark:hover:bg-cream/90"
            >
              <Mic2 className="h-3.5 w-3.5 max-[359px]:hidden" />
              Start AI Viva
            </Link>
            <Link
              to="/login"
              className="rounded-full bg-gradient-to-r from-[#E2740A] to-[#FBBF24] px-4 py-1.5 text-[0.78rem] font-bold text-white shadow-sm whitespace-nowrap max-[359px]:px-2.5 max-[359px]:text-[0.7rem]"
            >
              Login
            </Link>
            <ThemeToggle />
          </div>
        </div>
        {/* Phones and tablets: the study links share one row, wrapping their text, so the header stays short enough. */}
        <div className="mt-3 grid grid-cols-3 gap-2 lg:hidden">
          <Link to="/pyqs" className={rowPill}>
            Previous Year Papers
          </Link>
          <Link to="/derivations" className={rowPill}>
            Derivations
          </Link>
          <Link to="/narrated-solutions" className={rowPill}>
            Narrated Solutions
          </Link>
        </div>
      </div>
      {open && (
        <div className="border-t border-border bg-[var(--cream)]/98 px-5 py-4 dark:bg-[#0a1224]/98 dark:border-white/10">
          <div className="flex flex-col gap-3">
            {links.map((l, i) => (
              <Link
                key={i}
                to={l.to}
                hash={l.hash || undefined}
                className="py-1 text-base font-semibold text-navy"
              >
                {l.label}
              </Link>
            ))}
            <Link
              to="/viva/gate"
              className="inline-flex items-center gap-2 py-1 text-base font-semibold text-orange"
            >
              <Mic2 className="h-4 w-4" /> Start AI Viva
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
