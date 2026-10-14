import { sessions } from "./sessions";
import type { Session } from "./sessions";
import { getDemoProfile } from "./demoAuth";
import { savePublicProfile } from "./publicProfiles";

const storageKey = "studysync.demo-sessions";

function isSession(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "courseId",
      "course",
      "topic",
      "format",
      "time",
      "date",
      "startsAt",
      "location",
      "host",
      "creatorEmail",
      "details",
    ].every((key) => typeof item[key] === "string") &&
    (item.format === "In person" || item.format === "Virtual") &&
    typeof item.capacity === "number" &&
    Number.isInteger(item.capacity) &&
    item.capacity >= 2 &&
    typeof item.going === "number" &&
    item.going >= 1 &&
    item.going <= item.capacity &&
    Number.isFinite(new Date(item.startsAt as string).getTime())
  );
}

function readSavedSessions(): Session[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isSession)) {
    throw new Error("Saved sessions could not be read.");
  }
  return parsed;
}

export function getSessions(): Session[] {
  let all = sessions;
  try {
    all = [...sessions, ...readSavedSessions()];
  } catch {
    // Keep the mock feed available when local session storage cannot be read.
  }
  let activity: Record<string, Activity> = {};
  try {
    activity = readActivity();
  } catch {
    /* Mutations report storage errors. */
  }
  return all.map((session) => ({
    ...session,
    going: session.going + (activity[session.id]?.members.length ?? 0),
  }));
}

export type SessionDraft = {
  courseId: string;
  topic: string;
  date: string;
  time: string;
  format: Session["format"];
  building: string;
  room: string;
  capacity: string;
  details: string;
};

export function buildSession(draft: SessionDraft, now = new Date()): Session {
  const profile = getDemoProfile();
  if (!profile) throw new Error("Please log in before posting a session.");
  const course = profile.courses.find((item) => item.id === draft.courseId);
  if (!course) throw new Error("Choose a course enrolled in your profile.");
  if (!draft.topic.trim()) throw new Error("Enter a session topic.");
  const startsAt = new Date(`${draft.date}T${draft.time}`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) ||
    !/^\d{2}:\d{2}$/.test(draft.time) ||
    !Number.isFinite(startsAt.getTime())
  ) {
    throw new Error("Choose a valid date and time.");
  }
  const [year, month, day] = draft.date.split("-").map(Number);
  const [hour, minute] = draft.time.split(":").map(Number);
  if (minute % 10 !== 0) {
    throw new Error("Choose a time in 10-minute increments.");
  }
  if (
    startsAt.getFullYear() !== year ||
    startsAt.getMonth() !== month - 1 ||
    startsAt.getDate() !== day ||
    startsAt.getHours() !== hour ||
    startsAt.getMinutes() !== minute
  ) {
    throw new Error("Choose a valid date and time in your local timezone.");
  }
  if (startsAt.getTime() <= now.getTime())
    throw new Error("Choose a future date and time.");
  const capacity = Number(draft.capacity);
  if (!Number.isSafeInteger(capacity) || capacity < 2)
    throw new Error("Group size must be a whole number of at least 2.");
  if (draft.format !== "In person" && draft.format !== "Virtual")
    throw new Error("Choose a session format.");
  if (
    draft.format === "In person" &&
    (!draft.building.trim() || !draft.room.trim())
  )
    throw new Error(
      "Enter the building and room number for the in-person session.",
    );
  return {
    id: crypto.randomUUID(),
    courseId: course.id,
    course: course.code,
    topic: draft.topic.trim(),
    format: draft.format,
    startsAt: startsAt.toISOString(),
    time: startsAt.toLocaleString(undefined, {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    }),
    date: startsAt.toLocaleString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    location:
      draft.format === "Virtual"
        ? "Virtual"
        : `${draft.building.trim()}, Room ${draft.room.trim()}`,
    building: draft.format === "In person" ? draft.building.trim() : undefined,
    room: draft.format === "In person" ? draft.room.trim() : undefined,
    host: `${profile.firstName} ${profile.lastName}`,
    creatorEmail: profile.email,
    going: 1,
    capacity,
    details: draft.details.trim(),
  };
}

export function postSession(draft: SessionDraft): Session {
  const session = buildSession(draft);
  const profile = getDemoProfile();
  if (profile) savePublicProfile(profile);
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify([...readSavedSessions(), session]),
    );
  } catch {
    throw new Error(
      "Unable to save the session. Check that browser storage is available and try again.",
    );
  }
  return session;
}

