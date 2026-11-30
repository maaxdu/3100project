import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";

process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";
const userID = "11111111-1111-4111-8111-111111111111";
const courseID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const select =
  "id,courseID,title,topic,startsAt,isVirtual,maxSize,course:courseID(id,department,number),host:creatorID(name),members:sessionMember(count)";
const fixture = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  courseID,
  title: "Read endpoint fixture",
  topic: "Recursion",
  startsAt: "2099-01-01T18:00:00Z",
  isVirtual: false,
  maxSize: 4,
  course: { id: courseID, department: "CSC", number: "202" },
  host: { name: "Test Host" },
  members: [{ count: 1 }],
};
let rows: unknown[] = [fixture];
let databaseFailure = false;
let missingScheduleColumn = false;
let databaseCalls = 0;
const actualFetch = globalThis.fetch;
mock.method(
  globalThis,
  "fetch",
  async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === "127.0.0.1") return actualFetch(input, init);
    assert.equal(url.hostname, "test-project.supabase.co");
    if (url.pathname === "/auth/v1/user") {
      const token = request.headers.get("authorization");
      if (token === "Bearer unavailable")
        return Response.json(
          { message: "private auth details" },
          { status: 503 },
        );
      if (token !== "Bearer valid")
        return Response.json(
          { message: "private auth details" },
          { status: 401 },
        );
      return Response.json({
        id: userID,
        aud: "authenticated",
        role: "authenticated",
      });
    }
    databaseCalls++;
    assert.equal(request.method, "GET");
    assert.equal(url.pathname, "/rest/v1/session");
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    assert.equal(url.searchParams.get("select"), select);
    assert.equal(url.searchParams.get("order"), "startsAt.asc.nullslast");
    assert.equal(
      url.searchParams.size,
      2,
      "caller filters must not broaden selected columns",
    );
    if (missingScheduleColumn)
      return Response.json(
        { code: "42703", message: "column session.startsAt does not exist" },
        { status: 400 },
      );
    if (databaseFailure)
      return Response.json(
        { code: "42703", message: "private database details" },
        { status: 400 },
      );
    return Response.json(rows);
  },
);
const { server } = await import("../src/server.mjs");
if (!server.listening) await once(server, "listening");
const address = server.address();
assert(address && typeof address !== "string");
const url = `http://127.0.0.1:${address.port}/api/sessions`;
after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  mock.restoreAll();
});
function get(token: string | null = "valid", query = "") {
  return fetch(url + query, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

test("session reads reject missing and invalid tokens before querying the database", async () => {
  for (const token of [null, "invalid"]) {
    const response = await get(token);
    assert.equal(response.status, 401);
    assert(!(await response.text()).includes("private"));
  }
  assert.equal(databaseCalls, 0);
});

test("verified reads return course, host name and actual member count without private fields", async () => {
  const response = await get(
    "valid",
    "?select=*,host:creatorID(email)&creatorID=spoofed",
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), [fixture]);
});

test("empty tables and legacy unscheduled rows are returned without inventing data", async () => {
  rows = [];
  assert.deepEqual(await (await get()).json(), []);
  const legacy = {
    ...fixture,
    title: null,
    topic: null,
    startsAt: null,
    maxSize: null,
    isVirtual: null,
    courseID: null,
    course: null,
    host: null,
    members: [{ count: 0 }],
  };
  rows = [legacy];
  assert.deepEqual(await (await get()).json(), [legacy]);
  rows = [fixture];
});

test("database failures return a safe error instead of an empty or mock feed", async () => {
  databaseFailure = true;
  try {
    const response = await get();
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      error: "Unable to fetch study sessions.",
    });
  } finally {
    databaseFailure = false;
  }
});

test("Auth outages stop database access", async () => {
  const before = databaseCalls;
  const response = await get("unavailable");
  assert.equal(response.status, 503);
  assert.equal(databaseCalls, before);
});

test("an unapplied startsAt migration returns an actionable safe schema error", async () => {
  missingScheduleColumn = true;
  try {
    const response = await get();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      code: "SESSION_SCHEMA_MISSING",
      error:
        "Session scheduling is not configured yet. Apply the session database migration.",
    });
  } finally {
    missingScheduleColumn = false;
  }
});
