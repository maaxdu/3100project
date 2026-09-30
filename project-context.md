# Project Context: StudySync

## Product

A web application that helps college students find and organize study
groups. Students post their availability, courses, and topics they want
to study, and the platform matches them with compatible peers.


## Two Quality Attributes to Focus on

- Useability
- Reliability


## Users

- Students: create a profile, tag enrolled courses, browse/search
  sessions, and join sessions with one click.
- Session creators: a student who posted a session; can edit its
  details, remove members, or cancel it.

There is no separate manager, staff, or admin role planned for v1 — see
Open questions.

## Evidence

- Students resort to awkward Canvas/Discord posts, or rely on existing
  friend groups, to find study partners.
- Students in large lecture courses have a hard time meeting peers.
- There's no centralized, low-effort way to say "I need help with
  recursion in CSC 202 on Thursday night" and get matched with someone
  in the same boat.
- Students new to a university or transferring in lack an established
  social circle to study with.

## Confirmed decisions

- Users authenticate via email/password, with Google OAuth as an option,
  handled entirely by Supabase Auth (not custom-built).
- The database is PostgreSQL hosted on Supabase, queried directly via the
  Supabase JS client (no ORM — Prisma was considered and dropped).
  Express is still the sole REST API — the frontend does not talk to
  Supabase's database directly.
- A user's enrolled courses are the primary filter used for matching.
- A session has: course, topic, date/time, location (or "virtual"), and
  a max group size.
- Sessions are filterable by course, date, and location, and joinable
  with one click.
- Only a session's creator can edit, cancel, or remove members from it.
- A session archives automatically once its date/time has passed.
- Secrets (Supabase URL/keys, DB connection string, OAuth credentials)
  live in environment variables, never in the repo.

## Constraints

- Do not include real student names, emails, or course schedules in
  GenAI prompts.
- Session-mutating endpoints must verify the requester is authorized
  (e.g., only the creator can edit/cancel a session).
- The system must serve the app over HTTPS in production.
- The product owner and team approve product/policy decisions (e.g.,
  moderation strictness, course-catalog sourcing) — an agent does not
  invent them.

## Open questions

- Should we seed the course list from a real catalog API, or keep it
  manual entry?
- Do we want to support multiple campuses, or scope to one school?
- How strict should session moderation be (reporting, blocking)?
- Is post-session feedback worth building in v1, or is it a v2 feature?

## Task prompt pattern

Using only the evidence and confirmed decisions above:

1. Draft one user story for a named user.
2. Draft Given / When / Then acceptance criteria.
3. List assumptions separately.
4. List questions that require a product-owner or team decision.
5. Do not invent policy, timing, or feature scope not listed above.
