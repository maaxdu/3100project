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

export type SessionPerson = {
  enrollments: {
    course: { department: string | null; number: string | null } | null;
  }[];
  id: string;
  name: string | null;
  year: string | null;
  major: string | null;
  pronouns: string | null;
};

export type StudySessionDetails = Omit<
  BrowseStudySession,
  "members" | "host"
> & {
  creatorID: string | null;
  description: string | null;
  location: string | null;
  status: string | null;
  host: SessionPerson | null;
  members: {
    userID: string;
    joinedAt: string | null;
    profile: SessionPerson | null;
  }[];
};

function isSessionPerson(value: unknown): value is SessionPerson {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    Array.isArray(row.enrollments) &&
    row.enrollments.every((enrollment: unknown) => {
      if (
        !enrollment ||
        typeof enrollment !== "object" ||
        !("course" in enrollment)
      )
        return false;
      const course = enrollment.course;
      return (
        course === null ||
        (typeof course === "object" &&
          ["department", "number"].every((key) => {
            const value = (course as Record<string, unknown>)[key];
            return value === null || typeof value === "string";
          }))
      );
    }) &&
    ["name", "year", "major", "pronouns"].every(
      (key) => row[key] === null || typeof row[key] === "string",
    )
  );
}

function isSessionDetails(value: unknown): value is StudySessionDetails {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  if (
    !["creatorID", "description", "location", "status"].every(
      (key) => row[key] === null || typeof row[key] === "string",
    ) ||
    !(
      row.host === null ||
      (isSessionPerson(row.host) && row.host.id === row.creatorID)
    ) ||
    !Array.isArray(row.members)
  )
    return false;
  const ids = new Set<string>();
  for (const item of row.members) {
    if (!item || typeof item !== "object") return false;
    const member = item as Record<string, unknown>;
    if (
      typeof member.userID !== "string" ||
      ids.has(member.userID) ||
      !(
        member.joinedAt === null ||
        (typeof member.joinedAt === "string" &&
          Number.isFinite(Date.parse(member.joinedAt)))
      ) ||
      !(
        member.profile === null ||
        (isSessionPerson(member.profile) && member.profile.id === member.userID)
      )
    )
      return false;
    ids.add(member.userID);
  }
  // Reuse the feed's validation for common nullable fields and course identity.
  return isBrowseStudySession({ ...row, members: [{ count: ids.size }] });
}

export async function fetchStudySession(
  session: Pick<AuthSession, "access_token"> & {
    user: Pick<AuthSession["user"], "id">;
  },
  id: string,
  signal?: AbortSignal,
): Promise<StudySessionDetails | null> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before viewing this session.");
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    return null;
  const baseUrl = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(
    `${baseUrl}/api/sessions/${encodeURIComponent(id)}`,
    {
      headers: { Authorization: `Bearer ${session.access_token}` },
      signal,
      cache: "no-store",
    },
  );
  if (response.status === 404) return null;
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : "Unable to load session details. Please try again.",
    );
  const result: unknown = await response.json();
  if (!isSessionDetails(result) || result.id.toLowerCase() !== id.toLowerCase())
    throw new Error("The server returned invalid session details.");
  return result;
}

export async function updateSessionMembership(
  session: Pick<AuthSession, "access_token"> & {
    user: Pick<AuthSession["user"], "id">;
  },
  id: string,
  action: "join" | "leave",
): Promise<void> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before joining or leaving a session.");
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new Error("Invalid session ID.");
  const baseUrl = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(
    `${baseUrl}/api/sessions/${encodeURIComponent(id)}/membership`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action }),
    },
  );
  if (!response.ok) {
    const error: unknown = await response.json().catch(() => null);
    const code =
      error && typeof error === "object" && "code" in error ? error.code : null;
    if (code === "MEMBERSHIP_SCHEMA_MISSING")
      throw new Error(
        "Membership changes are not configured yet. Apply the membership database migration.",
      );
    if (code === "SESSION_FULL")
      throw new Error(
        "This session is full. Refresh to see the latest attendance.",
      );
    if (code === "SESSION_CLOSED")
      throw new Error("This session is no longer available to join.");
    const messages: Record<number, string> = {
      401: "Your session has expired. Please sign in again.",
      403: "You cannot leave a session you are hosting.",
      404: "Session not found.",
      409: "Your profile or session changed. Save your profile and refresh before trying again.",
    };
    throw new Error(
      messages[response.status] ??
        "Unable to update your membership. Please try again.",
    );
  }
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("joined" in result) ||
    result.joined !== (action === "join") ||
    !("memberCount" in result) ||
    !Number.isInteger(result.memberCount) ||
    Number(result.memberCount) < 0
  )
    throw new Error(
      "Membership may have changed. Refresh to confirm the latest status.",
    );
}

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

export async function fetchMyStudySessions(
  session: Pick<AuthSession, "access_token"> & {
    user: Pick<AuthSession["user"], "id">;
  },
  signal?: AbortSignal,
): Promise<BrowseStudySession[]> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before viewing your sessions.");
  const baseUrl = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/api/sessions/mine`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : "Unable to load your study sessions. Please try again.",
    );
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

export async function manageStudySession(
  session: Pick<AuthSession, "access_token" | "user">,
  id: string,
  action: "edit" | "cancel" | "delete",
  input?: CreateStudySessionInput,
): Promise<void> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before managing a session.");
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    throw new Error("Invalid session ID.");
  if (action === "edit" && !input) throw new Error("Provide session details.");
  const base = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(
    `${base}/api/sessions/${encodeURIComponent(id)}${action === "cancel" ? "/cancel" : ""}`,
    {
      method:
        action === "edit" ? "PUT" : action === "delete" ? "DELETE" : "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(action === "edit" ? { "Content-Type": "application/json" } : {}),
      },
      ...(action === "edit" ? { body: JSON.stringify(input) } : {}),
    },
  );
  if (!response.ok) {
    const failure: unknown = await response.json().catch(() => null);
    if (
      failure &&
      typeof failure === "object" &&
      "code" in failure &&
      failure.code === "SESSION_MANAGEMENT_SCHEMA_MISSING"
    )
      throw new Error(
        "Session management is not configured yet. Apply the session management migration.",
      );
    const messages: Record<number, string> = {
      400: "Check your session details and future start time.",
      401: "Your session has expired. Please sign in again.",
      403: "Only the host can manage this session.",
      404: "Session not found. It may have been deleted.",
      410: "This session has already started and can no longer be edited or cancelled.",
      409: "Check course enrollment and make sure group size is at least the current attendance. Refresh before retrying.",
    };
    throw new Error(
      messages[response.status] ??
        "Unable to save the session change. Please try again.",
    );
  }
  if (action !== "edit") {
    if (response.status !== 204)
      throw new Error("Refresh to confirm whether the session was deleted.");
    return;
  }
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("id" in result) ||
    result.id !== id ||
    !("status" in result) ||
    !(result.status === null || typeof result.status === "string")
  )
    throw new Error("Refresh to confirm the session change.");
}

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
