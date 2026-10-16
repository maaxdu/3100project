import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ChatRequestError,
  fetchSessionMessages,
  sendSessionMessage,
} from "../api/messages";
import type { SessionMessage } from "../api/messages";

function mergeMessages(previous: SessionMessage[], incoming: SessionMessage[]) {
  const rows = new Map(previous.map((message) => [message.id, message]));
  incoming.forEach((message) => rows.set(message.id, message));
  return [...rows.values()].sort(
    (a, b) =>
      (a.sentAt ? Date.parse(a.sentAt) : 0) -
        (b.sentAt ? Date.parse(b.sentAt) : 0) || a.id.localeCompare(b.id),
  );
}

export default function SessionChat({
  sessionID,
  auth,
  isMember,
  memberCount,
}: {
  sessionID: string;
  auth: Session;
  isMember: boolean;
  memberCount: number;
}) {
  const userID = auth.user.id;
  const accessToken = auth.access_token;
  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState("");
  const [sendError, setSendError] = useState("");
  const [denied, setDenied] = useState(false);
  const [sending, setSending] = useState(false);
  const [revision, setRevision] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const logRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    let timer: ReturnType<typeof setTimeout>;
    setMessages([]);
    setDenied(false);
    setReadError("");
    setSendError("");
    setLoading(true);
    setSending(false);
    sendingRef.current = false;
    async function refresh() {
      try {
        const rows = await fetchSessionMessages(
          { access_token: accessToken, user: { id: userID } },
          sessionID,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setMessages((previous) => mergeMessages(previous, rows));
        setReadError("");
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (
          cause instanceof ChatRequestError &&
          [401, 403].includes(cause.status)
        ) {
          setMessages([]);
          setDraft("");
          setDenied(true);
          setReadError(cause.message);
          setLoading(false);
          controller.abort();
          return;
        }
        setReadError(
          cause instanceof Error ? cause.message : "Unable to load messages.",
        );
      }
      if (!controller.signal.aborted) {
        setLoading(false);
        timer = setTimeout(() => void refresh(), 5000);
      }
    }
    if (isMember) void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [sessionID, userID, accessToken, isMember, revision]);

  useEffect(() => {
    if (followLatest.current && logRef.current)
      logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages]);

  async function send() {
    const controller = controllerRef.current;
    if (
      !isMember ||
      denied ||
      sendingRef.current ||
      !draft.trim() ||
      !controller ||
      controller.signal.aborted
    )
      return;
    sendingRef.current = true;
    setSending(true);
    setSendError("");
    try {
      const message = await sendSessionMessage(
        { access_token: accessToken, user: { id: userID } },
        sessionID,
        draft,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      followLatest.current = true;
      setMessages((previous) => mergeMessages(previous, [message]));
      setDraft("");
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (
        cause instanceof ChatRequestError &&
        [401, 403].includes(cause.status)
      ) {
        setMessages([]);
        setDraft("");
        setDenied(true);
        controller.abort();
      }
      setSendError(
        cause instanceof Error ? cause.message : "Unable to send your message.",
      );
    } finally {
      if (controllerRef.current === controller) {
        sendingRef.current = false;
        setSending(false);
      }
    }
  }

  return (
    <section className="chat-panel" aria-label="Group chat">
      <div className="page-heading">
        <h2>Group chat</h2>
        <span className="muted small">{memberCount} members</span>
      </div>
      <div
        className="chat-messages"
        ref={logRef}
        role="log"
        aria-label="Session messages"
        aria-live="polite"
        onScroll={() => {
          const log = logRef.current;
          if (log)
            followLatest.current =
              log.scrollHeight - log.scrollTop - log.clientHeight < 48;
        }}
      >
        {!isMember ? (
          <p className="muted">Join this session to access its chat.</p>
        ) : loading ? (
          <p role="status">Loading messages…</p>
        ) : messages.length === 0 && !readError && !denied ? (
          <p className="muted">No messages yet. Start the conversation.</p>
        ) : null}
        {isMember &&
          !denied &&
          messages.map((message) => (
            <div
              key={message.id}
              className={`chat-bubble${message.senderID === userID ? " chat-own" : ""}`}
            >
              <span>
                {message.senderID === userID
                  ? "You"
                  : message.sender?.name?.trim() || "Student"}
              </span>
              <p>{message.content ?? "Message unavailable."}</p>
              {message.sentAt && (
                <time className="small" dateTime={message.sentAt}>
                  {new Date(message.sentAt).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
              )}
            </div>
          ))}
      </div>
      {isMember && readError && (
        <div>
          <p role="alert">{readError}</p>
          <button
            className="button button-outline"
            onClick={() => setRevision((value) => value + 1)}
          >
            Retry chat
          </button>
        </div>
      )}
      {isMember && sendError && <p role="alert">{sendError}</p>}
      <form
        className="chat-compose"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input
          placeholder="Type a message…"
          aria-label="Message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={!isMember || denied || sending}
          autoComplete="off"
        />
        <button
          className="button"
          type="submit"
          disabled={!isMember || denied || sending || !draft.trim()}
        >
          {sending ? "Sending…" : "Send"}
        </button>
      </form>
    </section>
  );
}
