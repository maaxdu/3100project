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
