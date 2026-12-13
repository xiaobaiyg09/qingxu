import type { CalendarViewName } from "../../calendar/calendarConfig";

export function CalendarToolbar({
  rangeLabel, view, expandedTimeRange, onPrevious, onToday, onNext, onViewChange, onToggleTimeRange,
}: {
  rangeLabel: string;
  view: CalendarViewName;
  expandedTimeRange: boolean;
  onPrevious: () => void;
  onToday: () => void;
  onNext: () => void;
  onViewChange: (view: CalendarViewName) => void;
  onToggleTimeRange: () => void;
}) {
  return (
    <div className="calendar-toolbar">
      <strong>{rangeLabel}</strong>
      <div className="calendar-toolbar-actions">
        <button aria-label="上一范围" title="上一范围" onClick={onPrevious}>‹</button>
        <button aria-label="今天" onClick={onToday}>今天</button>
        <button aria-label="下一范围" title="下一范围" onClick={onNext}>›</button>
        {([
          ["timeGridDay", "日视图", "日"],
          ["timeGridWeek", "周视图", "周"],
          ["dayGridMonth", "月视图", "月"],
        ] as const).map(([value, label, text]) => (
          <button key={value} aria-label={label} aria-pressed={view === value} onClick={() => onViewChange(value)}>{text}</button>
        ))}
        <button aria-label={expandedTimeRange ? "收起非工作时段" : "展开完整时段"} onClick={onToggleTimeRange}>
          {expandedTimeRange ? "收起时段" : "完整时段"}
        </button>
      </div>
    </div>
  );
}
