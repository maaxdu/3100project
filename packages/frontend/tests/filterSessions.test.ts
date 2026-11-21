import { describe, expect, test } from "vitest";
import { filterSessions } from "../src/utils/filterSessions";
import type { Course } from "../src/data/courses";
import type { SessionSummary } from "../src/types/sessionSummary";

// Unit tests for the Browse page's search and filter rule. Fixed "now" keeps
// the date filters deterministic.
const NOW = new Date(2026, 10, 18, 12, 0); // Wed Nov 18 2026, noon local time
const courses: Course[] = [
  { id: "csc", code: "CSC 202", subject: "CSC", number: "202" },
  { id: "math", code: "MATH 143", subject: "MATH", number: "143" },
];
function session(
  id: string,
  courseId: string,
  topic: string,
  startsAt: Date | null,
  format: SessionSummary["format"] = "In person",
): SessionSummary {
  return {
    id,
    courseId,
    course: courseId === "csc" ? "CSC 202" : "MATH 143",
    topic,
    startsAt: startsAt?.toISOString() ?? null,
    format,
    host: "Host",
    going: 1,
    capacity: 4,
  };
}
const sessions = [
  session("today", "csc", "Recursion review", new Date(2026, 10, 18, 19, 0)),
  session(
    "week",
    "math",
    "Series practice",
    new Date(2026, 10, 21, 15, 0),
    "Virtual",
  ),
  session("later", "csc", "Trees and graphs", new Date(2026, 11, 2, 18, 0)),
  session("past", "csc", "Old review", new Date(2026, 10, 17, 18, 0)),
  session("unscheduled", "math", "Anytime help", null),
];
const allFilters = {
  searchQuery: "",
  courseIds: ["csc", "math"],
  when: "any" as const,
  format: "both" as const,
};
const ids = (filters: Partial<typeof allFilters> | Record<string, unknown>) =>
  filterSessions(sessions, courses, { ...allFilters, ...filters }, NOW).map(
    (s) => s.id,
  );

describe("filterSessions", () => {
  test("search matches topic or course code, ignoring case and spaces", () => {
    expect(ids({ searchQuery: "  RECURSION " })).toEqual(["today"]);
    expect(ids({ searchQuery: "math 143" })).toEqual(["week"]);
    expect(ids({ searchQuery: "no such topic" })).toEqual([]);
  });

  test("only sessions for the selected courses are shown", () => {
    expect(ids({ courseIds: ["math"] })).toEqual(["week"]);
    expect(ids({ courseIds: [] })).toEqual(["today", "week", "later"]);
  });

  test("'any time' hides past and unscheduled sessions", () => {
    expect(ids({})).toEqual(["today", "week", "later"]);
  });

  test("'today' keeps today only; 'this week' keeps the Sunday–Saturday calendar week", () => {
    expect(ids({ when: "today" })).toEqual(["today"]);
    expect(ids({ when: "week" })).toEqual(["today", "week", "past"]);
  });

  test("format filter keeps only virtual or in-person sessions", () => {
    expect(ids({ format: "Virtual" })).toEqual(["week"]);
    expect(ids({ format: "In person" })).toEqual(["today", "later"]);
  });
});
