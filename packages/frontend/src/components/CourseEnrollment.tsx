import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import type { Course } from "../data/courses";
import { enrollInCourses, fetchCourseCatalog } from "../api/courses";
import useEnrolledCourses from "../hooks/useEnrolledCourses";
import CourseEditor from "./CourseEditor";

export default function CourseEnrollment({ session }: { session: Session }) {
  const enrollment = useEnrolledCourses(session);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<Course[]>([]);
  const [catalog, setCatalog] = useState<Course[]>([]);
  const [loading, setLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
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
    if (!editing) return;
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
  }, [editing, accessToken, userId, revision]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operation.current || !pending.length) return;
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      await enrollInCourses(
        session,
        pending.map((course) => course.id),
      );
      if (!active.current) return;
      enrollment.reload();
      setEditing(false);
      setPending([]);
      setSaved(true);
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to save your courses.",
        );
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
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
      ) : (
        <>
          <div className="course-tags">
            {enrollment.courses.map((course) => (
              <span key={course.id} className="badge course-badge">
                {course.code}
              </span>
            ))}
          </div>
          {!enrollment.courses.length && (
            <p className="muted small">No courses added yet.</p>
          )}
          {!editing ? (
            <button
              type="button"
              className="button button-outline"
              onClick={() => {
                setEditing(true);
                setSaved(false);
                setError("");
                setPending([]);
              }}
            >
              Add courses
            </button>
          ) : loading ? (
            <p role="status">Loading course catalog…</p>
          ) : catalogError ? (
            <>
              <p role="alert">{catalogError}</p>
              <button
                type="button"
                className="button button-outline"
                onClick={() => setRevision((value) => value + 1)}
              >
                Retry catalog
              </button>
              <button
                type="button"
                className="button button-outline"
                onClick={() => setEditing(false)}
              >
                Cancel courses
              </button>
            </>
          ) : (
            <form onSubmit={save}>
              <fieldset disabled={busy}>
                {!catalog.length ? (
                  <p className="muted">
                    No courses are available in the catalog yet.
                  </p>
                ) : (
                  <CourseEditor
                    catalog={catalog}
                    enrolledCourses={enrollment.courses}
                    courses={pending}
                    onChange={(courses) => {
                      setPending(courses);
                      setError("");
                    }}
                  />
                )}
                <div className="actions">
                  <button
                    className="button"
                    type="submit"
                    disabled={!pending.length}
                  >
                    {busy ? "Saving courses…" : "Save courses"}
                  </button>
                  <button
                    className="button button-outline"
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setPending([]);
                      setError("");
                    }}
                  >
                    Cancel courses
                  </button>
                </div>
              </fieldset>
            </form>
          )}
        </>
      )}
      {saved && <p role="status">Courses saved.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
