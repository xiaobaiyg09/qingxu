import { useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { DateClickArg } from "@fullcalendar/interaction";
import zhCnLocale from "@fullcalendar/core/locales/zh-cn";
import type {
  DateSelectArg, DatesSetArg, EventChangeArg, EventClickArg, EventDropArg, EventMountArg, MoreLinkArg,
} from "@fullcalendar/core";
import type { Project, Task } from "../../types";
import {
  buildCalendarEvents, calendarViewOptions, eventAriaLabel, needsExpandedTimeRange, type CalendarViewName,
} from "../../calendar/calendarConfig";
import { CalendarEventContent } from "./CalendarEventContent";
import { CalendarToolbar } from "./CalendarToolbar";
import { dropToSchedulePatch, resizeToSchedulePatch, shouldAllowDrag } from "../../calendar/dragSchedule";
import { allDayDropToTimed, timedDropToAllDay } from "../../calendar/allDayConversion";
import type { ScheduleDraft } from "../../calendar/scheduleRules";

function toLocalDateTime(value: Date): string {
  const date = [value.getFullYear(), String(value.getMonth() + 1).padStart(2, "0"), String(value.getDate()).padStart(2, "0")].join("-");
  const time = [String(value.getHours()).padStart(2, "0"), String(value.getMinutes()).padStart(2, "0")].join(":");
  return date + "T" + time;
}

export function CalendarShell({
  tasks, projects, view, expandedTimeRange, activeDate, onViewChange, onToggleTimeRange, onOpen, onRangeChange, onActiveDateChange,
  onScheduleChange,
  onSelectRange,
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
  onScheduleChange?: (taskId: number, patch: ScheduleDraft) => Promise<boolean>;
  onSelectRange?: (selection: { start: string; end: string }) => void;
}) {
  const calendarRef = useRef<FullCalendar>(null);
  const [rangeLabel, setRangeLabel] = useState("");
  const savingRef = useRef(new Set<number>());
  const draggingRef = useRef(false);
  const events = useMemo(() => buildCalendarEvents(tasks, projects), [tasks, projects]);
  const expanded = expandedTimeRange || needsExpandedTimeRange(tasks);
  const options = calendarViewOptions(view, expanded, !!onSelectRange && view !== "dayGridMonth");
  const editable = !!onScheduleChange && shouldAllowDrag(view);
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

  const openEvent = (arg: EventClickArg) => {
    if (draggingRef.current) return;
    onOpen(Number(arg.event.id));
  };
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

  const commit = async (taskId: number, patch: ScheduleDraft | null, revert: () => void) => {
    if (!patch || !onScheduleChange) {
      revert();
      draggingRef.current = false;
      return;
    }
    if (savingRef.current.has(taskId)) {
      revert();
      draggingRef.current = false;
      return;
    }
    savingRef.current.add(taskId);
    try {
      const ok = await onScheduleChange(taskId, patch);
      if (!ok) revert();
    } catch {
      revert();
    } finally {
      savingRef.current.delete(taskId);
      draggingRef.current = false;
    }
  };

  const eventDrop = (arg: EventDropArg) => {
    draggingRef.current = true;
    const task = tasks.find((item) => item.id === Number(arg.event.id));
    const start = toLocalDateTime(arg.event.start!);
    const end = toLocalDateTime(arg.event.end ?? arg.event.start!);
    let patch: ScheduleDraft | null = null;
    if (task) {
      if (task.schedule_type === "all_day" && !arg.event.allDay) {
        patch = allDayDropToTimed(task, { start, end });
      } else if (task.schedule_type === "timed" && arg.event.allDay) {
        patch = timedDropToAllDay(task, start.slice(0, 10));
      } else {
        patch = dropToSchedulePatch(task, { start, end, allDay: arg.event.allDay });
      }
    }
    void commit(Number(arg.event.id), patch, () => arg.revert());
  };

  const eventResize = (arg: EventChangeArg) => {
    draggingRef.current = true;
    const task = tasks.find((item) => item.id === Number(arg.event.id));
    const patch = task ? resizeToSchedulePatch(task, {
      start: toLocalDateTime(arg.event.start!), end: toLocalDateTime(arg.event.end ?? arg.event.start!), allDay: arg.event.allDay,
    }) : null;
    void commit(Number(arg.event.id), patch, () => arg.revert());
  };

  const eventDragStart = () => { draggingRef.current = true; };
  const eventDragStop = () => { draggingRef.current = false; };
  const eventResizeStart = () => { draggingRef.current = true; };
  const eventResizeStop = () => { draggingRef.current = false; };

  const dateClick = (arg: DateClickArg) => {
    if (!onSelectRange) return;
    if (view === "dayGridMonth") {
      calendarRef.current?.getApi().changeView("timeGridDay", arg.date);
      onViewChange("timeGridDay");
      return;
    }
    // 日/周的全天区属于 S-11 的转换入口，不触发快速创建。
    if (arg.allDay) return;
    // 单个时间格单击：预填该格，长度不足以一小时时由创建逻辑补足。
    const start = toLocalDateTime(arg.date);
    const end = toLocalDateTime(new Date(arg.date.getTime() + 30 * 60_000));
    onSelectRange({ start, end });
  };

  const select = (arg: DateSelectArg) => {
    if (!onSelectRange) return;
    if (arg.allDay) return;
    const start = toLocalDateTime(arg.start);
    const end = toLocalDateTime(arg.end);
    // FullCalendar 的 end 是区间右开边界，选区时长 = end - start。
    onSelectRange({ start, end });
    requestAnimationFrame(() => calendarRef.current?.getApi().unselect());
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
          eventStartEditable={editable}
          eventDurationEditable={editable}
          eventDragStart={eventDragStart}
          eventDragStop={eventDragStop}
          eventDrop={eventDrop}
          eventResizeStart={eventResizeStart}
          eventResizeStop={eventResizeStop}
          eventResize={eventResize}
          datesSet={datesSet}
          dateClick={dateClick}
          select={select}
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
