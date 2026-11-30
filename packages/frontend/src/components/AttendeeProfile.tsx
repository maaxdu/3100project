import { useEffect, useId, useRef } from "react";
import type { PublicProfile } from "../data/publicProfiles";
import ProfileAvatar from "./ProfileAvatar";

export default function AttendeeProfile({
  profile,
  host,
  onClose,
}: {
  profile: PublicProfile;
  host?: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="attendee-profile panel"
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            onClose();
        }
      }}
    >
      <div className="attendee-profile-header">
        <div className="profile-heading">
          <ProfileAvatar firstName={profile.name} large />
          <div>
            <h2 id={titleId}>{profile.name}</h2>
            {host && <p className="muted small">Session host</p>}
          </div>
        </div>
        <button
          type="button"
          className="button button-outline"
          onClick={onClose}
        >
          Close
        </button>
      </div>
      <h3 className="section-title">About</h3>
      <dl className="session-facts attendee-facts">
        {(
          [
            ["Pronouns", profile.pronouns],
            ["Year", profile.year],
            ["Major", profile.major],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value.trim() || "Not shared"}</dd>
          </div>
        ))}
      </dl>
      <h3 className="section-title">Courses</h3>
      {profile.courses.length > 0 ? (
        <div className="course-tags">
          {profile.courses.map((code) => (
            <span key={code} className="badge course-badge">
              {code}
            </span>
          ))}
        </div>
      ) : (
        <p className="muted small">No courses shared.</p>
      )}
    </dialog>
  );
}
