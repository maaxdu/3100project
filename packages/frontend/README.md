# StudySync frontend

React + TypeScript with Vite and the existing Tailwind setup. Login/signup use Supabase Auth; Browse, enrolled-course reads, and session creation use Express with the resulting access token. Session details and Join/Leave also use authenticated Express endpoints. My Sessions uses the same active Supabase Auth session and reads upcoming hosted/joined sessions from Express.

From the repository root:

```sh
npm install
npm run dev --workspace=frontend
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

To load the Browse feed, also run `npm run dev --workspace=backend`. Configure frontend `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, plus `VITE_API_URL` if the API is not at `http://localhost:8000` in development. Backend service-role credentials stay exclusively in the backend environment. The earlier `startsAt` migration must be applied separately; the application does not run it automatically.

The feed uses the Supabase client's authenticated session and sends its access token to `GET /api/sessions`. Signed-out users see login/signup links. No mock sessions are used as a Browse fallback.

In Supabase Auth, enable email/password authentication and add your frontend `/login` URL (for example, `http://localhost:5173/login`) to the allowed redirect URLs, along with your production URL when deployed. Signup respects your project's email-confirmation setting; this code does not change it. When confirmation is required, the form asks the user to check their email and does not attempt a protected profile write without a session. The confirmation link returns to `/login`, where the SDK restores the session. See [Supabase signup documentation](https://supabase.com/docs/reference/javascript/auth-signup).

## Structure

- `src/App.tsx`: pathname-based route selection using ordinary browser links without an added routing dependency.
- `src/components/`: shared navbar/layout, filters, session cards/grid, and the Supabase login/signup/account form.
- `src/hooks/useAuthSession.ts`: SDK session restoration and Auth event subscription with cleanup.
- `src/hooks/useUserProfile.ts` and `src/api/profile.ts`: authenticated public-profile reads and updates, shared by the profile page and navbar.
- `src/hooks/useEnrolledCourses.ts` and `src/api/courses.ts`: authenticated catalog/enrollment helpers and refreshable enrollment reads shared by Profile, Browse, and Create Session.
- `src/components/CourseEnrollment.tsx`, `CourseEditor.tsx`, `SubjectSelect.tsx`, and `SearchableSelect.tsx`: database course selection with shared searchable dropdowns.
- `src/pages/`: separate browse, details, create, my sessions, login, signup, and profile pages.
- `src/data/sessions.ts`: fictional placeholder sessions.
- `src/api/sessions.ts`: authenticated creation and read helpers for Express; read responses are runtime-validated.
- `src/utils/sessionInput.ts`: maps the existing form to the session API attributes, including local date/time to UTC and building/room to location.
- `src/types/sessionSummary.ts`: shared session-card display type, including nullable legacy data.
- `src/data/demoAuth.ts`: browser-only demo profile and session storage.
- `src/index.css`: shared styling and responsive layouts.

## Routes

- `/sessions` (also shown at `/`)
- `/sessions/:id` (a database session UUID)
- `/sessions/new`
- `/my-sessions`
- `/login`
- `/signup`
- `/profile`

Navigation uses full document loads. Vite supports direct route visits and refreshes; a production host must serve `index.html` for frontend paths.

Browse search and sidebar filters operate on fetched database sessions, including case-insensitive course, title, and topic search. Course options come from the caller's real `userCourse` rows; session matching uses database UUIDs directly. Filter preferences are stored per Auth user ID and restored after enrollment loads. Dates use the existing local-time, Sunday–Saturday calendar filters. Legacy rows without a scheduled date are counted in a notice and excluded from date-filtered results. Loading, signed-out, error, and empty states are separate, and sign-out clears the feed.

Creation uses `POST /api/sessions`, with course UUIDs loaded through `GET /api/courses/enrolled`. The existing Topic input maps to `title` and `topic`; Building and Room Number combine into `location`; Date and the hour/10-minute/AM-PM controls become UTC ISO `startsAt`; format becomes boolean `isVirtual`; group size becomes integer `maxSize` (2–32767); Details becomes nullable `description`. Express supplies the verified creator ID and the transactional function adds the host membership. Successful creation returns to Browse. No local demo session or creator email is submitted. Accounts with no database enrollment can add courses from `/profile` before creating sessions.

Session details loads the routed database UUID through `GET /api/sessions/:id`, including course, public host/member profiles, location, description, scheduled date, and membership status. Loading, authentication, missing-session, and fetch-error states are distinct. Calendar actions remain a visual placeholder. My Sessions uses `GET /api/sessions/mine`; Express scopes membership and creator checks to the verified Auth user ID, with no email or browser-supplied identity matching.

