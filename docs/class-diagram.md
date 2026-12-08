# UML Class Diagram

**Last updated:** October 9, 2026 (TE3, revised after feedback)

This diagram shows the data StudySync stores in Supabase Postgres. It lists
each class's attributes and types, its core methods, and its associations,
with multiplicity on both ends.

![StudySync UML class diagram](./images/class-diagram.png)

**Source file:** [`diagrams/class-diagram.mmd`](./diagrams/class-diagram.mmd)
(Mermaid). GitHub renders the same source below.

## Notation

| Symbol                  | Meaning                                                   |
| ----------------------- | --------------------------------------------------------- |
| `+`                     | Public: called by other classes                           |
| `-`                     | Private: used only inside the class                       |
| `«persistent»`          | Stored as a table in Supabase Postgres                    |
| `/name «transient»`     | Derived value, calculated when needed and never stored    |
| `"1" --> "1..N"` labels | Multiplicity on each end; the label names the association |

## How each association reads

| Reading (follow the arrow)       | Multiplicity |
| -------------------------------- | ------------ |
| User registers UserCourse        | 1 → 1..N     |
| UserCourse refers to Course      | 1..N → 1     |
| User creates Session             | 1 → 1..N     |
| Session is for Course            | 1..N → 1     |
| User joins as SessionMember      | 1 → 1..N     |
| SessionMember belongs to Session | 1..N → 1     |
| User sends Message               | 1 → 1..N     |
| Message is posted in Session     | 1..N → 1     |
| User receives Notification       | 1 → 1..N     |

UserCourse and SessionMember are join tables, so each many-to-many
relationship (users and courses, users and sessions) is drawn as two
one-to-many associations. `Session.status` is one of open, full, or
archived. `Session.seatsLeft` (maxSize minus current members) and
`Course.code` (department + number, like CSC 202) are calculated, not
stored.

## Rendered from source

```mermaid
classDiagram
  direction LR
  class User {
    <<persistent>>
    -id: UUID
    -email: String
    -name: String
    -major: String
    -year: int
    -avatarUrl: String
    -createdAt: DateTime
    +updateProfile(name: String, major: String, year: int) void
    +enrollInCourse(courseId: UUID) UserCourse
    +dropCourse(courseId: UUID) void
    +createSession(courseId: UUID, title: String, dateTime: DateTime) Session
    +getNotifications() Notification[]
  }
  class Course {
    <<persistent>>
    -id: UUID
    -department: String
    -number: String
    -title: String
    -term: String
    -/code: String «transient»
    +getCode() String
    +getUpcomingSessions() Session[]
  }
  class UserCourse {
    <<persistent>>
    -userId: UUID
    -courseId: UUID
    +getCourse() Course
  }
  class Session {
    <<persistent>>
    -id: UUID
    -creatorId: UUID
    -courseId: UUID
    -title: String
    -description: String
    -topic: String
    -location: String
    -isVirtual: boolean
    -dateTime: DateTime
    -maxSize: int
    -status: String
    -createdAt: DateTime
    -/seatsLeft: int «transient»
    +join(userId: UUID) SessionMember
    +leave(userId: UUID) void
    +updateDetails(requesterId: UUID, title: String, dateTime: DateTime) void
    +cancel(requesterId: UUID) void
    +isFull() boolean
    -isCreator(userId: UUID) boolean
  }
  class SessionMember {
    <<persistent>>
    -sessionId: UUID
    -userId: UUID
    -joinedAt: DateTime
    +getUser() User
  }
  class Message {
    <<persistent>>
    -id: UUID
    -sessionId: UUID
    -senderId: UUID
    -content: String
    -sentAt: DateTime
    +getContent() String
    -isValidContent(content: String) boolean
  }
  class Notification {
    <<persistent>>
    -id: UUID
    -userId: UUID
    -type: String
    -message: String
    -read: boolean
    -createdAt: DateTime
    +markAsRead() void
  }

  User "1" --> "1..N" UserCourse : registers
  UserCourse "1..N" --> "1" Course : refers to
  User "1" --> "1..N" Session : creates
  Session "1..N" --> "1" Course : is for
  User "1" --> "1..N" SessionMember : joins as
  SessionMember "1..N" --> "1" Session : belongs to
  User "1" --> "1..N" Message : sends
  Message "1..N" --> "1" Session : is posted in
  User "1" --> "1..N" Notification : receives
```
