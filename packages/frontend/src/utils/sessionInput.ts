import type { CreateStudySessionInput } from "../api/sessions";
import type { Course } from "../data/courses";
import type { SessionDraft } from "../data/localSessions";

/** Maps the existing form to database attributes without trusting any local demo identity. */
export function buildSessionInput(
  draft: SessionDraft,
  enrolledCourses: Course[],
  now = new Date(),
): CreateStudySessionInput {
  const course = enrolledCourses.find((course) => course.id === draft.courseId);
  if (
    !course ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      course.id,
    )
  )
    throw new Error("Choose one of your enrolled courses.");
  const title = draft.topic.trim();
  if (!title) throw new Error("Enter a session topic.");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) ||
    !/^\d{2}:\d{2}$/.test(draft.time)
  )
    throw new Error("Choose a valid date and time.");
  const startsAt = new Date(`${draft.date}T${draft.time}`);
  const [year, month, day] = draft.date.split("-").map(Number);
  const [hour, minute] = draft.time.split(":").map(Number);
  if (
    !Number.isFinite(startsAt.getTime()) ||
    startsAt.getFullYear() !== year ||
    startsAt.getMonth() + 1 !== month ||
    startsAt.getDate() !== day ||
    startsAt.getHours() !== hour ||
    startsAt.getMinutes() !== minute
  )
    throw new Error("Choose a valid date and time in your local timezone.");
  if (minute % 10 !== 0)
    throw new Error("Choose a time in 10-minute increments.");
  if (startsAt <= now) throw new Error("Choose a future date and time.");
  const maxSize = Number(draft.capacity);
  if (!Number.isInteger(maxSize) || maxSize < 2 || maxSize > 32767)
    throw new Error(
      "Group size must be a whole number from 2 to 32767, including the host.",
    );
  if (draft.format !== "In person" && draft.format !== "Virtual")
    throw new Error("Choose a session format.");
  const isVirtual = draft.format === "Virtual";
  if (!isVirtual && (!draft.building.trim() || !draft.room.trim()))
    throw new Error(
      "Enter the building and room number for the in-person session.",
    );
  return {
    courseID: course.id,
    title,
    topic: title,
    startsAt: startsAt.toISOString(),
    isVirtual,
    maxSize,
    location: isVirtual
      ? "Virtual"
      : `${draft.building.trim()}, Room ${draft.room.trim()}`,
    description: draft.details.trim() || null,
  };
}
