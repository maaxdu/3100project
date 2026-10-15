import type { SessionSummary } from "../types/sessionSummary";
import { formatSessionDate } from "../utils/formatSessionDate";

export default function SessionCard({ session }: { session: SessionSummary }) {
  return (
    <a className="session-card" href={`/sessions/${session.id}`}>
      <div className="card-cover">
        {session.capacity !== null &&
          session.capacity - session.going === 1 && (
            <span className="spot-badge">1 spot left</span>
          )}
        <span className="card-course">{session.course}</span>
        <div className="card-badges">
          <span className="badge">
            {session.format ?? "Format unavailable"}
          </span>
          <time
            className="badge badge-navy"
            dateTime={session.startsAt ?? undefined}
            title={
              session.startsAt ? formatSessionDate(session.startsAt) : undefined
            }
          >
            {session.startsAt
              ? formatSessionDate(session.startsAt, true)
              : "Date unavailable"}
          </time>
        </div>
      </div>
      <div className="card-info">
        <div>
          <h2>{session.topic}</h2>
          <p>
            {session.host} · {session.going}
            {session.capacity !== null ? ` of ${session.capacity}` : ""} going
          </p>
        </div>
      </div>
    </a>
  );
}
