import type { Session } from "@supabase/supabase-js";
import type { Course } from "../data/courses";

type AuthIdentity = Pick<Session, "access_token"> & {
  user: Pick<Session["user"], "id">;
};
function apiBaseUrl() {
  return (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
}

export async function fetchCourseCatalog(
  session: AuthIdentity | null,
  signal?: AbortSignal,
): Promise<Course[]> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before loading courses.");
  const response = await fetch(`${apiBaseUrl()}/api/courses`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    signal,
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : "Unable to load the course catalog. Please try again.",
    );
  const rows: unknown = await response.json();
  if (!Array.isArray(rows))
    throw new Error("The server returned invalid course data.");
  return parseCourses(rows);
}

export async function enrollInCourses(
  session: AuthIdentity | null,
  courseIDs: string[],
): Promise<void> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before saving courses.");
  const requested = [...new Set(courseIDs.map((id) => id.toLowerCase()))];
  if (!requested.length) throw new Error("Select at least one course.");
  const response = await fetch(`${apiBaseUrl()}/api/courses/enrolled`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ courseIDs: requested }),
  });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : response.status === 409
          ? "Save your profile and select existing courses before trying again."
          : "Unable to save your enrolled courses. Please try again.",
    );
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("courseIDs" in result) ||
    !Array.isArray(result.courseIDs) ||
    result.courseIDs.length !== requested.length ||
    new Set(result.courseIDs).size !== requested.length ||
    !result.courseIDs.every(
      (id: unknown) => typeof id === "string" && requested.includes(id),
    )
  )
    throw new Error(
      "The server returned an invalid enrollment response. Refresh to check your courses.",
    );
}

export async function unenrollFromCourse(
  session: AuthIdentity | null,
  courseID: string,
): Promise<void> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before removing courses.");
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      courseID,
    )
  )
    throw new Error("Select a valid enrolled course.");
  const response = await fetch(
    `${apiBaseUrl()}/api/courses/enrolled/${encodeURIComponent(courseID)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : "Unable to remove your enrolled course. Please try again.",
    );
  if (response.status !== 204)
    throw new Error("Refresh to confirm whether your course was removed.");
}

/** Returns database course UUIDs; never synthesizes IDs from course labels. */
export async function fetchEnrolledCourses(
  session:
    | (Pick<Session, "access_token"> & { user: Pick<Session["user"], "id"> })
    | null,
  signal?: AbortSignal,
): Promise<Course[]> {
  if (!session?.access_token || !session.user?.id)
    throw new Error("Sign in before loading your enrolled courses.");
  const baseUrl = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/api/courses/enrolled`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    signal,
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : "Unable to load your enrolled courses. Please try again later.",
    );
  const rows: unknown = await response.json();
  if (!Array.isArray(rows))
    throw new Error("The server returned invalid course data.");
  return parseCourses(
    rows.map((row) => {
      if (!row || typeof row !== "object" || !("course" in row))
        throw new Error("The server returned invalid course data.");
      return row.course;
    }),
  );
}

function parseCourses(rows: unknown[]): Course[] {
  const courses = new Map<string, Course>();
  for (const row of rows) {
    const course = row as Record<string, unknown> | null;
    if (course === null) continue;
    if (
      typeof course !== "object" ||
      typeof course.id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        course.id,
      ) ||
      ![course.department, course.number].every(
        (value) => value === null || typeof value === "string",
      ) ||
      !(
        course.title === undefined ||
        course.title === null ||
        typeof course.title === "string"
      )
    )
      throw new Error("The server returned invalid course data.");
    const subject = (course.department as string | null)?.trim() ?? "";
    const number = (course.number as string | null)?.trim() ?? "";
    courses.set(course.id, {
      id: course.id,
      subject,
      number,
      title:
        typeof course.title === "string" ? course.title.trim() || null : null,
      code:
        [subject, number].filter(Boolean).join(" ") ||
        "Course label unavailable",
    });
  }
  return [...courses.values()];
}
