import SessionFilters from "../components/SessionFilters";
import SessionGrid from "../components/SessionGrid";
import { getSessions } from "../data/localSessions";
import type { Course } from "../data/courses";
import { filterSessions } from "../utils/filterSessions";
import { defaultBrowseFilters } from "../data/browsePreferences";
import type { BrowseFilters } from "../data/browsePreferences";

export default function BrowseSessions({
  filters,
  onFiltersChange,
  courses,
}: {
  filters: BrowseFilters;
  onFiltersChange: (filters: BrowseFilters) => void;
  courses: Course[];
}) {
  const { courseIds, when, format } = filters;
  const matchingSessions = filterSessions(getSessions(), courses, filters);
  const courseCount = new Set(
    matchingSessions.map((session) => session.courseId),
  ).size;

  function toggleCourse(id: string) {
    onFiltersChange({
      ...filters,
      courseIds: courseIds.includes(id)
        ? courseIds.filter((courseId) => courseId !== id)
        : [...courseIds, id],
    });
  }

  function clearFilters() {
    onFiltersChange(defaultBrowseFilters(courses));
  }

  return (
    <div className="browse-layout">
      <SessionFilters
        courses={courses}
        selectedCourseIds={courseIds}
        onToggleCourse={toggleCourse}
        when={when}
        onWhenChange={(when) => onFiltersChange({ ...filters, when })}
        format={format}
        onFormatChange={(format) => onFiltersChange({ ...filters, format })}
        onClear={clearFilters}
      />
      <section className="feed">
        <div className="page-heading">
          <h1>Recommended for you</h1>
          <select aria-label="Sort sessions (preview only)" disabled>
            <option>Soonest first</option>
          </select>
        </div>
        <SessionGrid sessions={matchingSessions} />
        <p className="muted small" role="status">
          {matchingSessions.length === 0
            ? "No sessions found"
            : `${matchingSessions.length} example session${matchingSessions.length === 1 ? "" : "s"} in ${courseCount} course${courseCount === 1 ? "" : "s"}`}
        </p>
      </section>
    </div>
  );
}
