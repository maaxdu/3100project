import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";

process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";
const userID = "11111111-1111-4111-8111-111111111111";
const sessionID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherSessionID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const select = "id,sessionID,senderID,content,sentAt,sender:senderID(id,name)";
const fixture = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  sessionID,
  senderID: userID,
  content: "Fixture message",
  sentAt: "2099-01-01T18:00:00Z",
  sender: { id: userID, name: "Fixture Student" },
};
let rows = [
  fixture,
  { ...fixture, id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
  { ...fixture, id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" },
];
let member = true;
let failure = "";
let membershipFailure = false;
let pageFailure = false;
let calls = 0;
let messageCalls = 0;
const writes: Record<string, unknown>[] = [];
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
    if (url.pathname === "/rest/v1/sessionMember") {
      assert.equal(request.method, "GET");
      assert.equal(url.searchParams.get("select"), "sessionID");
      assert.equal(url.searchParams.get("userID"), `eq.${userID}`);
      assert(
        [`eq.${sessionID}`, `eq.${otherSessionID}`].includes(
          url.searchParams.get("sessionID") ?? "",
        ),
      );
      assert.equal(url.searchParams.size, 3);
      if (membershipFailure)
        return Response.json(
          { code: "42703", message: "private database details" },
          { status: 400 },
        );
      return Response.json(
        member && url.searchParams.get("sessionID") === `eq.${sessionID}`
          ? [{ sessionID }]
          : [],
      );
    }
    assert.equal(url.pathname, "/rest/v1/message");
    messageCalls++;
    assert.equal(url.searchParams.get("select"), select);
    if (failure)
      return Response.json(
        { code: failure, message: "private database details" },
        { status: 400 },
      );
    if (request.method === "GET") {
      assert.equal(url.searchParams.get("sessionID"), `eq.${sessionID}`);
      assert.equal(
        url.searchParams.get("order"),
        "sentAt.asc.nullsfirst,id.asc",
      );
      assert(request.headers.get("prefer")?.includes("count=exact"));
      const start = Number(url.searchParams.get("offset"));
      if (pageFailure && start > 0)
        return Response.json(
          { code: "42703", message: "private database details" },
          { status: 400 },
        );
      // Deliberately lower the server row cap to exercise pagination.
      const page = rows.slice(start, start + 2);
      return Response.json(page, {
        headers: {
          "content-range": page.length
            ? `${start}-${start + page.length - 1}/${rows.length}`
            : `*/${rows.length}`,
        },
      });
    }
    assert.equal(request.method, "POST");
    const body = await request.json();
    assert.deepEqual(Object.keys(body).sort(), [
      "content",
      "senderID",
      "sentAt",
      "sessionID",
    ]);
    assert.equal(body.sessionID, sessionID);
    assert.equal(body.senderID, userID);
    assert(body.content.trim() === body.content && body.content.length > 0);
    assert(Math.abs(Date.parse(body.sentAt) - Date.now()) < 10000);
    writes.push(body);
    return Response.json({ ...fixture, ...body });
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
function read(token: string | null = "valid", id = sessionID, query = "") {
  return fetch(`${base}/${id}/messages${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}
function write(
  body: unknown = { content: "  Fixture message  " },
  token: string | null = "valid",
  id = sessionID,
) {
  return fetch(`${base}/${id}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

test("chat requires a verified token before any membership or message query", async () => {
  for (const token of [null, "invalid"]) {
    assert.equal((await read(token)).status, 401);
    assert.equal((await write({ content: "Fixture" }, token)).status, 401);
  }
  assert.equal(calls, 0);
});
test("invalid IDs, nonmembers, and another session cannot read or send messages", async () => {
  const before = calls;
  assert.equal((await read("valid", "invalid-id")).status, 400);
  assert.equal(
    (await write({ content: "Fixture" }, "valid", "invalid-id")).status,
    400,
  );
  assert.equal(calls, before);
  const beforeMessages = messageCalls;
  assert.equal((await read("valid", otherSessionID)).status, 403);
  assert.equal(
    (await write({ content: "Fixture" }, "valid", otherSessionID)).status,
    403,
  );
  member = false;
  try {
    assert.equal((await read()).status, 403);
    assert.equal((await write()).status, 403);
    assert.equal(messageCalls, beforeMessages);
  } finally {
    member = true;
  }
});
test("message history is session-scoped, ordered, paginated, and excludes private profile fields", async () => {
  const before = messageCalls;
  const response = await read(
    "valid",
    sessionID,
    "?sessionID=spoofed&senderID=spoofed&select=*,sender:senderID(email)",
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), rows);
  assert.equal(messageCalls, before + 2);
});
test("send trims content and supplies the verified sender, route ID, and server timestamp", async () => {
  const response = await write();
  assert.equal(response.status, 201);
  const message = await response.json();
  assert.equal(message.senderID, userID);
  assert.equal(message.sessionID, sessionID);
  assert.equal(message.content, "Fixture message");
  assert.equal(writes.length, 1);
});
test("blank messages, wrong types, and identity/timestamp overrides never write", async () => {
  const before = messageCalls;
  for (const body of [
    {},
    [],
    { content: null },
    { content: 2 },
    { content: " \n " },
    { content: "Fixture", senderID: "spoofed" },
    { content: "Fixture", sessionID: otherSessionID },
    { content: "Fixture", sentAt: "2000-01-01" },
  ])
    assert.equal((await write(body)).status, 400);
  assert.equal(messageCalls, before);
  assert.equal(writes.length, 1);
});
test("empty history is distinct from membership/database failures", async () => {
  const previous = rows;
  rows = [];
  assert.deepEqual(await (await read()).json(), []);
  rows = previous;
  membershipFailure = true;
  const before = messageCalls;
  try {
    const response = await read();
    assert.equal(response.status, 500);
    assert(!(await response.text()).includes("private"));
    assert.equal(messageCalls, before);
  } finally {
    membershipFailure = false;
  }
  failure = "42703";
  try {
    for (const response of [await read(), await write()]) {
      assert.equal(response.status, 500);
      assert(!(await response.text()).includes("private"));
    }
  } finally {
    failure = "";
  }
});
test("a later history page failure never returns partial success", async () => {
  pageFailure = true;
  try {
    assert.equal((await read()).status, 500);
  } finally {
    pageFailure = false;
  }
});
test("a changed session/profile foreign key returns a safe conflict", async () => {
  failure = "23503";
  try {
    const response = await write();
    assert.equal(response.status, 409);
    assert(!(await response.text()).includes("private"));
  } finally {
    failure = "";
  }
});
