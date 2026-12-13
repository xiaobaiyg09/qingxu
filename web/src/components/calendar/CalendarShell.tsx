import { useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { DateClickArg } from "@fullcalendar/interaction";
import zhCnLocale from "@fullcalendar/core/locales/zh-cn";
import type { DatesSetArg, EventClickArg, EventMountArg, MoreLinkArg } from "@fullcalendar/core";
import type { Project, Task } from "../../types";
import {
  buildCalendarEvents, calendarViewOptions, eventAriaLabel, needsExpandedTimeRange, type CalendarViewName,
} from "../../calendar/calendarConfig";
import { CalendarEventContent } from "./CalendarEventContent";
import { CalendarToolbar } from "./CalendarToolbar";

export function CalendarShell({
  tasks, projects, view, expandedTimeRange, activeDate, onViewChange, onToggleTimeRange, onOpen, onRangeChange, onActiveDateChange,
}: {
  tasks: Task[];
  projects: Project[];
  view: CalendarViewName;
  expandedTimeRange: boolean;
  activeDate?: string;
  onViewChange: (view: CalendarViewName) => void;
  onToggleTimeRange: () => void;
  onOpen: (taskId: number) => void;
  onRangeChange?: (start: string, endInclusive: string) => void;
  onActiveDateChange?: (date: string) => void;
}) {
  const calendarRef = useRef<FullCalendar>(null);
  const [rangeLabel, setRangeLabel] = useState("");
  const events = useMemo(() => buildCalendarEvents(tasks, projects), [tasks, projects]);
  const expanded = expandedTimeRange || needsExpandedTimeRange(tasks);
  const options = calendarViewOptions(view, expanded);
  const initialDate = activeDate ? new Date(activeDate + "T00:00:00") : new Date();

  useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (!api || !activeDate) return;
    const current = api.getDate();
    const currentKey = [current.getFullYear(), String(current.getMonth() + 1).padStart(2, "0"), String(current.getDate()).padStart(2, "0")].join("-");
    if (currentKey !== activeDate) api.gotoDate(activeDate);
  }, [activeDate]);

  useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (api && api.view.type !== view) api.changeView(view);
  }, [view]);

  const datesSet = (arg: DatesSetArg) => {
    setRangeLabel(arg.view.title);
    const anchor = arg.view.calendar.getDate();
    onActiveDateChange?.([anchor.getFullYear(), String(anchor.getMonth() + 1).padStart(2, "0"), String(anchor.getDate()).padStart(2, "0")].join("-"));
    const endInclusive = new Date(arg.end.getTime() - 86_400_000);
    const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    onRangeChange?.(format(arg.start), format(endInclusive));
  };

  const openEvent = (arg: EventClickArg) => onOpen(Number(arg.event.id));
  const eventDidMount = (arg: EventMountArg) => {
    const event = events.find((item) => item.id === arg.event.id);
    if (!event) return;
    arg.el.tabIndex = 0;
    arg.el.setAttribute("role", "button");
    arg.el.setAttribute("aria-label", eventAriaLabel(event));
    arg.el.title = eventAriaLabel(event);
  };

  const changeView = (next: CalendarViewName) => {
    calendarRef.current?.getApi().changeView(next);
    onViewChange(next);
  };

  const moreLinkClick = (arg: MoreLinkArg) => {
    calendarRef.current?.getApi().changeView("timeGridDay", arg.date);
    onViewChange("timeGridDay");
    return "timeGridDay";
  };

  const dateClick = (arg: DateClickArg) => {
    if (view === "dayGridMonth") {
      calendarRef.current?.getApi().changeView("timeGridDay", arg.date);
      onViewChange("timeGridDay");
    }
  };

  return (
    <div className="calendar-shell">
      <CalendarToolbar
        rangeLabel={rangeLabel} view={view} expandedTimeRange={expanded}
        onPrevious={() => calendarRef.current?.getApi().prev()}
        onToday={() => calendarRef.current?.getApi().today()}
        onNext={() => calendarRef.current?.getApi().next()}
        onViewChange={changeView}
        onToggleTimeRange={onToggleTimeRange}
      />
      <div className="calendar-canvas">
        <FullCalendar
          ref={calendarRef}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          locale={zhCnLocale}
          headerToolbar={false}
          height="100%"
          initialDate={initialDate}
          events={events}
          eventContent={CalendarEventContent}
          eventClick={openEvent}
          eventDidMount={eventDidMount}
          datesSet={datesSet}
          dateClick={dateClick}
          moreLinkClick={moreLinkClick}
          dayMaxEvents={4}
          nowIndicator
          allDayText="全天"
          {...options}
        />
      </div>
    </div>
  );
}
