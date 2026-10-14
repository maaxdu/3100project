# StudySync frontend

React + TypeScript with Vite and the existing Tailwind setup. This shell uses fictional local data and does not require a backend, Supabase credentials, or a signed-in account.

From the repository root:

```sh
npm install
npm run dev --workspace=frontend
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

## Structure

- `src/App.tsx`: pathname-based route selection using ordinary browser links without an added routing dependency.
- `src/components/`: shared navbar/layout, filters, session cards/grid, and local demo login/signup forms.
- `src/pages/`: separate browse, details, create, my sessions, login, signup, and profile pages.
- `src/data/sessions.ts`: fictional placeholder sessions.
- `src/data/demoAuth.ts`: browser-only demo profile and session storage.
- `src/index.css`: shared styling and responsive layouts.

## Routes

- `/sessions` (also shown at `/`)
- `/sessions/recursion-review` (or another placeholder session ID)
- `/sessions/new`
- `/my-sessions`
- `/login`
- `/signup`
- `/profile`

Navigation uses full document loads. Vite supports direct route visits and refreshes; a production host must serve `index.html` for frontend paths.

Browse search and sidebar filters operate on mock sessions plus sessions created locally. Signed-in users can create sessions for their enrolled courses, using separate Building and Room Number fields and a single time bar with hour, 10-minute, and AM/PM dropdowns. Posting validates the topic, future local date/time, format, location for in-person sessions, and group size (at least two, including the host), saves the session to browser storage, and opens its details page. My Sessions shows upcoming sessions created or joined by the current demo profile. Session data persists across refreshes in this browser. Calendar actions remain a visual placeholder. The existing Supabase client file is not imported by the shell.

Signed-in users can join upcoming sessions with available space and leave sessions they joined. Hosts are members automatically. Attendance counts update in details and session cards, and duplicate joins are prevented. Members can view and send group chat messages; blank messages are rejected. Membership and messages persist in browser storage, with updates between tabs in the same browser. Web Locks serialize activity writes in supporting browsers. This is a local demo, not shared chat across browsers or real authentication.

Sign-up accepts first name, last name, email, and password, then opens the populated profile. Only profile fields are saved in local storage; passwords are never saved or verified. The demo session survives navigation and refresh in the same tab. Logout ends the session, and login restores the profile using its saved email. This supports one demo profile per browser; another sign-up replaces it. This is not real authentication and does not contact a backend.

Profile editing supports optional pronouns, a year dropdown, major, and courses entered using the supplied subject dropdown and a course number. New profiles have no enrolled courses. Course labels contain only the subject code and number, and duplicate entries are prevented. Save persists changes; Cancel discards them. Saved enrollments populate the Browse sidebar and use stable course IDs to match sessions. The profile and navbar use the same initial avatar when signed in. Click a host or attendee name on a session details page to view a profile panel with their name, pronouns, year, major, and course codes. Email addresses are excluded. Missing profile details show as not shared. Public profile snapshots are saved locally for demo users and updated when they edit their profile; sharing across browsers still requires a backend.

## Checks

```sh
npm run build --workspace=frontend
npm run lint:frontend
npm run preview --workspace=frontend
```

Visit each route and follow the navbar, session cards, cancel link, and login/signup links. Check browser Back/Forward and refresh on a detail route. Check the grid at widths below 640px (one column), 640–1023px (two columns), and 1024px and wider (three columns). On mobile, filters move above the feed and detail/create columns stack. Verify keyboard focus and the skip-to-content link, and confirm no backend requests occur.
