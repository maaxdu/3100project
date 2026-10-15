import SessionCard from "./SessionCard";
import type { SessionSummary } from "../types/sessionSummary";

export default function SessionGrid({
  sessions,
}: {
  sessions: SessionSummary[];
}) {
  return (
    <div className="session-grid">
      {sessions.map((session) => (
        <SessionCard key={session.id} session={session} />
      ))}
    </div>
  );
}
