// Display model shared by the real browse feed and existing local session pages.
export type SessionSummary = {
  id: string;
  courseId: string;
  course: string;
  topic: string;
  searchTopic?: string | null;
  startsAt: string | null;
  format: "In person" | "Virtual" | null;
  host: string;
  going: number;
  capacity: number | null;
};
