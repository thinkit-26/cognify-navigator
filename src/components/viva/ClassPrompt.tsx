import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { CLASS_OPTIONS, classKey } from "@/lib/classes";
import Button from "@/components/viva/Button";
import { vivaCard } from "@/components/viva/Shell";

/** Students who signed up before classes existed (or with Google) are asked once; teachers are not.
 *  Never shown during a live question. */
// The student this browser already checked (one lookup per sign-in, not per page).
let checkedFor: string | null = null;

export function ClassPrompt() {
  const live = useRouterState({ select: (s) => s.location.pathname === "/viva/viva" });
  const [studentId, setStudentId] = useState<string | null>(null); // set only when a class is missing
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const id = data.session?.user.id;
      if (!id || checkedFor === id) return;
      const [prof, admin] = await Promise.all([
        supabase.from("profiles").select("class_level").eq("id", id).maybeSingle(),
        supabase.from("user_roles").select("id").eq("user_id", id).eq("role", "admin").limit(1),
      ]);
      if (prof.error || admin.error || !prof.data) return; // can't tell: stay out of the way
      if (classKey(prof.data.class_level) || admin.data?.length) checkedFor = id;
      else if (!cancelled) setStudentId(id);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (live || !studentId) return null;

  const save = async () => {
    if (!value) return setError("Choose your class to continue.");
    setBusy(true);
    setError("");
    const { error: e } = await supabase
      .from("profiles")
      .update({ class_level: value })
      .eq("id", studentId);
    if (e) {
      setBusy(false);
      return setError("We couldn't save your class. Check your internet connection and try again.");
    }
    checkedFor = studentId;
    setStudentId(null);
    setBusy(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-prompt-title"
      className="fixed inset-0 z-[70] grid place-items-center bg-navy/60 p-4 backdrop-blur-sm"
    >
      <div className={`${vivaCard} w-full max-w-sm p-6`}>
        <h2 id="class-prompt-title" className="text-xl font-extrabold text-navy dark:text-cream">
          Which class are you in?
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Your teachers use this to keep your results with your class. You only need to do this
          once.
        </p>
        <select
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Class"
          className="mt-4 w-full rounded-2xl border border-border bg-background px-4 py-3 font-semibold text-navy outline-none focus:border-orange dark:text-cream"
        >
          <option value="">Choose your class</option>
          {CLASS_OPTIONS.map((c) => (
            <option key={c} value={c}>{`Class ${c}`}</option>
          ))}
        </select>
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-rose-600">
            {error}
          </p>
        )}
        <Button onClick={save} disabled={busy} className="mt-5 w-full py-3">
          {busy ? "Saving..." : "Save"}
        </Button>
      </div>
    </div>
  );
}
