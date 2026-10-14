export type Session = {
  id: string;
  courseId: string;
  course: string;
  topic: string;
  format: "In person" | "Virtual";
  time: string;
  date: string;
  startsAt: string;
  location: string;
  building?: string;
  room?: string;
  host: string;
  going: number;
  capacity: number;
  details?: string;
  creatorEmail?: string;
};

export const sessions: Session[] = [
  {
    id: "recursion-review",
    courseId: "course-csc-202",
    course: "CSC 202",
    topic: "Recursion review",
    format: "In person",
    time: "Thu 7 PM",
    date: "Thursday · 7–9 PM",
    startsAt: "2026-10-15T19:00:00-07:00",
    location: "Example Library, Room 202",
    host: "Alex P.",
    going: 3,
    capacity: 5,
  },
  {
    id: "midterm-prep",
    courseId: "course-math-143",
    course: "MATH 143",
    topic: "Midterm 2 prep",
    format: "Virtual",
    time: "Fri 4 PM",
    date: "Friday · 4–6 PM",
    startsAt: "2026-10-16T16:00:00-07:00",
    location: "Virtual",
    host: "Priya S.",
    going: 2,
    capacity: 6,
  },
  {
    id: "lab-help",
    courseId: "course-phys-141",
    course: "PHYS 141",
    topic: "Lab 5 help",
    format: "In person",
    time: "Sat 1 PM",
    date: "Saturday · 1–3 PM",
    startsAt: "2026-10-17T13:00:00-07:00",
    location: "Example Library, Room 104",
    host: "Diego M.",
    going: 1,
    capacity: 4,
  },
  {
    id: "recursion-trees",
    courseId: "course-csc-202",
    course: "CSC 202",
    topic: "Recursion + trees",
    format: "Virtual",
    time: "Fri 3 PM",
    date: "Friday · 3–5 PM",
    startsAt: "2026-10-09T15:00:00-07:00",
    location: "Virtual",
    host: "Maya R.",
    going: 2,
    capacity: 6,
  },
  {
    id: "series-practice",
    courseId: "course-math-143",
    course: "MATH 143",
    topic: "Series practice",
    format: "In person",
    time: "Mon 6 PM",
    date: "Monday · 6–8 PM",
    startsAt: "2026-10-12T18:00:00-07:00",
    location: "Example Library, Room 104",
    host: "Lena T.",
    going: 4,
    capacity: 5,
  },
  {
    id: "midterm-review",
    courseId: "course-phys-141",
    course: "PHYS 141",
    topic: "Midterm 1 review",
    format: "Virtual",
    time: "Tue 8 PM",
    date: "Tuesday · 8–9 PM",
    startsAt: "2026-10-13T20:00:00-07:00",
    location: "Virtual",
    host: "Omar H.",
    going: 3,
    capacity: 8,
  },
];
