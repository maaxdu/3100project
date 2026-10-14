import SessionCard from "./SessionCard";
import type { Session } from "../data/sessions";

export default function SessionGrid({ sessions }: { sessions: Session[] }) {
  return (
    <div className="session-grid">
      {sessions.map((session) => (
        <SessionCard key={session.id} session={session} />
      ))}
    </div>
  );
}
