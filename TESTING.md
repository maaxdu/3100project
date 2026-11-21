# Testing

StudySync has automated tests at four levels: test-driven development (TDD),
unit, system and user-interface (UI). Every test runs offline. Supabase and
the network are faked, so no database, account or `.env` file is needed.

## Tools

| Level  | Tool                                                  | Location                   |
| ------ | ----------------------------------------------------- | -------------------------- |
| TDD    | Node's built-in test runner (`node:test`) with `tsx`  | `packages/backend/tests/`  |
| Unit   | `node:test` (backend), Vitest (frontend)              | both packages' `tests/`    |
| System | `node:test` against the real Express server           | `packages/backend/tests/`  |
| UI     | Vitest + React Testing Library + user-event, in jsdom | `packages/frontend/tests/` |

## Install and run

From the repository root:

```bash
npm ci
npm test
```

`npm test` runs both packages. To run one package:

```bash
npm test --workspace=backend
npm test --workspace=frontend
```

| Command                         | Runs                                                         |
| ------------------------------- | ------------------------------------------------------------ |
| `npm test --workspace=backend`  | `node --import tsx --test tests/*.test.ts` (unit and system) |
| `npm test --workspace=frontend` | `vitest run` (unit and UI)                                   |

## Testing levels

### Part I: Test-driven development

**Requirement:** a study session's title can be at most 100 characters.
Before this change the API accepted titles of any length, which could break
the session cards and let one request store very large text.

**1. Red:** we wrote the test first, in
`packages/backend/tests/sessionInput.test.ts`:

```ts
test("TDD: titles longer than 100 characters are rejected", () => {
  const result = parseSessionInput({ ...valid, title: "a".repeat(101) }, NOW);
  assert.equal(result.error, "Session titles can be at most 100 characters.");
});

test("TDD: a title of exactly 100 characters is accepted", () => {
  const result = parseSessionInput({ ...valid, title: "a".repeat(100) }, NOW);
  assert.equal(result.error, undefined);
  assert.equal(result.data?.title.length, 100);
});
```

It failed, because a 101-character title was accepted:

```text
✖ TDD: titles longer than 100 characters are rejected
✔ TDD: a title of exactly 100 characters is accepted
ℹ tests 2
ℹ pass 1
ℹ fail 1

AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
+ undefined
- 'Session titles can be at most 100 characters.'
```

**2. Green:** the smallest change that passes, in
`packages/backend/src/sessionInput.mts`:

```ts
if (fields.title.trim().length > 100)
  return { error: "Session titles can be at most 100 characters." };
```

```text
✔ TDD: titles longer than 100 characters are rejected
✔ TDD: a title of exactly 100 characters is accepted
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

**3. Refactor:** we replaced the hard-coded `100` with an exported
`MAX_TITLE_LENGTH` constant, and trimmed the title once instead of calling
`fields.title.trim()` in three places:

```ts
export const MAX_TITLE_LENGTH = 100;

const title = typeof fields.title === "string" ? fields.title.trim() : "";
if (!title) return { error: "A session title is required." };
if (title.length > MAX_TITLE_LENGTH)
  return {
    error: `Session titles can be at most ${MAX_TITLE_LENGTH} characters.`,
  };
```

All backend tests still pass after the refactor. A system test also checks
the rule end to end (see Part III).

### Part II: Unit tests

Unit tests check one piece of logic in isolation, with no server, network or
browser.

| Unit                            | File                                                 | What it checks                                                                                                                                                                              |
| ------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parseSessionInput` (backend)   | `packages/backend/tests/sessionInput.test.ts`        | Valid input is normalized; unknown fields like `creatorID` are rejected; group size 2–32767; start time must be real, future, with timezone; in-person needs a location; title length (TDD) |
| `filterSessions` (frontend)     | `packages/frontend/tests/filterSessions.test.ts`     | Search by topic or course code; course filter; "any time" hides past and unscheduled sessions; "today" and "this week"; virtual or in-person                                                |
| `formatNotification` (frontend) | `packages/frontend/tests/formatNotification.test.ts` | Notification text for session edits, including time-zone and daylight-saving changes                                                                                                        |

### Part III: System tests

System tests start the real Express server and send HTTP requests to it, so
each test covers the auth middleware, route, validation and data-access code
together. Only Supabase's HTTP API is replaced by a fake.

Examples:

- **Create a session** (`sessionCreation.test.ts`): a valid request is
  verified, normalized and sent to the database as one call, with the creator
  taken from the login token.
- **Invalid input is rejected** (`sessionCreation.test.ts`): an overlong
  title returns `400` with the error message and never reaches the database.
- **Unauthorized users are blocked** (`server.test.ts`,
  `sessionCreation.test.ts`): missing or invalid tokens get `401`, and editing
  another user's profile gets `403`.
- **Sign-in** (`authLogin.test.ts`): correct credentials return tokens; a
  wrong password returns `401`; an unconfirmed email returns `403`.

The other backend test files cover courses, enrollment, session details,
membership, messages and notifications the same way.

### Part IV: UI tests

UI tests render the real app in a simulated browser (jsdom) and act like a
user: typing and clicking, then checking what's on screen.

**User story US-04/US-06:** as a student, I want to find study sessions for
my courses by searching and filtering, so that I can join a study group.

File: `packages/frontend/tests/browseSessions.ui.test.tsx`

1. A signed-in student sees upcoming sessions for their courses, and every
   API call carries their login token.
2. Typing "recursion" in the search box shows only the matching session; a
   search with no matches shows "No sessions found".
3. Unchecking a course and choosing "Virtual" narrows the results.
4. A signed-out visitor sees a "Log in" link instead of sessions.

## Mocks, environment and test data

- **No external services:** tests never contact Supabase or the internet.
- **Backend:** each test file sets fake `SUPABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY` values, replaces `fetch` with a fake Supabase,
  and starts the server on a random port (`PORT=0`).
- **Frontend:** `vi.mock` replaces the Supabase client, and `fetch` is stubbed
  with fixed JSON responses for sessions, courses, profile and notifications.
- **Test data:** fictional users, courses and sessions defined in each test
  file. Dates are fixed, or relative to now, so results are deterministic.
- **Setup:** `packages/frontend/tests/setup.ts` adds the jest-dom matchers and
  clears the page and `sessionStorage` after each test.

## Known limitations and future tests

- **No end-to-end browser tests:** a Playwright test could run the real
  frontend against a deployed backend.
- **The real database isn't tested:** SQL functions, constraints and
  row-level security only run in Supabase.
- **UI tests cover browsing only:** creating, joining and leaving a session,
  and group chat, are next.
- **Title limit isn't shown in the form:** the create-session form doesn't
  stop titles over 100 characters yet. The API rejects them, but the form only
  shows a general "Check the course, title…" message. Adding `maxLength` to
  the title input would help.
- **"This week" includes past sessions:** the filter covers the whole
  Sunday–Saturday week, including sessions earlier in the week that already
  ended. The unit test documents this current behavior.
- **CI:** these tests aren't run automatically yet; that's TE8.
