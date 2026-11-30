# Step 3: study-session creation

The creation and membership migrations have been applied to Supabase. The server does not run migrations automatically.

The original missing `session.startsAt` column caused PostgreSQL `42703`. The creation migration resolves it. The course, host, member-count, and public member-profile relation queries validated successfully with zero-row reads.

Review [20261014_create_study_sessions.sql](./20261014_create_study_sessions.sql), then run it in the Supabase SQL editor when approved. It adds nullable `session.startsAt` and the service-role-only `create_study_session` function. Existing sessions retain `NULL` dates; backfill those separately when their actual scheduled dates are known.

The function validates the profile, course, and enrollment, then inserts the session and creator membership in one transaction. An insertion failure rolls back both rows. It uses the existing UUID defaults, timestamp defaults, foreign keys, and composite membership key. It does not alter Auth or RLS policies.

## Endpoint

`POST /api/sessions` requires `Authorization: Bearer <Supabase access token>`.

```json
{
  "courseID": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "title": "Recursion review",
  "topic": "Recursion",
  "description": "Bring practice questions.",
  "startsAt": "2099-01-01T19:00:00-08:00",
  "isVirtual": false,
  "location": "Library, Room 104",
  "maxSize": 4
}
```

Use a real `course.id` UUID with a matching `userCourse` enrollment for the authenticated user. The profile must already exist with `user.id` equal to the Auth user ID. Mock IDs such as `course-csc-202` are not database IDs.

`title` is the session's display title; `topic` and `description` are optional. Times require an explicit timezone and must be in the future. Group size must be an integer from 2 through 32767, including the host. In-person sessions require a location; virtual sessions default to `Virtual` when no location is supplied. The server supplies the creator ID and initial `open` status; client identity/status overrides are rejected.

Success returns HTTP 201 and the session object. Errors: 400 for invalid input, 401 for invalid authentication, 403 for missing enrollment, 404 for a missing course, 409 for a missing profile or changed foreign-key records, and 503 when the RPC migration is not available. Other database errors return a generic 500.

## Frontend helper

`packages/frontend/src/api/sessions.ts` exports `createStudySession(authSession, input)`. It sends the request through Express, validates the response, and uses the same `VITE_API_URL` configuration as the profile helper (development default: `http://localhost:8000`).

Session creation is wired to the existing frontend form using real enrolled-course UUIDs. Login/signup use Supabase Auth, and the Auth form uses the existing profile helper after a session is available. The database migration remains a separate deployment action.

## Attribute mapping

| Source                                          | API / database attribute                                                      |
| ----------------------------------------------- | ----------------------------------------------------------------------------- |
| Auth signup `first_name` + `last_name` metadata | Profile request `name`; `public.user.name`                                    |
| Verified Auth user ID and email                 | Express supplies `user.id` and `user.email`; the browser cannot override them |
| Enrolled course selected from `userCourse`      | `courseID` = real `course.id` UUID                                            |
| Existing Topic input                            | `title` and `topic`                                                           |
| Date + local time inputs                        | UTC ISO `startsAt` with explicit timezone                                     |
| Format                                          | Boolean `isVirtual`                                                           |
| Building + Room number                          | Single `location` text column; virtual uses `Virtual`                         |
| Max group size                                  | Integer `maxSize`, 2–32767                                                    |
| Details                                         | Nullable `description`                                                        |
| Verified requester ID                           | Server supplies `creatorID` to the transactional function                     |
| Host enrollment in the new session              | Function inserts `sessionMember(sessionID, userID)` atomically                |

`createdAt` is the row-creation timestamp, not the scheduled start. It is never substituted for `startsAt`. Existing unscheduled rows keep `NULL`; their real dates must be supplied separately. No new enrollment-management behavior or seed courses are added. The profile API now matches the separately updated `public.user.year` text column: `year`, `major`, `pronouns`, and `avatarUrl` accept text or null; blank text clears the field. Signup/login initializes a missing profile but preserves an existing profile's edited name and optional fields.

