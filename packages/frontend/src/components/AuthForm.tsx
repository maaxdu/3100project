import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { LoginError, loginThroughBackend } from "../api/auth";
import { fetchUserProfile, saveUserProfile } from "../api/profile";
import type { UserProfile } from "../api/profile";
import useAuthSession from "../hooks/useAuthSession";
import ProfileAvatar from "./ProfileAvatar";

async function syncProfile(session: Session) {
  const existing = await fetchUserProfile(session);
  if (existing) return existing;
  const metadata = session.user.user_metadata;
  const firstName = metadata.first_name;
  const lastName = metadata.last_name;
  // Existing accounts without these optional metadata fields can still sign in.
  if (
    typeof firstName !== "string" ||
    typeof lastName !== "string" ||
    !firstName.trim() ||
    !lastName.trim()
  )
    return;
  return saveUserProfile(session, { firstName, lastName });
}

export default function AuthForm({
  mode,
}: {
  mode: "login" | "signup" | "account";
}) {
  const signup = mode === "signup";
  const auth = useAuthSession();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [syncedProfile, setSyncedProfile] = useState<UserProfile | null>(null);
  const submitting = useRef(false);

  // Covers an email-confirmation redirect or a restored SDK session on this page.
  useEffect(() => {
    if (!auth.session || submitting.current) return;
    let active = true;
    void syncProfile(auth.session)
      .then((profile) => {
        if (active) {
          setSyncedProfile(profile ?? null);
          setProfileError("");
        }
      })
      .catch(() => {
        if (active)
          setProfileError(
            "You are signed in, but your profile could not be saved. Retry when the backend is available.",
          );
      });
    return () => {
      active = false;
    };
  }, [auth.session]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    setNotice("");
    setProfileError("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    const firstName = String(fields.get("firstName") ?? "").trim();
    const lastName = String(fields.get("lastName") ?? "").trim();
    if (signup && (!firstName || !lastName)) {
      setError("Please enter your first and last name.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      const { supabase } = await import("../supabaseClient");
      const { data, error: authError } = signup
        ? await supabase.auth.signUp({
            email,
            password,
            options: {
              data: { first_name: firstName, last_name: lastName },
              emailRedirectTo: `${window.location.origin}/login`,
            },
          })
        : // Our backend checks the password; the SDK then stores the session.
          await supabase.auth.setSession(
            await loginThroughBackend(email, password),
          );
      if (authError) {
        if (signup) {
          setError(authError.message);
        } else if (authError.code === "invalid_credentials") {
          setError("Incorrect email or password. Please try again.");
        } else if (authError.status === 429) {
          setError(
            "Too many login attempts. Please wait a moment and try again.",
          );
        } else if (authError.code === "email_not_confirmed") {
          setError(
            "Please confirm your email using the link in your inbox, then log in.",
          );
        } else {
          setError("Unable to log in right now. Please try again shortly.");
        }
        return;
      }
      if (!data.session) {
        form.reset();
        setNotice(
          signup
            ? "Check your email for a confirmation link, then log in. If you already have an account, log in instead."
            : "Please confirm your email before logging in.",
        );
        return;
      }
      try {
        setSyncedProfile((await syncProfile(data.session)) ?? null);
      } catch {
        setProfileError(
          "You are signed in, but your profile could not be saved. Retry when the backend is available.",
        );
        return;
      }
      window.location.assign("/sessions");
    } catch (submitError) {
      setError(
        submitError instanceof LoginError
          ? submitError.message
          : "Unable to reach the sign-in service. Please try again.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function handleLogOut() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { supabase } = await import("../supabaseClient");
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) {
        setError("Unable to log out. Please try again.");
        return;
      }
      setProfileError("");
      window.location.assign("/sessions");
    } catch {
      setError("Unable to log out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function retryProfile() {
    if (!auth.session || busy) return;
    setBusy(true);
    try {
      setSyncedProfile((await syncProfile(auth.session)) ?? null);
      setProfileError("");
      setNotice("Profile saved.");
    } catch {
      setProfileError(
        "You are signed in, but your profile could not be saved. Retry when the backend is available.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (auth.loading)
    return (
      <section className="auth-page panel">
        <p role="status">Checking your account…</p>
      </section>
    );
  if (auth.session) {
    const metadata = auth.session.user.user_metadata;
    const name =
      (syncedProfile?.id === auth.session.user.id
        ? syncedProfile.name
        : null) ??
      [metadata.first_name, metadata.last_name]
        .filter((part) => typeof part === "string")
        .join(" ");
    return (
      <section className="auth-page panel">
        <span className="eyebrow">StudySync</span>
        <h1>Your account</h1>
        <ProfileAvatar
          firstName={name || auth.session.user.email || "Student"}
          large
        />
        {name && <h2>{name}</h2>}
        <p className="muted">{auth.session.user.email}</p>
        <p role="status">{busy ? "Finishing up…" : "You are signed in."}</p>
        {notice && <p role="status">{notice}</p>}
        {profileError && (
          <>
            <p role="alert">{profileError}</p>
            <button
              className="button button-outline"
              disabled={busy}
              onClick={retryProfile}
            >
              Retry profile save
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <a className="button button-outline" href="/profile">
            View profile
          </a>
          <a className="button" href="/sessions">
            Browse sessions
          </a>
          <button
            className="button button-outline"
            disabled={busy}
            onClick={handleLogOut}
          >
            {busy ? "Please wait…" : "Log out"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="auth-page panel">
      <span className="eyebrow">StudySync</span>
      <h1>{signup ? "Create your account" : "Welcome back"}</h1>
      {signup && <p className="muted">Find classmates to study with.</p>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <fieldset className="form-fields" disabled={busy || !!auth.error}>
          {signup && (
            <div className="form-row">
              <label>
                First name
                <input
                  name="firstName"
                  autoComplete="given-name"
                  placeholder="Your first name"
                  required
                />
              </label>
              <label>
                Last name
                <input
                  name="lastName"
                  autoComplete="family-name"
                  placeholder="Your last name"
                  required
                />
              </label>
            </div>
          )}
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.edu"
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete={signup ? "new-password" : "current-password"}
              placeholder="Your password"
              required
            />
          </label>
        </fieldset>
        {(error || auth.error) && <p role="alert">{error || auth.error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button
          className="button full-width"
          type="submit"
          disabled={busy || !!auth.error}
        >
          {busy ? "Please wait…" : signup ? "Sign up" : "Log in"}
        </button>
      </form>
      <p className="auth-switch">
        {signup ? "Already have an account? " : "Don’t have an account? "}
        <a href={signup ? "/login" : "/signup"}>
          {signup ? "Log in" : "Sign up"}
        </a>
      </p>
    </section>
  );
}
