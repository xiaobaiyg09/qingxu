import type { EventContentArg } from "@fullcalendar/core";
import { DRAFT_EVENT_ID } from "../../calendar/calendarConfig";

export function CalendarEventContent({ event, timeText, view }: EventContentArg) {
  if (event.id === DRAFT_EVENT_ID) {
    return (
      <div className="calendar-event-content calendar-draft-event-content" aria-hidden="true">
        <span className="calendar-draft-event-check" />
        <span className="calendar-draft-event-time">{event.allDay ? "新任务" : timeText}</span>
      </div>
    );
  }

  const projectName = String(event.extendedProps.projectName || "收件箱");
  const done = event.extendedProps.status === "done";
  const compact = view.type === "dayGridMonth";
  return (
    <div className={`calendar-event-content${compact ? " compact" : ""}${done ? " done" : ""}`}>
      {compact && <span className="calendar-event-status" aria-hidden="true">{done ? "✓" : ""}</span>}
      <span className="calendar-event-title">{event.title}</span>
      {timeText && <span className="calendar-event-time">{timeText}</span>}
      {!compact && <span className="calendar-event-project">{projectName}</span>}
    </div>
  );
}
