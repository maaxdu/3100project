import { useState } from "react";
import type { FormEvent } from "react";
import { logInDemo, signUpDemo } from "../data/demoAuth";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "").trim();
    try {
      if (signup) {
        const firstName = String(fields.get("firstName") ?? "").trim();
        const lastName = String(fields.get("lastName") ?? "").trim();
        if (!firstName || !lastName) {
          setError("Please enter your first and last name.");
          return;
        }
        signUpDemo({ firstName, lastName, email });
      } else {
        logInDemo(email);
      }
    } catch (cause) {
      setError(
        cause instanceof Error && mode === "login"
          ? cause.message
          : "Unable to save your demo profile. Please allow browser storage and try again.",
      );
      return;
    }
    window.location.assign("/profile");
  }

  return (
    <section className="auth-page panel">
      <span className="eyebrow">StudySync</span>
      <h1>{signup ? "Create your account" : "Welcome back"}</h1>
      <p className="muted">
        {signup
          ? "Find classmates to study with."
          : "Your next study group starts here."}
      </p>
      <form onSubmit={handleSubmit}>
        <fieldset className="form-fields">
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
        {error && <p role="alert">{error}</p>}
        <button className="button full-width" type="submit">
          {signup ? "Sign up" : "Log in"}
        </button>
      </form>
      <p className="muted small">
        Demo only. Your profile is saved in this browser. Passwords are not
        saved or verified.
      </p>
      <p>
        {signup ? "Already have an account? " : "New to StudySync? "}
        <a href={signup ? "/login" : "/signup"}>
          {signup ? "Log in" : "Sign up"}
        </a>
      </p>
    </section>
  );
}
