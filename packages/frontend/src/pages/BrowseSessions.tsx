import { useEffect, useState } from "react";
import SessionFilters from "../components/SessionFilters";
import SessionGrid from "../components/SessionGrid";
import { fetchStudySessions } from "../api/sessions";
import type { BrowseStudySession } from "../api/sessions";
import type { SessionSummary } from "../types/sessionSummary";
import type { Course } from "../data/courses";
import { filterSessions } from "../utils/filterSessions";
import { sortSessions } from "../utils/sortSessions";
import type { SessionSort } from "../utils/sortSessions";
import { defaultBrowseFilters } from "../data/browsePreferences";
import type { BrowseFilters } from "../data/browsePreferences";

export default function BrowseSessions({
  filters,
  onFiltersChange,
  courses,
}: {
  filters: BrowseFilters;
  onFiltersChange: (filters: BrowseFilters) => void;
  courses: Course[];
}) {
  const [sort, setSort] = useState<SessionSort>("soonest");
  const [feed, setFeed] = useState<{
    sessions: BrowseStudySession[];
    loading: boolean;
    signInRequired: boolean;
    error: string;
  }>({ sessions: [], loading: true, signInRequired: false, error: "" });

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    let request: AbortController | undefined;

    // Load lazily so missing Supabase configuration cannot break other pages.
    async function connect() {
      try {
        const { supabase } = await import("../supabaseClient");
        if (!active) return;
        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
          if (!active) return;
          request?.abort();
          if (!session) {
            setFeed({
              sessions: [],
              loading: false,
              signInRequired: true,
              error: "",
            });
            return;
          }
          const controller = new AbortController();
          request = controller;
          setFeed({
            sessions: [],
            loading: true,
            signInRequired: false,
            error: "",
          });
          // INITIAL_SESSION handles existing logins; token refresh/sign-out also update the feed.
          void fetchStudySessions(session, controller.signal).then(
            (sessions) => {
              if (active && !controller.signal.aborted)
                setFeed({
                  sessions,
                  loading: false,
                  signInRequired: false,
                  error: "",
                });
            },
            (cause: unknown) => {
              if (active && !controller.signal.aborted)
                setFeed({
                  sessions: [],
                  loading: false,
                  signInRequired: false,
                  error:
                    cause instanceof Error
                      ? cause.message
                      : "Unable to load study sessions.",
                });
            },
          );
        });
        unsubscribe = () => data.subscription.unsubscribe();
      } catch {
        if (active)
          setFeed({
            sessions: [],
            loading: false,
            signInRequired: false,
            error:
              "Unable to initialize the session feed. Check the frontend Supabase configuration.",
          });
      }
    }
    void connect();
    return () => {
      active = false;
      request?.abort();
      unsubscribe();
    };
  }, []);

  const { courseIds, when, format } = filters;
  const sessions: SessionSummary[] = feed.sessions.map((session) => ({
    id: session.id,
    courseId: session.courseID ?? "",
    course:
      [session.course?.department, session.course?.number]
        .filter(Boolean)
        .join(" ") || "Course unavailable",
    topic: session.title?.trim() || session.topic?.trim() || "Untitled session",
    searchTopic: session.topic,
    startsAt: session.startsAt,
    format:
      session.isVirtual === null
        ? null
        : session.isVirtual
          ? "Virtual"
          : "In person",
    host: session.host?.name?.trim() || "Host unavailable",
    going: session.members[0].count,
    capacity: session.maxSize,
  }));
  const matchingSessions = sortSessions(
    filterSessions(sessions, courses, filters),
    sort,
  );
  const unscheduledCount = sessions.filter(
    (session) => !session.startsAt,
  ).length;
  const courseCount = new Set(
    matchingSessions.map((session) => session.courseId),
  ).size;

  function toggleCourse(id: string) {
    onFiltersChange({
      ...filters,
      courseIds: courseIds.includes(id)
        ? courseIds.filter((courseId) => courseId !== id)
        : [...courseIds, id],
    });
  }

  function clearFilters() {
    onFiltersChange(defaultBrowseFilters(courses));
  }

  return (
    <div className="browse-layout">
      <SessionFilters
        courses={courses}
        selectedCourseIds={courseIds}
        onToggleCourse={toggleCourse}
        when={when}
        onWhenChange={(when) => onFiltersChange({ ...filters, when })}
        format={format}
        onFormatChange={(format) => onFiltersChange({ ...filters, format })}
        onClear={clearFilters}
      />
      <section className="feed">
        <div className="page-heading">
          <h1>Recommended for you</h1>
          <select
            aria-label="Sort sessions"
            value={sort}
            onChange={(event) => setSort(event.target.value as SessionSort)}
          >
            <option value="soonest">Soonest first</option>
            <option value="course">Course (A–Z)</option>
            <option value="spots">Available spots (most first)</option>
          </select>
        </div>
        {feed.loading ? (
          <p role="status">Loading sessions…</p>
        ) : feed.signInRequired ? (
          <p role="status">
            <a href="/login">Log in</a> or <a href="/signup">sign up</a> to view
            study sessions.
          </p>
        ) : feed.error ? (
          <p role="alert">{feed.error}</p>
        ) : (
          <>
            <SessionGrid sessions={matchingSessions} />
            <p className="muted small" role="status">
              {matchingSessions.length === 0
                ? "No sessions found"
                : `${matchingSessions.length} session${matchingSessions.length === 1 ? "" : "s"} in ${courseCount} course${courseCount === 1 ? "" : "s"}`}
            </p>
            {unscheduledCount > 0 && (
              <p className="muted small">
                {unscheduledCount} session(s) have no scheduled date and cannot
                be included in date-filtered results.
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
