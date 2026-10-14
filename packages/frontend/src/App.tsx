import { useState } from "react";
import AppLayout from "./components/AppLayout";
import BrowseSessions from "./pages/BrowseSessions";
import SessionDetails from "./pages/SessionDetails";
import CreateSession from "./pages/CreateSession";
import MySessions from "./pages/MySessions";
import Login from "./pages/Login";
import SignUp from "./pages/SignUp";
import Profile from "./pages/Profile";
import { getDemoProfile } from "./data/demoAuth";
import { readBrowseFilters, saveBrowseFilters } from "./data/browsePreferences";
import type { BrowseFilters } from "./data/browsePreferences";

export default function App() {
  const [profile, setProfile] = useState(getDemoProfile);
  const [filters, setFilters] = useState(() =>
    readBrowseFilters(profile?.courses ?? [], profile?.email),
  );

  function updateFilters(next: BrowseFilters) {
    saveBrowseFilters(next, profile?.email);
    setFilters(next);
  }
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const isBrowsePage = path === "/" || path === "/sessions";
  const detail = path.match(/^\/sessions\/([^/]+)$/);
  let page;
  if (isBrowsePage)
    page = (
      <BrowseSessions
        filters={filters}
        onFiltersChange={updateFilters}
        courses={profile?.courses ?? []}
      />
    );
  else if (path === "/sessions/new") page = <CreateSession profile={profile} />;
  else if (detail) page = <SessionDetails id={detail[1]} profile={profile} />;
  else if (path === "/my-sessions") page = <MySessions profile={profile} />;
  else if (path === "/login") page = <Login />;
  else if (path === "/signup") page = <SignUp />;
  else if (path === "/profile")
    page = <Profile profile={profile} onProfileChange={setProfile} />;
  else
    page = (
      <section className="page">
        <h1>Page not found</h1>
        <a href="/sessions">Back to sessions</a>
      </section>
    );
  return (
    <AppLayout
      profile={profile}
      search={
        isBrowsePage
          ? {
              value: filters.searchQuery,
              onChange: (searchQuery) =>
                updateFilters({ ...filters, searchQuery }),
            }
          : undefined
      }
    >
      {page}
    </AppLayout>
  );
}
