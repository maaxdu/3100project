import type { Session } from "@supabase/supabase-js";
export type NotificationCredentials = Pick<Session, "access_token"> & {
  user: Pick<Session["user"], "id">;
};
export type UserNotification = {
  id: string;
  type: string | null;
  message: string | null;
  read: boolean;
  createdAt: string | null;
  sessionID: string | null;
  details?: unknown;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validNotification(value: unknown): value is UserNotification {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    uuid.test(row.id) &&
    ["type", "message"].every(
      (key) => row[key] === null || typeof row[key] === "string",
    ) &&
    typeof row.read === "boolean" &&
    (row.createdAt === null ||
      (typeof row.createdAt === "string" &&
        Number.isFinite(Date.parse(row.createdAt)))) &&
    (row.sessionID === null ||
      (typeof row.sessionID === "string" && uuid.test(row.sessionID)))
  );
}
async function request(
  credentials: NotificationCredentials,
  path: string,
  init: RequestInit = {},
) {
  if (!credentials?.access_token || !credentials.user?.id)
    throw new Error("Sign in to view notifications.");
  const base = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(`${base}/api/notifications${path}`, {
    ...init,
    cache: "no-store",
    headers: { Authorization: `Bearer ${credentials.access_token}` },
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    if (
      response.status === 503 &&
      body &&
      typeof body === "object" &&
      "code" in body &&
      body.code === "NOTIFICATION_SCHEMA_MISSING"
    )
      throw new Error(
        "Notifications are not configured yet. Apply the notifications migration.",
      );
    throw new Error(
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : init.method === "PATCH"
          ? "Unable to mark this notification as read. Please try again."
          : "Unable to load notifications. Please try again.",
    );
  }
  return response.json() as Promise<unknown>;
}
export async function fetchNotifications(
  credentials: NotificationCredentials,
  signal?: AbortSignal,
): Promise<UserNotification[]> {
  const result = await request(credentials, "", { signal });
  if (
    !result ||
    typeof result !== "object" ||
    !("notifications" in result) ||
    !Array.isArray(result.notifications) ||
    !result.notifications.every(validNotification) ||
    new Set(result.notifications.map((row) => row.id)).size !==
      result.notifications.length ||
    !("unreadCount" in result) ||
    result.unreadCount !==
      result.notifications.filter((row) => !row.read).length
  )
    throw new Error("The server returned invalid notifications.");
  return result.notifications;
}
export async function markNotificationRead(
  credentials: NotificationCredentials,
  id: string,
  signal?: AbortSignal,
): Promise<void> {
  if (!uuid.test(id)) throw new Error("Invalid notification ID.");
  const result = await request(credentials, `/${encodeURIComponent(id)}/read`, {
    method: "PATCH",
    signal,
  });
  if (
    !result ||
    typeof result !== "object" ||
    !("id" in result) ||
    result.id !== id ||
    !("read" in result) ||
    result.read !== true
  )
    throw new Error("Refresh to confirm this notification was marked as read.");
}