Signed-in users can join upcoming sessions with space and leave their own membership using `POST /api/sessions/:id/membership` with `{ "action": "join" }` or `{ "action": "leave" }`. Express supplies the verified user ID. Details refetches after a successful write; reopening Browse retrieves the new count. Hosts cannot leave their own sessions. Apply [the membership migration](../backend/migrations/20261014_session_membership.sql) in the Supabase SQL editor before testing these writes. Its service-role-only transaction locks the session row, checks capacity, inserts/deletes membership, and updates open/full status atomically. Retries are idempotent. Group chat uses the original panel with real message history and sending. `SessionChat` and `src/api/messages.ts` call authenticated Express endpoints; only members can read or send. Sender UUID, session UUID, and send time are supplied by the server. Messages show sender names and local timestamps; empty messages are rejected and failed drafts are retained. While the panel is open, non-overlapping requests refresh history every five seconds. This uses Express polling, with no direct database access or Supabase Realtime subscription. Leaving/signing out clears chat and stops polling; a server-side membership rejection clears displayed history. No chat migration is required for the existing `message` table.

Signup accepts separate first and last names, email, and password using `supabase.auth.signUp`. Names are stored as Auth user metadata. Login sends the email and password to the backend's `POST /api/auth/login`, which signs in with Supabase Auth and returns the tokens; the form stores them with `supabase.auth.setSession`. Once Auth returns a session, the form first fetches the caller's public profile. Existing records are preserved, including edited names; only a missing profile is initialized from signup metadata via the existing save helper. A profile API failure leaves Auth signed in, shows a separate error, and offers a retry rather than repeating registration. Existing accounts without the name metadata can still sign in and add a missing profile at `/profile`. Successful form submissions open `/sessions`.

The SDK owns session persistence and refresh. Application code does not save passwords or create demo identities during signup/login, and it never displays or logs access tokens. `/profile` reads the caller's public `user` row through `GET /api/users` and saves through `PUT /api/users/:id`. The page edits full name, pronouns, major, and a year dropdown. `year` is nullable text, matching the updated database column; Graduate student/Other labels work without numeric codes, and existing unrecognized text values are preserved. Clearing optional fields sends explicit `null`. Email is displayed from Auth and remains read-only; this step does not change Auth email/password or avatar URLs. The profile and navbar initials use the saved public name and update immediately after a profile save.

The profile page has loading, signed-out, error/retry, missing-profile, and saved states. Cancel discards draft edits. A missing row can be created by entering a name. Profile saves are owner-checked by Express using the verified Auth ID; identity fields and courses are not sent in the profile request. Logout uses Supabase Auth. There is no mock profile fallback. Attendee panels use the public host/member fields returned by the session details endpoint.

The Enrolled courses section restores the searchable Subject combobox and Course number input. The form stays open and loads `GET /api/courses` automatically, paging through the database catalog. Available subjects are derived from these rows; the existing local subject dictionary supplies human-readable labels only, with a fallback for new database department codes. Subject and Course number have separate outlined controls with the same searchable dropdown styling. Before selecting a subject, course number suggestions come from the catalog; afterward, they come from that subject. Typed course numbers survive subject changes. Once both fields are filled, a matching course displays its title; a nonmatching pair displays “Not a valid course.” Only an existing catalog course can be added; no local course IDs or new catalog records are created.

Add course immediately submits `{ courseIDs: [course.id] }` to `POST /api/courses/enrolled`; Express supplies the verified `userID`. There is no pending list or Save courses/Cancel courses confirmation. The existing database upsert ignores duplicate enrollment records. A confirmed addition appears as a course badge immediately and clears the course number while leaving the form open. Failed additions retain the selection for retry. Saved courses reload into the profile and are used by Browse/Create Session on navigation. Profile editing is independent of course additions, and the year dropdown is unchanged. Each enrolled-course badge includes an accessible SVG remove button. Removal sends `DELETE /api/courses/enrolled/:courseID` and hides the badge only after success; failures keep it available for retry. Removed courses can be added again. Catalog courses and study-session memberships are preserved.

## Checks

```sh
npm run build --workspace=frontend
npm run lint:frontend
npm run preview --workspace=frontend
```

With a real Supabase session, verify Browse sends a Bearer-authenticated GET request, displays database rows, and preserves search and sidebar preferences across refreshes. Check empty results, API failures, and sign-out clearing; a signed-out visit must not request sessions. For My Sessions, verify a restored login shows upcoming hosted/joined sessions, a different account sees only its own sessions, API failures offer Retry, and sign-out clears the cards. Check the grid at widths below 640px (one column), 640–1023px (two columns), and 1024px and wider (three columns), keyboard focus, and the skip-to-content link.

