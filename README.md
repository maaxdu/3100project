# StudySync

A web app that helps college students find and organize study groups by
matching them on course, topic, and availability.

See [SRD.md](./SRD.md) for the full product requirements and
[CONTRIBUTING.md](./CONTRIBUTING.md) for setup, code style, and workflow.

## Team

- Max — Scrum Master
- Ethan — Product Owner
- Rocio — Lead Engineer
- Emi — Tester

## Structure

- `packages/frontend/` — React + TypeScript (Vite, Tailwind CSS)
- `packages/backend/` — Express + TypeScript API

## Quick start

```
npm install
npm run dev --workspace=frontend
npm run dev --workspace=backend
```

## Access control

StudySync uses **Supabase Auth** for accounts. Supabase hashes passwords with
bcrypt and issues signed JWT access tokens, so our code never stores or
compares passwords itself.

- **Sign-in endpoint:** `POST /api/auth/login` takes an email and password,
  has Supabase Auth check the password against its stored hash, and returns
  the access and refresh tokens. Wrong credentials get a 401, and an
  unconfirmed email gets a 403.
- **Token storage:** the frontend passes those tokens to
  `supabase.auth.setSession`, which stores the session in the browser's
  local storage and refreshes it before it expires.
- **Token passing:** every call in `packages/frontend/src/api/` sends
  `Authorization: Bearer <access token>`.
- **Token checking:** the `requireAuth` middleware in
  `packages/backend/src/server.mts` verifies the token with Supabase on every
  data route. A missing or invalid token gets a 401, and acting on another
  user's data gets a 403.

### Sequence diagrams

- [Before](./docs/access-control-before.md): the browser signs in directly
  with Supabase Auth.
- [After](./docs/access-control-after.md): sign-in goes through our backend's
  `POST /api/auth/login`.

Each covers sign-up, sign-in and a protected request across the frontend,
backend, Supabase Auth and the database.

## Testing

Run every test from the repository root. No database, account or `.env` file
is needed, because Supabase and the network are faked.

```bash
npm ci
npm test
```

Or run one package with `npm test --workspace=backend` (Node test runner) or
`npm test --workspace=frontend` (Vitest and React Testing Library).

| Level  | What's tested                                                                         |
| ------ | ------------------------------------------------------------------------------------- |
| TDD    | Session titles are limited to 100 characters (red, green, refactor below)             |
| Unit   | `parseSessionInput`, `filterSessions` and `formatNotification`                        |
| System | Real Express routes: creating sessions, sign-in, and 401/403 for unauthorized users   |
| UI     | User story US-04/06: a student searches and filters study sessions on the Browse page |

### TDD: session title length limit

1. **Red:** we added two tests to
   `packages/backend/tests/sessionInput.test.ts` that expect a 101-character
   title to be rejected and a 100-character title to be accepted. The first
   failed, because the API accepted titles of any length.
2. **Green:** we added the smallest check that passes, in
   `packages/backend/src/sessionInput.mts`:
   `if (fields.title.trim().length > 100) return { error: "Session titles can be at most 100 characters." };`
3. **Refactor:** we replaced the hard-coded `100` with a
   `MAX_TITLE_LENGTH` constant and trimmed the title once instead of three
   times. All tests still pass.

See [TESTING.md](./TESTING.md) for the tools, the failing test and its
output, every test level, the mocks and test data, and known limitations.