`GET /api/courses/enrolled` selects the `course` relation through `userCourse.courseID`, filtered exclusively by the verified `userID`. Profile, Browse, and the creation form use these database IDs rather than locally generated course IDs. An account with no `userCourse` rows can add an existing catalog course from its profile before creating a session.

`GET /api/courses` requires Auth and returns `id`, `department`, and `number` from the catalog. It pages in stable ID order using exact counts so the Supabase row limit does not silently truncate the catalog.

`POST /api/courses/enrolled` requires Auth and accepts only `{ "courseIDs": ["<course UUID>"] }`. IDs are validated, normalized, and deduplicated. Express supplies `userID` exclusively from `res.locals.userId`. One upsert into `userCourse` uses `onConflict: "userID,courseID"` and `ignoreDuplicates: true`, making the batch atomic and retries idempotent. Success returns HTTP 200 and `{ courseIDs }`. Missing profile/course foreign keys return a safe 409; other failures return a safe 500. Identity overrides are rejected. This uses the existing schema with no migration or RLS changes, and does not delete existing enrollments or create catalog courses.

`DELETE /api/courses/enrolled/:courseID` requires Auth and a valid course UUID. It deletes only the `userCourse` row matching that course and `res.locals.userId`. Identity overrides in the body are rejected. Success returns 204, including already-absent enrollments; database failures return a safe 500. This does not delete catalog rows or modify session memberships, and requires no migration.

## Session reads

`GET /api/sessions` uses the same `requireAuth` token validation. It returns an array ordered by `startsAt`, with unscheduled legacy rows last. Each row contains `id`, `courseID`, `title`, `topic`, `startsAt`, `isVirtual`, `maxSize`, `course: { id, department, number }`, `host: { name }`, and `members: [{ count }]`. Nullable legacy columns and missing course/host relations remain nullable. Emails and individual member IDs are not selected. Errors return generic messages, and responses use `Cache-Control: no-store`.

`fetchStudySessions(authSession, signal?)` validates the read response and supports cancellation. Browse Sessions calls it using the Supabase Auth session established by login/signup. Details and membership use the real endpoints described below. Successful creation returns to Browse. An absent `startsAt` column or creation function returns a safe HTTP 503 with `code: SESSION_SCHEMA_MISSING`; frontend read/create helpers show an actionable migration message instead of a generic fetch failure.

## Checks

From the repository root:

```sh
node --import tsx --test packages/backend/tests/*.test.ts
npm run build --workspace=backend
npm run lint:backend
npm run build --workspace=frontend
npm run lint:frontend
```

The backend tests use fake credentials and mock Supabase responses. They never write to a live project.

Before/after applying the migration, run this read-only deployment check:

```sh
node packages/backend/scripts/check-session-schema.mjs
```

It reads OpenAPI schema metadata, checks the required columns/function, and validates the relationship queries with `limit=0` when the schema is ready. It never applies SQL, retrieves student records, or prints credentials. Exit code 1 means configuration/schema readiness failed; the known missing migration is reported explicitly.

## Session details and membership

Host and member profiles also include `enrollments: [{ course: { department, number } | null }]`, read through the existing `userCourse` relationship. The session profile popup displays these course codes, omitting empty/deleted course relations. This uses the existing tables and requires no new migration. The read-only schema check validates this nested relationship query.

`GET /api/sessions/:id` requires Auth and a valid session UUID. It queries only that ID and returns the session fields, course `{ id, department, number }`, host `{ id, name, year, major, pronouns }`, and members `{ userID, joinedAt, profile: { id, name, year, major, pronouns } }`. Emails are excluded. It returns 404 for an absent record, 400 for an invalid UUID, and a safe 500 for database errors, with `Cache-Control: no-store`. The frontend `fetchStudySession` helper validates identities and nullable legacy values.

