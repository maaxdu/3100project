import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { once } from "node:events";

process.env.SUPABASE_URL = "https://test-project.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.PORT = "0";
const userID = "11111111-1111-4111-8111-111111111111";
const otherUserID = "22222222-2222-4222-8222-222222222222";
const courses = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    department: "CSC",
    number: "202",
    title: "Fixture course title",
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    department: "MATH",
    number: "143",
    title: null,
  },
  {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    department: "NEW",
    number: "101A",
  },
];
const stored = new Map<string, { userID: string; courseID: string }>();
let calls = 0;
let catalogCalls = 0;
let failure: string | null = null;
let emptyCatalog = false;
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
      if (!["Bearer valid", "Bearer other"].includes(token ?? ""))
        return Response.json(
          { code: "bad_jwt", message: "private details" },
          { status: 401 },
        );
      return Response.json({
        id: token === "Bearer other" ? otherUserID : userID,
        aud: "authenticated",
        role: "authenticated",
      });
    }
    calls++;
    assert.equal(
      request.headers.get("authorization"),
      "Bearer test-service-key",
    );
    if (url.pathname === "/rest/v1/course") {
      catalogCalls++;
      assert.equal(request.method, "GET");
      assert.equal(
        url.searchParams.get("select"),
        "id,department,number,title",
      );
      assert.equal(url.searchParams.get("order"), "id.asc");
      assert(request.headers.get("prefer")?.includes("count=exact"));
      if (failure)
        return Response.json(
          { code: failure, message: "private details" },
          { status: 400 },
        );
      const rows = emptyCatalog ? [] : courses;
      const start = Number(url.searchParams.get("offset"));
      const page = rows.slice(start, start + 2); // Simulate a lower server row limit.
      return Response.json(page, {
        headers: {
          "content-range": page.length
            ? `${start}-${start + page.length - 1}/${rows.length}`
            : `*/${rows.length}`,
        },
      });
    }
    assert.equal(url.pathname, "/rest/v1/userCourse");
    if (request.method === "DELETE") {
      const userFilter = url.searchParams.get("userID");
      const courseFilter = url.searchParams.get("courseID");
      assert([`eq.${userID}`, `eq.${otherUserID}`].includes(userFilter ?? ""));
      assert(courseFilter?.startsWith("eq."));
      assert.equal(url.searchParams.size, 2);
      if (failure)
        return Response.json(
          { code: failure, message: "private database details" },
          { status: 400 },
        );
      stored.delete(`${userFilter!.slice(3)}/${courseFilter!.slice(3)}`);
      return new Response(null, { status: 204 });
    }
    assert.equal(request.method, "POST");
    assert.equal(url.searchParams.get("on_conflict"), "userID,courseID");
    assert(
      request.headers.get("prefer")?.includes("resolution=ignore-duplicates"),
    );
    const rows: { userID: string; courseID: string }[] = await request.json();
    assert(rows.every((row) => [userID, otherUserID].includes(row.userID)));
    if (
      failure ||
      rows.some((row) => !courses.some((course) => course.id === row.courseID))
    )
      return Response.json(
        { code: failure ?? "23503", message: "private database details" },
        { status: 400 },
      );
    rows.forEach((row) => stored.set(`${row.userID}/${row.courseID}`, row));
    return new Response(null, { status: 201 });
  },
);
const { server } = await import("../src/server.mjs");
if (!server.listening) await once(server, "listening");
const address = server.address();
assert(address && typeof address !== "string");
const base = `http://127.0.0.1:${address.port}`;
after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  mock.restoreAll();
});
function enroll(body: unknown, token: string | null = "valid") {
  return fetch(base + "/api/courses/enrolled", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}
test("catalog and enrollment writes require authentication", async () => {
  const before = calls;
  for (const token of [null, "invalid"]) {
    assert.equal(
      (
        await fetch(base + "/api/courses", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
      ).status,
      401,
    );
    assert.equal(
      (await enroll({ courseIDs: [courses[0].id] }, token)).status,
      401,
    );
  }
  assert.equal(calls, before);
});
test("catalog pagination returns every database course even with a lower row limit", async () => {
  const before = catalogCalls;
  const response = await fetch(base + "/api/courses", {
    headers: { Authorization: "Bearer valid" },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), courses);
  assert.equal(catalogCalls - before, 2);
});
test("invalid enrollment payloads and identity overrides never reach the DB", async () => {
  const before = calls;
  for (const body of [
    null,
    [],
    {},
    { courseIDs: [] },
    { courseIDs: "CSC 202" },
    { courseIDs: [null] },
    { courseIDs: ["course-csc-202"] },
    { courseIDs: [courses[0].id], userID: otherUserID },
    { courseIDs: [courses[0].id], courses: [] },
  ])
    assert.equal((await enroll(body)).status, 400);
  assert.equal(calls, before);
});
test("saving courses uses the verified user ID and composite-key idempotency", async () => {
  const input = {
    courseIDs: [courses[0].id.toUpperCase(), courses[0].id, courses[1].id],
  };
  const response = await enroll(input);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    courseIDs: [courses[0].id, courses[1].id],
  });
  await Promise.all([enroll(input), enroll(input)]);
  assert.equal(stored.size, 2);
  const other = await enroll({ courseIDs: [courses[0].id] }, "other");
  assert.equal(other.status, 200);
  assert.equal(stored.size, 3);
  assert(stored.has(`${otherUserID}/${courses[0].id}`));
});
test("a missing course rejects the entire batch without partial enrollment", async () => {
  const before = stored.size;
  const response = await enroll({
    courseIDs: [courses[2].id, "dddddddd-dddd-4ddd-8ddd-dddddddddddd"],
  });
  assert.equal(response.status, 409);
  assert.equal(stored.size, before);
  assert(!(await response.text()).includes("private"));
});
test("empty catalogs and catalog/write errors are safe", async () => {
  emptyCatalog = true;
  assert.deepEqual(
    await (
      await fetch(base + "/api/courses", {
        headers: { Authorization: "Bearer valid" },
      })
    ).json(),
    [],
  );
  failure = "XX000";
  const response = await enroll({ courseIDs: [courses[0].id] });
  assert.equal(response.status, 500);
  assert(!(await response.text()).includes("private"));
  assert.equal(
    (
      await fetch(base + "/api/courses", {
        headers: { Authorization: "Bearer valid" },
      })
    ).status,
    500,
  );
});

