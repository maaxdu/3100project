import { useState } from "react";

export default function SessionTimePicker({
  onChange,
}: {
  onChange: (time: string) => void;
}) {
  const [parts, setParts] = useState({ hour: "", minute: "", period: "" });

  function update(key: keyof typeof parts, value: string) {
    const next = { ...parts, [key]: value };
    setParts(next);
    if (!next.hour || !next.minute || !next.period) {
      onChange("");
      return;
    }
    const hour = (Number(next.hour) % 12) + (next.period === "PM" ? 12 : 0);
    onChange(`${String(hour).padStart(2, "0")}:${next.minute}`);
  }

  return (
    <fieldset>
      <legend>Time</legend>
      <div className="time-selects">
        <label>
          <span className="time-part-label">Hour</span>
          <select
            aria-label="Hour"
            value={parts.hour}
            required
            onChange={(event) => update("hour", event.target.value)}
          >
            <option value="">Hour</option>
            {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((hour) => (
              <option key={hour} value={hour}>
                {hour}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="time-part-label">Minute</span>
          <select
            aria-label="Minute"
            value={parts.minute}
            required
            onChange={(event) => update("minute", event.target.value)}
          >
            <option value="">Minute</option>
            {["00", "10", "20", "30", "40", "50"].map((minute) => (
              <option key={minute} value={minute}>
                {minute}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="time-part-label">AM / PM</span>
          <select
            aria-label="AM or PM"
            value={parts.period}
            required
            onChange={(event) => update("period", event.target.value)}
          >
            <option value="">AM/PM</option>
            <option>AM</option>
            <option>PM</option>
          </select>
        </label>
      </div>
      <p className="muted small time-hint">
        Choose an hour, minute, and AM or PM.
      </p>
    </fieldset>
  );
}
