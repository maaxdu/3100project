import { useEffect, useRef, useState } from "react";
import type useAuthSession from "../hooks/useAuthSession";
import { fetchStudySession, updateSessionMembership } from "../api/sessions";
import type { SessionPerson, StudySessionDetails } from "../api/sessions";
import { formatSessionDate } from "../utils/formatSessionDate";
import type { PublicProfile } from "../data/publicProfiles";
import AttendeeProfile from "../components/AttendeeProfile";
import SessionChat from "../components/SessionChat";
import SessionHostControls from "../components/SessionHostControls";
import AddToCalendar from "../components/AddToCalendar";

export default function SessionDetails({
  id,
  auth,
}: {
  id: string;
  auth: ReturnType<typeof useAuthSession>;
}) {
  const userId = auth.session?.user.id;
  const accessToken = auth.session?.access_token;
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [membershipError, setMembershipError] = useState("");
  const [membershipStatus, setMembershipStatus] = useState("");
  useEffect(() => {
    if (!membershipStatus) return;
    const timer = setTimeout(() => setMembershipStatus(""), 5000);
    return () => clearTimeout(timer);
  }, [membershipStatus]);
  const [hostNotice, setHostNotice] = useState("");
  const operation = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [state, setState] = useState<{
    owner: string;
    id: string;
    session: StudySessionDetails | null;
    loading: boolean;
    error: string;
  }>({ owner: "", id: "", session: null, loading: true, error: "" });
  const [selectedProfile, setSelectedProfile] = useState<{
    profile: PublicProfile;
    host: boolean;
  } | null>(null);
  useEffect(() => {
    if (!userId || !accessToken) return;
    const controller = new AbortController();
    setState({ owner: userId, id, session: null, loading: true, error: "" });
    setSelectedProfile(null);
    void fetchStudySession(
      { access_token: accessToken, user: { id: userId } },
      id,
      controller.signal,
    ).then(
      (session) => {
        if (!controller.signal.aborted)
          setState({ owner: userId, id, session, loading: false, error: "" });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted)
          setState({
            owner: userId,
            id,
            session: null,
            loading: false,
            error:
              cause instanceof Error
                ? cause.message
                : "Unable to load session details.",
          });
      },
    );
    return () => controller.abort();
  }, [id, userId, accessToken, revision]);

  function viewProfile(person: SessionPerson) {
    setSelectedProfile({
      host: person.id === state.session?.creatorID,
      profile: {
        name: person.name?.trim() || "Student",
        pronouns: person.pronouns ?? "",
        major: person.major ?? "",
        year: person.year ?? "",
        courses: [
          ...new Set(
            person.enrollments
              .map(({ course }) =>
                [course?.department?.trim(), course?.number?.trim()]
                  .filter(Boolean)
                  .join(" "),
              )
              .filter(Boolean),
          ),
        ].sort(),
      },
    });
  }
  async function changeMembership(action: "join" | "leave") {
    if (!auth.session || operation.current) return;
    const credentials = auth.session;
    operation.current = true;
    setBusy(true);
    setMembershipError("");
    setMembershipStatus("");
    try {
      await updateSessionMembership(credentials, id, action);
      if (!active.current) return;
      setMembershipStatus(
        action === "join" ? "You’re in!" : "You left the session.",
      );
      try {
        const details = await fetchStudySession(credentials, id);
        if (active.current)
          setState({
            owner: credentials.user.id,
            id,
            session: details,
            loading: false,
            error: "",
          });
      } catch {
        if (active.current)
          setMembershipError(
            "Your membership was saved, but details could not be refreshed. Refresh to see the latest status.",
          );
      }
    } catch (cause) {
      if (active.current)
        setMembershipError(
          cause instanceof Error
            ? cause.message
            : "Unable to update your membership.",
        );
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
    }
  }
  const back = (
    <a className="back-link" href="/sessions">
      ‹ Back to sessions
    </a>
  );
  if (auth.loading)
    return (
      <section className="page">
        {back}
        <p role="status">Checking your account…</p>
      </section>
    );
  if (auth.error)
    return (
      <section className="page">
        {back}
        <p role="alert">{auth.error}</p>
      </section>
    );
  if (!auth.session)
    return (
      <section className="page">
        {back}
        <h1>Log in to view this session</h1>
        <a className="button" href="/login">
          Log in
        </a>
      </section>
    );
  if (state.owner !== userId || state.id !== id || state.loading)
    return (
      <section className="page">
        {back}
        <p role="status">Loading session details…</p>
      </section>
    );
  if (state.error)
    return (
      <section className="page">
        {back}
        <p role="alert">{state.error}</p>
        <button
          className="button button-outline"
          onClick={() => setRevision((value) => value + 1)}
        >
          Retry
        </button>
      </section>
    );
  const session = state.session;
  if (!session)
    return (
      <section className="page">
        {back}
        <h1>Session not found</h1>
      </section>
    );
  const host = session.creatorID === userId;
  const joined = session.members.some((member) => member.userID === userId);
  const started =
    !!session.startsAt && Date.parse(session.startsAt) <= Date.now();
  const full =
    session.maxSize !== null && session.members.length >= session.maxSize;
  const closed =
    session.status === null || !["open", "full"].includes(session.status);
  const unavailable =
    !session.startsAt || session.maxSize === null || session.maxSize < 2;
  const title =
    session.title?.trim() || session.topic?.trim() || "Untitled session";
  const course =
    [session.course?.department, session.course?.number]
      .filter(Boolean)
      .join(" ") || "Course unavailable";
  const members = [...session.members].sort(
    (a, b) =>
      Number(b.userID === session.creatorID) -
      Number(a.userID === session.creatorID),
  );
  const hostName = session.host?.name?.trim() || "Host unavailable";
  const calendarDescription = [
    course,
    `Host: ${hostName}`,
    session.description?.trim(),
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <section className="page">
      {back}
      <div className="detail-layout">
        <div className="session-detail-summary">
          <div className="session-detail-tags">
            <span className="badge course-badge">{course}</span>
            {session.isVirtual !== null && (
              <span className="badge">
                {session.isVirtual ? "Virtual" : "In person"}
              </span>
            )}
          </div>
          <h1>{title}</h1>
          <dl className="session-facts">
            {session.topic?.trim() && session.topic.trim() !== title && (
              <div>
                <dt>Topic</dt>
                <dd>{session.topic}</dd>
              </div>
            )}
            <div>
              <dt>When</dt>
              <dd>
                {session.startsAt ? (
                  <time dateTime={session.startsAt}>
                    {formatSessionDate(session.startsAt)}
                  </time>
                ) : (
                  "Date not provided."
                )}
              </dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>
                {session.location?.trim() ||
                  (session.isVirtual ? "Virtual" : "Location not provided.")}
              </dd>
            </div>
            <div>
              <dt>Host</dt>
              <dd>
                {session.host ? (
                  <button
                    className="attendee-name"
                    type="button"
                    aria-label={`View ${hostName}'s profile`}
                    onClick={() => viewProfile(session.host!)}
                  >
                    {hostName}
                  </button>
                ) : (
                  hostName
                )}
              </dd>
            </div>
          </dl>
          <p className="description">
            {session.description?.trim() || "No additional details provided."}
          </p>
          {session.status && (
            <p className="muted small">Session status: {session.status}</p>
          )}
          <h2 className="eyebrow">
            Going · {members.length}
            {session.maxSize !== null ? ` of ${session.maxSize}` : ""}
          </h2>
          {members.length > 0 ? (
            <>
              <p className="muted small">
                Select a name to view their profile.
              </p>
              <ul className="members">
                {members.map((member) => (
                  <li key={member.userID}>
                    {member.profile ? (
                      <button
                        className="attendee-name"
                        type="button"
                        aria-label={`View ${member.profile.name?.trim() || "Student"}'s profile`}
                        onClick={() => viewProfile(member.profile!)}
                      >
                        {member.profile.name?.trim() || "Student"}
                      </button>
                    ) : (
                      "Student"
                    )}
                    {member.userID === session.creatorID ? " (host)" : ""}
                    {member.userID === userId ? " · You" : ""}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="muted small">No members are listed.</p>
          )}
          <div className="actions">
            <button
              className={`button${joined && !host ? " button-outline" : ""}`}
              disabled={
                busy ||
                host ||
                (!joined && (started || closed || full || unavailable))
              }
              onClick={() => void changeMembership(joined ? "leave" : "join")}
            >
              {host
                ? "You’re hosting"
                : busy
                  ? joined
                    ? "Leaving…"
                    : "Joining…"
                  : joined
                    ? "Leave session"
                    : started
                      ? "Session has started"
                      : closed
                        ? "Session closed"
                        : full
                          ? "Session full"
                          : unavailable
                            ? "Session unavailable"
                            : "Join session"}
            </button>
            <AddToCalendar
              title={title}
              startsAt={session.startsAt}
              description={calendarDescription}
              location={
                session.location ?? (session.isVirtual ? "Virtual" : null)
              }
              sessionID={session.id}
            />
          </div>

          {hostNotice && <p role="status">{hostNotice}</p>}
          {host && (
            <SessionHostControls
              auth={auth.session}
              session={session}
              onUpdated={(message) => {
                setHostNotice(message);
                setRevision((value) => value + 1);
              }}
            />
          )}
          {membershipError && (
            <>
              <p role="alert">{membershipError}</p>
              <button
                className="button button-outline"
                disabled={busy}
                onClick={() => setRevision((value) => value + 1)}
              >
                Refresh details
              </button>
            </>
          )}
        </div>
        <SessionChat
          key={`${id}/${userId}/${joined}`}
          sessionID={id}
          auth={auth.session}
          isMember={joined}
          memberCount={members.length}
        />
      </div>
      <div
        className="session-toast-region"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {membershipStatus && (
          <p className="session-toast">{membershipStatus}</p>
        )}
      </div>
      {selectedProfile && (
        <AttendeeProfile
          profile={selectedProfile.profile}
          host={selectedProfile.host}
          onClose={() => setSelectedProfile(null)}
        />
      )}
    </section>
  );
}
