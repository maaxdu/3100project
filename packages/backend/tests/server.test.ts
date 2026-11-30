import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";

// Use fake credentials and mock Supabase HTTP responses; never contact a project.
process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";

const actualFetch = globalThis.fetch;
const ids = {
  "valid-a": "11111111-1111-4111-8111-111111111111",
  "valid-b": "22222222-2222-4222-8222-222222222222",
};
const queries: URL[] = [];
const profileWrites: Record<string, unknown>[] = [];
const storedProfiles = new Map<string, Record<string, unknown>>();
let authRequests = 0;
let databaseFailure: "response" | "throw" | null = null;

const fakeFetch: typeof globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1") return actualFetch(input, init);
  assert.equal(url.hostname, "test-project.supabase.co");
  if (url.pathname === "/auth/v1/user") {
    authRequests++;
    const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
    if (token === "unavailable") {
      return Response.json(
        { message: "private auth service details" },
        { status: 503 },
      );
    }
    if (token === "throws") throw new Error("private network details");
    if (token === "no-user") return Response.json({});
    if (token !== "valid-a" && token !== "valid-b") {
      return Response.json(
        { message: "private token details", code: "bad_jwt" },
        { status: 401 },
      );
    }
    return Response.json({
      id: ids[token],
      email: `${token}@example.test`,
      aud: "authenticated",
      role: "authenticated",
    });
  }
  assert.equal(url.pathname, "/rest/v1/user");
  queries.push(url);
  assert.equal(
    url.searchParams.get("select"),
    "id,name,year,avatarUrl,major,pronouns",
  );
  if (request.method === "POST") {
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    assert.equal(url.searchParams.get("on_conflict"), "id");
    assert(
      request.headers.get("prefer")?.includes("resolution=merge-duplicates"),
    );
    assert(request.headers.get("prefer")?.includes("missing=default"));
    const payload: Record<string, unknown> = await request.json();
    profileWrites.push(payload);
    if (databaseFailure)
      return Response.json(
        { message: "private upsert details", code: "XX000" },
        { status: 500 },
      );
    const id = String(payload.id);
    const existing = storedProfiles.get(id) ?? {
      year: null,
      avatarUrl: null,
      major: null,
      pronouns: null,
      createdAt: "2026-10-14T12:00:00.000Z",
    };
    const row = { ...existing, ...payload };
    storedProfiles.set(id, row);
    return Response.json(
      Object.fromEntries(
        ["id", "name", "year", "avatarUrl", "major", "pronouns"].map(
          (field) => [field, row[field]],
        ),
      ),
    );
  }
  const id = url.searchParams.get("id");
  assert(id === `eq.${ids["valid-a"]}` || id === `eq.${ids["valid-b"]}`);
  assert.equal(request.headers.get("authorization"), "Bearer test-service-key");
  if (databaseFailure === "throw") throw new Error("private database details");
  if (databaseFailure === "response")
    return Response.json(
      { message: "private database details", code: "XX000" },
      { status: 500 },
    );
  return Response.json([
    {
      id: id.slice(3),
      name: "Demo student",
      year: "Second year",
      avatarUrl: null,
      major: "Example major",
      pronouns: "they/them",
    },
  ]);
};
mock.method(globalThis, "fetch", fakeFetch);
const { server } = await import("../src/server.mjs");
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

test("health check remains public", async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
});

test("missing/malformed tokens are rejected before contacting Supabase", async () => {
  const before = authRequests;
  for (const authorization of [
    undefined,
    "Basic abc",
    "Bearer",
    "Bearer a b",
  ]) {
    const response = await fetch(`${baseUrl}/api/users`, {
      headers: authorization ? { Authorization: authorization } : {},
    });
    assert.equal(response.status, 401);
  }
  assert.equal(authRequests, before);
  assert.equal(queries.length, 0);
});

test("invalid, expired, and missing-user responses cannot access database profiles", async () => {
  const before = queries.length;
  for (const token of ["invalid", "expired", "no-user"]) {
    const response = await fetch(`${baseUrl}/api/users`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 401);
    assert(!(await response.text()).includes("private"));
  }
  assert.equal(queries.length, before);
});

test("verified requests are scoped to their own Auth ID and exclude email", async () => {
  const responses = await Promise.all(
    ["valid-a", "valid-b"].map(async (token) => {
      const response = await fetch(`${baseUrl}/api/users`, {
        headers: { Authorization: `bEaReR ${token}` },
      });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.length, 1);
      assert.equal(body[0].id, ids[token as keyof typeof ids]);
      assert(!("email" in body[0]));
      return body;
    }),
  );
  assert.notEqual(responses[0][0].id, responses[1][0].id);
});

test("auth service failures return 503 without leaking upstream details", async () => {
  for (const token of ["unavailable", "throws"]) {
    const response = await fetch(`${baseUrl}/api/users`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "Authentication is temporarily unavailable.",
    });
  }
});

