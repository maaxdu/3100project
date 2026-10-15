import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { Course } from "../data/courses";
import { fetchEnrolledCourses } from "../api/courses";

export default function useEnrolledCourses(session: Session | null) {
  const userId = session?.user.id;
  const accessToken = session?.access_token;
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const [state, setState] = useState<{
    userId: string | null;
    courses: Course[];
    loading: boolean;
    error: string;
  }>({ userId: null, courses: [], loading: false, error: "" });
  useEffect(() => {
    if (!userId || !accessToken) return;
    const controller = new AbortController();
    setState((current) => ({
      userId,
      courses: current.userId === userId ? current.courses : [],
      loading: current.userId !== userId || current.loading,
      error: "",
    }));
    void fetchEnrolledCourses(
      { access_token: accessToken, user: { id: userId } },
      controller.signal,
    ).then(
      (courses) => {
        if (!controller.signal.aborted)
          setState({
            userId,
            courses,
            loading: false,
            error: "",
          });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted)
          setState({
            userId,
            courses: [],
            loading: false,
            error:
              cause instanceof Error
                ? cause.message
                : "Unable to load your enrolled courses.",
          });
      },
    );
    return () => controller.abort();
  }, [userId, accessToken, revision]);
  // Hide previous-account courses immediately, before effect cleanup runs.
  if (!session)
    return { courses: [] as Course[], loading: false, error: "", reload };
  if (state.userId !== session.user.id)
    return { courses: [] as Course[], loading: true, error: "", reload };
  return { ...state, reload };
}
