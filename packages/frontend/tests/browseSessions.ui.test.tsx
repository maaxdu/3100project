import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "../src/App";

/*
 * UI tests for user story US-04/US-06:
 * "As a student, I want to find study sessions for my courses (by searching
 * and filtering) so that I can join a study group."
 *
 * The real App renders the navbar, filter sidebar and session cards. Only the
 * network (fetch) and Supabase Auth are faked, so no backend or account is used.
 */

const USER_ID = "11111111-1111-4111-8111-111111111111";
const CSC = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MATH = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

let authSession: Session | null;
vi.mock("../src/supabaseClient", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (callback: (e: string, s: Session | null) => void) => {
        queueMicrotask(() => callback("INITIAL_SESSION", authSession));
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
  },
}));

function studySession(
  id: string,
  courseID: string,
  title: string,
  isVirtual: boolean,
) {
  const [department, number] =
    courseID === CSC ? ["CSC", "202"] : ["MATH", "143"];
  return {
    id,
    courseID,
    title,
    topic: null,
    startsAt: inDays(2),
    isVirtual,
    maxSize: 5,
    course: { id: courseID, department, number },
    host: { name: "Alex P." },
    members: [{ count: 2 }],
  };
}

const requests: Request[] = [];
const responses: Record<string, unknown> = {
  "/api/sessions": [
    studySession("c1", CSC, "Recursion review", false),
    studySession("c2", CSC, "Trees and graphs", true),
    studySession("m1", MATH, "Series practice", true),
  ],
  "/api/courses/enrolled": [
    { course: { id: CSC, department: "CSC", number: "202" } },
    { course: { id: MATH, department: "MATH", number: "143" } },
  ],
  "/api/users": [
    {
      id: USER_ID,
      name: "Jordan Lee",
      year: null,
      avatarUrl: null,
      major: null,
      pronouns: null,
    },
  ],
  "/api/notifications": { notifications: [], unreadCount: 0 },
};

beforeEach(() => {
  authSession = {
    access_token: "test-access-token",
    user: { id: USER_ID, email: "student@example.test", user_metadata: {} },
  } as unknown as Session;
  requests.length = 0;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      requests.push(request);
      const path = new URL(request.url).pathname;
      if (!(path in responses)) return new Response(null, { status: 404 });
      return Response.json(responses[path]);
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const card = (title: string) => screen.queryByRole("heading", { name: title });
const resultCount = () =>
  screen.getByText(/session(s)? in \d course|No sessions found/);

describe("Browse sessions (US-04/US-06)", () => {
  test("a signed-in student sees upcoming sessions for their courses", async () => {
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Recursion review" }),
    ).toBeInTheDocument();
    expect(card("Trees and graphs")).toBeInTheDocument();
    expect(card("Series practice")).toBeInTheDocument();
    expect(resultCount()).toHaveTextContent("3 sessions in 2 courses");
    // Every API call carried the student's login token.
    expect(requests.length).toBeGreaterThan(0);
    for (const request of requests)
      expect(request.headers.get("Authorization")).toBe(
        "Bearer test-access-token",
      );
  });

  test("searching by topic shows only matching sessions, and a miss says so", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { name: "Recursion review" });

    const search = screen.getByRole("searchbox", {
      name: "Search topics or courses",
    });
    await user.type(search, "recursion");
    expect(card("Recursion review")).toBeInTheDocument();
    expect(card("Trees and graphs")).not.toBeInTheDocument();
    expect(card("Series practice")).not.toBeInTheDocument();
    expect(resultCount()).toHaveTextContent("1 session in 1 course");

    await user.clear(search);
    await user.type(search, "organic chemistry");
    expect(resultCount()).toHaveTextContent("No sessions found");
  });

  test("filtering by course and format narrows the results", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { name: "Recursion review" });
    const filters = screen.getByRole("complementary", {
      name: "Session filters",
    });

    await user.click(
      within(filters).getByRole("checkbox", { name: "MATH 143" }),
    );
    expect(card("Series practice")).not.toBeInTheDocument();
    expect(resultCount()).toHaveTextContent("2 sessions in 1 course");

    await user.click(within(filters).getByRole("button", { name: "Virtual" }));
    expect(card("Trees and graphs")).toBeInTheDocument();
    expect(card("Recursion review")).not.toBeInTheDocument();
    expect(resultCount()).toHaveTextContent("1 session in 1 course");
  });

  test("a signed-out visitor is asked to log in instead of seeing sessions", async () => {
    authSession = null;
    render(<App />);

    expect(await screen.findByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(card("Recursion review")).not.toBeInTheDocument();
    expect(
      requests.some((r) => new URL(r.url).pathname === "/api/sessions"),
    ).toBe(false);
  });
});
