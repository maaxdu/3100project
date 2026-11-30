import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSessionInput } from "../src/utils/sessionInput.ts";

const course = {
  id: "11111111-1111-4111-8111-111111111111",
  subject: "CS",
  number: "3100",
  code: "CS 3100",
};
const draft = {
  courseId: course.id,
  topic: "Study",
  date: "2030-12-01",
  time: "12:00",
  format: "In person" as const,
  building: "DA LIBRARY",
  room: "",
  capacity: "4",
  details: "",
};
const now = new Date("2030-01-01T00:00:00Z");
test("in-person sessions accept a location without a room", () => {
  assert.equal(buildSessionInput(draft, [course], now).location, "DA LIBRARY");
});
test("meeting spots and explicit room labels are preserved without an added Room prefix", () => {
  for (const room of ["Fishbowl J", "Room 104", "Lobby"]) {
    assert.equal(
      buildSessionInput({ ...draft, room }, [course], now).location,
      `DA LIBRARY, ${room}`,
    );
  }
});
test("a meeting spot does not replace the required primary location", () => {
  assert.throws(
    () =>
      buildSessionInput(
        { ...draft, building: " ", room: "Lobby" },
        [course],
        now,
      ),
    /building or location/,
  );
});
test("virtual sessions ignore hidden location fields", () => {
  assert.equal(
    buildSessionInput(
      { ...draft, format: "Virtual", room: "Lobby" },
      [course],
      now,
    ).location,
    "Virtual",
  );
});
