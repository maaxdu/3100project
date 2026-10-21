import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { Course } from "../data/courses";
import {
  enrollInCourses,
  fetchCourseCatalog,
  unenrollFromCourse,
} from "../api/courses";
import useEnrolledCourses from "../hooks/useEnrolledCourses";
import CourseEditor from "./CourseEditor";

export default function CourseEnrollment({ session }: { session: Session }) {
  const enrollment = useEnrolledCourses(session);
  const [added, setAdded] = useState<Course[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const operation = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const accessToken = session.access_token;
  const userId = session.user.id;
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setCatalogError("");
    void fetchCourseCatalog(
      { access_token: accessToken, user: { id: userId } },
      controller.signal,
    ).then(
      (courses) => {
        if (!controller.signal.aborted) {
          setCatalog(courses);
          setLoading(false);
        }
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setCatalogError(
            cause instanceof Error ? cause.message : "Unable to load courses.",
          );
        }
      },
    );
    return () => controller.abort();
  }, [accessToken, userId, revision]);

  // Include server-confirmed additions immediately while the enrollment read refreshes.
  const courses = [
    ...new Map(
      [...enrollment.courses, ...added].map((course) => [course.id, course]),
    ).values(),
  ].filter((course) => !removed.includes(course.id));

  async function addCourse(course: Course): Promise<boolean> {
    if (operation.current) return false;
    operation.current = true;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await enrollInCourses(session, [course.id]);
      if (!active.current) return false;
      setAdded((current) => [
        ...current.filter((item) => item.id !== course.id),
        course,
      ]);
      setRemoved((current) => current.filter((id) => id !== course.id));
      enrollment.reload();
      setSaved(`${course.code} added.`);
      return true;
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error ? cause.message : "Unable to add your course.",
        );
      return false;
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function removeCourse(course: Course) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setRemoving(course.id);
    setError("");
    setSaved("");
    try {
      await unenrollFromCourse(session, course.id);
      if (!active.current) return;
      setRemoved((current) => [...new Set([...current, course.id])]);
      setAdded((current) => current.filter((item) => item.id !== course.id));
      enrollment.reload();
      setSaved(`${course.code} removed.`);
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to remove your course.",
        );
    } finally {
      operation.current = false;
      if (active.current) {
        setBusy(false);
        setRemoving(null);
      }
    }
  }
  return (
    <section aria-labelledby="enrolled-courses-heading">
      <h2 className="section-title" id="enrolled-courses-heading">
        Enrolled courses
      </h2>
      {enrollment.loading ? (
        <p role="status">Loading your courses…</p>
      ) : enrollment.error ? (
        <>
          <p role="alert">{enrollment.error}</p>
          <button
            type="button"
            className="button button-outline"
            onClick={enrollment.reload}
          >
            Retry courses
          </button>
        </>
      ) : !courses.length ? (
        <p className="muted small">No courses added yet.</p>
      ) : null}
      <div className="course-tags">
        {courses.map((course) => (
          <span
            key={course.id}
            className="badge course-badge enrolled-course-badge"
          >
            {course.code}
            <button
              type="button"
              className="course-remove"
              aria-label={`Remove ${course.code}`}
              title={`Remove ${course.code}`}
              aria-busy={removing === course.id}
              disabled={busy}
              onClick={() => void removeCourse(course)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </span>
        ))}
      </div>
      {loading && <p role="status">Loading course catalog…</p>}
      {catalogError && (
        <>
          <p role="alert">{catalogError}</p>
          <button
            type="button"
            className="button button-outline"
            onClick={() => setRevision((value) => value + 1)}
          >
            Retry catalog
          </button>
        </>
      )}
      {!loading && !catalogError && !catalog.length && (
        <p className="muted">No courses are available in the catalog yet.</p>
      )}
      <CourseEditor
        catalog={catalog}
        enrolledCourses={courses}
        onAdd={addCourse}
        busy={busy}
        disabled={
          loading ||
          !!catalogError ||
          enrollment.loading ||
          !!enrollment.error ||
          !catalog.length
        }
      />
      {saved && <p role="status">{saved}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
