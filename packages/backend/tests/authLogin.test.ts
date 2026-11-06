import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";

// Use fake credentials and mock Supabase HTTP responses; never contact a project.
process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";

const actualFetch = globalThis.fetch;
const signIns: { email: unknown; password: unknown }[] = [];

function authError(status: number, code: string, message: string) {
  return Response.json(
    { code, error_code: code, msg: `private: ${message}` },
    { status },
  );
}

const fakeFetch: typeof globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1") return actualFetch(input, init);
  assert.equal(url.hostname, "test-project.supabase.co");
  assert.equal(url.pathname, "/auth/v1/token");
  assert.equal(url.searchParams.get("grant_type"), "password");
  const body: Record<string, unknown> = await request.json();
  signIns.push({ email: body.email, password: body.password });
  switch (body.password) {
    case "correct-password":
      return Response.json({
        access_token: "fixture-access-token",
        refresh_token: "fixture-refresh-token",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          email: body.email,
          aud: "authenticated",
          role: "authenticated",
        },
      });
    case "unconfirmed":
      return authError(400, "email_not_confirmed", "Email not confirmed");
    case "rate-limited":
      return authError(429, "over_request_rate_limit", "Too many requests");
    case "auth-down":
      return authError(500, "unexpected_failure", "Database unavailable");
    case "throws":
      throw new Error("private network details");
    default:
      return authError(400, "invalid_credentials", "Invalid login credentials");
  }
};
mock.method(globalThis, "fetch", fakeFetch);
const { server } = await import("../src/server.mjs");
if (!server) throw new Error("Expected a local listener outside Vercel.");
if (!server.listening) await once(server, "listening");
const address = server.address();
assert(address && typeof address !== "string");
const baseUrl = `http://127.0.0.1:${address.port}`;

after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  mock.restoreAll();
});

function login(body: unknown) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("valid credentials return Supabase-issued tokens without an Authorization header", async () => {
  const response = await login({
    email: "  student@example.test ",
    password: "correct-password",
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    access_token: "fixture-access-token",
    refresh_token: "fixture-refresh-token",
    expires_in: 3600,
  });
  assert.equal(signIns.at(-1)?.email, "student@example.test");
});

test("a wrong password returns a generic 401 without Supabase details", async () => {
  const response = await login({
    email: "student@example.test",
    password: "wrong-password",
  });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    error: "Invalid email or password.",
  });
});

test("an unconfirmed email is rejected with 403", async () => {
  const response = await login({
    email: "student@example.test",
    password: "unconfirmed",
  });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: "Please confirm your email before logging in.",
  });
});

test("rate limiting and Auth outages map to 429 and 503", async () => {
  const limited = await login({
    email: "student@example.test",
    password: "rate-limited",
  });
  assert.equal(limited.status, 429);

  for (const password of ["auth-down", "throws"]) {
    const response = await login({ email: "student@example.test", password });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "Authentication is temporarily unavailable.",
    });
  }
});

test("malformed bodies are rejected before contacting Supabase", async () => {
  const before = signIns.length;
  // Express's JSON parser rejects a top-level null before the route runs.
  assert.equal((await login(null)).status, 400);
  for (const body of [
    [],
    {},
    { email: "student@example.test" },
    { password: "correct-password" },
    { email: "   ", password: "correct-password" },
    { email: "student@example.test", password: "" },
    { email: 42, password: "correct-password" },
    {
      email: "student@example.test",
      password: "correct-password",
      role: "admin",
    },
  ]) {
    const response = await login(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.deepEqual(await response.json(), {
      error: "Provide an email and password.",
    });
  }
  assert.equal(signIns.length, before);
});
