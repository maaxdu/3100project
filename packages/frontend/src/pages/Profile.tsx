import { useState } from "react";
import type { FormEvent } from "react";
import { logOutDemo, saveDemoProfile } from "../data/demoAuth";
import type { DemoProfile } from "../data/demoAuth";
import CourseEditor from "../components/CourseEditor";
import ProfileAvatar from "../components/ProfileAvatar";

const yearOptions = [
  "First year",
  "Second year",
  "Third year",
  "Fourth year",
  "Fifth year or later",
  "Graduate student",
  "Other",
];

export default function Profile({
  profile,
  onProfileChange,
}: {
  profile: DemoProfile | null;
  onProfileChange: (profile: DemoProfile | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(profile);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function handleLogOut() {
    try {
      logOutDemo();
      onProfileChange(null);
      setEditing(false);
      setError("");
      setSaved(false);
    } catch {
      setError(
        "Unable to log out. Please allow browser storage and try again.",
      );
    }
  }

  function startEditing() {
    setDraft(profile);
    setEditing(true);
    setError("");
    setSaved(false);
  }

  function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || !draft) return;
    const updated = {
      ...profile,
      pronouns: draft.pronouns.trim(),
      year: draft.year.trim(),
      major: draft.major.trim(),
      courses: draft.courses,
    };
    try {
      saveDemoProfile(updated);
      onProfileChange(updated);
      setEditing(false);
      setError("");
      setSaved(true);
    } catch {
      setError(
        "Unable to save changes. Please allow browser storage and try again.",
      );
    }
  }

  return (
    <section className="page profile-page">
      <h1>Your profile</h1>
      <div className="panel">
        {profile ? (
          <>
            <div className="profile-heading">
              <ProfileAvatar firstName={profile.firstName} large />
              <div>
                <h2>
                  {profile.firstName} {profile.lastName}
                </h2>
                <p className="muted">{profile.email}</p>
              </div>
            </div>
            {editing && draft ? (
              <form onSubmit={saveChanges}>
                <h2 className="section-title">Edit profile</h2>
                <p className="muted small">
                  Pronouns, year, major, and courses will appear on your
                  profile. These details are optional.
                </p>
                <div className="form-fields">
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
                </div>
                <CourseEditor
                  courses={draft.courses}
                  onChange={(courses) => setDraft({ ...draft, courses })}
                />
                <div className="actions">
                  <button className="button" type="submit">
                    Save changes
                  </button>
                  <button
                    className="button button-outline"
                    type="button"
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
                <h2 className="section-title">About</h2>
                <dl className="session-facts">
                  {(
                    [
                      ["Pronouns", profile.pronouns],
                      ["Year", profile.year],
                      ["Major", profile.major],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label}>
                      <dt style={{ width: "80px" }}>{label}</dt>
                      <dd>{value || "Not added"}</dd>
                    </div>
                  ))}
                </dl>
                <h2 className="section-title">Enrolled courses</h2>
                <div className="course-tags">
                  {profile.courses.map((course) => (
                    <span className="badge course-badge" key={course.id}>
                      {course.code}
                    </span>
                  ))}
                </div>
                {profile.courses.length === 0 && (
                  <p className="muted small">No courses added yet.</p>
                )}
                <div className="actions">
                  <button
                    className="button"
                    type="button"
                    onClick={startEditing}
                  >
                    Edit profile
                  </button>
                  <button
                    className="button button-outline"
                    type="button"
                    onClick={handleLogOut}
                  >
                    Log out
                  </button>
                </div>
              </>
            )}
            {saved && <p role="status">Profile updated.</p>}
            {error && <p role="alert">{error}</p>}
            <p className="muted small">
              Local demo profile. Your information is saved in this browser;
              sharing with other users will be available when the backend is
              connected.
            </p>
          </>
        ) : (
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
        )}
      </div>
    </section>
  );
}
