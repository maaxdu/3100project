import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { fetchUserProfile } from "../api/profile";
import type { UserProfile } from "../api/profile";

export default function useUserProfile(session: Session | null) {
  const userId = session?.user.id;
  const accessToken = session?.access_token;
  const [revision, setRevision] = useState(0);
  const requestVersion = useRef(0);
  const [state, setState] = useState<{
    userId: string | null;
    profile: UserProfile | null;
    loading: boolean;
    error: string;
  }>({ userId: null, profile: null, loading: false, error: "" });
  useEffect(() => {
    if (!userId || !accessToken) return;
    const controller = new AbortController();
    const version = ++requestVersion.current;
    setState((current) => ({
      userId,
      profile: current.userId === userId ? current.profile : null,
      loading: true,
      error: "",
    }));
    void fetchUserProfile(
      { access_token: accessToken, user: { id: userId } },
      controller.signal,
    ).then(
      (profile) => {
        if (!controller.signal.aborted && requestVersion.current === version)
          setState({
            userId,
            profile,
            loading: false,
            error: "",
          });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted && requestVersion.current === version)
          setState({
            userId,
            profile: null,
            loading: false,
            error:
              cause instanceof Error
                ? cause.message
                : "Unable to load your profile.",
          });
      },
    );
    return () => controller.abort();
  }, [userId, accessToken, revision]);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  function updateProfile(profile: UserProfile) {
    if (profile.id !== userId) return;
    ++requestVersion.current;
    setState({ userId: profile.id, profile, loading: false, error: "" });
  }
  const ownsState = Boolean(accessToken && userId && state.userId === userId);
  return {
    profile: ownsState ? state.profile : null,
    loading: Boolean(session && (!ownsState || state.loading)),
    error: ownsState ? state.error : "",
    reload,
    updateProfile,
  };
}
