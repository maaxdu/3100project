import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type useAuthSession from "../hooks/useAuthSession";
import type useUserProfile from "../hooks/useUserProfile";
import { updateUserProfile } from "../api/profile";
import ProfileAvatar from "../components/ProfileAvatar";
import CourseEnrollment from "../components/CourseEnrollment";

const yearOptions = [
  "First year",
  "Second year",
  "Third year",
  "Fourth year",
  "Fifth year or later",
  "Graduate student",
  "Other",
];
type Draft = { name: string; year: string; major: string; pronouns: string };

export default function Profile({
  auth,
  data,
}: {
  auth: ReturnType<typeof useAuthSession>;
  data: ReturnType<typeof useUserProfile>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>({
    name: "",
    year: "",
    major: "",
    pronouns: "",
  });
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

  function startEditing() {
    setDraft({
      name: data.profile?.name ?? "",
      year: data.profile?.year ?? "",
      major: data.profile?.major ?? "",
      pronouns: data.profile?.pronouns ?? "",
    });
    setEditing(true);
    setError("");
    setSaved(false);
  }
  async function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth.session || operation.current) return;
    if (!draft.name.trim()) {
      setError("Enter your name.");
      return;
    }
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      const profile = await updateUserProfile(auth.session, {
        name: draft.name.trim(),
        year: draft.year.trim() || null,
        major: draft.major.trim() || null,
        pronouns: draft.pronouns.trim() || null,
      });
      if (!active.current) return;
      data.updateProfile(profile);
      setEditing(false);
      setSaved(true);
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to save your profile. Please try again.",
        );
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function handleLogOut() {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      const { supabase } = await import("../supabaseClient");
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw new Error("Unable to log out. Please try again.");
      window.location.assign("/sessions");
    } catch {
      if (active.current) setError("Unable to log out. Please try again.");
    } finally {
      operation.current = false;
      if (active.current) setBusy(false);
    }
  }

  let content;
  if (auth.loading) content = <p role="status">Checking your account…</p>;
  else if (auth.error) content = <p role="alert">{auth.error}</p>;
  else if (!auth.session)
    content = (
      <>
        <h2>Log in to view your profile</h2>
        <p className="muted">
          Log in to your StudySync account, or sign up to get started.
        </p>
        <div className="actions">
          <a className="button" href="/login">
            Log in
          </a>
          <a className="button button-outline" href="/signup">
            Sign up
          </a>
        </div>
      </>
    );
  else if (data.loading && !data.profile)
    content = <p role="status">Loading your profile…</p>;
  else if (data.error)
    content = (
      <>
        <p role="alert">{data.error}</p>
        <button className="button button-outline" onClick={data.reload}>
          Retry
        </button>
      </>
    );
  else
    content = (
      <>
        <div className="profile-heading">
          <ProfileAvatar
            firstName={
              data.profile?.name || auth.session.user.email || "Student"
            }
            large
          />
          <div>
            <h2>{data.profile?.name || "Complete your profile"}</h2>
            <p className="muted">{auth.session.user.email}</p>
          </div>
        </div>
        {editing ? (
          <form onSubmit={saveChanges}>
            <h2 className="section-title">Edit profile</h2>
            <p className="muted small">
              Pronouns, year, and major are optional.
            </p>
            <fieldset className="form-fields" disabled={busy}>
              <label>
                Name
                <input
                  name="name"
                  autoComplete="name"
                  value={draft.name}
                  required
                  onChange={(event) =>
                    setDraft({ ...draft, name: event.target.value })
                  }
                />
              </label>
              <label>
                Pronouns
                <input
                  name="pronouns"
                  placeholder="e.g. she/her"
                  value={draft.pronouns}
                  onChange={(event) =>
                    setDraft({ ...draft, pronouns: event.target.value })
                  }
                />
              </label>
              <label>
                Year
                <select
                  name="year"
                  aria-label="Year"
                  value={draft.year}
                  onChange={(event) =>
                    setDraft({ ...draft, year: event.target.value })
                  }
                >
                  <option value="">Choose your year</option>
                  {draft.year && !yearOptions.includes(draft.year) && (
                    <option value={draft.year}>{draft.year}</option>
                  )}
                  {yearOptions.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Major
                <input
                  name="major"
                  placeholder="e.g. Computer Science"
                  value={draft.major}
                  onChange={(event) =>
                    setDraft({ ...draft, major: event.target.value })
                  }
                />
              </label>
            </fieldset>
            <div className="actions">
              <button className="button" type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save changes"}
              </button>
              <button
                className="button button-outline"
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            {data.profile ? (
              <>
                <h2 className="section-title">About</h2>
                <dl className="session-facts">
                  {(
                    [
                      ["Pronouns", data.profile.pronouns],
                      ["Year", data.profile.year],
                      ["Major", data.profile.major],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label}>
                      <dt style={{ width: "80px" }}>{label}</dt>
                      <dd>{value || "Not added"}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="muted">
                Add your name and any details you want to share.
              </p>
            )}
            <div className="actions">
              <button
                className="button"
                type="button"
                onClick={startEditing}
                disabled={busy}
              >
                {data.profile ? "Edit profile" : "Add profile"}
              </button>
              <button
                className="button button-outline"
                type="button"
                onClick={handleLogOut}
                disabled={busy}
              >
                {busy ? "Logging out…" : "Log out"}
              </button>
            </div>
          </>
        )}
        {saved && <p role="status">Profile updated.</p>}
        {error && <p role="alert">{error}</p>}
        {data.profile && <CourseEnrollment session={auth.session} />}
      </>
    );
  return (
    <section className="page profile-page">
      <h1>Your profile</h1>
      <div className="panel">{content}</div>
    </section>
  );
}