For Auth, check signup with confirmation enabled, confirm the email, log in, refresh the home page, open `/profile`, and log out. Also check invalid credentials and a temporarily unavailable backend: Auth should remain signed in if the public profile save fails, and Retry profile save should work when Express becomes available. Automated browser checks during implementation used the real Supabase SDK with mocked HTTP for these cases; no live accounts or emails were created.

For the profile editor, change name/pronouns/major/year, save, refresh, and confirm persistence. Verify the navbar initial changes with the name. Log out and back in to ensure signup metadata does not overwrite the saved name. Test Cancel, blank optional fields, Graduate student/Other, and API errors with Retry. For enrollment, search a subject, enter a catalog course number, then click Add course to save immediately. Refresh and confirm the course is offered in Browse/Create Session. Check duplicate selection, multiple consecutive additions, and failed-add retry with the selection preserved. Remove a badge, refresh to verify persistence, and add it again; a failed removal should leave the badge visible. Tests use fictional fixtures; no live profiles or enrollments are changed by automated checks.

For session details, open a real Browse card, check its date/location/description and host/member profile dialogs, then join with another account and refresh to confirm persistence. Leave and confirm the attendance count decreases. Verify full, started, closed, and missing sessions; a host must not be able to leave. Temporarily stop the API to check the error and Retry state. Use Back to sessions and confirm your search/sidebar filters remain selected. Automated backend/browser checks use fictional data and mocked HTTP; no live memberships are changed.

For chat, open a session with two member accounts, send a message using Send or Enter, and confirm the other account sees it within the next refresh. Reload to confirm saved history. Check whitespace-only drafts, failed sends retaining the draft, Retry chat after a read error, and a nonmember being unable to read or send. Leave the session and confirm the composer disables and history clears. Automated checks use fictional fixtures and mocked HTTP, without writing live messages.

Session hosts see Edit session and Cancel session on the details page. Editing reuses `SessionFields` with prefilled date/time, course, topic, format, building/room, capacity, and details; Discard changes makes no write. The original course remains selectable after unenrollment, while a change to another course requires enrollment. Saving refreshes details. Cancel session asks for confirmation, then permanently removes the session, its member list, and messages and returns to Browse. There is no separate Delete button or retained soft-cancel state. Apply [the management migration](../backend/migrations/20261016_manage_study_sessions.sql) before testing live host actions; if previously applied, rerun its updated definition.

To test host management, edit an owned session and refresh, check that Discard changes preserves the original, then confirm cancellation removes it from Browse/My Sessions. Verify a non-host has no controls and receives 403 from direct management requests. Check that failed cancellation leaves the session intact and errors preserve the edit draft. Backend and browser fixtures do not change live data.

Signed-in users have a notification bell beside the profile icon. It opens an anchored dropdown under the bell, with unread count, timestamps, session links, and Mark as read controls. Escape or clicking outside closes the dropdown. The list refreshes every 30 seconds while signed in and when opened; account changes/sign-out clear the component and cancel pending requests. The popup stays within the viewport on mobile.

Notifications cover actual edits and cancellation of joined sessions, plus sessions starting within the agreed 24-hour window. Hosts do not receive notices about their own edits/cancellations; reminders include hosts who are session members. Reminders are generated on notification checks (including login) and deduplicated per user/session/start time. Applying the migration does not backfill past changes. This is in-app notification delivery: it needs an open app or a subsequent login during the reminder window.

Apply [20261016_session_notifications.sql](../backend/migrations/20261016_session_notifications.sql) after the management migration before testing. With two member accounts, have the host edit/cancel and check the other account's bell. Cancellation notices survive deletion and have no dead session link. Test a session inside/outside 24 hours, repeated refreshes without duplicate reminders, read-state persistence, logged-out visibility, error/retry, and mobile placement. Automated SQL/backend/browser checks use fictional fixtures; no live notifications are inserted or marked read.

New session notifications describe the saved changes directly: old/new local date and time, building/room, course, name/topic, size, format, and details. Multiple edits are grouped in one notice. Cancellation includes the scheduled date/time saved before deletion; upcoming reminders include the actual start time. `src/utils/formatNotification.ts` formats these snapshots in the viewer's local timezone (including timezone abbreviations to distinguish daylight-saving changes). Existing generic notices retain their original text because their historical values were not stored.

Apply [20261016_notification_change_details.sql](../backend/migrations/20261016_notification_change_details.sql) **after** the notifications migration. Then edit a session with another member and check the new notification. Change both time and location, cancel it, and verify each notice still shows the original saved values. Run formatter checks from the repository root with `node --import tsx --test packages/frontend/tests/formatNotification.test.ts`.
