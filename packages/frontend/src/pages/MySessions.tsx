import { useEffect, useState } from "react";
import SessionGrid from "../components/SessionGrid";
import { fetchMyStudySessions } from "../api/sessions";
import type { BrowseStudySession } from "../api/sessions";
import type useAuthSession from "../hooks/useAuthSession";
import type { SessionSummary } from "../types/sessionSummary";

export default function MySessions({
  auth,
}: {
  auth: ReturnType<typeof useAuthSession>;
}) {
  const userId = auth.session?.user.id;
  const accessToken = auth.session?.access_token;
  const [revision, setRevision] = useState(0);
  const [feed, setFeed] = useState<{
    owner: string;
    rows: BrowseStudySession[];
    loading: boolean;
    error: string;
  }>({ owner: "", rows: [], loading: true, error: "" });
  useEffect(() => {
    if (!userId || !accessToken) return;
    const controller = new AbortController();
    setFeed({ owner: userId, rows: [], loading: true, error: "" });
    void fetchMyStudySessions(
      { access_token: accessToken, user: { id: userId } },
      controller.signal,
    ).then(
      (rows) => {
        if (!controller.signal.aborted)
          setFeed({ owner: userId, rows, loading: false, error: "" });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted)
          setFeed({
            owner: userId,
            rows: [],
            loading: false,
            error:
              cause instanceof Error
                ? cause.message
                : "Unable to load your study sessions.",
          });
      },
    );
    return () => controller.abort();
  }, [userId, accessToken, revision]);
  const ownSessions: SessionSummary[] = feed.rows.map((session) => ({
    id: session.id,
    courseId: session.courseID ?? "",
    course:
      [session.course?.department, session.course?.number]
        .filter(Boolean)
        .join(" ") || "Course unavailable",
    topic: session.title?.trim() || session.topic?.trim() || "Untitled session",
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
  return (
    <section className="page">
      <div className="page-heading">
        <h1>My sessions</h1>
        <a className="button button-outline" href="/sessions">
          Browse sessions
        </a>
      </div>
      {auth.loading ? (
        <p role="status">Checking your account…</p>
      ) : auth.error ? (
        <p role="alert">{auth.error}</p>
      ) : auth.session ? (
        <>
          <h2 className="section-title">Upcoming sessions</h2>
          {feed.owner !== userId || feed.loading ? (
            <p role="status">Loading your sessions…</p>
          ) : feed.error ? (
            <>
              <p role="alert">{feed.error}</p>
              <button
                className="button button-outline"
                onClick={() => setRevision((value) => value + 1)}
              >
                Retry
              </button>
            </>
          ) : ownSessions.length > 0 ? (
            <SessionGrid sessions={ownSessions} />
          ) : (
            <p className="muted">
              You haven’t joined or created any upcoming sessions yet.
            </p>
          )}
          <a className="button" href="/sessions/new">
            + New session
          </a>
        </>
      ) : (
        <div className="panel">
          <h2>Log in to view your sessions</h2>
          <div className="actions">
            <a className="button" href="/login">
              Log in
            </a>
            <a className="button button-outline" href="/signup">
              Sign up
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
