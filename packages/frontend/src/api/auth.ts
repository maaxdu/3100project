export type LoginTokens = {
  access_token: string;
  refresh_token: string;
};

/** A login failure whose message is safe to show the user. */
export class LoginError extends Error {}

function apiBaseUrl() {
  return (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
}

/** Our backend checks the password with Supabase Auth and returns its tokens. */
export async function loginThroughBackend(
  email: string,
  password: string,
): Promise<LoginTokens> {
  const response = await fetch(`${apiBaseUrl()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });
  const body: unknown = await response.json().catch(() => null);
  const result = (body ?? {}) as Record<string, unknown>;
  if (response.status === 401)
    throw new LoginError("Incorrect email or password. Please try again.");
  if (!response.ok)
    throw new LoginError(
      typeof result.error === "string"
        ? result.error
        : "Unable to log in. Please try again.",
    );
  if (
    typeof result.access_token !== "string" ||
    typeof result.refresh_token !== "string"
  )
    throw new LoginError("The server returned an invalid login response.");
  return {
    access_token: result.access_token,
    refresh_token: result.refresh_token,
  };
}