test("database failures return 500 without leaking upstream details", async () => {
  try {
    for (const failure of ["response", "throw"] as const) {
      databaseFailure = failure;
      const response = await fetch(`${baseUrl}/api/users`, {
        headers: { Authorization: "Bearer valid-a" },
      });
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), {
        error: "Unable to fetch your profile.",
      });
    }
  } finally {
    databaseFailure = null;
  }
});

test("profile upsert requires authentication and rejects another user's ID", async () => {
  const before = profileWrites.length;
  const missing = await fetch(`${baseUrl}/api/users/${ids["valid-a"]}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Demo Student" }),
  });
  assert.equal(missing.status, 401);
  const invalid = await fetch(`${baseUrl}/api/users/${ids["valid-a"]}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer invalid",
    },
    body: JSON.stringify({ name: "Demo Student" }),
  });
  assert.equal(invalid.status, 401);
  const other = await fetch(`${baseUrl}/api/users/${ids["valid-b"]}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer valid-a",
    },
    body: JSON.stringify({ name: "Demo Student" }),
  });
  assert.equal(other.status, 403);
  assert.equal(profileWrites.length, before);
});

test("profile validation rejects identity overrides, unknown fields and wrong types", async () => {
  const before = profileWrites.length;
  const badBodies = [
    null,
    [],
    "text",
    {},
    { name: "   " },
    { name: 123 },
    ...["id", "email", "createdAt", "password", "role", "courses"].map(
      (field) => ({ name: "Demo Student", [field]: "override" }),
    ),
    ...[2, 1.5, 32768, -32769, {}, true, []].map((year) => ({
      name: "Demo Student",
      year,
    })),
    { name: "Demo Student", major: 42 },
    { name: "Demo Student", pronouns: [] },
    { name: "Demo Student", avatarUrl: {} },
  ];
  for (const body of badBodies) {
    const response = await fetch(`${baseUrl}/api/users/${ids["valid-a"]}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid-a",
      },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal(typeof (await response.json()).error, "string");
  }
  assert.equal(profileWrites.length, before);
});

test("first profile sync uses verified Auth ID/email and repeated sync does not duplicate", async () => {
  async function put(body: object) {
    return fetch(`${baseUrl}/api/users/${ids["valid-a"]}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid-a",
      },
      body: JSON.stringify(body),
    });
  }
  const created = await put({
    name: "  Demo Student  ",
    year: "Second year",
    major: "  Computer Science  ",
    pronouns: "they/them",
  });
  assert.equal(created.status, 200);
  const profile = await created.json();
  assert.equal(profile.id, ids["valid-a"]);
  assert.equal(profile.name, "Demo Student");
  assert.equal(profile.major, "Computer Science");
  assert(!("email" in profile));
  assert.equal(profileWrites.at(-1)?.email, "valid-a@example.test");
  assert.equal(profileWrites.at(-1)?.id, ids["valid-a"]);
  assert(!("createdAt" in profileWrites.at(-1)!));
  const createdAt = storedProfiles.get(ids["valid-a"])?.createdAt;
  const updated = await put({ name: "Updated Demo", major: "Physics" });
  assert.equal(updated.status, 200);
  const result = await updated.json();
  assert.equal(result.year, "Second year");
  assert.equal(result.pronouns, "they/them");
  assert.equal(result.major, "Physics");
  assert.equal(storedProfiles.size, 1);
  assert.equal(storedProfiles.get(ids["valid-a"])?.createdAt, createdAt);
});

test("explicit null clears optional profile fields", async () => {
  const response = await fetch(`${baseUrl}/api/users/${ids["valid-a"]}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer valid-a",
    },
    body: JSON.stringify({
      name: "Demo Student",
      year: null,
      major: null,
      avatarUrl: null,
      pronouns: "  ",
    }),
  });
  assert.equal(response.status, 200);
  const profile = await response.json();
  assert.equal(profile.year, null);
  assert.equal(profile.major, null);
  assert.equal(profile.avatarUrl, null);
  assert.equal(profile.pronouns, null);
});

test("year accepts text labels, trims them, and clears blank text to null", async () => {
  for (const [year, expected] of [
    ["  Graduate student  ", "Graduate student"],
    ["   ", null],
  ]) {
    const response = await fetch(`${baseUrl}/api/users/${ids["valid-a"]}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid-a",
      },
      body: JSON.stringify({ name: "Updated Profile", year }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).year, expected);
  }
});

test("upsert failures return a generic error", async () => {
  databaseFailure = "response";
  try {
    const response = await fetch(`${baseUrl}/api/users/${ids["valid-a"]}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid-a",
      },
      body: JSON.stringify({ name: "Demo Student" }),
    });
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      error: "Unable to save your profile.",
    });
  } finally {
    databaseFailure = null;
  }
});
