# Architecture

**Last updated:** December 7, 2026

StudySync uses a **layered architecture**. MVC describes how a single request
moves through those layers. We chose this design in TE4; the full write-up,
with diagrams, design patterns, and tradeoffs, is in
[TE4-Design-and-Architectural-Patterns.pdf](./TE4-Design-and-Architectural-Patterns.pdf).
This page explains how that design maps onto the code in this repository.

## Layers

```mermaid
flowchart TB
  subgraph FE["packages/frontend (React + TypeScript, Vite, Tailwind)"]
    P["Presentation<br/>src/pages, src/components"]
    H["State and helpers<br/>src/hooks, src/utils, src/data"]
    C["API client<br/>src/api/*.ts"]
  end
  subgraph BE["packages/backend (Express + TypeScript)"]
    A["Auth middleware<br/>requireAuth in src/server.mts"]
    R["API routes /api/*<br/>src/server.mts"]
    V["Input validation<br/>src/sessionInput.mts"]
    D["Data access<br/>one Supabase client (service-role key)"]
  end
  subgraph SB["Supabase"]
    AU["Supabase Auth"]
    DB["Postgres tables and SQL functions<br/>packages/backend/migrations"]
  end
  P --> H --> C
  C -- "HTTPS + JSON, Bearer token" --> A --> R
  R --> V
  R --> D --> DB
  A -- "verify token" --> AU
  P -. "sign up / log in" .-> AU
```

Calls go down one layer at a time. The browser never talks to the database:
every data request goes through the Express API, which checks the user's
token first.

## Monorepo structure

The repository is an npm workspaces monorepo with two packages. Running
`npm ci` at the root installs both.

```text
3100project/
├── packages/
│   ├── frontend/            React single-page app (Vercel frontend service)
│   │   ├── src/pages/       One file per screen (Browse, Create, Details, Profile, ...)
│   │   ├── src/components/  Reusable UI pieces (SessionCard, SessionFilters, ...)
│   │   ├── src/hooks/       Shared state: useAuthSession, useEnrolledCourses, useUserProfile
│   │   ├── src/api/         API client: one file per backend resource
│   │   ├── src/utils/       Pure helpers: filtering, sorting, formatting, input checks
│   │   ├── src/data/        Static data and local preferences
│   │   ├── src/supabaseClient.ts  The single Supabase Auth client (Singleton)
│   │   └── tests/           Vitest unit and UI tests
│   └── backend/             Express REST API (Vercel backend service)
│       ├── src/server.mts   Auth middleware, every /api route, Supabase client
│       ├── src/sessionInput.mts  Validation for creating and editing sessions
│       ├── migrations/      SQL: tables, functions, and triggers in Supabase
│       └── tests/           Node test runner tests (Supabase is mocked)
├── docs/                    Architecture, diagrams, and TE documents
├── .github/workflows/       CI/CD (GitHub Actions)
├── vercel.json              Deploys both packages; /api/* goes to the backend
├── README.md, SRD.md, CONTRIBUTING.md, TESTING.md
└── package.json             Workspace root: lint, build, and test scripts
```

## How each module is implemented

| Module        | Frontend                                                                                                                     | Backend routes                                                                                                         | Database (Supabase)                                                                                                            |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Users / auth  | `pages/Login.tsx`, `pages/SignUp.tsx`, `pages/Profile.tsx`, `api/auth.ts`, `api/profile.ts`                                  | `POST /api/auth/login`, `GET /api/users`, `PUT /api/users/:id`                                                         | Supabase Auth, `user` table                                                                                                    |
| Courses       | `components/CourseEnrollment.tsx`, `components/CourseEditor.tsx`, `api/courses.ts`                                           | `/api/courses`, `/api/courses/enrolled`                                                                                | `course` and `userCourse` tables                                                                                               |
| Sessions      | `pages/BrowseSessions.tsx`, `pages/CreateSession.tsx`, `pages/SessionDetails.tsx`, `pages/MySessions.tsx`, `api/sessions.ts` | `/api/sessions`, `/api/sessions/mine`, `/api/sessions/:id`, `/api/sessions/:id/membership`, `/api/sessions/:id/cancel` | `session` and `sessionMember` tables; `create_study_session`, `manage_study_session`, `set_study_session_membership` functions |
| Messages      | `components/SessionChat.tsx`, `api/messages.ts`                                                                              | `/api/sessions/:id/messages`                                                                                           | `message` table                                                                                                                |
| Notifications | `components/NotificationsBell.tsx`, `api/notifications.ts`                                                                   | `GET /api/notifications`, `PATCH /api/notifications/:id/read`                                                          | `notification` table; `notify_session_edited` trigger, `fetch_session_notifications` function                                  |

## MVC within the layers

- **View:** React pages and components in `packages/frontend/src`.
- **Controller:** Express route handlers in `packages/backend/src/server.mts`.
  They check the token, validate input, and return status codes.
- **Model:** the Postgres tables plus the SQL functions in
  `packages/backend/migrations`, which hold the main rules (seat limits,
  creator-only edits, locking sessions that have started).

## Design patterns

- **Singleton:** the frontend creates one Supabase Auth client in
  `src/supabaseClient.ts`, and the backend creates one service-role client
  in `src/server.mts`. Every file shares that instance.
- **Observer:** session changes notify members. TE4 planned this as a
  `SessionService` with observer classes. We built it in the database
  instead: the `notify_session_edited` trigger fires when a session is
  edited, `manage_study_session` notifies members when a session is
  canceled, and `fetch_session_notifications` adds a reminder for sessions
  starting within 24 hours.

## Differences from the TE4 plan

We kept the layers but simplified the code layout:

- Routes, middleware, and the data client live in one file
  (`server.mts`) instead of separate `routes/`, `services/`, and `lib/`
  folders.
- Business rules that must run as one step (creating, joining, editing,
  and canceling sessions) run as Postgres functions in Supabase instead of in TypeScript service
  classes.
- The backend is hosted on Vercel next to the frontend, not on Render.

## Related documents

- [UML class diagram](./class-diagram.md)
- [UI prototype and storyboard](./ui-prototype.md)
- Access control (TE6): [before](./access-control-before.md) and
  [after](./access-control-after.md) the backend sign-in endpoint
- [Testing guide (TE7)](../TESTING.md)
- [Database migrations](../packages/backend/migrations/README.md)
