import type { UserNotification } from "../api/notifications";

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function text(value: unknown) {
  return typeof value === "string"
    ? value.trim() || "not provided"
    : typeof value === "number" && Number.isFinite(value)
      ? String(value)
      : "not provided";
}
function time(value: unknown) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)))
    return "an unspecified date/time";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}
function location(value: unknown, virtual: unknown) {
  if (
    virtual === true ||
    (typeof value === "string" && value.trim().toLowerCase() === "virtual")
  )
    return "a virtual session";
  if (typeof value !== "string" || !value.trim())
    return "an unspecified location";
  const parts = value.match(/^(.*),\s*(?:Room|Rm\.?)\s+(.+)$/i);
  return parts
    ? `building ${parts[1].trim()}, room ${parts[2].trim()}`
    : value.trim();
}
const fields = new Set([
  "title",
  "course",
  "startsAt",
  "isVirtual",
  "location",
  "maxSize",
  "topic",
  "description",
]);

/** Uses saved change snapshots, not the current (possibly deleted) session. */
export function formatNotification(notification: UserNotification): string {
  const fallback = notification.message?.trim() || "New notification.";
  const details = record(notification.details);
  if (
    !details ||
    typeof details.sessionTitle !== "string" ||
    !details.sessionTitle.trim()
  )
    return fallback;
  const prefix = `Your session “${details.sessionTitle.trim()}”`;
  if (notification.type === "session_cancelled")
    return `${prefix}${details.startsAt ? ` on ${time(details.startsAt)}` : ""} was cancelled.`;
  if (notification.type === "session_upcoming")
    return `${prefix} starts on ${time(details.startsAt)} (within 24 hours).`;
  if (notification.type !== "session_edited" || !Array.isArray(details.changes))
    return fallback;
  const changes = details.changes
    .map(record)
    .filter(
      (change): change is Record<string, unknown> =>
        !!change &&
        typeof change.field === "string" &&
        fields.has(change.field) &&
        [change.old, change.new].every(
          (value) =>
            value === null ||
            ["string", "number", "boolean"].includes(typeof value),
        ),
    );
  // A format switch normally also changes location; describe the destination once.
  const display = changes.filter(
    (change) =>
      change.field !== "location" ||
      !changes.some((item) => item.field === "isVirtual"),
  );
  if (!display.length) return fallback;
  const before = record(details.before),
    after = record(details.after);
  function formatPlace(virtual: unknown, place: unknown) {
    if (virtual === true) return "Virtual";
    if (virtual === false)
      return typeof place === "string" &&
        place.trim() &&
        place.trim().toLowerCase() !== "virtual"
        ? `In Person at ${place.trim()}`
        : "In Person";
    return "an unspecified format";
  }
  const locationChange = changes.find((item) => item.field === "location");
  function describe(change: Record<string, unknown>, single: boolean) {
    const oldValue = text(change.old),
      newValue = text(change.new);
    switch (change.field) {
      case "startsAt":
        return `${single ? "had its date/time changed" : "Date/time changed"} from ${time(change.old)} to ${time(change.new)}`;
      case "location":
        return `${single ? "had its location changed" : "Location changed"} to ${location(change.new, after?.isVirtual)} (previously ${location(change.old, before?.isVirtual)})`;
      case "title":
        return `${single ? "was renamed" : "Title changed"} to “${newValue}”${single ? "" : ` (previously “${oldValue}”)`}`;
      case "isVirtual":
        return `${single ? "was changed" : "Format changed"} from ${formatPlace(change.old, before?.location ?? locationChange?.old)} to ${formatPlace(change.new, after?.location ?? locationChange?.new)}`;
      case "course":
        return `${single ? "changed courses" : "Course changed"} from ${oldValue} to ${newValue}`;
      case "maxSize":
        return `${single ? "had its group size changed" : "Group size changed"} from ${oldValue} to ${newValue}`;
      case "topic":
        return `${single ? "had its topic changed" : "Topic changed"} from “${oldValue}” to “${newValue}”`;
      default:
        return `${single ? "had its details changed" : "Details changed"} from “${oldValue}” to “${newValue}”`;
    }
  }
  return display.length === 1
    ? `${prefix} ${describe(display[0], true)}.`
    : `${prefix} was updated:\n${display.map((change) => `${describe(change, false)}.`).join("\n")}`;
}
