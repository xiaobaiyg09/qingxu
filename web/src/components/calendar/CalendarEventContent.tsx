import type { EventContentArg } from "@fullcalendar/core";
import { GTD_LABELS } from "../../gtdLabels";
import type { GtdState } from "../../types";
import { DRAFT_EVENT_ID } from "../../calendar/calendarConfig";

export function syncCalendarEventElement(content: HTMLElement | null, color: string, label: string) {
  const eventElement = content?.closest<HTMLElement>(".fc-event");
  if (!eventElement) return;
  eventElement.style.setProperty("--calendar-event-color", color);
  eventElement.setAttribute("aria-label", label);
  eventElement.title = label;
}

export function CalendarEventContent({ event, timeText, view }: EventContentArg) {
  const draft = event.id === DRAFT_EVENT_ID;
  const projectName = String(event.extendedProps.projectName || "收件箱");
  const done = event.extendedProps.status === "done";
  const time = event.allDay ? "全天" : timeText.replace(" - ", "–");
  const label = `${event.title}，${time}，${projectName}，${done ? "已完成" : "未完成"}`;

  if (draft) {
    return (
      <div className="calendar-event-content calendar-draft-event-content" aria-hidden="true">
        <span className="calendar-draft-event-check" />
        <span className="calendar-draft-event-time">{event.allDay ? "新任务" : timeText}</span>
      </div>
    );
  }

  const compact = view.type === "dayGridMonth";
  return (
    <div ref={(content) => syncCalendarEventElement(content, event.backgroundColor || "#72977d", label)} className={`calendar-event-content${compact ? " compact" : ""}${done ? " done" : ""}`}>
      {compact && <span className="calendar-event-status" aria-hidden="true">{done ? "✓" : ""}</span>}
      <span className="calendar-event-title">{event.title}</span>
      {timeText && <span className="calendar-event-time">{timeText}</span>}
      {event.extendedProps.gtdState && <span className="calendar-event-gtd">{GTD_LABELS[event.extendedProps.gtdState as GtdState]}</span>}
      {!compact && <span className="calendar-event-project">{projectName}</span>}
    </div>
  );
}
