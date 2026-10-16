import type { Session } from "@supabase/supabase-js";

type Credentials = Pick<Session, "access_token"> & {
  user: Pick<Session["user"], "id">;
};

export type SessionMessage = {
  id: string;
  sessionID: string;
  senderID: string | null;
  content: string | null;
  sentAt: string | null;
  sender: { id: string; name: string | null } | null;
};

export class ChatRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function isMessage(value: unknown, sessionID: string): value is SessionMessage {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  const sender = row.sender as Record<string, unknown> | null;
  return (
    typeof row.id === "string" &&
    row.sessionID === sessionID &&
    (row.senderID === null || typeof row.senderID === "string") &&
    (row.content === null || typeof row.content === "string") &&
    (row.sentAt === null ||
      (typeof row.sentAt === "string" &&
        Number.isFinite(Date.parse(row.sentAt)))) &&
    (sender === null ||
      (typeof sender === "object" &&
        sender?.id === row.senderID &&
        (sender.name === null || typeof sender.name === "string")))
  );
}

async function requestMessages(
  credentials: Credentials,
  sessionID: string,
  init: RequestInit,
) {
  if (!credentials?.access_token || !credentials.user?.id)
    throw new ChatRequestError("Sign in to use group chat.", 401);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      sessionID,
    )
  )
    throw new Error("Invalid session ID.");
  const base = (
    import.meta.env.VITE_API_URL ??
    (import.meta.env.DEV ? "http://localhost:8000" : "")
  ).replace(/\/+$/, "");
  const response = await fetch(
    `${base}/api/sessions/${encodeURIComponent(sessionID)}/messages`,
    {
      ...init,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${credentials.access_token}`,
        "Content-Type": "application/json",
      },
    },
  );
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: "Enter a nonblank message.",
      401: "Your session has expired. Please sign in again.",
      403: "Join this session to access its chat.",
      409: "Your profile or session changed. Refresh before trying again.",
    };
    throw new ChatRequestError(
      messages[response.status] ??
        (init.method === "POST"
          ? "Unable to send your message. Please try again."
          : "Unable to load messages. Please try again."),
      response.status,
    );
  }
  return response.json() as Promise<unknown>;
}

export async function fetchSessionMessages(
  credentials: Credentials,
  sessionID: string,
  signal?: AbortSignal,
): Promise<SessionMessage[]> {
  const rows = await requestMessages(credentials, sessionID, { signal });
  if (
    !Array.isArray(rows) ||
    !rows.every((row) => isMessage(row, sessionID)) ||
    new Set(rows.map((row) => row.id)).size !== rows.length
  )
    throw new Error("The server returned invalid chat messages.");
  return rows;
}

export async function sendSessionMessage(
  credentials: Credentials,
  sessionID: string,
  content: string,
  signal?: AbortSignal,
): Promise<SessionMessage> {
  const trimmed = content.trim();
  if (!trimmed) throw new Error("Enter a nonblank message.");
  const row = await requestMessages(credentials, sessionID, {
    method: "POST",
    signal,
    body: JSON.stringify({ content: trimmed }),
  });
  if (
    !isMessage(row, sessionID) ||
    row.senderID !== credentials.user.id ||
    row.content !== trimmed ||
    !row.sentAt
  )
    throw new Error(
      "Your message may have been sent. Refresh to check before sending again.",
    );
  return row;
}
