import { subjects } from "./subjects";

export type Course = {
  id: string;
  code: string;
  subject: string;
  number: string;
  title?: string | null;
};

export function createCourse(subject: string, number: string): Course | null {
  const normalizedNumber = number.trim();
  if (
    !subjects.some((item) => item.code === subject) ||
    !/^\d+$/.test(normalizedNumber)
  )
    return null;
  return {
    id: `course-${subject.toLowerCase()}-${normalizedNumber}`,
    code: `${subject} ${normalizedNumber}`,
    subject,
    number: normalizedNumber,
  };
}
