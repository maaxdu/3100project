import SessionTimePicker from "./SessionTimePicker";
import type { SessionDraft } from "../data/localSessions";
import type { Course } from "../data/courses";

export default function SessionFields({
  draft,
  update,
  courses,
  disabled,
  minimumCapacity = 2,
}: {
  draft: SessionDraft;
  update: <K extends keyof SessionDraft>(
    key: K,
    value: SessionDraft[K],
  ) => void;
  courses: Course[];
  disabled: boolean;
  minimumCapacity?: number;
}) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return (
    <fieldset className="form-fields" disabled={disabled}>
      <div className="form-row">
        <label>
          Course
          <select
            aria-label="Course"
            value={draft.courseId}
            required
            onChange={(event) => update("courseId", event.target.value)}
          >
            <option value="">Choose an enrolled course</option>
            {courses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          Topic
          <input
            value={draft.topic}
            placeholder="What will you study?"
            required
            onChange={(event) => update("topic", event.target.value)}
          />
        </label>
      </div>
      <div className="form-row">
        <label>
          Date
          <input
            type="date"
            value={draft.date}
            min={today}
            required
            onChange={(event) => update("date", event.target.value)}
          />
        </label>
        <SessionTimePicker
          initialValue={draft.time}
          onChange={(time) => update("time", time)}
        />
      </div>
      <label>
        Format
        <select
          aria-label="Format"
          value={draft.format}
          onChange={(event) =>
            update("format", event.target.value as SessionDraft["format"])
          }
        >
          <option>In person</option>
          <option>Virtual</option>
        </select>
      </label>
      {draft.format === "In person" && (
        <div className="form-row">
          <label>
            Building or location
            <input
              value={draft.building}
              placeholder="e.g. Library"
              required
              onChange={(event) => update("building", event.target.value)}
            />
          </label>
          <label>
            Room or meeting spot (optional)
            <input
              value={draft.room}
              placeholder="e.g. Room 104, Fishbowl J, or lobby"
              onChange={(event) => update("room", event.target.value)}
            />
          </label>
        </div>
      )}
      <label>
        Max group size
        <input
          type="number"
          min={Math.max(2, minimumCapacity)}
          max="32767"
          step="1"
          value={draft.capacity}
          required
          onChange={(event) => update("capacity", event.target.value)}
        />
      </label>
      <label>
        Details (optional)
        <textarea
          value={draft.details}
          rows={3}
          placeholder="What should classmates know?"
          onChange={(event) => update("details", event.target.value)}
        />
      </label>
    </fieldset>
  );
}
