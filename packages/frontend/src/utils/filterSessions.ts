import type { Course } from "../data/courses";
import type { Session } from "../data/sessions";

export type DateFilter = "today" | "week" | "any";
export type FormatFilter = "both" | Session["format"];

export function filterSessions(
  sessions: Session[],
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
    const matchesSearch = [session.course, course?.code, session.topic].some(
      (text) => text?.toLowerCase().includes(query),
    );
    const matchesCourse =
      selectedIds.size === 0 || selectedIds.has(session.courseId);
    const startsAt = new Date(session.startsAt).getTime();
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
