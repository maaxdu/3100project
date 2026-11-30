import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";

process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";
const userID = "11111111-1111-4111-8111-111111111111";
const sessionID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const fixture = {
  id: sessionID,
  creatorID: userID,
  courseID: null,
  title: "Details fixture",
  description: "Fixture description",
  topic: null,
  location: "Library, Room 104",
  startsAt: null,
  isVirtual: false,
  maxSize: 4,
  status: "open",
  course: null,
  host: {
    id: userID,
    name: "Test Host",
    enrollments: [{ course: { department: "CS", number: "3100" } }],
    year: null,
    major: null,
    pronouns: null,
  },
  members: [{ userID, joinedAt: null, profile: null }],
};
let row: unknown = fixture;
let errorCode = "";
let malformedResult: unknown;
let calls = 0;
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
      if (request.headers.get("authorization") !== "Bearer valid")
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
    calls++;
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    if (url.pathname === "/rest/v1/session") {
      assert.equal(request.method, "GET");
      assert.equal(url.searchParams.get("id"), `eq.${sessionID}`);
      assert.equal(url.searchParams.size, 2);
      assert.equal(
        url.searchParams.get("select"),
        "id,creatorID,courseID,title,description,topic,location,isVirtual,maxSize,status,startsAt,course:courseID(id,department,number),host:creatorID(id,name,year,major,pronouns,enrollments:userCourse(course:courseID(department,number))),members:sessionMember(userID,joinedAt,profile:userID(id,name,year,major,pronouns,enrollments:userCourse(course:courseID(department,number))))",
      );
      if (errorCode)
        return Response.json(
          { code: errorCode, message: "private database details" },
          { status: 400 },
        );
      return Response.json(row ? [row] : []);
    }
    assert.equal(url.pathname, "/rest/v1/rpc/set_study_session_membership");
    assert.equal(request.method, "POST");
    const body = await request.json();
    assert.deepEqual(body, {
      p_session_id: sessionID,
      p_user_id: userID,
      p_action: body.p_action,
    });
    assert(["join", "leave"].includes(body.p_action));
    if (errorCode)
      return Response.json(
        { code: errorCode, message: "private database details" },
        { status: 400 },
      );
    return Response.json(
      malformedResult ?? {
        joined: body.p_action === "join",
        memberCount: 1,
        status: "open",
      },
    );
  },
);
const { server } = await import("../src/server.mjs");
if (!server.listening) await once(server, "listening");
const address = server.address();
assert(address && typeof address !== "string");
const base = `http://127.0.0.1:${address.port}/api/sessions`;
after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  mock.restoreAll();
});
function read(id = sessionID, token: string | null = "valid", query = "") {
  return fetch(`${base}/${id}${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}
function write(
  body: unknown = { action: "join" },
  id = sessionID,
  token: string | null = "valid",
) {
  return fetch(`${base}/${id}/membership`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

test("details and membership require a verified token before database access", async () => {
  for (const token of [null, "invalid"]) {
    assert.equal((await read(sessionID, token)).status, 401);
    assert.equal(
      (await write({ action: "join" }, sessionID, token)).status,
      401,
    );
  }
  assert.equal(calls, 0);
});
test("invalid route IDs and membership identity overrides never reach Supabase", async () => {
  const before = calls;
  assert.equal((await read("not-a-database-id")).status, 400);
  assert.equal((await write({ action: "join" }, "bad-id")).status, 400);
  for (const body of [
    {},
    [],
    { action: "remove" },
    { action: "join", userID: "spoofed" },
    { action: "leave", sessionID },
  ])
    assert.equal((await write(body)).status, 400);
  assert.equal(calls, before);
});
test("details filter by routed UUID and select only public host/member fields", async () => {
  const response = await read(
    sessionID,
    "valid",
    "?select=*,host:creatorID(email)&id=spoofed",
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), fixture);
});
test("a missing session is distinct from a database failure", async () => {
  row = null;
  assert.equal((await read()).status, 404);
  row = fixture;
  errorCode = "42703";
  try {
    const response = await read();
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      error: "Unable to fetch session details.",
    });
  } finally {
    errorCode = "";
  }
});
test("join and leave use one RPC with the verified caller ID", async () => {
  for (const action of ["join", "leave"]) {
    const before = calls;
    const response = await write({ action });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      joined: action === "join",
      memberCount: 1,
      status: "open",
    });
    assert.equal(calls, before + 1);
  }
});
test("membership failures use safe statuses and actionable schema/capacity codes", async () => {
  const cases: [string, number, string][] = [
    ["22023", 400, "MEMBERSHIP_FAILED"],
    ["PT403", 403, "MEMBERSHIP_FAILED"],
    ["PT404", 404, "MEMBERSHIP_FAILED"],
    ["PT409", 409, "MEMBERSHIP_FAILED"],
    ["PT410", 409, "SESSION_CLOSED"],
    ["PT412", 409, "SESSION_FULL"],
    ["23503", 409, "MEMBERSHIP_FAILED"],
    ["PGRST202", 503, "MEMBERSHIP_SCHEMA_MISSING"],
    ["unexpected", 500, "MEMBERSHIP_FAILED"],
  ];
  try {
    for (const [code, status, expected] of cases) {
      errorCode = code;
      const response = await write();
      assert.equal(response.status, status);
      const body = await response.json();
      assert.equal(body.code, expected);
      assert(!body.error.includes("private"));
    }
  } finally {
    errorCode = "";
  }
});
test("unconfirmed or malformed membership results are never reported as success", async () => {
  try {
    for (const result of [
      { joined: false, memberCount: 1, status: "open" },
      { joined: true, memberCount: -1, status: "open" },
      { joined: true, memberCount: 1 },
    ]) {
      malformedResult = result;
      assert.equal((await write()).status, 500);
    }
  } finally {
    malformedResult = undefined;
  }
});
