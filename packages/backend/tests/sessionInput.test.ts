import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSessionInput } from "../src/sessionInput.mjs";

// Unit tests for the session-creation validation rule. No server or database.
const NOW = Date.parse("2026-11-20T12:00:00Z");
const valid = {
  courseID: "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA",
  title: "  Recursion review  ",
  startsAt: "2026-12-01T19:00:00-08:00",
  isVirtual: false,
  maxSize: 5,
  location: "Kennedy Library, Rm 202",
  description: "   ",
  topic: "Linked lists",
};

test("TDD: titles longer than 100 characters are rejected", () => {
  const result = parseSessionInput({ ...valid, title: "a".repeat(101) }, NOW);
  assert.equal(result.error, "Session titles can be at most 100 characters.");
});

test("TDD: a title of exactly 100 characters is accepted", () => {
  const result = parseSessionInput({ ...valid, title: "a".repeat(100) }, NOW);
  assert.equal(result.error, undefined);
  assert.equal(result.data?.title.length, 100);
});

test("valid input is normalized for the database", () => {
  assert.deepEqual(parseSessionInput(valid, NOW), {
    data: {
      courseID: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      title: "Recursion review",
      startsAt: "2026-12-02T03:00:00.000Z",
      isVirtual: false,
      maxSize: 5,
      location: "Kennedy Library, Rm 202",
      description: null,
      topic: "Linked lists",
    },
  });
});

test("unknown fields are rejected so callers cannot set the host", () => {
  const result = parseSessionInput({ ...valid, creatorID: "someone" }, NOW);
  assert.equal(result.error, "The session contains unsupported fields.");
});

test("group size must be a whole number from 2 to 32767", () => {
  for (const maxSize of [2, 32767])
    assert.equal(
      parseSessionInput({ ...valid, maxSize }, NOW).error,
      undefined,
    );
  for (const maxSize of [1, 32768, 2.5, "5"])
    assert.match(
      parseSessionInput({ ...valid, maxSize }, NOW).error ?? "",
      /^Group size must be a whole number/,
    );
});

test("start times must be real, in the future, and include a timezone", () => {
  for (const startsAt of [
    "2026-11-20T11:59:00Z",
    "2026-12-01T19:00:00",
    "2027-02-30T19:00:00Z",
  ])
    assert.equal(
      parseSessionInput({ ...valid, startsAt }, NOW).error,
      "Choose a valid future start time with an explicit timezone.",
      startsAt,
    );
});

test("in-person sessions need a location but virtual sessions do not", () => {
  assert.equal(
    parseSessionInput({ ...valid, location: "  " }, NOW).error,
    "A location is required for an in-person session.",
  );
  const virtual = parseSessionInput(
    { ...valid, isVirtual: true, location: null },
    NOW,
  );
  assert.equal(virtual.error, undefined);
  assert.equal(virtual.data?.location, null);
});
