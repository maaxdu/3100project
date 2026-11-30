import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";
process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";
const host = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const input = {
  courseID: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  title: "  Updated fixture  ",
  startsAt: "2099-01-01T19:00:00Z",
  isVirtual: false,
  maxSize: 4,
  location: "Library, Room 104",
  description: "Updated fixture details",
  topic: "Fixture topic",
};
const calls: Record<string, unknown>[] = [];
let failure = "";
let malformed = false;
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
        id: token === "Bearer other" ? other : host,
        aud: "authenticated",
        role: "authenticated",
      });
    }
    assert.equal(url.pathname, "/rest/v1/rpc/manage_study_session");
    assert.equal(request.method, "POST");
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    const args = await request.json();
    calls.push(args);
    assert.deepEqual(Object.keys(args).sort(), [
      "p_action",
      "p_actor_id",
      "p_details",
      "p_session_id",
    ]);
    assert.equal(args.p_session_id, id);
    if (failure || args.p_actor_id !== host)
      return Response.json(
        { code: failure || "PT403", message: "private DB details" },
        { status: 400 },
      );
    if (malformed) return Response.json({ id: "wrong-id", status: "open" });
    return Response.json(
      args.p_action !== "edit"
        ? { id, deleted: true }
        : { id, status: args.p_action === "cancel" ? "cancelled" : "open" },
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
function request(
  action: "edit" | "cancel" | "delete",
  token: string | null = "valid",
  body: unknown = action === "edit" ? input : undefined,
  sessionId = id,
) {
  return fetch(`${base}/${sessionId}${action === "cancel" ? "/cancel" : ""}`, {
    method: action === "edit" ? "PUT" : action === "delete" ? "DELETE" : "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
test("all host actions require a verified token before RPC access", async () => {
  for (const action of ["edit", "cancel", "delete"] as const)
    for (const token of [null, "invalid"])
      assert.equal((await request(action, token)).status, 401);
  assert.equal(calls.length, 0);
});
test("invalid IDs, invalid session details, and identity/status overrides never reach RPC", async () => {
  const before = calls.length;
  assert.equal(
    (await request("delete", "valid", undefined, "bad-id")).status,
    400,
  );
  for (const body of [
    { ...input, creatorID: other },
    { ...input, status: "open" },
    { ...input, maxSize: 1 },
    { ...input, startsAt: "2020-01-01T00:00:00Z" },
    { ...input, courseID: "mock-course" },
  ])
    assert.equal((await request("edit", "valid", body)).status, 400);
  for (const action of ["cancel", "delete"] as const)
    assert.equal(
      (await request(action, "valid", { userID: other })).status,
      400,
    );
  assert.equal(calls.length, before);
});
test("edits send validated details and the verified actor through one transactional call", async () => {
  const response = await request("edit");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id, status: "open" });
  const args = calls.at(-1)!;
  assert.equal(args.p_actor_id, host);
  assert.equal(args.p_action, "edit");
  assert.deepEqual(args.p_details, {
    ...input,
    title: input.title.trim(),
    startsAt: new Date(input.startsAt).toISOString(),
  });
});
test("cancel and delete both permanently remove the session through the same function", async () => {
  const cancel = await request("cancel");
  assert.equal(cancel.status, 204);
  assert.equal(await cancel.text(), "");
  assert.equal(calls.at(-1)!.p_details, null);
  const remove = await request("delete");
  assert.equal(remove.status, 204);
  assert.equal(await remove.text(), "");
  assert.equal(calls.at(-1)!.p_action, "delete");
});
test("non-host actions use the caller's real ID and return forbidden", async () => {
  for (const action of ["edit", "cancel", "delete"] as const) {
    assert.equal((await request(action, "other")).status, 403);
    assert.equal(calls.at(-1)!.p_actor_id, other);
  }
});
test("capacity, enrollment, missing session, migration, and DB failures are safely mapped", async () => {
  try {
    for (const [code, status] of [
      ["PT403", 403],
      ["PT404", 404],
      ["PT409", 409],
      ["PT410", 410],
      ["PT412", 409],
      ["22023", 400],
      ["23503", 409],
      ["PGRST202", 503],
      ["XX000", 500],
    ] as const) {
      failure = code;
      const response = await request("edit");
      assert.equal(response.status, status);
      const body = await response.json();
      assert(!body.error.includes("private"));
      if (code === "PGRST202")
        assert.equal(body.code, "SESSION_MANAGEMENT_SCHEMA_MISSING");
    }
  } finally {
    failure = "";
  }
});
test("an unconfirmed RPC response is not reported as a saved session", async () => {
  malformed = true;
  try {
    for (const action of ["edit", "cancel", "delete"] as const)
      assert.equal((await request(action)).status, 500);
  } finally {
    malformed = false;
  }
});
