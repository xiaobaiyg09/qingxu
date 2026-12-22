import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { DateClickArg } from "@fullcalendar/interaction";
import zhCnLocale from "@fullcalendar/core/locales/zh-cn";
import type {
  DateSelectArg, DatesSetArg, DayCellContentArg, EventChangeArg, EventClickArg, EventDropArg, EventMountArg, MoreLinkArg, SlotLabelContentArg,
} from "@fullcalendar/core";
import type { Project, Task } from "../../types";
import {
  DRAFT_EVENT_ID, buildCalendarEvents, calendarViewOptions, draftToCalendarEvent, eventAriaLabel,
  calendarTimeRangeControlAt, isDraftOnDate, needsExpandedTimeRangeParts, type CalendarViewName,
} from "../../calendar/calendarConfig";
import { CalendarEventContent } from "./CalendarEventContent";
import { CalendarToolbar } from "./CalendarToolbar";
import { dropToSchedulePatch, moveToCalendarDate, resizeToSchedulePatch, shouldAllowDrag } from "../../calendar/dragSchedule";
import { allDayDropToTimed, timedDropToAllDay } from "../../calendar/allDayConversion";
import type { ScheduleDraft } from "../../calendar/scheduleRules";
import type { CalendarAnchor } from "../../calendar/popoverPosition";
import { calendarScrollAnchor, calendarViewFromShortcut } from "../../calendar/calendarInteractions";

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

  // 数据加载后若扩展了早晚时段，FullCalendar 会保留旧的像素滚动值；重新定位到当前时刻附近。
  useEffect(() => {
    if (view === "dayGridMonth") return;
    const frame = requestAnimationFrame(() => {
      calendarRef.current?.getApi().scrollToTime(calendarScrollAnchor(new Date()));
    });
    return () => cancelAnimationFrame(frame);
  }, [autoExpansion.early, autoExpansion.late]);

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
    const api = calendarRef.current?.getApi();
    api?.changeView(next);
    onViewChange(next);
    if (next !== "dayGridMonth") {
      requestAnimationFrame(() => api?.scrollToTime(calendarScrollAnchor(new Date())));
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      const next = calendarViewFromShortcut(event);
      if (!next || next === view) return;
      event.preventDefault();
      changeView(next);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view, onViewChange]);

  const dayCellClassNames = (arg: DayCellContentArg) => {
    if (view !== "dayGridMonth") return [];
    return isDraftOnDate(draftSchedule ?? null, toLocalDateTime(arg.date).slice(0, 10)) ? ["calendar-selection-day"] : [];
  };

  const moreLinkClick = (arg: MoreLinkArg) => {
    calendarRef.current?.getApi().changeView("timeGridDay", arg.date);
    onViewChange("timeGridDay");
    return "timeGridDay";
  };

  const slotLabelContent = (arg: SlotLabelContentArg) => {
    const control = calendarTimeRangeControlAt(view, arg.date.getHours(), showEarly, showLate);
    if (!control) return arg.text;
    const label = control.kind === "early" ? "早间" : "晚间";
    const action = control.expanded ? "收起" : "展开";
    return (
      <button
        type="button"
        className={`calendar-axis-range calendar-axis-range-${control.kind}`}
        aria-label={`${action}${label}时段`}
        aria-pressed={control.expanded}
        title={`${action}${label}时段 ${control.rangeLabel}`}
        onClick={() => control.kind === "early" ? setEarlyExpanded((value) => !value) : setLateExpanded((value) => !value)}
      >
        <span>{label}</span>
        <small>{control.expanded ? action : control.rangeLabel}</small>
      </button>
    );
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
      if (view === "dayGridMonth") {
        patch = moveToCalendarDate(task, start.slice(0, 10));
      } else if (task.schedule_type === "all_day" && !arg.event.allDay) {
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
        rangeLabel={rangeLabel} view={view}
        onPrevious={() => calendarRef.current?.getApi().prev()}
        onToday={() => calendarRef.current?.getApi().today()}
        onNext={() => calendarRef.current?.getApi().next()}
        onViewChange={changeView}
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
          eventDurationEditable={editable && view !== "dayGridMonth"}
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
          dayCellClassNames={dayCellClassNames}
          dayMaxEvents={4}
          nowIndicator
          dayHeaderContent={(arg) => arg.view.type === "dayGridMonth" ? arg.text : <span className="calendar-column-heading"><span>{["周日", "周一", "周二", "周三", "周四", "周五", "周六"][arg.date.getDay()]}</span><strong>{arg.date.getDate()}</strong></span>}
          slotLabelContent={slotLabelContent}
          slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          allDayText="全天"
          scrollTime={calendarScrollAnchor(new Date())}
          {...options}
        />
      </div>
    </div>
  );
}
