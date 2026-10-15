import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { subjects } from "../data/subjects";
import type { Subject } from "../data/subjects";

function subjectLabel(subject: Subject) {
  return `${subject.name === subject.code ? subject.code : `${subject.name} (${subject.code})`}${subject.campus ? ` · ${subject.campus}` : ""}`;
}

export default function SubjectSelect({
  value,
  onChange,
  options = subjects,
}: {
  value: string;
  onChange: (value: string) => void;
  options?: Subject[];
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const selected = options.find((subject) => subject.code === value);
  const matches = options.filter((subject) =>
    subjectLabel(subject).toLowerCase().includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    if (open)
      listRef.current?.children[activeIndex]?.scrollIntoView({
        block: "nearest",
      });
  }, [activeIndex, open, query]);

  function choose(subject: Subject) {
    onChange(subject.code);
    setOpen(false);
    setQuery("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setQuery("");
        setActiveIndex(
          event.key === "ArrowDown" ? 0 : Math.max(0, options.length - 1),
        );
      } else {
        setActiveIndex((index) =>
          matches.length === 0
            ? 0
            : (index + (event.key === "ArrowDown" ? 1 : -1) + matches.length) %
              matches.length,
        );
      }
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (matches[activeIndex]) choose(matches[activeIndex]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setQuery("");
    }
  }

  return (
    <div
      className="subject-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setQuery("");
        }
      }}
    >
      <label htmlFor={id}>Subject</label>
      <div className="subject-input">
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={
            open && matches[activeIndex]
              ? `${id}-${matches[activeIndex].code}`
              : undefined
          }
          autoComplete="off"
          placeholder="Search subjects…"
          value={open ? query : selected ? subjectLabel(selected) : ""}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActiveIndex(0);
          }}
          onClick={() => {
            if (!open) {
              setOpen(true);
              setQuery("");
              setActiveIndex(0);
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            onChange("");
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="subject-toggle"
          tabIndex={-1}
          aria-label={open ? "Close subjects" : "Open subjects"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            inputRef.current?.focus();
            setOpen(!open);
            setQuery("");
            setActiveIndex(0);
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
            style={{ transform: open ? "rotate(180deg)" : undefined }}
          >
            <path d="m4 7 6 6 6-6" />
          </svg>
        </button>
      </div>
      {open && (
        <div className="subject-menu">
          <ul
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            tabIndex={-1}
            aria-label="Subjects"
          >
            {matches.map((subject, index) => (
              <li
                key={subject.code}
                id={`${id}-${subject.code}`}
                role="option"
                aria-selected={subject.code === value}
                className={index === activeIndex ? "active" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(subject)}
              >
                {subjectLabel(subject)}
              </li>
            ))}
          </ul>
          {matches.length === 0 && <p role="status">No subjects found</p>}
        </div>
      )}
    </div>
  );
}