function unenroll(
  courseID: string,
  token: string | null = "valid",
  body?: unknown,
) {
  return fetch(`${base}/api/courses/enrolled/${courseID}`, {
    method: "DELETE",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
test("removing courses requires Auth and rejects invalid IDs and identity overrides", async () => {
  failure = null;
  const before = calls;
  for (const token of [null, "invalid"])
    assert.equal((await unenroll(courses[0].id, token)).status, 401);
  assert.equal((await unenroll("course-csc-202")).status, 400);
  for (const body of [
    { userID: otherUserID },
    { courseID: courses[1].id },
    [],
    "invalid",
  ])
    assert.equal((await unenroll(courses[0].id, "valid", body)).status, 400);
  assert.equal(calls, before);
});
test("removing enrollment preserves other users and courses and supports retries", async () => {
  const response = await unenroll(
    courses[0].id.toUpperCase() + `?userID=${otherUserID}`,
  );
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert(!stored.has(`${userID}/${courses[0].id}`));
  assert(stored.has(`${otherUserID}/${courses[0].id}`));
  assert(stored.has(`${userID}/${courses[1].id}`));
  assert.equal((await unenroll(courses[0].id)).status, 204);
  assert.equal(
    (await unenroll("dddddddd-dddd-4ddd-8ddd-dddddddddddd")).status,
    204,
  );
});
test("failed removal keeps enrollment and returns a safe error", async () => {
  failure = "XX000";
  try {
    const response = await unenroll(courses[1].id);
    assert.equal(response.status, 500);
    assert(!(await response.text()).includes("private"));
    assert(stored.has(`${userID}/${courses[1].id}`));
  } finally {
    failure = null;
  }
});
