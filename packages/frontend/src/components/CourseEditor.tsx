import { useId, useState } from "react";
import type { Course } from "../data/courses";
import { subjects } from "../data/subjects";
import SubjectSelect from "./SubjectSelect";
import SearchableSelect from "./SearchableSelect";

export default function CourseEditor({
  onAdd,
  busy,
  disabled,
  catalog,
  enrolledCourses,
}: {
  onAdd: (course: Course) => Promise<boolean>;
  busy: boolean;
  disabled: boolean;
  catalog: Course[];
  enrolledCourses: Course[];
}) {
  const feedbackId = useId();
  const [subject, setSubject] = useState("");
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");
  // Local subject metadata supplies display names only; available options come from DB rows.
  const availableSubjects = [
    ...new Set(catalog.map((course) => course.subject).filter(Boolean)),
  ]
    .map(
      (code) =>
        subjects.find((subject) => subject.code === code) ?? {
          code,
          name: code,
        },
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const availableCourses = catalog
    .filter((course) => course.subject === subject)
    .sort((a, b) =>
      a.number.localeCompare(b.number, undefined, { numeric: true }),
    );
  const numberOptions = [
    ...new Set(
      (subject ? availableCourses : catalog)
        .map((course) => course.number)
        .filter(Boolean),
    ),
  ]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((value) => ({ value, label: value }));
  const matches = availableCourses.filter(
    (course) => course.number.toLowerCase() === number.trim().toLowerCase(),
  );
  const matchedCourse =
    subject && number.trim() && matches.length === 1 ? matches[0] : null;
  const invalidCourse =
    !!subject && !!number.trim() && !disabled && matches.length === 0;

  async function addCourse() {
    if (busy || disabled) return;
    if (!matchedCourse) {
      setError(
        matches.length > 1
          ? "Multiple catalog records match this course. Please contact the project team."
          : invalidCourse
            ? ""
            : "Choose a subject and course number.",
      );
      return;
    }
    const course = matchedCourse;
    if (enrolledCourses.some((item) => item.id === course.id)) {
      setError("This course is already added.");
      return;
    }
    setError("");
    if (await onAdd(course)) setNumber("");
  }

  return (
    <form
      className="course-editor"
      onSubmit={(event) => {
        event.preventDefault();
        void addCourse();
      }}
    >
      <fieldset disabled={busy || disabled}>
        <legend>Add courses</legend>
        <div className="course-inputs">
          <SubjectSelect
            value={subject}
            options={availableSubjects}
            onChange={(value) => {
              setSubject(value);
              setError("");
            }}
          />
          <SearchableSelect
            label="Course number"
            value={number}
            options={numberOptions}
            placeholder="Search or type a number…"
            allowCustomValue
            invalid={invalidCourse}
            describedBy={feedbackId}
            onChange={(value) => {
              setNumber(value);
              setError("");
            }}
          />
        </div>
        <div id={feedbackId} className="course-feedback" aria-live="polite">
          {matchedCourse && (
            <p className="course-title">
              {matchedCourse.title?.trim() || "Course title unavailable."}
            </p>
          )}
          {invalidCourse && <p className="muted small">Not a valid course.</p>}
        </div>
        <button className="button button-outline" type="submit">
          {busy ? "Adding course…" : "Add course"}
        </button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}
