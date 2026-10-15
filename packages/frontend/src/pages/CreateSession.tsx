import { useRef, useState } from "react";
import SessionTimePicker from "../components/SessionTimePicker";
import type { FormEvent } from "react";
import type { SessionDraft } from "../data/localSessions";
import { createStudySession } from "../api/sessions";
import { buildSessionInput } from "../utils/sessionInput";
import useAuthSession from "../hooks/useAuthSession";
import useEnrolledCourses from "../hooks/useEnrolledCourses";

export default function CreateSession() {
  const auth = useAuthSession();
  const enrollment = useEnrolledCourses(auth.session);
  const courses = enrollment.courses;
  const [draft, setDraft] = useState<SessionDraft>({
    courseId: "",
    topic: "",
    date: "",
    time: "",
    format: "In person",
    building: "",
    room: "",
    capacity: "4",
    details: "",
  });
  const [error, setError] = useState("");
  const [posting, setPosting] = useState(false);
  const postingRef = useRef(false);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  function update<K extends keyof SessionDraft>(
    key: K,
    value: SessionDraft[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (postingRef.current) return;
    postingRef.current = true;
    setPosting(true);
    try {
      const input = buildSessionInput(draft, courses);
      await createStudySession(auth.session, input);
      // Real session details are a separate migration; return to the real feed.
      window.location.assign("/sessions");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to post the session. Please try again.",
      );
      postingRef.current = false;
      setPosting(false);
    }
  }

  if (auth.loading)
    return (
      <section className="page">
        <h1>New study session</h1>
        <p role="status">Checking your account…</p>
      </section>
    );
  if (auth.error)
    return (
      <section className="page">
        <h1>New study session</h1>
        <p role="alert">{auth.error}</p>
      </section>
    );
  if (!auth.session)
    return (
      <section className="page">
        <h1>New study session</h1>
        <div className="panel">
          <h2>Log in to create a session</h2>
          <p className="muted">
            Create a study group using the courses in your profile.
          </p>
          <div className="actions">
            <a className="button" href="/login">
              Log in
            </a>
            <a className="button button-outline" href="/signup">
              Sign up
            </a>
          </div>
        </div>
      </section>
    );
  if (enrollment.loading)
    return (
      <section className="page">
        <h1>New study session</h1>
        <p role="status">Loading your enrolled courses…</p>
      </section>
    );
  if (enrollment.error)
    return (
      <section className="page">
        <h1>New study session</h1>
        <p role="alert">{enrollment.error}</p>
        <a href="/sessions">Back to sessions</a>
      </section>
    );
  if (courses.length === 0)
    return (
      <section className="page">
        <h1>New study session</h1>
        <div className="panel">
          <h2>No enrolled courses found</h2>
          <p className="muted">
            Your account needs a saved course enrollment before you can create a
            study session.
          </p>
          <a className="button" href="/sessions">
            Back to sessions
          </a>
        </div>
      </section>
    );

  return (
    <section className="page">
      <h1>New study session</h1>
      <div className="session-form">
        <form onSubmit={handleSubmit}>
          <fieldset className="form-fields" disabled={posting}>
            <div className="form-row">
              <label>
                Course
                <select
                  aria-label="Course"
                  value={draft.courseId}
                  required
                  onChange={(event) => update("courseId", event.target.value)}
                >
                  <option value="">Choose an enrolled course</option>
                  {courses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.code}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Topic
                <input
                  value={draft.topic}
                  placeholder="What will you study?"
                  required
                  onChange={(event) => update("topic", event.target.value)}
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                Date
                <input
                  type="date"
                  value={draft.date}
                  min={today}
                  required
                  onChange={(event) => update("date", event.target.value)}
                />
              </label>
              <SessionTimePicker onChange={(time) => update("time", time)} />
            </div>
            <label>
              Format
              <select
                aria-label="Format"
                value={draft.format}
                onChange={(event) =>
                  update("format", event.target.value as SessionDraft["format"])
                }
              >
                <option>In person</option>
                <option>Virtual</option>
              </select>
            </label>
            {draft.format === "In person" && (
              <div className="form-row">
                <label>
                  Building
                  <input
                    value={draft.building}
                    placeholder="e.g. Library"
                    required
                    onChange={(event) => update("building", event.target.value)}
                  />
                </label>
                <label>
                  Room number
                  <input
                    value={draft.room}
                    placeholder="e.g. 104"
                    required
                    onChange={(event) => update("room", event.target.value)}
                  />
                </label>
              </div>
            )}
            <label>
              Max group size
              <input
                type="number"
                min="2"
                max="32767"
                step="1"
                value={draft.capacity}
                required
                onChange={(event) => update("capacity", event.target.value)}
              />
            </label>
            <label>
              Details (optional)
              <textarea
                value={draft.details}
                rows={3}
                placeholder="What should classmates know?"
                onChange={(event) => update("details", event.target.value)}
              />
            </label>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button className="button" type="submit" disabled={posting}>
              {posting ? "Posting…" : "Post session"}
            </button>
            <a className="button button-outline" href="/sessions">
              Cancel
            </a>
          </div>
        </form>
      </div>
    </section>
  );
}
