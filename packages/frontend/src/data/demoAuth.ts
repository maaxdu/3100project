import { createCourse } from "./courses";
import { savePublicProfile } from "./publicProfiles";
import type { Course } from "./courses";

export type DemoProfile = {
  firstName: string;
  lastName: string;
  email: string;
  pronouns: string;
  year: string;
  major: string;
  courses: Course[];
};

const profileKey = "studysync.demo-profile";
const sessionKey = "studysync.demo-session";

function readCourses(profile: {
  courses?: unknown;
  courseIds?: unknown;
}): Course[] {
  const result = new Map<string, Course>();
  // Preserve previously saved enrollments without adding defaults.
  const items = Array.isArray(profile.courses)
    ? profile.courses
    : Array.isArray(profile.courseIds)
      ? profile.courseIds
      : [];
  for (const item of items) {
    let subject: unknown;
    let number: unknown;
    if (typeof item === "string") {
      const match = item.match(/^course-([a-z]+)-(\d+)$/);
      subject = match?.[1].toUpperCase();
      number = match?.[2];
    } else if (item && typeof item === "object") {
      subject = item.subject;
      number = item.number;
    }
    if (typeof subject !== "string" || typeof number !== "string") continue;
    const course = createCourse(subject, number);
    if (course) result.set(course.id, course);
  }
  return [...result.values()];
}

function readProfile(): DemoProfile | null {
  const saved = localStorage.getItem(profileKey);
  if (!saved) return null;
  const profile = JSON.parse(saved);
  if (
    !profile ||
    typeof profile.firstName !== "string" ||
    typeof profile.lastName !== "string" ||
    typeof profile.email !== "string"
  )
    return null;
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    pronouns: typeof profile.pronouns === "string" ? profile.pronouns : "",
    year: typeof profile.year === "string" ? profile.year : "",
    major: typeof profile.major === "string" ? profile.major : "",
    courses: readCourses(profile),
  };
}

export function getDemoProfile(): DemoProfile | null {
  try {
    const profile = readProfile();
    return profile && sessionStorage.getItem(sessionKey) === profile.email
      ? profile
      : null;
  } catch {
    return null;
  }
}

// Local demo only: store profile fields, never passwords.
export function saveDemoProfile(profile: DemoProfile) {
  localStorage.setItem(
    profileKey,
    JSON.stringify({
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email,
      pronouns: profile.pronouns,
      year: profile.year,
      major: profile.major,
      courses: profile.courses,
    }),
  );
  savePublicProfile(profile);
}

export function signUpDemo(
  profile: Pick<DemoProfile, "firstName" | "lastName" | "email">,
) {
  saveDemoProfile({
    ...profile,
    pronouns: "",
    year: "",
    major: "",
    courses: [],
  });
  sessionStorage.setItem(sessionKey, profile.email);
}

export function logInDemo(email: string) {
  let profile;
  try {
    profile = readProfile();
  } catch {
    throw new Error("Unable to read your demo profile. Please sign up again.");
  }
  if (!profile || profile.email.toLowerCase() !== email.toLowerCase()) {
    throw new Error(
      "No demo profile found for this email. Please sign up first.",
    );
  }
  sessionStorage.setItem(sessionKey, profile.email);
}

export function logOutDemo() {
  sessionStorage.removeItem(sessionKey);
}
