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
let membershipIDs = [fixture.id];
let membershipFailure = false;
let databaseFailure = false;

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
    if (url.pathname === "/rest/v1/sessionMember") {
      assert.equal(url.searchParams.get("select"), "sessionID");
      assert.equal(url.searchParams.get("userID"), `eq.${userID}`);
      assert.equal(url.searchParams.size, 2);
      if (membershipFailure)
        return Response.json(
          { code: "42703", message: "private database details" },
          { status: 400 },
        );
      return Response.json(membershipIDs.map((sessionID) => ({ sessionID })));
    }
    assert.equal(url.pathname, "/rest/v1/session");
    assert.equal(
      url.searchParams.get("or"),
      membershipIDs.length
        ? `(creatorID.eq.${userID},id.in.(${membershipIDs.join(",")}))`
        : `(creatorID.eq.${userID})`,
    );
    assert(url.searchParams.get("startsAt")?.startsWith("gte."));
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    assert.equal(url.searchParams.get("select"), select);
    assert.equal(url.searchParams.get("order"), "startsAt.asc");
    assert.equal(
      url.searchParams.size,
      4,
      "caller filters must not broaden selected columns",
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
const url = `http://127.0.0.1:${address.port}/api/sessions/mine`;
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

test("personal sessions reject missing/invalid tokens before database access", async () => {
  for (const token of [null, "invalid"])
    assert.equal((await get(token)).status, 401);
  assert.equal(databaseCalls, 0);
});
test("personal sessions use verified membership and creator UUIDs, ignoring caller overrides", async () => {
  const response = await get(
    "valid",
    "?userID=spoofed&creatorID=spoofed&select=*",
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), [fixture]);
});
test("users with no memberships still query sessions they host", async () => {
  membershipIDs = [];
  assert.deepEqual(await (await get()).json(), [fixture]);
  rows = [];
  assert.deepEqual(await (await get()).json(), []);
  rows = [fixture];
  membershipIDs = [fixture.id];
});
test("membership failures stop the session query and do not fall back to all sessions", async () => {
  membershipFailure = true;
  const before = databaseCalls;
  try {
    const response = await get();
    assert.equal(response.status, 500);
    assert(!(await response.text()).includes("private"));
    assert.equal(databaseCalls, before + 1);
  } finally {
    membershipFailure = false;
  }
});
test("session database failures and Auth outages do not look like empty results", async () => {
  databaseFailure = true;
  try {
    const response = await get();
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      error: "Unable to fetch your study sessions.",
    });
  } finally {
    databaseFailure = false;
  }
  const before = databaseCalls;
  assert.equal((await get("unavailable")).status, 503);
  assert.equal(databaseCalls, before);
});
