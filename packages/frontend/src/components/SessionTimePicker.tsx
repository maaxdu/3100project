import { useState } from "react";

export default function SessionTimePicker({
  onChange,
  initialValue = "",
}: {
  onChange: (time: string) => void;
  initialValue?: string;
}) {
  const [parts, setParts] = useState(() => {
    if (!/^\d{2}:\d{2}$/.test(initialValue))
      return { hour: "", minute: "", period: "" };
    const [hour, minute] = initialValue.split(":");
    return {
      hour: String(Number(hour) % 12 || 12),
      minute,
      period: Number(hour) >= 12 ? "PM" : "AM",
    };
  });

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
    <fieldset className="time-picker">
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
            {parts.minute &&
              !["00", "10", "20", "30", "40", "50"].includes(parts.minute) && (
                <option value={parts.minute}>{parts.minute}</option>
              )}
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
    </fieldset>
  );
}
