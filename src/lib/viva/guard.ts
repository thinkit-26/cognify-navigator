import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

// beforeLoad for every Viva page after the sign-in. Browser-only: the Supabase session does not
// exist during SSR. The backend checks the same sign-in on every call.
export async function requireVivaAccess() {
  if (typeof window === "undefined") return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw redirect({ to: "/viva/gate" });
}
