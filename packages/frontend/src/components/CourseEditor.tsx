import { useId, useState } from "react";
import type { Course } from "../data/courses";
import { subjects } from "../data/subjects";
import SubjectSelect from "./SubjectSelect";

export default function CourseEditor({
  courses,
  onChange,
  catalog,
  enrolledCourses,
}: {
  courses: Course[];
  onChange: (courses: Course[]) => void;
  catalog: Course[];
  enrolledCourses: Course[];
}) {
  const listId = useId();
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

  function addCourse() {
    const matches = availableCourses.filter(
      (course) => course.number.toLowerCase() === number.trim().toLowerCase(),
    );
    if (matches.length !== 1) {
      setError(
        matches.length > 1
          ? "Multiple catalog records match this course. Please contact the project team."
          : "Choose a subject and a course number available in the catalog.",
      );
      return;
    }
    const course = matches[0];
    if (
      [...courses, ...enrolledCourses].some((item) => item.id === course.id)
    ) {
      setError("This course is already added.");
      return;
    }
    onChange([...courses, course]);
    setNumber("");
    setError("");
  }

  return (
    <fieldset>
      <legend>Add courses</legend>
      <div className="form-fields">
        <div className="form-row">
          <SubjectSelect
            value={subject}
            options={availableSubjects}
            onChange={(value) => {
              setSubject(value);
              setNumber("");
              setError("");
            }}
          />
          <label>
            Course number
            <input
              type="text"
              list={listId}
              value={number}
              placeholder="e.g. 202"
              onChange={(event) => {
                setNumber(event.target.value);
                setError("");
              }}
            />
            <datalist id={listId}>
              {availableCourses.map((course) => (
                <option key={course.id} value={course.number} />
              ))}
            </datalist>
          </label>
        </div>
      </div>
      <button
        className="button button-outline"
        type="button"
        onClick={addCourse}
      >
        Add course
      </button>
      {error && <p role="alert">{error}</p>}
      <ul className="course-list">
        {courses.map((course) => (
          <li key={course.id}>
            <span>{course.code}</span>
            <button
              className="button button-outline"
              type="button"
              aria-label={`Remove ${course.code}`}
              onClick={() => {
                onChange(courses.filter((item) => item.id !== course.id));
                setError("");
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {courses.length === 0 && (
        <p className="muted small">No new courses selected.</p>
      )}
    </fieldset>
  );
}
