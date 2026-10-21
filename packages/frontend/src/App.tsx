import { useEffect, useState } from "react";
import AppLayout from "./components/AppLayout";
import BrowseSessions from "./pages/BrowseSessions";
import SessionDetails from "./pages/SessionDetails";
import CreateSession from "./pages/CreateSession";
import MySessions from "./pages/MySessions";
import Login from "./pages/Login";
import SignUp from "./pages/SignUp";
import Profile from "./pages/Profile";
import { readBrowseFilters, saveBrowseFilters } from "./data/browsePreferences";
import type { BrowseFilters } from "./data/browsePreferences";
import useAuthSession from "./hooks/useAuthSession";
import useEnrolledCourses from "./hooks/useEnrolledCourses";
import useUserProfile from "./hooks/useUserProfile";

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const isBrowsePage = path === "/" || path === "/sessions";
  const auth = useAuthSession();
  const authUserId = auth.session?.user.id;
  const enrollment = useEnrolledCourses(isBrowsePage ? auth.session : null);
  const userProfile = useUserProfile(auth.session);
  const [filters, setFilters] = useState(() => readBrowseFilters([]));
  useEffect(() => {
    if (!isBrowsePage || !authUserId || enrollment.loading || enrollment.error)
      return;
    setFilters(readBrowseFilters(enrollment.courses, authUserId));
  }, [
    isBrowsePage,
    authUserId,
    enrollment.courses,
    enrollment.loading,
    enrollment.error,
  ]);

  function updateFilters(next: BrowseFilters) {
    saveBrowseFilters(next, auth.session?.user.id);
    setFilters(next);
  }
  const detail = path.match(/^\/sessions\/([^/]+)$/);
  let page;
  if (isBrowsePage)
    page =
      auth.loading || (auth.session && enrollment.loading) ? (
        <section className="page">
          <p role="status">Loading sessions and courses…</p>
        </section>
      ) : auth.session && enrollment.error ? (
        <section className="page">
          <p role="alert">{enrollment.error}</p>
          <a href="/sessions">Try again</a>
        </section>
      ) : (
        <BrowseSessions
          filters={filters}
          onFiltersChange={updateFilters}
          courses={enrollment.courses}
        />
      );
  else if (path === "/sessions/new") page = <CreateSession />;
  else if (detail)
    page = (
      <SessionDetails
        key={`${authUserId ?? "guest"}/${detail[1]}`}
        id={detail[1]}
        auth={auth}
      />
    );
  else if (path === "/my-sessions")
    page = <MySessions key={authUserId ?? "guest"} auth={auth} />;
  else if (path === "/login") page = <Login />;
  else if (path === "/signup") page = <SignUp />;
  else if (path === "/profile")
    page = (
      <Profile
        key={authUserId ?? "signed-out"}
        auth={auth}
        data={userProfile}
      />
    );
  else
    page = (
      <section className="page">
        <h1>Page not found</h1>
        <a href="/sessions">Back to sessions</a>
      </section>
    );
  return (
    <AppLayout
      session={auth.session}
      profile={
        auth.session
          ? {
              firstName:
                userProfile.profile?.name ||
                auth.session.user.email ||
                "Student",
            }
          : null
      }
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