After the creation migration, review and apply [20261014_session_membership.sql](./20261014_session_membership.sql) in the Supabase SQL editor. It defines `set_study_session_membership(uuid, uuid, text)` without changing existing records, Auth, RLS, or table grants. Only `service_role` can execute it.

`POST /api/sessions/:id/membership` requires Auth and accepts only `{ "action": "join" }` or `{ "action": "leave" }`. Express supplies the verified `res.locals.userId`; identity overrides are rejected. The function locks the session row before checking capacity and changing membership. New joins require a public profile, a future scheduled session with open/full status, and available space. A host cannot leave. Duplicate joins/leaves are idempotent. Membership and open/full status updates share one transaction; a failure rolls back the write. Closed/archived/past sessions are never reopened.

Success returns `{ joined, memberCount, status }`. Errors include 403 for a host leaving, 404 for a missing session, 409 for full/unavailable sessions or missing profile, and 503 with `MEMBERSHIP_SCHEMA_MISSING` when the new function is absent. No raw database errors are exposed. `updateSessionMembership` sends only the action; the details page refetches after success. Calendar remains a placeholder; messaging endpoints are described below.

## Session messages

No additional migration is required for chat: the existing `message` table and `senderID` relationship were verified with schema metadata and a zero-row query.

- `GET /api/sessions/:id/messages` returns the session history ordered by `sentAt`, then `id`, paging through the database row limit. Each message contains `id`, `sessionID`, `senderID`, `content`, `sentAt`, and `sender: { id, name }`; emails are excluded. Nullable legacy content, timestamps, and sender relations are preserved. Responses use `Cache-Control: no-store`.
- `POST /api/sessions/:id/messages` accepts only `{ "content": "Your message" }`. It rejects blank content and client-supplied identity/timestamp fields. Express sets `senderID` from the validated Auth user, `sessionID` from the validated route UUID, and `sentAt` to server UTC time; the database generates `id`. Success returns HTTP 201 and the saved message with its sender name.

Both endpoints use `requireAuth` and explicitly verify a matching `sessionMember(sessionID, userID)` row before accessing messages through the service-role client. Nonmembers receive 403; invalid IDs/body receive 400; changed foreign keys return 409; database failures return safe 500 messages. The frontend refreshes through Express every five seconds while chat is mounted. No new grants, RLS policies, or Realtime publication changes are introduced.

## Host session management

Review and run [20261016_manage_study_sessions.sql](./20261016_manage_study_sessions.sql) after the creation and membership migrations. Rerun the updated file if an earlier version was already applied: cancellation now means permanent removal, just like deletion. Applying the migration only defines/replaces the service-role-only function and does not delete existing rows.

- `PUT /api/sessions/:id` accepts the same validated fields as creation. The transaction locks the session row, verifies `creatorID` against the server-supplied Auth user ID, checks enrollment when changing courses, and prevents capacity from dropping below current attendance. The same session lock serializes edits with joins. Existing members/messages and creator identity are retained. Open/full status updates with capacity; other legacy statuses are preserved.
- `POST /api/sessions/:id/cancel` and `DELETE /api/sessions/:id` are aliases for permanent removal and return 204. The host-only transaction removes the session's messages and memberships before deleting the session. Any failure rolls back all three operations. Neither endpoint accepts client identity/status overrides.

The interface exposes one Cancel session action with a confirmation explaining permanent removal, plus Edit session. There is no separate soft-cancel action. Non-host calls return 403; missing sessions return 404; attendance/enrollment conflicts return 409; a missing function returns 503 with `SESSION_MANAGEMENT_SCHEMA_MISSING`. Existing `requireAuth`, RLS policies, table grants, and Auth configuration remain unchanged. Run `node packages/backend/scripts/check-session-schema.mjs` after applying the migration.

## Session notifications

