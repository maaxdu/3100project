import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";
process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";
const user = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const notification = {
  id,
  type: "session_cancelled",
  message: "Fixture session was cancelled.",
  read: false,
  createdAt: "2026-10-16T19:00:00Z",
  sessionID: null,
  details: {
    sessionTitle: "Fixture session",
    startsAt: "2026-10-17T02:00:00Z",
  },
};
let calls = 0,
  failure = "",
  malformed = false;
const actualFetch = globalThis.fetch;
mock.method(
  globalThis,
  "fetch",
  async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init),
      url = new URL(request.url);
    if (url.hostname === "127.0.0.1") return actualFetch(input, init);
    assert.equal(url.hostname, "test-project.supabase.co");
    if (url.pathname === "/auth/v1/user") {
      const token = request.headers.get("authorization");
      if (!["Bearer valid", "Bearer other"].includes(token ?? ""))
        return Response.json(
          { message: "private Auth details" },
          { status: 401 },
        );
      return Response.json({
        id: token === "Bearer other" ? other : user,
        aud: "authenticated",
        role: "authenticated",
      });
    }
    calls++;
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    if (failure)
      return Response.json(
        { code: failure, message: "private DB details" },
        { status: 400 },
      );
    if (url.pathname === "/rest/v1/rpc/fetch_session_notifications") {
      assert.equal(request.method, "POST");
      const body = await request.json();
      assert.deepEqual(Object.keys(body), ["p_user_id"]);
      assert([user, other].includes(body.p_user_id));
      if (malformed)
        return Response.json({ notifications: [], unreadCount: -1 });
      return Response.json({
        notifications: body.p_user_id === user ? [notification] : [],
        unreadCount: body.p_user_id === user && !notification.read ? 1 : 0,
      });
    }
    assert.equal(url.pathname, "/rest/v1/notification");
    assert.equal(request.method, "PATCH");
    assert.deepEqual(await request.json(), { read: true });
    assert.equal(url.searchParams.get("id"), `eq.${id}`);
    assert.equal(url.searchParams.get("select"), "id,read");
    assert.equal(url.searchParams.size, 3);
    const filter = url.searchParams.get("userID");
    assert([`eq.${user}`, `eq.${other}`].includes(filter ?? ""));
    if (filter === `eq.${other}`) return Response.json(null);
    notification.read = true;
    return Response.json({ id, read: true });
  },
);
const { server } = await import("../src/server.mjs");
if (!server.listening) await once(server, "listening");
const address = server.address();
assert(address && typeof address !== "string");
const base = `http://127.0.0.1:${address.port}/api/notifications`;
after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  mock.restoreAll();
});
function read(token: string | null = "valid", query = "") {
  return fetch(base + query, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}
function mark(
  token: string | null = "valid",
  body?: unknown,
  notificationId = id,
) {
  return fetch(`${base}/${notificationId}/read`, {
    method: "PATCH",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test("notification reads and mark-read require a verified login", async () => {
  for (const token of [null, "invalid"]) {
    assert.equal((await read(token)).status, 401);
    assert.equal((await mark(token)).status, 401);
  }
  assert.equal(calls, 0);
});
test("notification RPC uses the verified recipient and ignores caller identity/filter overrides", async () => {
  const response = await read("valid", `?userID=${other}&select=*`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    notifications: [notification],
    unreadCount: 1,
  });
  const different = await read("other");
  assert.deepEqual(await different.json(), {
    notifications: [],
    unreadCount: 0,
  });
});
test("invalid notification IDs and identity/read overrides are rejected before DB access", async () => {
  const before = calls;
  assert.equal((await mark("valid", undefined, "bad-id")).status, 400);
  for (const body of [{ userID: other }, { read: false }, [], "bad"]) {
    assert.equal((await mark("valid", body)).status, 400);
  }
  assert.equal(calls, before);
});
test("one user cannot mark another user's notification as read", async () => {
  assert.equal((await mark("other")).status, 404);
  assert.equal(notification.read, false);
});
test("mark-read changes only the caller's row and supports repeated calls", async () => {
  for (let i = 0; i < 2; i++) {
    const response = await mark();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { id, read: true });
  }
  const response = await read();
  assert.equal((await response.json()).unreadCount, 0);
});
test("missing migrations and DB errors return safe messages without fake success", async () => {
  try {
    failure = "PGRST202";
    const response = await read();
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "NOTIFICATION_SCHEMA_MISSING");
    failure = "XX000";
    for (const response of [await read(), await mark()]) {
      assert.equal(response.status, 500);
      assert(!(await response.text()).includes("private"));
    }
  } finally {
    failure = "";
  }
  malformed = true;
  try {
    assert.equal((await read()).status, 500);
  } finally {
    malformed = false;
  }
});
