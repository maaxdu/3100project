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

### Before: the browser signs in directly with Supabase

```mermaid
sequenceDiagram
  autonumber
  actor S as Student
  participant FE as React frontend
  participant SA as Supabase Auth
  participant BE as Express API
  participant DB as Supabase Postgres

  rect rgb(230, 239, 248)
    Note over S,DB: Sign-up
    S->>FE: Submit name, email, password
    FE->>SA: signUp(email, password, name)
    SA->>SA: Hash password (bcrypt) and store account
    SA-->>S: Confirmation email
  end

  rect rgb(213, 228, 244)
    Note over S,DB: Sign-in
    S->>FE: Submit email, password
    FE->>SA: signInWithPassword(email, password)
    SA->>SA: Compare password with stored hash
    SA-->>FE: JWT access token + refresh token
    FE->>FE: Store session in local storage
    FE->>BE: PUT /api/users/:id (Bearer token)
    BE->>SA: Verify token
    SA-->>BE: User ID
    BE->>DB: Create profile row if missing
    BE-->>FE: 200 profile
  end

  rect rgb(230, 239, 248)
    Note over S,DB: Protected request
    S->>FE: Click "Join session"
    FE->>BE: POST /api/sessions/:id/membership (Bearer token)
    BE->>SA: Verify token
    alt Token valid
      SA-->>BE: User ID
      BE->>DB: Add membership for this user
      DB-->>BE: Updated session
      BE-->>FE: 200 OK
    else Token missing, invalid or expired
      BE-->>FE: 401 Unauthorized
    end
  end
```

### After: sign-in goes through our backend

Sign-up and protected requests work the same as above. Sign-in now passes
through Express, which returns the token to the browser.

```mermaid
sequenceDiagram
  autonumber
  actor S as Student
  participant FE as React frontend
  participant BE as Express API
  participant SA as Supabase Auth
  participant DB as Supabase Postgres

  rect rgb(230, 239, 248)
    Note over S,DB: Sign-up
    S->>FE: Submit name, email, password
    FE->>SA: signUp(email, password, name)
    SA->>SA: Hash password (bcrypt) and store account
    SA-->>S: Confirmation email
  end

  rect rgb(213, 228, 244)
    Note over S,DB: Sign-in
    S->>FE: Submit email, password
    FE->>BE: POST /api/auth/login {email, password}
    BE->>SA: signInWithPassword(email, password)
    SA->>SA: Compare password with stored hash
    alt Password matches
      SA-->>BE: JWT access token + refresh token
      BE-->>FE: 200 {access_token, refresh_token}
      FE->>FE: setSession: store tokens in local storage
      FE->>BE: PUT /api/users/:id (Bearer token)
      BE->>SA: Verify token
      SA-->>BE: User ID
      BE->>DB: Create profile row if missing
      BE-->>FE: 200 profile
    else Wrong email or password
      SA-->>BE: Invalid credentials
      BE-->>FE: 401 Invalid email or password
    else Email not confirmed
      SA-->>BE: Email not confirmed
      BE-->>FE: 403 Please confirm your email
    end
  end

  rect rgb(230, 239, 248)
    Note over S,DB: Protected request
    S->>FE: Click "Join session"
    FE->>BE: POST /api/sessions/:id/membership (Bearer token)
    BE->>SA: Verify token
    alt Token valid
      SA-->>BE: User ID
      BE->>DB: Add membership for this user
      DB-->>BE: Updated session
      BE-->>FE: 200 OK
    else Token missing, invalid or expired
      BE-->>FE: 401 Unauthorized
    end
  end
```