Review and apply [20261016_session_notifications.sql](./20261016_session_notifications.sql) **after** the management migration. It adds nullable `notification.sessionID` and `dedupeKey`, a partial unique index per recipient/reminder key, an edit trigger, and a service-role-only read/reminder function. It replaces `manage_study_session` with the same host-only edit/removal behavior plus transactional cancellation notices. Run this migration last; rerunning the older management definition afterward would remove cancellation-notice generation. No Auth configuration, existing session records, RLS policies, or table grants are changed.

The edit trigger compares course, title/topic/description, schedule, format, size, and location. Genuine changes notify current members except the creator; no-op or attendance/status-only updates do not. Cancellation inserts member notices before deleting memberships/messages/session. A failure rolls back both removal and notices. Existing linked notices are retained with a null session ID, so cancellation history survives without links to deleted sessions.

`fetch_session_notifications(p_user_id uuid)` generates one upcoming reminder for each current membership whose open/full session starts after now and within 24 hours. A session/member key-share lock and partial unique index protect concurrent reminder checks. The reminder key includes the scheduled start, so rescheduling can produce a new reminder for the new start time. Read reminders are never regenerated for the same schedule. Hosts receive upcoming reminders as members. It returns only that recipient's notification display fields and unread count, newest first. Reminder generation occurs when the app checks notifications; no scheduler/email/push delivery is introduced. Historical events are not backfilled.

- `GET /api/notifications` uses `requireAuth` and supplies only `res.locals.userId` to the read/reminder RPC. Client recipient overrides are ignored. A missing RPC returns safe 503 `NOTIFICATION_SCHEMA_MISSING`; other failures return a safe 500.
- `PATCH /api/notifications/:id/read` validates the notification UUID, rejects body overrides, and updates only the row matching the notification ID **and** the verified user ID. Missing/unowned rows return 404; success returns `{ id, read: true }`. Repeated reads are harmless.

Both responses use `Cache-Control: no-store`. The frontend polls through Express every 30 seconds. Run the read-only schema check after SQL application; it never calls the reminder-generating RPC or retrieves student notifications.

## Detailed notification changes

Run [20261016_notification_change_details.sql](./20261016_notification_change_details.sql) last, after `20261016_session_notifications.sql`. It adds nullable `notification.details` JSONB and replaces the notification functions with snapshot-aware versions, preserving Auth, recipient checks, transactional edits/removals, read status, and reminder timing/deduplication. Applying it does not change existing notices or generate historical events.

Edit notices save `sessionTitle`, `before`, `after`, and a `changes` array of `{ field, old, new }`. Snapshots contain only the public session fields needed to explain changes; course IDs are compared while labels are saved for display. A title/topic rename using the same text is described once. Status-only/no-op writes still generate no notice. Cancellation and reminder notices save `sessionTitle` and scheduled `startsAt`; these remain available after deletion and later edits. The RPC includes the optional `details` in each display row. The database `message` also contains readable change information; the frontend uses saved snapshots to display local dates and natural language. Legacy rows with null details fall back to their original message.

Do not rerun older notification or management definitions after this migration; run the migrations in order so the latest function definitions remain active. The read-only schema script reports a pending change-details migration when the column is absent, without reading student notifications.

## Lock started sessions

Apply [20261130_lock_started_sessions.sql](./20261130_lock_started_sessions.sql) after the detailed notification migration. It preserves the current notification behavior and rejects edits, cancellations, and deletions once the stored start time has arrived, checking under the session row lock. Existing records and notification links remain available. Run this migration last; older management definitions would remove this restriction.

## Restore detailed edit notifications

If new edits still produce the generic “was edited” message, run [20261130_restore_detailed_notifications.sql](./20261130_restore_detailed_notifications.sql) last. It restores the snapshot helper, detailed edit trigger, and notification fetch function without replacing management or its started-session restriction. Older notification migrations can overwrite these definitions even when the details column exists. The metadata check cannot verify function bodies. Verify with a new edit and another member account; existing notices without saved change snapshots cannot be reconstructed.
