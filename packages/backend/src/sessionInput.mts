export type CreateSessionInput = {
  courseID: string;
  title: string;
  startsAt: string;
  isVirtual: boolean;
  maxSize: number;
  location: string | null;
  description: string | null;
  topic: string | null;
};

export const MAX_TITLE_LENGTH = 100;

type Result =
  { data: CreateSessionInput; error?: never } | { data?: never; error: string };
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Require an explicit timezone and reject JS's normalization of dates like Feb 30.
function normalizeStartsAt(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parts = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/,
  );
  if (!parts) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const offsetHours = Number(parts[10] ?? 0);
  const offsetMinutes = Number(parts[11] ?? 0);
  if (offsetHours > 23 || offsetMinutes > 59) return null;
  const offset =
    (offsetHours * 60 + offsetMinutes) * (parts[9] === "-" ? -1 : 1);
  const local = new Date(date.getTime() + offset * 60000);
  if (
    local.getUTCFullYear() !== Number(parts[1]) ||
    local.getUTCMonth() + 1 !== Number(parts[2]) ||
    local.getUTCDate() !== Number(parts[3]) ||
    local.getUTCHours() !== Number(parts[4]) ||
    local.getUTCMinutes() !== Number(parts[5]) ||
    local.getUTCSeconds() !== Number(parts[6] ?? 0)
  )
    return null;
  return date.toISOString();
}

export function parseSessionInput(body: unknown, now = Date.now()): Result {
  if (!body || typeof body !== "object" || Array.isArray(body))
    return { error: "Provide a JSON session object." };
  const fields = body as Record<string, unknown>;
  const allowed = new Set([
    "courseID",
    "title",
    "startsAt",
    "isVirtual",
    "maxSize",
    "location",
    "description",
    "topic",
  ]);
  if (Object.keys(fields).some((field) => !allowed.has(field)))
    return { error: "The session contains unsupported fields." };
  if (typeof fields.courseID !== "string" || !uuidPattern.test(fields.courseID))
    return { error: "Choose a valid database course ID." };
  const title = typeof fields.title === "string" ? fields.title.trim() : "";
  if (!title) return { error: "A session title is required." };
  if (title.length > MAX_TITLE_LENGTH)
    return {
      error: `Session titles can be at most ${MAX_TITLE_LENGTH} characters.`,
    };
  if (typeof fields.isVirtual !== "boolean")
    return { error: "Specify whether the session is virtual." };
  if (
    typeof fields.maxSize !== "number" ||
    !Number.isInteger(fields.maxSize) ||
    fields.maxSize < 2 ||
    fields.maxSize > 32767
  )
    return {
      error:
        "Group size must be a whole number from 2 to 32767, including the host.",
    };
  for (const field of ["location", "description", "topic"]) {
    if (
      fields[field] !== undefined &&
      fields[field] !== null &&
      typeof fields[field] !== "string"
    )
      return { error: `${field} must be text or null.` };
  }
  const text = (field: string) =>
    typeof fields[field] === "string" ? fields[field].trim() || null : null;
  const location = text("location");
  if (!fields.isVirtual && !location)
    return { error: "A location is required for an in-person session." };
  const startsAt = normalizeStartsAt(fields.startsAt);
  if (!startsAt || Date.parse(startsAt) <= now)
    return {
      error: "Choose a valid future start time with an explicit timezone.",
    };
  return {
    data: {
      courseID: fields.courseID.toLowerCase(),
      title,
      startsAt,
      isVirtual: fields.isVirtual,
      maxSize: fields.maxSize,
      location,
      description: text("description"),
      topic: text("topic"),
    },
  };
}
