# Access control: before

Sequence diagram of StudySync's access control **before** the backend sign-in
endpoint. The browser signs in directly with Supabase Auth, then sends the
token to our Express API on protected requests.

Covers sign-up, sign-in and a protected request across the frontend, backend,
Supabase Auth and the database. See [the after diagram](./access-control-after.md)
for the current design.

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
