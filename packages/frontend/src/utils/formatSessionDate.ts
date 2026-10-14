export function formatSessionDate(startsAt: string, compact = false) {
  const date = new Date(startsAt);
  const calendarDate = date.toLocaleDateString(undefined, {
    ...(compact ? {} : { weekday: "long" as const, year: "numeric" as const }),
    month: "short",
    day: "numeric",
  });
  const time = date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${calendarDate} · ${time}`;
}
