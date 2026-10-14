import SessionGrid from "../components/SessionGrid";
import { getSessions, isSessionMember } from "../data/localSessions";
import type { DemoProfile } from "../data/demoAuth";

export default function MySessions({
  profile,
}: {
  profile: DemoProfile | null;
}) {
  const ownSessions = profile
    ? getSessions().filter(
        (session) =>
          isSessionMember(session, profile.email) &&
          new Date(session.startsAt).getTime() >= Date.now(),
      )
    : [];
  return (
    <section className="page">
      <div className="page-heading">
        <h1>My sessions</h1>
        <a className="button button-outline" href="/sessions">
          Browse sessions
        </a>
      </div>
      {profile ? (
        <>
          <h2 className="section-title">Upcoming sessions</h2>
          {ownSessions.length > 0 ? (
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
