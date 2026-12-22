import { useEffect, useRef, useState } from "react";
import type { TaskPriority } from "../types";
import { Icon } from "../icons/Icon";
import { TASK_PRIORITY_ICON, TASK_PRIORITY_LABEL, TASK_PRIORITY_MENU_OPTIONS } from "../taskPriority";

export function PriorityMenu({
  priority,
  onChange,
  ariaLabelPrefix = "任务优先级",
}: {
  priority: TaskPriority;
  onChange: (priority: TaskPriority) => void;
  ariaLabelPrefix?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [open]);

  const select = (next: TaskPriority) => {
    setOpen(false);
    triggerRef.current?.focus();
    if (next !== priority) onChange(next);
  };

  return (
    <div className="priority-control" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="td-bar-btn td-priority"
        title={`优先级：${TASK_PRIORITY_LABEL[priority]}`}
        aria-label={`${ariaLabelPrefix}：${TASK_PRIORITY_LABEL[priority]}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={TASK_PRIORITY_ICON[priority]} className={`priority-${["none", "low", "medium", "high"].indexOf(priority)}`} />
      </button>
      {open && (
        <div className="priority-menu" role="menu" aria-label="选择优先级">
          {TASK_PRIORITY_MENU_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              role="menuitemradio"
              aria-checked={priority === option}
              onClick={() => select(option)}
            >
              <Icon name={TASK_PRIORITY_ICON[option]} className={`priority-${["none", "low", "medium", "high"].indexOf(option)}`} />
              <span>{TASK_PRIORITY_LABEL[option]}优先级</span>
              <span className="priority-menu-check" aria-hidden="true">{priority === option ? "✓" : ""}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
