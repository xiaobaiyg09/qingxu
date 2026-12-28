import { useEffect, useRef, useState } from "react";

export function FilterDropdown<T extends string>({ value, onChange, options, ariaLabel, className = "" }: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string }>;
  ariaLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const pointer = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", pointer); document.removeEventListener("keydown", key); };
  }, [open]);
  const selected = options.find(option => option.value === value)?.label ?? "";
  return <div className={`calendar-filters ${className}`} ref={rootRef}>
    <button ref={triggerRef} type="button" className="calendar-filters-summary" aria-label={`${ariaLabel}，当前${selected}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>
      <span>{selected}</span><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && <div className="calendar-filter-menu calendar-filter-menu-single" role="listbox" aria-label={ariaLabel}>{options.map(option => <button key={option.value} type="button" role="option" aria-selected={value === option.value} className={value === option.value ? "is-selected" : ""} onClick={() => { onChange(option.value); setOpen(false); triggerRef.current?.focus(); }}><span className="calendar-filter-option-check" aria-hidden="true">{value === option.value ? "✓" : ""}</span>{option.label}</button>)}</div>}
  </div>;
}
