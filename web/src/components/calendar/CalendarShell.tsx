import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  DRAFT_EVENT_ID, buildCalendarEvents, calendarViewOptions, draftToCalendarEvent, eventAriaLabel,
  needsExpandedTimeRangeParts, type CalendarViewName,
} from "../../calendar/calendarConfig";
import { CalendarEventContent } from "./CalendarEventContent";
import { CalendarToolbar } from "./CalendarToolbar";
import { dropToSchedulePatch, resizeToSchedulePatch, shouldAllowDrag } from "../../calendar/dragSchedule";
import { allDayDropToTimed, timedDropToAllDay } from "../../calendar/allDayConversion";
import type { ScheduleDraft } from "../../calendar/scheduleRules";
import type { CalendarAnchor } from "../../calendar/popoverPosition";

function toLocalDateTime(value: Date): string {
  const date = [value.getFullYear(), String(value.getMonth() + 1).padStart(2, "0"), String(value.getDate()).padStart(2, "0")].join("-");
  const time = [String(value.getHours()).padStart(2, "0"), String(value.getMinutes()).padStart(2, "0")].join(":");
  return date + "T" + time;
}

export function CalendarShell({
  toolbarLeading, toolbarFilters, tasks, projects, view, activeDate, onViewChange, onOpen, onRangeChange, onActiveDateChange,
  onScheduleChange,
  onSelectRange,
  onSelectDate,
  onCreateNew,
  draftSchedule,
  onDraftChange,
  onOpenAnchor,
}: {
  toolbarLeading?: ReactNode;
  toolbarFilters?: ReactNode;
  tasks: Task[];
  projects: Project[];
  view: CalendarViewName;
  activeDate?: string;
  onViewChange: (view: CalendarViewName) => void;
  onOpen: (taskId: number) => void;
  onRangeChange?: (start: string, endInclusive: string) => void;
  onActiveDateChange?: (date: string) => void;
  onScheduleChange?: (taskId: number, patch: ScheduleDraft) => Promise<boolean>;
  onSelectRange?: (selection: { start: string; end: string; anchor?: Pick<CalendarAnchor, "top" | "left"> }) => void;
  onSelectDate?: (date: string, anchor?: Pick<CalendarAnchor, "top" | "left">) => void;
  onCreateNew?: () => void;
  draftSchedule?: ScheduleDraft | null;
  onDraftChange?: (draft: ScheduleDraft) => void;
  onOpenAnchor?: (anchor: CalendarAnchor | null) => void;
}) {
  const calendarRef = useRef<FullCalendar>(null);
  const [rangeLabel, setRangeLabel] = useState("");
  const savingRef = useRef(new Set<number>());
  const draggingRef = useRef(false);
  const [earlyExpanded, setEarlyExpanded] = useState(false);
  const [lateExpanded, setLateExpanded] = useState(false);
  const events = useMemo(() => {
    const list = buildCalendarEvents(tasks, projects);
    const draft = draftSchedule ? draftToCalendarEvent(draftSchedule) : null;
    return draft ? [...list, draft] : list;
  }, [tasks, projects, draftSchedule]);
  const autoExpansion = useMemo(() => needsExpandedTimeRangeParts(tasks), [tasks]);
  const showEarly = earlyExpanded || autoExpansion.early;
  const showLate = lateExpanded || autoExpansion.late;
  const options = calendarViewOptions(view, { early: showEarly, late: showLate }, !!onSelectRange && view !== "dayGridMonth");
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

  // 全天区底部把手：拖动调整全天区高度。
  useEffect(() => {
    const api = calendarRef.current?.getApi();
    const el = api ? (api as unknown as { el: HTMLElement }).el : null;
    if (!el) return;
    const bind = () => {
      const section = el.querySelector<HTMLElement>(".fc-scrollgrid-section-body:not(.fc-scrollgrid-section-liquid)");
      const cell = section?.querySelector<HTMLElement>(":scope > td");
      if (!section || !cell || cell.dataset.alldayResizerBound) return;
      cell.dataset.alldayResizerBound = "1";
      const handle = document.createElement("div");
      handle.className = "calendar-allday-resizer";
      handle.setAttribute("aria-hidden", "true");
      cell.appendChild(handle);
      let startY = 0;
      let startH = 0;
      const onMove = (event: PointerEvent) => {
        const height = Math.max(20, startH + (event.clientY - startY));
        section.style.height = `${height}px`;
        const scroller = cell.querySelector<HTMLElement>(".fc-scroller");
        if (scroller) scroller.style.height = `${height}px`;
      };
      const onUp = () => {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onUp);
      };
      handle.addEventListener("pointerdown", (event) => {
        startY = event.clientY;
        startH = section.getBoundingClientRect().height;
        document.addEventListener("pointermove", onMove);
        document.addEventListener("pointerup", onUp);
        event.preventDefault();
      });
    };
    bind();
    const timer = window.setTimeout(bind, 120);
    return () => window.clearTimeout(timer);
  }, [view, tasks]);

  const datesSet = (arg: DatesSetArg) => {
    setRangeLabel(arg.view.title);
    const anchor = arg.view.calendar.getDate();
    onActiveDateChange?.([anchor.getFullYear(), String(anchor.getMonth() + 1).padStart(2, "0"), String(anchor.getDate()).padStart(2, "0")].join("-"));
    const endInclusive = new Date(arg.end.getTime() - 86_400_000);
    const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    onRangeChange?.(format(arg.start), format(endInclusive));
  };

  const openEvent = (arg: EventClickArg) => {
    if (arg.event.id === DRAFT_EVENT_ID) return;
    if (draggingRef.current) return;
    const container = arg.el.closest(".calendar-main") ?? arg.el.closest(".project-task-workspace") ?? arg.el.closest(".project-calendar");
    if (container) {
      const rect = arg.el.getBoundingClientRect();
      const box = container.getBoundingClientRect();
      onOpenAnchor?.({ top: rect.top - box.top, left: rect.left - box.left, width: rect.width, height: rect.height });
    }
    onOpen(Number(arg.event.id));
  };

  const anchorAt = (clientX: number, clientY: number): Pick<CalendarAnchor, "top" | "left"> | undefined => {
    const root = (calendarRef.current?.getApi() as unknown as { el: HTMLElement } | undefined)?.el;
    const container = root?.closest(".calendar-main") ?? root?.closest(".project-calendar");
    if (!container) return undefined;
    const rect = container.getBoundingClientRect();
    return { top: clientY - rect.top, left: clientX - rect.left };
  };
  const eventDidMount = (arg: EventMountArg) => {
    if (arg.event.id === DRAFT_EVENT_ID) {
      arg.el.classList.add("calendar-draft-event");
      arg.el.setAttribute("aria-hidden", "true");
      return;
    }
    const event = events.find((item) => item.id === arg.event.id);
    if (!event) return;
    arg.el.style.setProperty("--calendar-event-color", event.backgroundColor);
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
    if (arg.event.id === DRAFT_EVENT_ID) {
      if (onDraftChange && draftSchedule) {
        const start = toLocalDateTime(arg.event.start!);
        const end = toLocalDateTime(arg.event.end ?? arg.event.start!);
        onDraftChange({ ...draftSchedule, start_date: start.slice(0, 10), start_time: start.slice(11, 16), end_date: end.slice(0, 10), end_time: end.slice(11, 16), due_date: start.slice(0, 10) });
      }
      return;
    }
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
    if (arg.event.id === DRAFT_EVENT_ID) {
      if (onDraftChange && draftSchedule) {
        const start = toLocalDateTime(arg.event.start!);
        const end = toLocalDateTime(arg.event.end ?? arg.event.start!);
        onDraftChange({ ...draftSchedule, start_date: start.slice(0, 10), start_time: start.slice(11, 16), end_date: end.slice(0, 10), end_time: end.slice(11, 16), due_date: start.slice(0, 10) });
      }
      return;
    }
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
      const date = [arg.date.getFullYear(), String(arg.date.getMonth() + 1).padStart(2, "0"), String(arg.date.getDate()).padStart(2, "0")].join("-");
      if (onSelectDate) onSelectDate(date, arg.jsEvent ? anchorAt(arg.jsEvent.clientX, arg.jsEvent.clientY) : undefined);
      return;
    }
    // 日/周的全天区属于 S-11 的转换入口，不触发快速创建。
    if (arg.allDay) return;
    // 单个时间格单击：预填该格，15 分钟格本身即是一段可用时长。
    const start = toLocalDateTime(arg.date);
    const end = toLocalDateTime(new Date(arg.date.getTime() + 15 * 60_000));
    onSelectRange({ start, end, anchor: arg.jsEvent ? anchorAt(arg.jsEvent.clientX, arg.jsEvent.clientY) : undefined });
  };

  const select = (arg: DateSelectArg) => {
    if (!onSelectRange) return;
    if (arg.allDay) return;
    const start = toLocalDateTime(arg.start);
    const end = toLocalDateTime(arg.end);
    // FullCalendar 的 end 是区间右开边界，选区时长 = end - start。
    onSelectRange({ start, end, anchor: arg.jsEvent ? anchorAt(arg.jsEvent.clientX, arg.jsEvent.clientY) : undefined });
    requestAnimationFrame(() => calendarRef.current?.getApi().unselect());
  };

  return (
    <div className="calendar-shell">
      <CalendarToolbar
        leading={toolbarLeading} filters={toolbarFilters}
        rangeLabel={rangeLabel} view={view} earlyExpanded={showEarly} lateExpanded={showLate}
        onPrevious={() => calendarRef.current?.getApi().prev()}
        onToday={() => calendarRef.current?.getApi().today()}
        onNext={() => calendarRef.current?.getApi().next()}
        onViewChange={changeView}
        onToggleEarly={() => setEarlyExpanded((value) => !value)}
        onToggleLate={() => setLateExpanded((value) => !value)}
        onCreateNew={onCreateNew}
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
          dayHeaderContent={(arg) => view === "dayGridMonth" ? arg.text : <span className="calendar-column-heading"><span>{["周日", "周一", "周二", "周三", "周四", "周五", "周六"][arg.date.getDay()]}</span><strong>{arg.date.getDate()}</strong></span>}
          slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          allDayText="全天"
          {...options}
        />
      </div>
    </div>
  );
}
