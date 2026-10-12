import type { Course } from "../data/courses";
import type { DateFilter, FormatFilter } from "../utils/filterSessions";

export default function SessionFilters({
  courses,
  selectedCourseIds,
  onToggleCourse,
  when,
  onWhenChange,
  format,
  onFormatChange,
  onClear,
}: {
  courses: Course[];
  selectedCourseIds: string[];
  onToggleCourse: (id: string) => void;
  when: DateFilter;
  onWhenChange: (value: DateFilter) => void;
  format: FormatFilter;
  onFormatChange: (value: FormatFilter) => void;
  onClear: () => void;
}) {
  return (
    <aside className="filters" aria-label="Session filters">
      <fieldset>
        <legend>My courses</legend>
        {courses.map((course) => (
          <label key={course.id}>
            <input
              type="checkbox"
              checked={selectedCourseIds.includes(course.id)}
              onChange={() => onToggleCourse(course.id)}
            />
            {course.code}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>When</legend>
        {(
          [
            ["today", "Today"],
            ["week", "This week"],
            ["any", "Any time"],
          ] as const
        ).map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name="when"
              value={value}
              checked={when === value}
              onChange={() => onWhenChange(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Format</legend>
        <div className="segmented">
          {(["both", "In person", "Virtual"] as const).map((value) => (
            <button
              key={value}
              className={format === value ? "selected" : undefined}
              type="button"
              aria-pressed={format === value}
              onClick={() => onFormatChange(value)}
            >
              {value === "both" ? "Both" : value}
            </button>
          ))}
        </div>
      </fieldset>
      <button className="clear-filters small" type="button" onClick={onClear}>
        Clear filters
      </button>
    </aside>
  );
}
