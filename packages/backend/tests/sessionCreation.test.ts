import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";

process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";
const userID = "11111111-1111-4111-8111-111111111111";
const courseID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const sessionID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const validInput = () => ({
  courseID,
  title: "Recursion review",
  startsAt: new Date(Date.now() + 86400000).toISOString(),
  isVirtual: false,
  maxSize: 4,
  location: "Library, Room 104",
});
const calls: Record<string, unknown>[] = [];
let rpcFailure: string | null = null;
const actualFetch = globalThis.fetch;

const fakeFetch: typeof globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1") return actualFetch(input, init);
  assert.equal(url.hostname, "test-project.supabase.co");
  if (url.pathname === "/auth/v1/user") {
    if (request.headers.get("authorization") !== "Bearer valid")
      return Response.json(
        { message: "private auth details", code: "bad_jwt" },
        { status: 401 },
      );
    return Response.json({
      id: userID,
      email: "demo@example.test",
      aud: "authenticated",
      role: "authenticated",
    });
  }
  assert.equal(url.pathname, "/rest/v1/rpc/create_study_session");
  assert.equal(request.method, "POST");
  assert.equal(request.headers.get("authorization"), "Bearer test-service-key");
  assert.equal(
    request.headers.get("accept"),
    "application/vnd.pgrst.object+json",
  );
  assert.equal(
    url.searchParams.get("select"),
    "id,creatorID,courseID,title,description,topic,location,isVirtual,maxSize,status,startsAt,createdAt",
  );
  const args: Record<string, unknown> = await request.json();
  assert.equal(args.p_creator_id, userID);
  calls.push(args);
  if (rpcFailure)
    return Response.json(
      { code: rpcFailure, message: "private database details" },
      { status: 400 },
    );
  return Response.json({
    id: sessionID,
    creatorID: args.p_creator_id,
    courseID: args.p_course_id,
    title: args.p_title,
    description: args.p_description,
    topic: args.p_topic,
    location: args.p_is_virtual
      ? (args.p_location ?? "Virtual")
      : args.p_location,
    isVirtual: args.p_is_virtual,
    maxSize: args.p_max_size,
    status: "open",
    startsAt: args.p_starts_at,
    createdAt: new Date().toISOString(),
  });
};
mock.method(globalThis, "fetch", fakeFetch);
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
function post(body: unknown, token: string | null = "valid") {
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

test("session creation requires a verified Auth token before database access", async () => {
  for (const token of [null, "invalid"]) {
    const response = await post(validInput(), token);
    assert.equal(response.status, 401);
  }
  assert.equal(calls.length, 0);
});

test("invalid or privileged fields never reach the RPC", async () => {
  const before = calls.length;
  const base = validInput();
  const invalid = [
    null,
    [],
    {},
    ...[
      { courseID: "course-csc-202" },
      { courseID: null },
      { title: "  " },
      { title: 42 },
      { isVirtual: "false" },
      ...[1, 32768, 2.5, "4", null].map((maxSize) => ({ maxSize })),
      { location: " " },
      { location: 42 },
      { topic: [] },
      { description: {} },
      { startsAt: "2099-02-30T12:00:00Z" },
      { startsAt: "2099-01-01T24:00:00Z" },
      { startsAt: "2099-01-01T12:00:00" },
      { startsAt: "not a date" },
      { startsAt: "2020-01-01T12:00:00Z" },
      ...["id", "creatorID", "userID", "status", "createdAt", "members"].map(
        (field) => ({ [field]: "override" }),
      ),
    ].map((patch) => ({ ...base, ...patch })),
  ];
  for (const body of invalid) {
    const response = await post(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal(typeof (await response.json()).error, "string");
  }
  assert.equal(calls.length, before);
});

test("an overlong title is rejected by the API before the database is called", async () => {
  const before = calls.length;
  const response = await post({ ...validInput(), title: "a".repeat(101) });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "Session titles can be at most 100 characters.",
  });
  assert.equal(calls.length, before);
});

test("in-person creation sends verified creator and normalized fields in one RPC", async () => {
  const input = {
    ...validInput(),
    title: "  Recursion review  ",
    description: "  Bring notes  ",
    topic: "  Recursion  ",
  };
  const before = calls.length;
  const response = await post(input);
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.equal(created.creatorID, userID);
  assert.equal(created.courseID, courseID);
  assert.equal(created.status, "open");
  assert.equal(calls.length, before + 1);
  assert.deepEqual(calls.at(-1), {
    p_creator_id: userID,
    p_course_id: courseID,
    p_title: "Recursion review",
    p_starts_at: input.startsAt,
    p_is_virtual: false,
    p_max_size: 4,
    p_location: "Library, Room 104",
    p_description: "Bring notes",
    p_topic: "Recursion",
  });
});

test("virtual sessions and explicit timestamp offsets are supported", async () => {
  const response = await post({
    ...validInput(),
    isVirtual: true,
    location: null,
    startsAt: "2099-01-01T06:00:00+05:45",
  });
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.equal(created.location, "Virtual");
  assert.equal(created.startsAt, "2099-01-01T00:15:00.000Z");
  assert.equal(calls.at(-1)?.p_description, null);
  assert.equal(calls.at(-1)?.p_topic, null);
});

test("RPC authorization, missing records, and migration errors are safely mapped", async () => {
  try {
    for (const [code, status] of [
      ["PT403", 403],
      ["PT404", 404],
      ["PT409", 409],
      ["22023", 400],
      ["23503", 409],
      ["PGRST202", 503],
      ["XX000", 500],
    ] as const) {
      rpcFailure = code;
      const response = await post(validInput());
      assert.equal(response.status, status);
      assert(!(await response.text()).includes("private"));
    }
  } finally {
    rpcFailure = null;
  }
});
