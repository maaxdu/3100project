import type { SessionSummary } from "../types/sessionSummary";

export type SessionSort = "soonest" | "course" | "spots";

const courseOrder = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function startTime(session: SessionSummary) {
  const time = session.startsAt ? Date.parse(session.startsAt) : NaN;
  return Number.isFinite(time) ? time : Infinity;
}

function availableSpots(session: SessionSummary) {
  // Unknown capacity follows known counts; overfull sessions have no open seats.
  return session.capacity === null
    ? -1
    : Math.max(0, session.capacity - session.going);
}

export function sortSessions<T extends SessionSummary>(
  sessions: T[],
  sort: SessionSort,
): T[] {
  return [...sessions].sort((a, b) => {
    const byTime = startTime(a) - startTime(b) || 0;
    const byCourse = courseOrder.compare(a.course, b.course);
    const primary =
      sort === "course"
        ? byCourse
        : sort === "spots"
          ? availableSpots(b) - availableSpots(a)
          : byTime;
    return primary || byTime || byCourse || a.id.localeCompare(b.id);
  });
}
