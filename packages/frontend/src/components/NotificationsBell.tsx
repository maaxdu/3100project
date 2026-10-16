import { useEffect, useId, useRef, useState } from "react";
import { formatNotification } from "../utils/formatNotification";
import { fetchNotifications, markNotificationRead } from "../api/notifications";
import type {
  NotificationCredentials,
  UserNotification,
} from "../api/notifications";

export default function NotificationsBell({
  session,
}: {
  session: NotificationCredentials;
}) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");
  const [marking, setMarking] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const requests = useRef<AbortController | null>(null);
  const markingRef = useRef(false);
  const panelID = useId();
  const userId = session.user.id,
    accessToken = session.access_token;
  const unread = notifications.filter(
    (notification) => !notification.read,
  ).length;

  useEffect(() => {
    const controller = new AbortController();
    requests.current = controller;
    let timer: ReturnType<typeof setTimeout>;
    setLoading(true);
    markingRef.current = false;
    setMarking(null);
    async function refresh() {
      try {
        const rows = await fetchNotifications(
          { access_token: accessToken, user: { id: userId } },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setNotifications((previous) => {
          const read = new Set(
            previous.filter((row) => row.read).map((row) => row.id),
          );
          return rows.map((row) => ({
            ...row,
            read: row.read || read.has(row.id),
          }));
        });
        setError("");
      } catch (cause) {
        if (controller.signal.aborted) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load notifications.",
        );
      }
      if (!controller.signal.aborted) {
        setLoading(false);
        timer = setTimeout(() => void refresh(), 30000);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [accessToken, userId, revision]);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function markRead(notification: UserNotification) {
    const controller = requests.current;
    if (
      notification.read ||
      markingRef.current ||
      !controller ||
      controller.signal.aborted
    )
      return;
    markingRef.current = true;
    setMarking(notification.id);
    setReadError("");
    try {
      await markNotificationRead(
        { access_token: accessToken, user: { id: userId } },
        notification.id,
        controller.signal,
      );
      if (!controller.signal.aborted)
        setNotifications((previous) =>
          previous.map((row) =>
            row.id === notification.id ? { ...row, read: true } : row,
          ),
        );
    } catch (cause) {
      if (!controller.signal.aborted)
        setReadError(
          cause instanceof Error
            ? cause.message
            : "Unable to mark this notification as read.",
        );
    } finally {
      if (requests.current === controller) {
        markingRef.current = false;
        setMarking(null);
      }
    }
  }

  return (
    <div className="notifications" ref={root}>
      <button
        type="button"
        className="notification-bell"
        ref={button}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        aria-controls={open ? panelID : undefined}
        onClick={() => {
          if (!open) setRevision((value) => value + 1);
          setOpen((value) => !value);
        }}
      >
        <svg
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        {unread > 0 && (
          <span className="notification-count" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <section
          id={panelID}
          className="notification-panel"
          aria-label="Notifications"
        >
          <div className="notification-heading">
            <h2>Notifications</h2>
            <button
              type="button"
              className="notification-refresh"
              disabled={loading || !!marking}
              onClick={() => setRevision((value) => value + 1)}
            >
              Refresh
            </button>
          </div>
          {loading && (
            <p role="status" className="notification-status">
              Loading notifications…
            </p>
          )}
          {error && (
            <p role="alert" className="notification-status">
              {error}
            </p>
          )}
          {readError && (
            <p role="alert" className="notification-status">
              {readError}
            </p>
          )}
          {!loading && !error && !notifications.length && (
            <p className="muted notification-status">No notifications yet.</p>
          )}
          <ul className="notification-list">
            {notifications.map((notification) => (
              <li
                key={notification.id}
                className={
                  notification.read ? undefined : "notification-unread"
                }
              >
                <p>{formatNotification(notification)}</p>
                {notification.createdAt && (
                  <time
                    className="muted small"
                    dateTime={notification.createdAt}
                  >
                    {new Date(notification.createdAt).toLocaleString(
                      undefined,
                      {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      },
                    )}
                  </time>
                )}
                <div className="notification-actions">
                  {notification.sessionID && (
                    <a href={`/sessions/${notification.sessionID}`}>
                      View session
                    </a>
                  )}
                  {!notification.read && (
                    <button
                      type="button"
                      disabled={!!marking}
                      onClick={() => void markRead(notification)}
                      aria-label={`Mark as read: ${formatNotification(notification)}`}
                    >
                      {marking === notification.id ? "Saving…" : "Mark as read"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
