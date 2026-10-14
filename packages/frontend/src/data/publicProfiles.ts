import type { DemoProfile } from "./demoAuth";

export type PublicProfile = {
  name: string;
  pronouns: string;
  year: string;
  major: string;
  courses: string[];
};

const storageKey = "studysync.demo-public-profiles";

export function toPublicProfile(profile: DemoProfile): PublicProfile {
  return {
    name: `${profile.firstName} ${profile.lastName}`,
    pronouns: profile.pronouns,
    year: profile.year,
    major: profile.major,
    courses: profile.courses.map((course) => course.code),
  };
}

export function savePublicProfile(profile: DemoProfile) {
  let records: Record<string, PublicProfile> = {};
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      records = parsed;
  } catch {
    /* Rebuild this optional public-profile cache if unreadable. */
  }
  records[profile.email.toLowerCase()] = toPublicProfile(profile);
  localStorage.setItem(storageKey, JSON.stringify(records));
}

export function getPublicProfile(email?: string): PublicProfile | null {
  if (!email) return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const item = JSON.parse(raw)?.[email.toLowerCase()];
    if (
      !item ||
      ![item.name, item.pronouns, item.year, item.major].every(
        (value) => typeof value === "string",
      ) ||
      !Array.isArray(item.courses) ||
      !item.courses.every((code: unknown) => typeof code === "string")
    )
      return null;
    return {
      name: item.name,
      pronouns: item.pronouns,
      year: item.year,
      major: item.major,
      courses: item.courses,
    };
  } catch {
    return null;
  }
}
