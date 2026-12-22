import type { ReactNode } from "react";
import { Icon } from "../../icons/Icon";
import type { CalendarViewName } from "../../calendar/calendarConfig";

export function CalendarToolbar({
  leading, filters, rangeLabel, view, earlyExpanded, lateExpanded, onPrevious, onToday, onNext, onViewChange, onToggleEarly, onToggleLate, onCreateNew,
}: {
  leading?: ReactNode;
  filters?: ReactNode;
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
      <div className="calendar-toolbar-heading">
        {leading}
        <div className="calendar-title-block"><span className="calendar-eyebrow"><Icon name="date-unselected" />日历</span><strong>{rangeLabel}</strong></div>
      </div>
      <div className="calendar-toolbar-actions">
        <div className="calendar-date-nav" role="group" aria-label="日期导航">
          <button aria-label="上一范围" title="上一范围" onClick={onPrevious}><Icon name="chevron-left" /></button>
          <button aria-label="今天" onClick={onToday}>今天</button>
          <button aria-label="下一范围" title="下一范围" onClick={onNext}><Icon name="chevron-right" /></button>
        </div>
        <div className="calendar-view-switch" role="group" aria-label="日历视图">
          {([
            ["timeGridDay", "日视图", "日"],
            ["timeGridWeek", "周视图", "周"],
            ["dayGridMonth", "月视图", "月"],
          ] as const).map(([value, label, text]) => (
            <button key={value} aria-label={label} aria-pressed={view === value} onClick={() => onViewChange(value)}>{text}</button>
          ))}
        </div>
        {onCreateNew && <button className="calendar-create-button" aria-label="新建任务" title="新建任务" onClick={onCreateNew}><Icon name="add" /><span>新建任务</span></button>}
      </div>
      <div className="calendar-toolbar-meta">
        {view !== "dayGridMonth" ? <div className="calendar-hours" role="group" aria-label="显示时段">
          <span>显示时段</span>
          <button aria-label={earlyExpanded ? "收起早间时段" : "展开早间时段"} aria-pressed={earlyExpanded} onClick={onToggleEarly}>早间 <span>00–08</span></button>
          <button aria-label={lateExpanded ? "收起晚间时段" : "展开晚间时段"} aria-pressed={lateExpanded} onClick={onToggleLate}>晚间 <span>21–24</span></button>
        </div> : <span className="calendar-month-hint">点击日期安排任务</span>}
        {filters}
      </div>
    </div>
  );
}
