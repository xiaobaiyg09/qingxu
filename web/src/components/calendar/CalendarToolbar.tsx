import type { CalendarViewName } from "../../calendar/calendarConfig";

export function CalendarToolbar({
  rangeLabel, view, earlyExpanded, lateExpanded, onPrevious, onToday, onNext, onViewChange, onToggleEarly, onToggleLate, onCreateNew,
}: {
  rangeLabel: string;
  view: CalendarViewName;
  earlyExpanded: boolean;
  lateExpanded: boolean;
  onPrevious: () => void;
  onToday: () => void;
  onNext: () => void;
  onViewChange: (view: CalendarViewName) => void;
  onToggleEarly: () => void;
  onToggleLate: () => void;
  onCreateNew?: () => void;
}) {
  return (
    <div className="calendar-toolbar">
      <strong>{rangeLabel}</strong>
      <div className="calendar-toolbar-actions">
        {onCreateNew && (
          <button aria-label="新建任务" title="新建任务" onClick={onCreateNew}>＋</button>
        )}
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
        <button aria-label={earlyExpanded ? "收起早间时段" : "展开早间时段"} aria-pressed={earlyExpanded} onClick={onToggleEarly}>
          {earlyExpanded ? "收起早间" : "早间 00–08"}
        </button>
        <button aria-label={lateExpanded ? "收起晚间时段" : "展开晚间时段"} aria-pressed={lateExpanded} onClick={onToggleLate}>
          {lateExpanded ? "收起晚间" : "晚间 21–24"}
        </button>
      </div>
    </div>
  );
}
