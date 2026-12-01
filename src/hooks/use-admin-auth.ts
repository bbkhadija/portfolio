import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase";

export type AdminAuth = { loading: boolean; session: Session | null; isAdmin: boolean };

/** Session + admin role, re-checked against Supabase (user_roles) on every auth change. */
export function useAdminAuth(): AdminAuth {
  const [state, setState] = useState<AdminAuth>({ loading: true, session: null, isAdmin: false });
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) { setState({ loading: false, session: null, isAdmin: false }); return; }
    let active = true;
    const check = async (session: Session | null) => {
      if (!session) { if (active) setState({ loading: false, session: null, isAdmin: false }); return; }
      const { data: u } = await sb.auth.getUser();
      if (!u.user) { if (active) setState({ loading: false, session: null, isAdmin: false }); return; }
      const { data } = await sb.from("user_roles").select("role").eq("user_id", u.user.id).eq("role", "admin").maybeSingle();
      if (active) setState({ loading: false, session, isAdmin: Boolean(data) });
    };
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => { setTimeout(() => void check(session), 0); });
    void sb.auth.getSession().then(({ data }) => check(data.session));
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, []);
  return state;
}
