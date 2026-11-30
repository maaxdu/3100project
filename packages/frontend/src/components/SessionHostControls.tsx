import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import type { StudySessionDetails } from "../api/sessions";
import { manageStudySession } from "../api/sessions";
import type { SessionDraft } from "../data/localSessions";
import useEnrolledCourses from "../hooks/useEnrolledCourses";
import { buildSessionInput } from "../utils/sessionInput";
import SessionFields from "./SessionFields";

function initialDraft(session: StudySessionDetails): SessionDraft {
  const date = session.startsAt ? new Date(session.startsAt) : null;
  const pad = (value: number) => String(value).padStart(2, "0");
  const location = session.location?.match(/^(.*),\s*([^,]+)$/);
  return {
    courseId: session.courseID ?? "",
    topic: session.title ?? session.topic ?? "",
    date: date
      ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
      : "",
    time: date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : "",
    format: session.isVirtual ? "Virtual" : "In person",
    building:
      location?.[1] ?? (session.isVirtual ? "" : (session.location ?? "")),
    room: location?.[2] ?? "",
    capacity: String(session.maxSize ?? 4),
    details: session.description ?? "",
  };
}

function EditSessionForm({
  auth,
  session,
  onSaved,
  onCancel,
}: {
  auth: Session;
  session: StudySessionDetails;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const enrollment = useEnrolledCourses(auth);
  const [draft, setDraft] = useState(() => initialDraft(session));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const operation = useRef(false);
  const courses = [...enrollment.courses];
  if (
    session.courseID &&
    !courses.some((course) => course.id === session.courseID)
  ) {
    const subject = session.course?.department ?? "";
    const number = session.course?.number ?? "";
    courses.push({
      id: session.courseID,
      subject,
      number,
      code: [subject, number].filter(Boolean).join(" ") || "Current course",
    });
  }
  function update<K extends keyof SessionDraft>(
    key: K,
    value: SessionDraft[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      const input = buildSessionInput(draft, courses);
      if (input.maxSize < session.members.length)
        throw new Error(
          "Group size cannot be smaller than current attendance.",
        );
      // Preserve distinct legacy topic text when the displayed title wasn't edited.
      if (draft.topic === (session.title ?? session.topic ?? ""))
        input.topic = session.topic;
      await manageStudySession(auth, session.id, "edit", input);
      onSaved();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update the session.",
      );
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="session-form">
      <h2 className="section-title">Edit study session</h2>
      {enrollment.loading ? (
        <p role="status">Loading courses…</p>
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
      ) : null}
      <SessionFields
        draft={draft}
        update={update}
        courses={courses}
        disabled={busy || enrollment.loading || !!enrollment.error}
        minimumCapacity={session.members.length}
      />
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button
          className="button"
          disabled={busy || enrollment.loading || !!enrollment.error}
          type="submit"
        >
          {busy ? "Saving…" : "Save changes"}
        </button>
        <button
          className="button button-outline"
          disabled={busy}
          type="button"
          onClick={onCancel}
        >
          Discard changes
        </button>
      </div>
    </form>
  );
}

export default function SessionHostControls({
  auth,
  session,
  onUpdated,
}: {
  auth: Session;
  session: StudySessionDetails;
  onUpdated: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const operation = useRef(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (session.creatorID !== auth.user.id) return null;
  if (session.startsAt && Date.parse(session.startsAt) <= now)
    return (
      <p className="muted small">
        This session has already started. Its details are saved for reference
        and can no longer be edited or cancelled.
      </p>
    );
  async function cancelSession() {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      await manageStudySession(auth, session.id, "cancel");
      window.location.assign("/sessions");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to change the session.",
      );
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }
  if (editing)
    return (
      <EditSessionForm
        auth={auth}
        session={session}
        onSaved={() => {
          setEditing(false);
          onUpdated("Session updated.");
        }}
        onCancel={() => setEditing(false)}
      />
    );
  return (
    <section aria-label="Host controls">
      <div className="actions">
        <button
          type="button"
          className="button button-outline"
          disabled={busy || !!confirm}
          onClick={() => {
            setEditing(true);
            setError("");
          }}
        >
          Edit session
        </button>
        <button
          type="button"
          className="button button-outline"
          disabled={busy || confirm}
          onClick={() => {
            setConfirm(true);
            setError("");
          }}
        >
          Cancel session
        </button>
      </div>
      {confirm && (
        <div
          className="panel"
          role="group"
          aria-label="Confirm session cancellation"
        >
          <p>
            Cancel and permanently remove this session, its messages, and its
            member list? This cannot be undone.
          </p>
          <div className="actions">
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void cancelSession()}
            >
              {busy ? "Cancelling…" : "Confirm cancellation"}
            </button>
            <button
              type="button"
              className="button button-outline"
              disabled={busy}
              onClick={() => {
                setConfirm(false);
                setError("");
              }}
            >
              Keep session
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
