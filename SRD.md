# StudySync

## Software Requirements Specification

**Instructor:** Lara Nichols-Brown
**Term:** Fall 2026
**Section:** 3

### The Engineering Team

- Max — Scrum Master
- Ethan — Product Owner
- Rocio — Lead Engineer
- Emi — Tester

### Project Assets

- GitHub: https://github.com/maaxdu/3100project
- Deployment: [Link to Live Site]

### Document History

| Date       | Who   | What was changed                                               |
| ---------- | ----- | -------------------------------------------------------------- |
| 2026-09-14 | Ethan | Initial SRD drafted from the team's product requirements notes |

---

## Table of Contents

1. [Introduction](#1-introduction)
   1.1 [Project Purpose](#11-project-purpose)
   1.2 [Intended Audience](#12-intended-audience)
   1.3 [Project Scope](#13-project-scope)
2. [User Stories](#2-user-stories)
   2.1 [User Features (The "Shall" Statements)](#21-user-features-the-shall-statements)
   2.2 [Admin Features](#22-admin-features)
3. [Functional Requirements](#3-functional-requirements)
4. [Non-Functional Requirements](#4-non-functional-requirements)
   4.1 [Data Integrity & Security](#41-data-integrity--security)
   4.2 [Performance & Usability](#42-performance--usability)
5. [System Architecture](#5-system-architecture)
   5.1 [REST API Endpoints](#51-rest-api-endpoints)
   5.2 [Database Schema](#52-database-schema)
6. [User Interface (UI)](#6-user-interface-ui)
   6.1 [Wireframes / Mockups](#61-wireframes--mockups)
7. [Data Requirements](#7-data-requirements)
   7.1 [List of Persistent Data](#71-list-of-persistent-data)
8. [Traceability Matrix](#8-traceability-matrix)
9. [Appendices](#9-appendices)

---

## 1. Introduction

### 1.1 Project Purpose

StudySync is a web application that helps college students find and
organize study groups. Students post their availability, courses, and
topics they want to study, and the platform matches them with compatible
peers.

**Problem statement:** Finding study partners in college is inefficient.
Students resort to awkward Canvas/Discord posts, rely on existing friend
groups, or don't study with others at all. There is no centralized,
low-effort way to say "I need help with recursion in CSC 202 on Thursday
night" and get matched with someone in the same boat.

### 1.2 Intended Audience

- College students (primarily undergrad)
- Students new to a university or transferring in
- Students in large lecture courses where it's hard to meet peers

### 1.3 Project Scope

**In scope for v1:**

- User accounts and profiles (courses enrolled, major, year)
- A course registry used to tag users and filter sessions
- Creating, browsing, joining, and managing study sessions
- Notifications for session activity
- A REST API backing a React frontend, deployed to the web

**Out of scope for v1** (see also §9 Appendices and the Stretch list
below):

- Real-time chat, calendar integration, campus maps, gamification, and
  AI-powered topic suggestions are stretch goals only if time permits
- Multi-campus support (single school scope, to be confirmed)
- Formal content moderation / reporting tooling beyond basic session
  management

---

## 2. User Stories

User stories follow the format: "As a [Type of User], I want to [Action]
so that [Value/Benefit]."

### 2.1 User Features (The "Shall" Statements)

| ID    | Requirement                                                                                                                                        | Priority |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| US-01 | As a user, I want to sign up and log in (email/password or Google OAuth) so that I can access my account.                                          | 1        |
| US-02 | As a user, I want to create a profile and tag the courses I'm enrolled in so that I can be matched with relevant study sessions.                   | 1        |
| US-03 | As a user, I want to create a study session (course, topic, time, location, max size) so that others can find and join it.                         | 1        |
| US-04 | As a user, I want to browse and filter sessions by course, date, and location so that I can find a compatible study group.                         | 2        |
| US-05 | As a user, I want to join an open session with one click so that I don't have to coordinate manually.                                              | 2        |
| US-06 | As a user, I want to search sessions by keyword/topic so that I can find help on a specific subject.                                               | 3        |
| US-07 | As a user, I want to receive notifications when someone joins my session or a new session is posted for one of my courses so that I stay informed. | 3        |
| US-08 | As a session creator, I want to edit, cancel, or remove members from my session so that I can manage my study group.                               | 2        |

### 2.2 Admin Features

No dedicated admin role is planned for v1. Session creators self-moderate
their own sessions (see US-08). Broader content moderation/reporting is
an open question (see §9 Appendices) and may become an admin feature in a
later version.

---

## 3. Functional Requirements

The system shall...

| ID    | Requirement                                                                                                                             | Priority |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-01 | Authenticate users via email/password, with Google OAuth as an option.                                                                  | 1        |
| FR-02 | Allow users to create and update a profile, including enrolled courses.                                                                 | 1        |
| FR-03 | Allow users to create a study session with course, topic, date/time, location, and max size.                                            | 1        |
| FR-04 | Allow users to browse and filter sessions by course, date, and location.                                                                | 2        |
| FR-05 | Allow users to join and leave sessions.                                                                                                 | 2        |
| FR-06 | Allow keyword/topic search across sessions.                                                                                             | 3        |
| FR-07 | Notify users when someone joins their session, a new session is posted for an enrolled course, or a joined session is updated/canceled. | 3        |
| FR-08 | Allow session creators to edit, cancel, or remove members from a session.                                                               | 2        |
| FR-09 | Automatically archive a session after its date/time has passed.                                                                         | 3        |

---

## 4. Non-Functional Requirements

### 4.1 Data Integrity & Security

- Validate and sanitize all input on API endpoints; reject malformed
  requests with clear error responses rather than crashing.
- Hash passwords with bcrypt; never store plaintext passwords.
- Store secrets (DB credentials, JWT signing key, OAuth credentials) in
  environment variables, never committed to the repo.
- Serve the app over HTTPS in production.
- Session join/leave and CRUD operations must check that the requesting
  user is authorized (e.g., only a session's creator can edit/cancel it).

### 4.2 Performance & Usability

- A student should be able to go from sign-up to joining a study session
  in under 2 minutes.
- The session feed should be filterable by course without requiring the
  user to scroll through irrelevant results.
- The system should support at least 50 concurrent users without
  noticeable performance degradation.
- The UI should be responsive and usable on both desktop and mobile
  viewport widths.

---

## 5. System Architecture

**Tech stack:**

| Layer         | Technology                                   |
| ------------- | -------------------------------------------- |
| Frontend      | React + TypeScript (Vite)                    |
| Styling       | Tailwind CSS                                 |
| Backend       | Node.js + Express (TypeScript)               |
| Database      | PostgreSQL                                   |
| ORM           | Prisma                                       |
| Auth          | JWT + bcrypt (Google OAuth optional)         |
| Monorepo Tool | npm workspaces                               |
| Linting       | ESLint (frontend + backend)                  |
| Formatting    | Prettier                                     |
| Hosting       | Vercel (frontend) + Railway/Render (backend) |

### 5.1 REST API Endpoints

**Auth**

| Method | URL                  | Description           |
| ------ | -------------------- | --------------------- |
| POST   | `/api/auth/register` | Create a new account  |
| POST   | `/api/auth/login`    | Log in, returns a JWT |
| GET    | `/api/auth/me`       | Get the current user  |

**Users**

| Method | URL                      | Description                   |
| ------ | ------------------------ | ----------------------------- |
| GET    | `/api/users/:id`         | Get a user profile            |
| PUT    | `/api/users/:id`         | Update a user profile         |
| GET    | `/api/users/:id/courses` | Get a user's enrolled courses |

**Courses**

| Method | URL                                | Description               |
| ------ | ---------------------------------- | ------------------------- |
| GET    | `/api/courses`                     | List/search courses       |
| POST   | `/api/users/:id/courses`           | Enroll a user in a course |
| DELETE | `/api/users/:id/courses/:courseId` | Drop a course             |

**Sessions**

| Method | URL                       | Description                |
| ------ | ------------------------- | -------------------------- |
| GET    | `/api/sessions`           | List sessions (filterable) |
| POST   | `/api/sessions`           | Create a session           |
| GET    | `/api/sessions/:id`       | Get session details        |
| PUT    | `/api/sessions/:id`       | Update a session           |
| DELETE | `/api/sessions/:id`       | Cancel a session           |
| POST   | `/api/sessions/:id/join`  | Join a session             |
| DELETE | `/api/sessions/:id/leave` | Leave a session            |

**Notifications**

| Method | URL                           | Description                  |
| ------ | ----------------------------- | ---------------------------- |
| GET    | `/api/notifications`          | Get the user's notifications |
| PUT    | `/api/notifications/:id/read` | Mark a notification as read  |

### 5.2 Database Schema

PostgreSQL via Prisma ORM. Draft schema (fields, high-level):

- **User** — id, email, password_hash, name, major, year, avatar_url,
  created_at
- **Course** — id, department, number, title, quarter/semester
- **UserCourse** (join) — user_id, course_id
- **Session** — id, creator_id, course_id, title, description, topic,
  location, is_virtual, date_time, max_size, status
  (open/full/archived), created_at
- **SessionMember** (join) — session_id, user_id, joined_at
- **Notification** — id, user_id, type, message, read, created_at

_(UML/ER diagram: TODO — attach once the Prisma schema is finalized.)_

---

## 6. User Interface (UI)

### 6.1 Wireframes / Mockups

TODO — no wireframes yet. Add Figma/mockup links here once the frontend
lead produces them.

---

## 7. Data Requirements

### 7.1 List of Persistent Data

- User accounts (credentials, profile info, enrolled courses)
- Course registry
- Study sessions (details, membership, status)
- Notifications (per-user, read/unread)

---

## 8. Traceability Matrix

| ID    | Requirement                                          | Line of code |
| ----- | ---------------------------------------------------- | ------------ |
| US-01 | Authenticate users via username/password (or OAuth). | TBD          |
| US-02 | Create a profile and tag enrolled courses.           | TBD          |
| US-03 | Create a study session.                              | TBD          |
| US-04 | Browse/filter sessions by course, date, location.    | TBD          |
| US-05 | Join an open session.                                | TBD          |
| US-06 | Search sessions by keyword/topic.                    | TBD          |
| US-07 | Receive notifications on session activity.           | TBD          |
| US-08 | Edit/cancel a session or remove members.             | TBD          |

_(To be filled in with actual file/line references as each feature is
implemented.)_

---

## 9. Appendices

### AI Usage & Disclosure (Mandatory)

- **Model(s) used:** Claude (Claude Code / Claude Sonnet 5)
- **Prompts used during coding:** Used to scaffold the monorepo (npm
  workspaces, Prettier, ESLint, Vite/React/TypeScript frontend, Express/
  TypeScript backend), draft `CONTRIBUTING.md` and `project-context.md`,
  and draft this SRD from the team's product requirements notes. All
  AI-assisted work should be reviewed and adjusted by the team before
  being treated as final.

### Stretch Features (If Time Permits)

- Real-time group chat per session (WebSocket-based)
- Calendar integration (Google Calendar export / .ics download)
- Campus map integration for in-person session locations
- Recurring session support (e.g., "Every Tuesday 7-9pm")
- Study streak / gamification (badges for consistent participation)
- AI-powered topic suggestions based on upcoming exam schedules

### Open Questions

- Should we seed the course list from a real catalog API, or keep it
  manual entry?
- Do we want to support multiple campuses or scope to one school?
- How strict should session moderation be (reporting, blocking)?
- Is post-session feedback worth building in v1, or is it a v2 feature?
