import type { Course } from "../data/courses";
import type { SessionSummary } from "../types/sessionSummary";

export type DateFilter = "today" | "week" | "any";
export type FormatFilter = "both" | Exclude<SessionSummary["format"], null>;

export function filterSessions<T extends SessionSummary>(
  sessions: T[],
  enrolledCourses: Course[],
  filters: {
    searchQuery: string;
    courseIds: string[];
    when: DateFilter;
    format: FormatFilter;
  },
  now = new Date(),
) {
  const query = filters.searchQuery.trim().toLowerCase();
  const coursesById = new Map(
    enrolledCourses.map((course) => [course.id, course]),
  );
  const selectedIds = new Set(filters.courseIds);
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const weekStart = new Date(dayStart);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  return sessions.filter((session) => {
    const course = coursesById.get(session.courseId);
    const matchesSearch = [
      session.course,
      course?.code,
      session.topic,
      session.searchTopic,
    ].some((text) => text?.toLowerCase().includes(query));
    const matchesCourse =
      selectedIds.size === 0 || selectedIds.has(session.courseId);
    const startsAt = session.startsAt
      ? new Date(session.startsAt).getTime()
      : NaN;
    const matchesDate =
      filters.when === "today"
        ? startsAt >= dayStart.getTime() && startsAt < dayEnd.getTime()
        : filters.when === "week"
          ? startsAt >= weekStart.getTime() && startsAt < weekEnd.getTime()
          : startsAt >= now.getTime();
    const matchesFormat =
      filters.format === "both" || session.format === filters.format;

    return matchesSearch && matchesCourse && matchesDate && matchesFormat;
  });
}
