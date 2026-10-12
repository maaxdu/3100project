import type { Session } from "../data/sessions";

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
          <span className="badge badge-navy">{session.time}</span>
        </div>
      </div>
      <div className="card-info">
        <span className="avatar" aria-hidden="true" />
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
