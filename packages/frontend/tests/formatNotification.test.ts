import assert from "node:assert/strict";
import { test } from "node:test";
import { formatNotification } from "../src/utils/formatNotification.ts";
import type { UserNotification } from "../src/api/notifications.ts";

process.env.TZ = "America/Los_Angeles";
const base: UserNotification = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  type: "session_edited",
  message: "Legacy notice",
  read: false,
  createdAt: null,
  sessionID: null,
};
function edit(changes: unknown[], extra = {}) {
  return formatNotification({
    ...base,
    details: { sessionTitle: "Fixture session", changes, ...extra },
  });
}
test("schedule changes show old and new local times with their actual calendar dates", () => {
  const message = edit([
    {
      field: "startsAt",
      old: "2026-10-16T23:00:00Z",
      new: "2026-10-17T02:00:00Z",
    },
  ]);
  assert(
    message.startsWith(
      "Your session “Fixture session” had its date/time changed from ",
    ),
  );
  assert(message.includes("Oct 16, 2026"));
  assert(message.includes("4:00 PM PDT"));
  assert(message.includes("7:00 PM PDT"));
  assert(!message.includes("Oct 17"));
});
test("a DST time change is distinguishable even when the clock time is identical", () => {
  const message = edit([
    {
      field: "startsAt",
      old: "2026-11-01T08:30:00Z",
      new: "2026-11-01T09:30:00Z",
    },
  ]);
  assert(message.includes("1:30 AM PDT"));
  assert(message.includes("1:30 AM PST"));
});
test("location changes identify building and room and retain the old location", () => {
  const message = edit([
    {
      field: "location",
      old: "Library, Room 104",
      new: "Engineering, Room 202",
    },
  ]);
  assert(message.includes("changed to building Engineering, room 202"));
  assert(message.includes("previously building Library, room 104"));
});
test("multiple edits are grouped without losing any changed values", () => {
  const message = edit([
    { field: "maxSize", old: 4, new: 6 },
    { field: "description", old: "Bring a book", new: "Bring a laptop" },
  ]);
  assert.equal(message.split("Your session “Fixture session”").length, 2);
  assert(message.includes("\nGroup size changed from 4 to 6."));
  assert(
    message.includes(
      "Details changed from “Bring a book” to “Bring a laptop”.",
    ),
  );
});
test("a location and format switch describes the virtual destination once", () => {
  const message = edit(
    [
      { field: "isVirtual", old: false, new: true },
      { field: "location", old: "Library, Room 104", new: "Virtual" },
    ],
    { before: { isVirtual: false }, after: { isVirtual: true } },
  );
  assert(
    message.includes(
      "was changed from In Person at Library, Room 104 to Virtual",
    ),
  );
  assert(!message.includes("Format changed"));
});
test("renaming shows the old session name and new name", () => {
  assert.equal(
    edit([{ field: "title", old: "Fixture session", new: "New fixture" }]),
    "Your session “Fixture session” was renamed to “New fixture”.",
  );
});
test("cancellation and upcoming notices use the saved scheduled date, not creation time", () => {
  const details = {
    sessionTitle: "Fixture session",
    startsAt: "2026-10-17T02:00:00Z",
  };
  const cancelled = formatNotification({
    ...base,
    type: "session_cancelled",
    details,
  });
  assert(cancelled.includes("Oct 16, 2026"));
  assert(cancelled.includes("7:00 PM PDT was cancelled."));
  assert(
    formatNotification({ ...base, type: "session_upcoming", details }).includes(
      "7:00 PM PDT (within 24 hours).",
    ),
  );
});
test("missing old dates, legacy notices, and unusable metadata remain readable", () => {
  assert(
    edit([
      { field: "startsAt", old: null, new: "2026-10-17T02:00:00Z" },
    ]).includes("from an unspecified date/time to"),
  );
  assert.equal(formatNotification(base), "Legacy notice");
  assert.equal(
    formatNotification({
      ...base,
      details: {
        sessionTitle: "Fixture",
        changes: [{ field: "unknown", old: {}, new: {} }],
      },
    }),
    "Legacy notice",
  );
  assert.equal(
    formatNotification({
      ...base,
      type: "session_cancelled",
      details: { sessionTitle: "Fixture session", startsAt: null },
    }),
    "Your session “Fixture session” was cancelled.",
  );
});

test("virtual to in-person names the destination without duplicating the location", () => {
  const message = edit(
    [
      { field: "isVirtual", old: true, new: false },
      { field: "location", old: "Virtual", new: "DA LIBRARY, Fishbowl J" },
    ],
    {
      before: { isVirtual: true, location: "Virtual" },
      after: { isVirtual: false, location: "DA LIBRARY, Fishbowl J" },
    },
  );
  assert.equal(
    message,
    "Your session “Fixture session” was changed from Virtual to In Person at DA LIBRARY, Fishbowl J.",
  );
});
test("format-only changes still include the saved destination", () => {
  assert.equal(
    edit([{ field: "isVirtual", old: true, new: false }], {
      after: { location: "Library" },
    }),
    "Your session “Fixture session” was changed from Virtual to In Person at Library.",
  );
});
