import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

type Option = { value: string; label: string };

export default function SearchableSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  allowCustomValue = false,
  invalid = false,
  describedBy,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder: string;
  allowCustomValue?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const selected = options.find((option) => option.value === value);
  const matches = options.filter((option) =>
    option.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    if (open)
      listRef.current?.children[activeIndex]?.scrollIntoView({
        block: "nearest",
      });
  }, [activeIndex, open, query]);

  function choose(option: Option) {
    onChange(option.value);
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
      <label htmlFor={id}>{label}</label>
      <div className="subject-input">
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={
            open && matches[activeIndex] ? `${id}-${activeIndex}` : undefined
          }
          autoComplete="off"
          placeholder={placeholder}
          value={
            allowCustomValue ? value : open ? query : (selected?.label ?? "")
          }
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
            onChange(allowCustomValue ? event.target.value : "");
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="subject-toggle"
          tabIndex={-1}
          aria-label={`${open ? "Close" : "Open"} ${label.toLowerCase()}s`}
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
            aria-label={`${label}s`}
          >
            {matches.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={option.value === value}
                className={index === activeIndex ? "active" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option)}
              >
                {option.label}
              </li>
            ))}
          </ul>
          {matches.length === 0 && (
            <p role="status">No {label.toLowerCase()}s found</p>
          )}
        </div>
      )}
    </div>
  );
}
