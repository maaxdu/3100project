# Access control: after

Sequence diagram of StudySync's current access control. Sign-in goes through
our Express API (`POST /api/auth/login`): Supabase Auth checks the password
against its stored hash, and the backend returns the token to the browser.
Sign-up and protected requests are unchanged from
[the before diagram](./access-control-before.md).

Covers sign-up, sign-in and a protected request across the frontend, backend,
Supabase Auth and the database.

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
