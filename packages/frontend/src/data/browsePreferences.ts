import type { Course } from "./courses";
import type { DateFilter, FormatFilter } from "../utils/filterSessions";

export type BrowseFilters = {
  searchQuery: string;
  courseIds: string[];
  when: DateFilter;
  format: FormatFilter;
};

function storageKey(email?: string) {
  return `studysync.browse-filters:${email?.toLowerCase() ?? "guest"}`;
}

export function defaultBrowseFilters(courses: Course[]): BrowseFilters {
  return {
    searchQuery: "",
    courseIds: courses.map((course) => course.id),
    when: "week",
    format: "both",
  };
}

export function readBrowseFilters(
  courses: Course[],
  email?: string,
): BrowseFilters {
  const defaults = defaultBrowseFilters(courses);
  try {
    const raw = sessionStorage.getItem(storageKey(email));
    if (!raw) return defaults;
    const saved = JSON.parse(raw);
    if (
      !saved ||
      typeof saved.searchQuery !== "string" ||
      !Array.isArray(saved.courseIds) ||
      !saved.courseIds.every((id: unknown) => typeof id === "string") ||
      !["today", "week", "any"].includes(saved.when) ||
      !["both", "In person", "Virtual"].includes(saved.format)
    )
      return defaults;
    return {
      searchQuery: saved.searchQuery,
      courseIds: saved.courseIds.filter((id: string) =>
        courses.some((course) => course.id === id),
      ),
      when: saved.when,
      format: saved.format,
    };
  } catch {
    return defaults;
  }
}

export function saveBrowseFilters(filters: BrowseFilters, email?: string) {
  try {
    sessionStorage.setItem(storageKey(email), JSON.stringify(filters));
  } catch {
    /* Filtering still works when browser storage is unavailable. */
  }
}
