import type { EventContentArg } from "@fullcalendar/core";

export function CalendarEventContent({ event, timeText }: EventContentArg) {
  const projectName = String(event.extendedProps.projectName || "收件箱");
  const done = event.extendedProps.status === "done";
  return (
    <div className={`calendar-event-content${done ? " done" : ""}`}>
      <span className="calendar-event-title">{event.title}</span>
      {timeText && <span className="calendar-event-time">{timeText}</span>}
      <span className="calendar-event-project">{projectName}</span>
    </div>
  );
}
