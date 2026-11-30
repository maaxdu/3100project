import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";

process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";
const userID = "11111111-1111-4111-8111-111111111111";
const course = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  department: "CSC",
  number: "202",
};
let rows: unknown[] = [{ course }];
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
      if (request.headers.get("authorization") !== "Bearer valid")
        return Response.json(
          { code: "bad_jwt", message: "private auth error" },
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
    assert.equal(url.pathname, "/rest/v1/userCourse");
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    assert.equal(
      url.searchParams.get("select"),
      "course:courseID(id,department,number)",
    );
    assert.equal(url.searchParams.get("userID"), `eq.${userID}`);
    assert.equal(url.searchParams.size, 2);
    return databaseFailure
      ? Response.json(
          { message: "private database error", code: "XX000" },
          { status: 400 },
        )
      : Response.json(rows);
  },
);
const { server } = await import("../src/server.mjs");
if (!server.listening) await once(server, "listening");
const address = server.address();
assert(address && typeof address !== "string");
const url = `http://127.0.0.1:${address.port}/api/courses/enrolled`;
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

test("course reads require a verified token", async () => {
  for (const token of [null, "invalid"])
    assert.equal((await get(token)).status, 401);
  assert.equal(databaseCalls, 0);
});
test("enrollment lookup uses only the verified user ID and real course UUIDs", async () => {
  const response = await get("valid", "?userID=another-user&select=*");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), [{ course }]);
});
test("an account with no enrollment gets an empty list, never mock courses", async () => {
  rows = [];
  assert.deepEqual(await (await get()).json(), []);
});
test("enrollment errors do not disclose database details", async () => {
  databaseFailure = true;
  const response = await get();
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    error: "Unable to fetch your enrolled courses.",
  });
});