export type SessionMember = {
  id: string;
  name: string;
  email?: string;
  host?: boolean;
};
export type ChatMessage = {
  id: string;
  email: string;
  name: string;
  text: string;
  sentAt: string;
};
type Activity = { members: SessionMember[]; messages: ChatMessage[] };
const activityKey = "studysync.demo-session-activity";

function readActivity(): Record<string, Activity> {
  const raw = localStorage.getItem(activityKey);
  if (!raw) return {};
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Error("Unable to read session activity.");
  for (const item of Object.values(data)) {
    if (
      !item ||
      !Array.isArray(item.members) ||
      !Array.isArray(item.messages) ||
      !item.members.every(
        (member: SessionMember) =>
          member &&
          typeof member.id === "string" &&
          typeof member.name === "string" &&
          typeof member.email === "string",
      ) ||
      !item.messages.every(
        (message: ChatMessage) =>
          message &&
          [
            message.id,
            message.email,
            message.name,
            message.text,
            message.sentAt,
          ].every((value) => typeof value === "string") &&
          Number.isFinite(new Date(message.sentAt).getTime()),
      )
    ) {
      throw new Error("Unable to read session activity.");
    }
  }
  return data as Record<string, Activity>;
}

function activityFor(id: string): Activity {
  try {
    return readActivity()[id] ?? { members: [], messages: [] };
  } catch {
    return { members: [], messages: [] };
  }
}

export function isSessionMember(session: Session, email: string) {
  const normalized = email.toLowerCase();
  return (
    session.creatorEmail?.toLowerCase() === normalized ||
    activityFor(session.id).members.some(
      (member) => member.email?.toLowerCase() === normalized,
    )
  );
}

export function getSessionMembers(session: Session): SessionMember[] {
  const added = activityFor(session.id).members;
  const baseCount = session.going - added.length;
  return [
    { id: "host", name: session.host, email: session.creatorEmail, host: true },
    ...Array.from({ length: Math.max(0, baseCount - 1) }, (_, index) => ({
      id: `sample-${index}`,
      name: `Sample student ${index + 1}`,
    })),
    ...added,
  ];
}

export function getChatMessages(id: string) {
  return activityFor(id).messages;
}

async function updateActivity(
  id: string,
  action: "join" | "leave" | "send",
  text = "",
) {
  const mutate = () => {
    const profile = getDemoProfile();
    if (!profile)
      throw new Error("Please log in to join sessions or send messages.");
    const session = getSessions().find((item) => item.id === id);
    if (!session) throw new Error("Session not found.");
    const data = readActivity();
    const activity = data[id] ?? { members: [], messages: [] };
    if (action === "join") savePublicProfile(profile);
    const email = profile.email.toLowerCase();
    const host = session.creatorEmail?.toLowerCase() === email;
    const joined = activity.members.some(
      (member) => member.email?.toLowerCase() === email,
    );
    if (action === "join") {
      if (host || joined) return;
      if (new Date(session.startsAt).getTime() <= Date.now())
        throw new Error("This session has already started.");
      if (session.going >= session.capacity)
        throw new Error("This session is full.");
      activity.members.push({
        id: email,
        email,
        name: `${profile.firstName} ${profile.lastName}`,
      });
    } else if (action === "leave") {
      if (host) throw new Error("The host cannot leave their own session.");
      activity.members = activity.members.filter(
        (member) => member.email?.toLowerCase() !== email,
      );
    } else {
      if (!host && !joined)
        throw new Error("Join the session before sending messages.");
      if (!text.trim()) throw new Error("Enter a message before sending.");
      activity.messages.push({
        id: crypto.randomUUID(),
        email,
        name: `${profile.firstName} ${profile.lastName}`,
        text: text.trim(),
        sentAt: new Date().toISOString(),
      });
    }
    data[id] = activity;
    try {
      localStorage.setItem(activityKey, JSON.stringify(data));
    } catch {
      throw new Error(
        "Unable to save. Please check browser storage and try again.",
      );
    }
  };
  // Serialize updates across tabs in browsers supporting Web Locks.
  if (navigator.locks) await navigator.locks.request(activityKey, mutate);
  else mutate();
}

export function joinSession(id: string) {
  return updateActivity(id, "join");
}
export function leaveSession(id: string) {
  return updateActivity(id, "leave");
}
export function sendChatMessage(id: string, text: string) {
  return updateActivity(id, "send", text);
}
