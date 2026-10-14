import type { ReactNode } from "react";
import type { DemoProfile } from "../data/demoAuth";
import ProfileAvatar from "./ProfileAvatar";

export default function AppLayout({
  children,
  search,
  profile,
}: {
  children: ReactNode;
  search?: { value: string; onChange: (value: string) => void };
  profile: DemoProfile | null;
}) {
  const path = window.location.pathname;
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="navbar">
        <a className="brand" href="/sessions" aria-label="StudySync home">
          StudySync
        </a>
        {search && (
          <div className="nav-search">
            <input
              type="search"
              placeholder="Search topics or courses…"
              aria-label="Search topics or courses"
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
            />
          </div>
        )}
        <nav aria-label="Main navigation">
          <a
            className="nav-link"
            href="/my-sessions"
            aria-current={path === "/my-sessions" ? "page" : undefined}
          >
            My sessions
          </a>
          <a
            className="button button-peach"
            href="/sessions/new"
            aria-current={path === "/sessions/new" ? "page" : undefined}
          >
            + New session
          </a>
          <a
            className="profile-link"
            href="/profile"
            aria-label="Your profile"
            aria-current={path === "/profile" ? "page" : undefined}
          >
            {profile ? (
              <ProfileAvatar firstName={profile.firstName} />
            ) : (
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
              </svg>
            )}
          </a>
        </nav>
      </header>
      <main id="main-content">{children}</main>
      <footer className="app-footer">
        StudySync · Frontend preview · All sessions and people shown are
        fictional
      </footer>
    </>
  );
}
