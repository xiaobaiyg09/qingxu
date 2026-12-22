import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { placeTaskDatePicker } from "../../calendar/popoverPosition";
import type { Task } from "../../types";
import { setEndClock, type ScheduleDraft } from "../../calendar/scheduleRules";
import { Icon } from "../../icons/Icon";
import {
  changeDraftStart, clearDraft, createDatePickerDraft, selectDateRange, setDraftAllDay,
  setDraftMode, validateDraft, type DatePickerDraft, type DatePickerMode,
} from "./datePickerDraft";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const TIME_OPTIONS = Array.from({ length: 48 }, (_, index) =>
  `${String(Math.floor(index / 2)).padStart(2, "0")}:${index % 2 === 0 ? "00" : "30"}`
);

function toDateString(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dateParts(value: string): [number, number, number] {
  const [year, month, day] = value.split("-").map(Number);
  return [year, month - 1, day];
}

function payloadFromDraft(draft: DatePickerDraft): ScheduleDraft {
  const { mode: _mode, dirty: _dirty, timeMemory: _timeMemory, ...payload } = draft;
  return payload;
}

export function TaskDatePicker({
  task, today, anchorRef, onSave, onClose,
}: {
  task: Task;
  today: string;
  anchorRef: RefObject<HTMLElement | null>;
  onSave: (schedule: ScheduleDraft) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => createDatePickerDraft(task, today));
  const [visibleMonth, setVisibleMonth] = useState(() => dateParts(task.start_date ?? today).slice(0, 2) as [number, number]);
  const [rangeAnchor, setRangeAnchor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstTabRef = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ top: 12, left: 12 });

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const anchor = anchorRef.current;
    if (!dialog || !anchor) return;
    const update = () => {
      const viewport = window.visualViewport;
      const bounds = { width: Math.min(viewport?.width ?? window.innerWidth, window.innerWidth), height: Math.min(viewport?.height ?? window.innerHeight, window.innerHeight) };
      const offset = { left: viewport?.offsetLeft ?? 0, top: viewport?.offsetTop ?? 0 };
      const trigger = anchor.getBoundingClientRect();
      const size = dialog.getBoundingClientRect();
      dialog.style.maxHeight = `${Math.max(0, bounds.height - 24)}px`;
      dialog.style.width = `${Math.min(320, bounds.width - 24)}px`;
      const next = placeTaskDatePicker({ left: trigger.left - offset.left, top: trigger.top - offset.top, width: trigger.width, height: trigger.height }, bounds, { width: Math.min(320, bounds.width - 24), height: Math.min(size.height, bounds.height - 24) });
      setPosition({ left: next.left + offset.left, top: next.top + offset.top });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(dialog);
    observer.observe(document.documentElement);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [anchorRef]);

  useEffect(() => {
    firstTabRef.current?.focus();
  }, []);

  const closeAndRestoreFocus = () => {
    onClose();
    const restore = () => anchorRef.current?.focus();
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(restore);
    else restore();
  };

  const days = useMemo(() => {
    const [year, month] = visibleMonth;
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    const count = new Date(year, month + 1, 0).getDate();
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: count }, (_, index) => index + 1),
    ];
  }, [visibleMonth]);

  const updateMode = (mode: DatePickerMode) => {
    if (draft.mode === mode) return;
    setError("");
    setDraft(setDraftMode(draft, mode, today));
  };

  const chooseDay = (date: string) => {
    setError("");
    if (!rangeAnchor) {
      setRangeAnchor(date);
      setDraft(selectDateRange(draft, date, date));
      return;
    }
    setDraft(selectDateRange(draft, rangeAnchor < date ? rangeAnchor : date, rangeAnchor < date ? date : rangeAnchor));
    setRangeAnchor(null);
  };

  const save = async () => {
    try {
      validateDraft(draft);
      setSaving(true);
      setError("");
      await onSave(payloadFromDraft(draft));
      closeAndRestoreFocus();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeAndRestoreFocus();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])"
    ) ?? []);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  const [year, month] = visibleMonth;
  return (
    <div
      className="task-date-picker" role="dialog" aria-modal="true"
      aria-label="设置任务日期和时间" style={position} tabIndex={-1} ref={dialogRef} onKeyDown={onKeyDown}
    >
      <div className="date-picker-tabs" role="tablist">
        <button ref={firstTabRef} data-autofocus="true" role="tab" aria-selected={draft.mode === "date"} onClick={() => updateMode("date")}>日期</button>
        <button role="tab" aria-selected={draft.mode === "range"} onClick={() => updateMode("range")}>时间段</button>
      </div>

      <div className="date-picker-body">
      <div className="date-picker-fields">
        <label>开始日期<input type="date" value={draft.start_date ?? ""} onChange={(e) => {
          if (draft.mode === "range" && draft.start_time) {
            try { setDraft(changeDraftStart(draft, e.target.value, draft.start_time)); setError(""); }
            catch (caught) { setError(caught instanceof Error ? caught.message : String(caught)); }
          } else setDraft(selectDateRange(draft, e.target.value, draft.end_date ?? e.target.value));
        }} /></label>
        {draft.mode === "range" && (
          <label>开始时间<input type="time" step={60} list="task-time-options" value={draft.start_time ?? ""} onChange={(e) => {
            try { setDraft(changeDraftStart(draft, draft.start_date!, e.target.value)); setError(""); }
            catch (caught) { setError(caught instanceof Error ? caught.message : String(caught)); }
          }} /></label>
        )}
        <label>结束日期<input type="date" value={draft.end_date ?? ""} onChange={(e) => setDraft({ ...draft, end_date: e.target.value, dirty: true })} /></label>
        {draft.mode === "range" && (
          <label>结束时间<input type="time" step={60} list="task-time-options" value={draft.end_time ?? ""} onChange={(e) => {
            try { setDraft({ ...draft, ...setEndClock({ start_date: draft.start_date!, start_time: draft.start_time!, end_date: draft.end_date! }, e.target.value), dirty: true }); setError(""); }
            catch (caught) { setError(caught instanceof Error ? caught.message : String(caught)); }
          }} /></label>
        )}
      </div>
      <datalist id="task-time-options">{TIME_OPTIONS.map((value) => <option key={value} value={value} />)}</datalist>

      <div className="date-picker-month-head">
        <button aria-label="上个月" title="上个月" onClick={() => setVisibleMonth(month === 0 ? [year - 1, 11] : [year, month - 1])}><Icon name="chevron-left" /></button>
        <strong>{year}年{month + 1}月</strong>
        <button aria-label="下个月" title="下个月" onClick={() => setVisibleMonth(month === 11 ? [year + 1, 0] : [year, month + 1])}><Icon name="chevron-right" /></button>
      </div>
      <div className="date-picker-weekdays">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="date-picker-grid">
        {days.map((day, index) => {
          if (day == null) return <span key={`empty-${index}`} />;
          const date = toDateString(year, month, day);
          const inRange = !!draft.start_date && !!draft.end_date && draft.start_date <= date && date <= draft.end_date;
          return <button key={date} className={`${date === today ? " today" : ""}${inRange ? " selected" : ""}`.trim()} onClick={() => chooseDay(date)}>{day}</button>;
        })}
      </div>

      <label className="date-picker-all-day">全天<input type="checkbox" checked={draft.mode === "date"} onChange={(e) => {
        try { setDraft(e.target.checked ? setDraftAllDay(draft, true) : setDraftMode(draft, "range", today)); setError(""); }
        catch (caught) { setError(caught instanceof Error ? caught.message : String(caught)); }
      }} /></label>
      <div className="date-picker-error" role="alert">{error}</div>
      </div>
      <div className="date-picker-actions">
        <button onClick={() => setDraft(clearDraft())} disabled={saving}>清除</button>
        <button className="primary" onClick={save} disabled={saving}>{saving ? "保存中…" : "确定"}</button>
      </div>
    </div>
  );
}
