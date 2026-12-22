import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../../icons/Icon";
import type { CalendarViewName } from "../../calendar/calendarConfig";
import { CALENDAR_VIEW_CHOICES } from "../../calendar/calendarInteractions";

export function CalendarToolbar({
  leading, filters, rangeLabel, view, onPrevious, onToday, onNext, onViewChange, onCreateNew,
}: {
  leading?: ReactNode;
  filters?: ReactNode;
  rangeLabel: string;
  view: CalendarViewName;
  onPrevious: () => void;
  onToday: () => void;
  onNext: () => void;
  onViewChange: (view: CalendarViewName) => void;
  onCreateNew?: () => void;
}) {
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const viewMenuRef = useRef<HTMLDivElement>(null);
  const currentView = CALENDAR_VIEW_CHOICES.find((item) => item.view === view) ?? CALENDAR_VIEW_CHOICES[1];

  useEffect(() => {
    if (!viewMenuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!viewMenuRef.current?.contains(event.target as Node)) setViewMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setViewMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [viewMenuOpen]);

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
        <div className="calendar-view-switch" ref={viewMenuRef}>
          <button
            type="button"
            className="calendar-view-trigger"
            aria-label={`日历视图：${currentView.label}`}
            aria-haspopup="menu"
            aria-expanded={viewMenuOpen}
            aria-keyshortcuts={`${currentView.keys[0]} ${currentView.keys[1]}`}
            title={`切换日历视图（${currentView.keys[0]} / ${currentView.keys[1]}）`}
            onClick={() => setViewMenuOpen((open) => !open)}
          >
            <span>{currentView.short}</span>
            <Icon name="chevron-right" />
          </button>
          {viewMenuOpen && (
            <div className="calendar-view-menu" role="menu" aria-label="日历视图">
              {CALENDAR_VIEW_CHOICES.map((item) => (
                <button
                  key={item.view}
                  type="button"
                  role="menuitemradio"
                  aria-checked={view === item.view}
                  aria-label={`${item.label}，快捷键 ${item.keys[0]} 或 ${item.keys[1]}`}
                  onClick={() => {
                    setViewMenuOpen(false);
                    onViewChange(item.view);
                  }}
                >
                  <span className="calendar-view-menu-check" aria-hidden="true">{view === item.view ? "✓" : ""}</span>
                  <span>{item.short}</span>
                  <kbd>{item.keys[0]} / {item.keys[1]}</kbd>
                </button>
              ))}
            </div>
          )}
        </div>
        {filters}
        {onCreateNew && <button className="calendar-create-button" aria-label="新建任务" title="新建任务" onClick={onCreateNew}><Icon name="add" /><span>新建任务</span></button>}
      </div>
    </div>
  );
}
