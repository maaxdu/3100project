import { useState } from "react";
import SessionFilters from "../components/SessionFilters";
import SessionGrid from "../components/SessionGrid";
import { getSessions } from "../data/localSessions";
import type { Course } from "../data/courses";
import { filterSessions } from "../utils/filterSessions";
import type { DateFilter, FormatFilter } from "../utils/filterSessions";

export default function BrowseSessions({
  searchQuery,
  onClearSearch,
  courses,
}: {
  searchQuery: string;
  onClearSearch: () => void;
  courses: Course[];
}) {
  const [courseIds, setCourseIds] = useState(() =>
    courses.map((course) => course.id),
  );
  const [when, setWhen] = useState<DateFilter>("week");
  const [format, setFormat] = useState<FormatFilter>("both");
  const matchingSessions = filterSessions(getSessions(), courses, {
    searchQuery,
    courseIds,
    when,
    format,
  });
  const courseCount = new Set(
    matchingSessions.map((session) => session.courseId),
  ).size;

  function toggleCourse(id: string) {
    setCourseIds((selected) =>
      selected.includes(id)
        ? selected.filter((courseId) => courseId !== id)
        : [...selected, id],
    );
  }

  function clearFilters() {
    setCourseIds(courses.map((course) => course.id));
    setWhen("week");
    setFormat("both");
    onClearSearch();
  }

  return (
    <div className="browse-layout">
      <SessionFilters
        courses={courses}
        selectedCourseIds={courseIds}
        onToggleCourse={toggleCourse}
        when={when}
        onWhenChange={setWhen}
        format={format}
        onFormatChange={setFormat}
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
