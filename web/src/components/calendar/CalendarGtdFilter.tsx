import { useEffect, useRef, useState } from "react";
import type { TaskGtdFilterValue } from "../TaskGtdFilter";

const options: Array<{ value: TaskGtdFilterValue; label: string }> = [
  { value: "all", label: "全部去向" },
  { value: "action", label: "行动" },
  { value: "waiting", label: "等待" },
  { value: "reference", label: "参考" },
  { value: "someday", label: "将来也许" },
];

export function CalendarGtdFilter({ value, onChange }: {
  value: TaskGtdFilterValue;
  onChange: (value: TaskGtdFilterValue) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selectedLabel = options.find((option) => option.value === value)?.label ?? "全部去向";
  return (
    <div className="calendar-filters calendar-gtd-filter" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`calendar-filters-summary${value === "all" ? "" : " has-selection"}`}
        aria-label={`按任务去向筛选，当前${selectedLabel}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{selectedLabel}</span>
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div className="calendar-filter-menu calendar-filter-menu-single" role="listbox" aria-label="任务去向">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="option"
            aria-selected={value === option.value}
            className={value === option.value ? "is-selected" : ""}
            onClick={() => {
              onChange(option.value);
              setOpen(false);
              triggerRef.current?.focus();
            }}
          >
            <span className="calendar-filter-option-check" aria-hidden="true">{value === option.value ? "✓" : ""}</span>
            {option.label}
          </button>
        ))}
      </div>}
    </div>
  );
}
