<!--
NOTE: This is a draft SRD scaffolded from the team's product requirements
notes. Replace/reconcile this with the actual SRD template downloaded from
Canvas for this course, if its structure differs from what's here.
-->

# Software Requirements Document (SRD)

## StudySync — Study Group Finder

### 1. Introduction

#### 1.1 Purpose

StudySync is a web application that helps college students find and
organize study groups. Students post their availability, courses, and
topics they want to study, and the platform matches them with compatible
peers.

#### 1.2 Problem Statement

Finding study partners in college is inefficient. Students resort to
awkward Canvas/Discord posts, rely on existing friend groups, or don't
study with others at all. There is no centralized, low-effort way to say
"I need help with recursion in CSC 202 on Thursday night" and get matched
with someone in the same boat.

#### 1.3 Target Users

- College students (primarily undergrad)
- Students new to a university or transferring in
- Students in large lecture courses where it's hard to meet peers

### 2. Overall Description

#### 2.1 Tech Stack

| Layer         | Technology                                   |
| ------------- | -------------------------------------------- |
| Frontend      | React + TypeScript                           |
| Styling       | Tailwind CSS                                 |
| Backend       | Node.js + Express                            |
| Database      | PostgreSQL                                   |
| ORM           | Prisma                                       |
| Auth          | JWT + bcrypt (or Passport.js/OAuth)          |
| Monorepo Tool | npm workspaces                               |
| Linting       | ESLint (frontend + backend)                  |
| Formatting    | Prettier                                     |
| Hosting       | Vercel (frontend) + Railway/Render (backend) |

#### 2.2 Project Structure

```
studysync/
├── packages/
│   ├── frontend/          # React app
│   └── backend/           # Express API
├── .prettierrc
├── CONTRIBUTING.md
├── package.json           # Root workspace config
└── README.md
```

### 3. Functional Requirements

#### 3.1 User Profiles & Authentication

- Sign up / log in (email + password, or OAuth with Google)
- Profile includes: name, major, year, courses currently enrolled in, bio
  (optional)
- Users can set a profile photo or use a default avatar

#### 3.2 Course Registry

- Predefined list of courses (seeded from a department catalog or manually
  added)
- Users tag which courses they're taking each quarter/semester
- Courses act as the primary filter for matching

#### 3.3 Study Session Posts

- Users create a "session" with: course, topic/focus area, date and time
  (or flexible/recurring), location (library room, campus building, or
  "virtual"), max group size, and an optional description
- Sessions appear in a feed, filterable by course, date, and location
- Other users can join open sessions with one click

#### 3.4 Matching & Discovery

- Browse sessions by course, time, or proximity
- Search bar for keyword/topic search
- "Recommended for you" section based on enrolled courses
- Filter by virtual vs. in-person

#### 3.5 Notifications

- Email or in-app notifications when someone joins your session, a new
  session is posted for a course you're in, or a session you joined is
  updated/canceled
- Notification preferences in user settings

#### 3.6 Session Management

- Session creator can edit details, remove members, or cancel
- Members can leave a session
- Sessions archive automatically after the session date passes
- Optional: post-session rating for quality matching later

### 4. Stretch Features

- Real-time group chat per session (WebSocket-based)
- Calendar integration (Google Calendar export / .ics download)
- Campus map integration for in-person session locations
- Recurring session support (e.g., "Every Tuesday 7-9pm")
- Study streak / gamification (badges for consistent participation)
- AI-powered topic suggestions based on upcoming exam schedules

### 5. Data Model (High-Level)

- **User** — id, email, password_hash, name, major, year, avatar_url,
  created_at
- **Course** — id, department, number, title, quarter/semester
- **UserCourse** (join) — user_id, course_id
- **Session** — id, creator_id, course_id, title, description, topic,
  location, is_virtual, date_time, max_size, status
  (open/full/archived), created_at
- **SessionMember** (join) — session_id, user_id, joined_at
- **Notification** — id, user_id, type, message, read, created_at

### 6. API Endpoints (Draft)

**Auth**

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`

**Users**

- `GET /api/users/:id`, `PUT /api/users/:id`, `GET /api/users/:id/courses`

**Courses**

- `GET /api/courses`, `POST /api/users/:id/courses`,
  `DELETE /api/users/:id/courses/:courseId`

**Sessions**

- `GET /api/sessions`, `POST /api/sessions`, `GET /api/sessions/:id`,
  `PUT /api/sessions/:id`, `DELETE /api/sessions/:id`,
  `POST /api/sessions/:id/join`, `DELETE /api/sessions/:id/leave`

**Notifications**

- `GET /api/notifications`, `PUT /api/notifications/:id/read`

### 7. Success Metrics

- A student can go from sign-up to joining a study session in under 2
  minutes
- Sessions are discoverable by course without scrolling through irrelevant
  results
- The app handles at least 50 concurrent users without performance issues

### 8. Open Questions

- Should we seed the course list from a real catalog API, or keep it
  manual entry?
- Do we want to support multiple campuses or scope to one school?
- How strict should session moderation be (reporting, blocking)?
- Is post-session feedback worth building in v1, or is it a v2 feature?
