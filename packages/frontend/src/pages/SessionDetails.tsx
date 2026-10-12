import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { DemoProfile } from "../data/demoAuth";
import {
  getSessions,
  getSessionMembers,
  getChatMessages,
  isSessionMember,
  joinSession,
  leaveSession,
  sendChatMessage,
} from "../data/localSessions";

function readState(id: string) {
  const session = getSessions().find((item) => item.id === id);
  return {
    session,
    members: session ? getSessionMembers(session) : [],
    messages: getChatMessages(id),
  };
}

export default function SessionDetails({
  id,
  profile,
}: {
  id: string;
  profile: DemoProfile | null;
}) {
  const [state, setState] = useState(() => readState(id));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const busyRef = useRef(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const refresh = () => setState(readState(id));
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [id]);
  useEffect(() => {
    if (messagesRef.current)
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
  }, [state.messages.length]);

  const { session, members, messages } = state;
  const joined =
    !!session && !!profile && isSessionMember(session, profile.email);
  const host =
    !!profile &&
    session?.creatorEmail?.toLowerCase() === profile.email.toLowerCase();
  const started =
    !!session && new Date(session.startsAt).getTime() <= Date.now();

  async function act(action: "join" | "leave" | "send") {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (action === "join") await joinSession(id);
      else if (action === "leave") await leaveSession(id);
      else {
        await sendChatMessage(id, message);
        setMessage("");
      }
      setState(readState(id));
      setStatus(
        action === "join"
          ? "You joined the session."
          : action === "leave"
            ? "You left the session."
            : "Message sent.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to save. Please try again.",
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void act("send");
  }
  if (!session)
    return (
      <section className="page">
        <h1>Session not found</h1>
        <a href="/sessions">Back to sessions</a>
      </section>
    );

  return (
    <section className="page">
      <a className="back-link" href="/sessions">
        ‹ Back to sessions
      </a>
      <div className="detail-layout">
        <div>
          <p className="preview-note">
            {host
              ? "You’re hosting this session."
              : joined
                ? "You’re in!"
                : "Find your next study group."}
          </p>
          <span className="badge course-badge">{session.course}</span>
          <h1>{session.topic}</h1>
          <dl className="session-facts">
            <div>
              <dt>When</dt>
              <dd>{session.date}</dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>{session.location}</dd>
            </div>
            <div>
              <dt>Host</dt>
              <dd>{session.host}</dd>
            </div>
          </dl>
          <p className="description">
            {session.details ??
              "Bring your notes and questions. We’ll work through practice problems together."}
          </p>
          <h2 className="eyebrow">
            Going · {session.going} of {session.capacity}
          </h2>
          <ul className="members">
            {members.map((member) => (
              <li key={member.id}>
                <span className="avatar" aria-hidden="true" />
                {member.name}
                {member.host ? " (host)" : ""}
                {member.email?.toLowerCase() === profile?.email.toLowerCase()
                  ? " · You"
                  : ""}
              </li>
            ))}
          </ul>
          <div className="actions">
            {!profile ? (
              <a className="button" href="/login">
                Log in to join
              </a>
            ) : host ? (
              <button className="button" disabled>
                You’re hosting
              </button>
            ) : joined ? (
              <button
                className="button button-outline"
                disabled={busy}
                onClick={() => void act("leave")}
              >
                Leave session
              </button>
            ) : (
              <button
                className="button"
                disabled={busy || started || session.going >= session.capacity}
                onClick={() => void act("join")}
              >
                {started
                  ? "Session has started"
                  : session.going >= session.capacity
                    ? "Session full"
                    : "Join session"}
              </button>
            )}
            <button className="button button-outline" disabled>
              Add to calendar
            </button>
          </div>
          {status && <p role="status">{status}</p>}
          {error && <p role="alert">{error}</p>}
          <p className="muted small">
            Membership and chat are saved in this browser.
          </p>
        </div>
        <section className="chat-panel" aria-label="Group chat">
          <div className="page-heading">
            <h2>Group chat</h2>
            <span className="muted small">{session.going} members</span>
          </div>
          {joined ? (
            <>
              <div
                className="chat-messages"
                ref={messagesRef}
                role="log"
                aria-label="Messages"
                aria-live="polite"
              >
                {messages.length === 0 && (
                  <p className="muted small">
                    No messages yet. Start the conversation.
                  </p>
                )}
                {messages.map((item) => (
                  <div
                    key={item.id}
                    className={`chat-bubble${item.email.toLowerCase() === profile?.email.toLowerCase() ? " chat-own" : ""}`}
                  >
                    <span>
                      {item.name} ·{" "}
                      <time dateTime={item.sentAt}>
                        {new Date(item.sentAt).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </time>
                    </span>
                    <p>{item.text}</p>
                  </div>
                ))}
              </div>
              <form className="chat-compose" onSubmit={handleSend}>
                <input
                  placeholder="Type a message…"
                  aria-label="Message"
                  value={message}
                  disabled={busy}
                  onChange={(event) => setMessage(event.target.value)}
                />
                <button
                  className="button"
                  type="submit"
                  disabled={busy || !message.trim()}
                >
                  Send
                </button>
              </form>
            </>
          ) : (
            <p className="muted">
              {profile
                ? "Join this session to view and send messages."
                : "Log in and join this session to use group chat."}
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
