import type { Session } from "../data/sessions";
import { formatSessionDate } from "../utils/formatSessionDate";

export default function SessionCard({ session }: { session: Session }) {
  return (
    <a className="session-card" href={`/sessions/${session.id}`}>
      <div className="card-cover">
        {session.capacity - session.going === 1 && (
          <span className="spot-badge">1 spot left</span>
        )}
        <span className="card-course">{session.course}</span>
        <div className="card-badges">
          <span className="badge">{session.format}</span>
          <time
            className="badge badge-navy"
            dateTime={session.startsAt}
            title={formatSessionDate(session.startsAt)}
          >
            {formatSessionDate(session.startsAt, true)}
          </time>
        </div>
      </div>
      <div className="card-info">
        <div>
          <h2>{session.topic}</h2>
          <p>
            {session.host} · {session.going} of {session.capacity} going
          </p>
        </div>
      </div>
    </a>
  );
}
