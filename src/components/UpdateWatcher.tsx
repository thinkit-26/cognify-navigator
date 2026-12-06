import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";

// Pages the student is in the middle of; a redeploy never moves them off these.
const BUSY = ["/viva/viva", "/viva/evaluating"];
export const REMEMBER_KEY = "cognify-remember";

let loaded: Record<string, string> | null = null;

async function fetchVersions(): Promise<Record<string, string> | null> {
  try {
    const r = await fetch(`/route-versions.json?t=${Date.now()}`, { cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

// After a deploy, sends the visitor to the home page, but only if the page they are on changed.
// Visitors who did not tick "Remember me" are signed out first, so they log in again.
export function UpdateWatcher() {
  const route = useRouterState({ select: (s) => s.matches[s.matches.length - 1]?.routeId ?? "" });

  useEffect(() => {
    if (import.meta.env.DEV || BUSY.includes(route)) return;
    const check = async () => {
      const now = await fetchVersions();
      if (!now) return;
      loaded ??= now;
      if (!loaded[route] || !now[route] || loaded[route] === now[route]) return;
      if (localStorage.getItem(REMEMBER_KEY) === "0") {
        for (const k of Object.keys(localStorage)) if (k.startsWith("sb-")) localStorage.removeItem(k);
      }
      window.location.assign("/");
    };
    check();
    const timer = setInterval(check, 60_000);
    const onShow = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [route]);

  return null;
}
