import { useRef, useState } from "react";
import SessionFields from "../components/SessionFields";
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
      // Return to the real feed after successful creation.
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
          <SessionFields
            draft={draft}
            update={update}
            courses={courses}
            disabled={posting}
          />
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
