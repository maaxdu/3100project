import type { Session as AuthSession } from "@supabase/supabase-js";

async function throwIfSchemaMissing(response: Response) {
  if (response.status !== 503) return;
  const failure: unknown = await response.json().catch(() => null);
  if (
    failure &&
    typeof failure === "object" &&
    "code" in failure &&
    failure.code === "SESSION_SCHEMA_MISSING"
  )
    throw new Error(
      "Session scheduling is not configured yet. Apply the session database migration.",
    );
}

// Read rows can include legacy NULL fields; creation keeps its stricter contract.
export type BrowseStudySession = {
  id: string;
  courseID: string | null;
  title: string | null;
  topic: string | null;
  startsAt: string | null;
  isVirtual: boolean | null;
  maxSize: number | null;
  course: {
    id: string;
    department: string | null;
    number: string | null;
  } | null;
  host: { name: string | null } | null;
  members: { count: number }[];
};

function isBrowseStudySession(value: unknown): value is BrowseStudySession {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  const nullableText = (value: unknown) =>
    value === null || typeof value === "string";
  const course = row.course as Record<string, unknown> | null;
  const host = row.host as Record<string, unknown> | null;
  return (
    typeof row.id === "string" &&
    ["courseID", "title", "topic", "startsAt"].every((key) =>
      nullableText(row[key]),
    ) &&
    (row.startsAt === null ||
      Number.isFinite(Date.parse(row.startsAt as string))) &&
    (row.isVirtual === null || typeof row.isVirtual === "boolean") &&
    (row.maxSize === null ||
      (Number.isInteger(row.maxSize) && Number(row.maxSize) >= 0)) &&
    (course === null ||
      (typeof course === "object" &&
        typeof course?.id === "string" &&
        nullableText(course.department) &&
        nullableText(course.number) &&
        course.id === row.courseID)) &&
    (host === null || (typeof host === "object" && nullableText(host?.name))) &&
    Array.isArray(row.members) &&
    row.members.length === 1 &&
    row.members.every((member: unknown) => {
      if (!member || typeof member !== "object") return false;
      const count = (member as Record<string, unknown>).count;
      return Number.isInteger(count) && Number(count) >= 0;
    })
  );
}

/** Reads through Express using a real Supabase Auth session, never demo credentials. */
export async function fetchStudySessions(
  session: Pick<AuthSession, "access_token" | "user"> | null,
  signal?: AbortSignal,
): Promise<BrowseStudySession[]> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in with Supabase before browsing sessions.");
  const baseUrl = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/api/sessions`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    await throwIfSchemaMissing(response);
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : "Unable to load study sessions. Please try again later.",
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows.every(isBrowseStudySession))
    throw new Error("The server returned invalid study session data.");
  return rows;
}

export type CreateStudySessionInput = {
  courseID: string;
  title: string;
  startsAt: string;
  isVirtual: boolean;
  maxSize: number;
  location?: string | null;
  description?: string | null;
  topic?: string | null;
};

// Separate from the local demo model: database courses and users use UUIDs.
export type StudySession = {
  id: string;
  creatorID: string;
  courseID: string;
  title: string;
  startsAt: string;
  isVirtual: boolean;
  maxSize: number;
  location: string;
  description: string | null;
  topic: string | null;
  status: string;
  createdAt: string | null;
};

function isStudySession(value: unknown): value is StudySession {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    [
      "id",
      "creatorID",
      "courseID",
      "title",
      "startsAt",
      "location",
      "status",
    ].every((field) => typeof row[field] === "string") &&
    Number.isFinite(Date.parse(row.startsAt as string)) &&
    typeof row.isVirtual === "boolean" &&
    typeof row.maxSize === "number" &&
    Number.isInteger(row.maxSize) &&
    row.maxSize >= 2 &&
    row.maxSize <= 32767 &&
    ["description", "topic"].every(
      (field) => row[field] === null || typeof row[field] === "string",
    ) &&
    (row.createdAt === null ||
      (typeof row.createdAt === "string" &&
        Number.isFinite(Date.parse(row.createdAt))))
  );
}

/** Uses Express, not direct database access. Requires a saved profile and enrollment. */
export async function createStudySession(
  session: Pick<AuthSession, "access_token" | "user"> | null,
  input: CreateStudySessionInput,
): Promise<StudySession> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before creating a session.");
  const baseUrl = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/api/sessions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      courseID: input.courseID,
      title: input.title,
      startsAt: input.startsAt,
      isVirtual: input.isVirtual,
      maxSize: input.maxSize,
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.topic !== undefined ? { topic: input.topic } : {}),
    }),
  });
  if (!response.ok) {
    await throwIfSchemaMissing(response);
    const messages: Record<number, string> = {
      400: "Check the course, title, future start time, location, and group size.",
      401: "Your session has expired. Please sign in again.",
      403: "You must be enrolled in this course to create a session.",
      404: "Course not found.",
      409: "Save your profile and check your course enrollment before trying again.",
      503: "Session creation is temporarily unavailable.",
    };
    throw new Error(
      messages[response.status] ??
        "Unable to create your session. Please try again.",
    );
  }
  const created: unknown = await response.json();
  if (
    !isStudySession(created) ||
    created.creatorID.toLowerCase() !== session.user.id.toLowerCase() ||
    created.courseID.toLowerCase() !== input.courseID.toLowerCase()
  )
    throw new Error("The server returned an invalid session.");
  return created;
}
