import { useState } from "react";
import { createCourse } from "../data/courses";
import type { Course } from "../data/courses";
import SubjectSelect from "./SubjectSelect";

export default function CourseEditor({
  courses,
  onChange,
}: {
  courses: Course[];
  onChange: (courses: Course[]) => void;
}) {
  const [subject, setSubject] = useState("");
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");

  function addCourse() {
    const course = createCourse(subject, number);
    if (!course) {
      setError("Choose a subject and enter a course number using digits.");
      return;
    }
    if (courses.some((item) => item.id === course.id)) {
      setError("This course is already added.");
      return;
    }
    onChange([...courses, course]);
    setNumber("");
    setError("");
  }

  return (
    <fieldset>
      <legend>Enrolled courses</legend>
      <div className="form-fields">
        <div className="form-row">
          <SubjectSelect
            value={subject}
            onChange={(value) => {
              setSubject(value);
              setError("");
            }}
          />
          <label>
            Course number
            <input
              type="text"
              inputMode="numeric"
              value={number}
              placeholder="e.g. 202"
              onChange={(event) => {
                setNumber(event.target.value);
                setError("");
              }}
            />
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
        <p className="muted small">No courses added yet.</p>
      )}
    </fieldset>
  );
}
