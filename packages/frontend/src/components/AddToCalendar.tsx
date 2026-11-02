import { useEffect, useId, useMemo, useRef, useState } from "react";

type CalendarEvent = {
  title: string;
  description: string;
  location: string;
  startDateTime: Date;
  endDateTime: Date;
  uid: string;
};

type AddToCalendarProps = {
  title: string;
  startsAt: string | null;
  description?: string | null;
  location?: string | null;
  sessionID: string;
};

const HOUR = 60 * 60 * 1000;

function formatUtcDateTime(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

function escapeIcsText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function googleCalendarLink(event: CalendarEvent) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    details: event.description,
    location: event.location,
    dates: `${formatUtcDateTime(event.startDateTime)}/${formatUtcDateTime(event.endDateTime)}`,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function buildIcs(event: CalendarEvent) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Study Buddy//Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}@study-buddy`,
    `DTSTAMP:${formatUtcDateTime(new Date())}`,
    `DTSTART:${formatUtcDateTime(event.startDateTime)}`,
    `DTEND:${formatUtcDateTime(event.endDateTime)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    `LOCATION:${escapeIcsText(event.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

function downloadIcs(event: CalendarEvent) {
  const blob = new Blob([buildIcs(event)], { type: "text/calendar" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const filename = event.title
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_|_$/g, "");
  link.href = url;
  link.download = `${filename || "study-session"}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function AddToCalendar({
  title,
  startsAt,
  description,
  location,
  sessionID,
}: AddToCalendarProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuID = useId();
  const startDateTime = useMemo(
    () => (startsAt ? new Date(startsAt) : null),
    [startsAt],
  );
  const available = !!startDateTime && Number.isFinite(startDateTime.getTime());
  const event = useMemo<CalendarEvent | null>(() => {
    if (!available || !startDateTime) return null;
    const details = [description?.trim(), window.location.href]
      .filter(Boolean)
      .join("\n\n");
    return {
      title,
      description: details,
      location: location?.trim() || "Location not provided.",
      startDateTime,
      endDateTime: new Date(startDateTime.getTime() + HOUR),
      uid: sessionID,
    };
  }, [available, description, location, sessionID, startDateTime, title]);

  useEffect(() => {
    if (!open) return;
    function outside(click: PointerEvent) {
      if (click.target instanceof Node && !root.current?.contains(click.target))
        setOpen(false);
    }
    function escape(key: KeyboardEvent) {
      if (key.key === "Escape") {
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

  if (!event)
    return (
      <button
        className="button button-outline"
        disabled
        title="This session has no scheduled date."
      >
        Add to calendar
      </button>
    );

  return (
    <div className="calendar-menu" ref={root}>
      <button
        className="button button-outline"
        type="button"
        ref={button}
        aria-expanded={open}
        aria-controls={open ? menuID : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        Add to calendar
      </button>
      {open && (
        <div
          id={menuID}
          className="calendar-menu-options"
          role="menu"
          aria-label="Add to calendar"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              window.open(
                googleCalendarLink(event),
                "_blank",
                "noopener,noreferrer",
              );
              setOpen(false);
            }}
          >
            Google Calendar
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              downloadIcs(event);
              setOpen(false);
            }}
          >
            Apple Calendar
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              downloadIcs(event);
              setOpen(false);
            }}
          >
            Outlook
          </button>
        </div>
      )}
    </div>
  );
}
