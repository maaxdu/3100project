import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";

// Session data drives the UI; Express still verifies every protected request.
export default function useAuthSession() {
  const [auth, setAuth] = useState<{
    session: Session | null;
    loading: boolean;
    error: string;
  }>({ session: null, loading: true, error: "" });

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    async function connect() {
      try {
        const { supabase } = await import("../supabaseClient");
        if (!active) return;
        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
          if (active) setAuth({ session, loading: false, error: "" });
        });
        unsubscribe = () => data.subscription.unsubscribe();
      } catch {
        if (active)
          setAuth({
            session: null,
            loading: false,
            error:
              "Sign-in is unavailable. Check the frontend Supabase configuration.",
          });
      }
    }
    void connect();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return auth;
}
