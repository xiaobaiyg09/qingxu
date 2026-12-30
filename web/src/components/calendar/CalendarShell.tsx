import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { DateClickArg } from "@fullcalendar/interaction";
import zhCnLocale from "@fullcalendar/core/locales/zh-cn";
import type {
  DateSelectArg, DatesSetArg, DayCellContentArg, EventChangeArg, EventClickArg, EventDropArg, EventMountArg,
} from "@fullcalendar/core";
import type { Project, Task } from "../../types";
import { api as http } from "../../api";
import {
  DRAFT_EVENT_ID, buildCalendarEvents, calendarViewOptions, draftToCalendarEvent, eventAriaLabel,
  isDraftOnDate, type CalendarViewName,
} from "../../calendar/calendarConfig";
import { CalendarEventContent } from "./CalendarEventContent";
import { CalendarToolbar } from "./CalendarToolbar";
import { dropToSchedulePatch, moveToCalendarDate, resizeToSchedulePatch, shouldAllowDrag } from "../../calendar/dragSchedule";
import { allDayDropToTimed, timedDropToAllDay } from "../../calendar/allDayConversion";
import type { ScheduleDraft } from "../../calendar/scheduleRules";
import type { CalendarAnchor } from "../../calendar/popoverPosition";
import { calendarScrollAnchor, calendarViewFromShortcut } from "../../calendar/calendarInteractions";
import { ALL_DAY_HEIGHT_DEFAULT, allDayHeightAfterDrag, clampAllDayHeight, loadAllDayHeight, saveAllDayHeight } from "../../calendar/allDayResize";
import {
  DEFAULT_HIDDEN_AFTER_HOUR, DEFAULT_HIDDEN_BEFORE_HOUR, HIDDEN_HOUR_HEIGHT,
  hiddenHourAfterDrag, hiddenTimeGridRange, hourAlignedScrollTime, type HiddenTimeEdge,
} from "../../calendar/hiddenTimeRange";

function toLocalDateTime(value: Date): string {
  const date = [value.getFullYear(), String(value.getMonth() + 1).padStart(2, "0"), String(value.getDate()).padStart(2, "0")].join("-");
  const time = [String(value.getHours()).padStart(2, "0"), String(value.getMinutes()).padStart(2, "0")].join(":");
  return date + "T" + time;
}

export function CalendarShell({
  toolbarLeading, toolbarFilters, tasks, projects, view, activeDate, onViewChange, onOpen, onRangeChange, onActiveDateChange, onTaskDeleted,
  onScheduleChange,
  onSelectRange,
  onSelectDate,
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
  onTaskDeleted?: () => void;
  onScheduleChange?: (taskId: number, patch: ScheduleDraft) => Promise<boolean>;
  onSelectRange?: (selection: { start: string; end: string; anchor?: Pick<CalendarAnchor, "top" | "left"> }) => void;
  onSelectDate?: (date: string, anchor?: Pick<CalendarAnchor, "top" | "left">) => void;
  draftSchedule?: ScheduleDraft | null;
  onDraftChange?: (draft: ScheduleDraft) => void;
  onOpenAnchor?: (anchor: CalendarAnchor | null) => void;
}) {
  const calendarRef = useRef<FullCalendar>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [rangeLabel, setRangeLabel] = useState("");
  const savingRef = useRef(new Set<number>());
  const draggingRef = useRef(false);
  const [allDayHeight, setAllDayHeight] = useState(() => typeof localStorage === "undefined" ? ALL_DAY_HEIGHT_DEFAULT : loadAllDayHeight(localStorage));
  const [resizingAllDay, setResizingAllDay] = useState(false);
  const allDayDragRef = useRef<{ startY: number; startHeight: number } | null>(null);
  const [hiddenBefore, setHiddenBefore] = useState(DEFAULT_HIDDEN_BEFORE_HOUR);
  const [hiddenAfter, setHiddenAfter] = useState(DEFAULT_HIDDEN_AFTER_HOUR);
  const [adjustingHidden, setAdjustingHidden] = useState(false);
  const [hiddenAdjustFocus, setHiddenAdjustFocus] = useState<HiddenTimeEdge>("top");
  const [draggingHiddenEdge, setDraggingHiddenEdge] = useState<HiddenTimeEdge | null>(null);
  const [eventMenu, setEventMenu] = useState<{ id: number; x: number; y: number } | null>(null);
  const eventMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!eventMenu) return;
    const closeOutside = (event: PointerEvent) => {
      if (!eventMenuRef.current?.contains(event.target as Node)) setEventMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setEventMenu(null); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [eventMenu]);
  useEffect(() => {
    if (typeof localStorage !== "undefined") saveAllDayHeight(localStorage, allDayHeight);
  }, [allDayHeight]);
  const hiddenDragRef = useRef<{ edge: HiddenTimeEdge; startY: number; startHour: number; otherHour: number } | null>(null);
  const events = useMemo(() => {
    const list = buildCalendarEvents(tasks, projects);
    const draft = draftSchedule ? draftToCalendarEvent(draftSchedule) : null;
    return draft ? [...list, draft] : list;
  }, [tasks, projects, draftSchedule]);
  const options = {
    ...calendarViewOptions(view, !!onSelectRange && view !== "dayGridMonth"),
    ...(view === "dayGridMonth" ? {} : hiddenTimeGridRange(adjustingHidden, hiddenBefore, hiddenAfter)),
  };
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

  useEffect(() => {
    if (!adjustingHidden || view === "dayGridMonth") return;
    const boundary = hiddenAdjustFocus === "top" ? hiddenBefore : hiddenAfter;
    const scrollHour = Math.max(0, Math.min(22, boundary - 2));
    const frame = requestAnimationFrame(() => {
      calendarRef.current?.getApi().scrollToTime(`${String(scrollHour).padStart(2, "0")}:00:00`);
    });
    return () => cancelAnimationFrame(frame);
  }, [adjustingHidden, hiddenAdjustFocus]);

  useEffect(() => {
    if (view === "dayGridMonth" || !adjustingHidden) return;
    let retry = 0;
    let scroller: HTMLElement | null = null;
    const update = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const beforeLabel = canvas.querySelector<HTMLElement>(`.fc-timegrid-slot-label[data-time="${String(hiddenBefore).padStart(2, "0")}:00:00"]`);
      const afterHour = Math.min(23, hiddenAfter);
      const afterLabel = canvas.querySelector<HTMLElement>(`.fc-timegrid-slot-label[data-time="${String(afterHour).padStart(2, "0")}:00:00"]`);
      if (!beforeLabel || !afterLabel) {
        retry = window.setTimeout(update, 0);
        return;
      }
      const canvasTop = canvas.getBoundingClientRect().top;
      const beforeTop = beforeLabel.getBoundingClientRect().top - canvasTop;
      const afterTop = hiddenAfter === 24
        ? afterLabel.getBoundingClientRect().bottom - canvasTop
        : afterLabel.getBoundingClientRect().top - canvasTop;
      canvas.style.setProperty("--calendar-hidden-before-y", `${beforeTop}px`);
      canvas.style.setProperty("--calendar-hidden-after-y", `${afterTop}px`);
    };
    const connect = () => {
      const canvas = canvasRef.current;
      scroller = canvas?.querySelector<HTMLElement>(".fc-timegrid .fc-scroller-harness-liquid > .fc-scroller") ?? null;
      if (!canvas || !scroller) {
        retry = window.setTimeout(connect, 0);
        return;
      }
      scroller.addEventListener("scroll", update, { passive: true });
      window.addEventListener("resize", update);
      update();
    };
    const frame = requestAnimationFrame(connect);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(retry);
      scroller?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [adjustingHidden, hiddenBefore, hiddenAfter, view, allDayHeight]);

  useEffect(() => {
    const removeBoundary = () => {
      canvasRef.current?.style.removeProperty("--calendar-all-day-boundary");
      canvasRef.current?.style.removeProperty("--calendar-timegrid-left");
      canvasRef.current?.style.removeProperty("--calendar-timegrid-axis-width");
      canvasRef.current?.style.removeProperty("--calendar-timegrid-top");
      canvasRef.current?.style.removeProperty("--calendar-timegrid-bottom");
      canvasRef.current?.style.removeProperty("--calendar-grid-continuation");
      canvasRef.current?.style.removeProperty("--calendar-timegrid-scroll");
      canvasRef.current?.style.removeProperty("--calendar-hidden-bottom-y");
    };
    if (view === "dayGridMonth") {
      removeBoundary();
      return;
    }
    let retry = 0;
    let observer: ResizeObserver | null = null;
    let scroller: HTMLElement | null = null;
    let updateScroll: (() => void) | null = null;
    const connect = () => {
      const canvas = canvasRef.current;
      const body = canvas?.querySelector<HTMLElement>(".fc-daygrid-body");
      if (!canvas || !body) {
        retry = window.setTimeout(connect, 0);
        return;
      }
      const updateBoundary = () => {
        const canvasRect = canvas.getBoundingClientRect();
        const boundary = Math.round(body.getBoundingClientRect().bottom - canvasRect.top);
        canvas.style.setProperty("--calendar-all-day-boundary", `${boundary}px`);
        const timelineScroller = canvas.querySelector<HTMLElement>(".fc-timegrid .fc-scroller-harness-liquid > .fc-scroller");
        if (timelineScroller) {
          const updateScrollerPosition = () => {
            const paddingBottom = Number.parseFloat(getComputedStyle(timelineScroller).paddingBottom) || 0;
            canvas.style.setProperty("--calendar-timegrid-scroll", `${timelineScroller.scrollTop}px`);
            canvas.style.setProperty("--calendar-hidden-bottom-y", `${timelineScroller.scrollHeight - paddingBottom - timelineScroller.scrollTop}px`);
          };
          updateScrollerPosition();
          if (updateScroll !== updateScrollerPosition) {
            scroller?.removeEventListener("scroll", updateScroll ?? (() => {}));
            scroller = timelineScroller;
            scroller.addEventListener("scroll", updateScrollerPosition, { passive: true });
            updateScroll = updateScrollerPosition;
          }
        }
        const timegrid = canvas.querySelector<HTMLElement>(".fc-timegrid .fc-scroller-harness-liquid");
        if (timegrid) {
          const timegridRect = timegrid.getBoundingClientRect();
          canvas.style.setProperty("--calendar-timegrid-left", `${Math.round(timegridRect.left - canvasRect.left)}px`);
          canvas.style.setProperty("--calendar-timegrid-top", `${Math.round(timegridRect.top - canvasRect.top)}px`);
          canvas.style.setProperty("--calendar-timegrid-bottom", `${Math.round(timegridRect.bottom - canvasRect.top)}px`);
          const dayColumns = [...canvas.querySelectorAll<HTMLElement>(".fc-timegrid-col.fc-day")];
          const firstColumn = dayColumns[0]?.getBoundingClientRect();
          if (firstColumn) canvas.style.setProperty("--calendar-timegrid-axis-width", `${Math.round(firstColumn.left - timegridRect.left)}px`);
          const today = dayColumns.find((column) => column.classList.contains("fc-day-today"));
          const lastColumn = dayColumns.at(-1)?.getBoundingClientRect();
          const boundaries = dayColumns.map((column) => column.getBoundingClientRect().left);
          if (lastColumn) boundaries.push(lastColumn.right);
          const layers = boundaries.map((boundary) => {
            const position = Math.round((boundary - timegridRect.left) * 100) / 100;
            return `linear-gradient(to right, transparent ${position - 0.5}px, var(--calendar-grid-line) ${position - 0.5}px ${position + 0.5}px, transparent ${position + 0.5}px)`;
          });
          if (today) {
            const left = Math.round((today.getBoundingClientRect().left - timegridRect.left) * 100) / 100;
            const right = Math.round((today.getBoundingClientRect().right - timegridRect.left) * 100) / 100;
            layers.push(`linear-gradient(to right, transparent ${left}px, var(--calendar-grid-today) ${left}px ${right}px, transparent ${right}px)`);
          }
          if (layers.length) canvas.style.setProperty("--calendar-grid-continuation", layers.join(", "));
        }
      };
      updateBoundary();
      observer = new ResizeObserver(updateBoundary);
      observer.observe(body);
      canvas.querySelectorAll(".fc-timegrid .fc-scroller-harness-liquid, .fc-timegrid-col.fc-day").forEach((element) => observer?.observe(element));
    };
    connect();
    return () => {
      window.clearTimeout(retry);
      observer?.disconnect();
      if (scroller && updateScroll) scroller.removeEventListener("scroll", updateScroll);
      removeBoundary();
    };
  }, [view, allDayHeight, tasks.length, rangeLabel, hiddenBefore, hiddenAfter, adjustingHidden]);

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
      // 拖动草稿不抢走标题焦点，避免失焦创建与拖拽同时发生。
      arg.el.onmousedown = (event) => event.preventDefault();
      return;
    }
    const event = events.find((item) => item.id === arg.event.id);
    if (!event) return;
    arg.el.style.setProperty("--calendar-event-color", event.backgroundColor);
    arg.el.tabIndex = 0;
    arg.el.setAttribute("role", "button");
    arg.el.setAttribute("aria-label", eventAriaLabel(event));
    arg.el.title = eventAriaLabel(event);
    arg.el.oncontextmenu = (nativeEvent) => {
      nativeEvent.preventDefault();
      setEventMenu({ id: Number(arg.event.id), x: nativeEvent.clientX, y: nativeEvent.clientY });
    };
  };

  const startAllDayResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    allDayDragRef.current = { startY: event.clientY, startHeight: allDayHeight };
    setResizingAllDay(true);
  };

  const moveAllDayResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = allDayDragRef.current;
    if (!drag) return;
    setAllDayHeight(allDayHeightAfterDrag(drag.startHeight, drag.startY, event.clientY));
  };

  const endAllDayResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!allDayDragRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    allDayDragRef.current = null;
    setResizingAllDay(false);
  };

  const resizeAllDayWithKeyboard = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const step = event.shiftKey ? 24 : 8;
    setAllDayHeight((height) => clampAllDayHeight(height + (event.key === "ArrowDown" ? step : -step)));
  };

  const collapsedScrollTime = () => hourAlignedScrollTime(calendarScrollAnchor(new Date()));

  const scrollToTimeAfterHiddenAdjust = () => {
    requestAnimationFrame(() => calendarRef.current?.getApi().scrollToTime(collapsedScrollTime()));
  };

  const startHiddenAdjust = (edge: HiddenTimeEdge) => {
    setHiddenAdjustFocus(edge);
    setAdjustingHidden(true);
  };

  const startHiddenResize = (edge: HiddenTimeEdge, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    hiddenDragRef.current = {
      edge, startY: event.clientY,
      startHour: edge === "top" ? hiddenBefore : hiddenAfter,
      otherHour: edge === "top" ? hiddenAfter : hiddenBefore,
    };
    setDraggingHiddenEdge(edge);
  };

  const moveHiddenResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = hiddenDragRef.current;
    if (!drag) return;
    const next = hiddenHourAfterDrag(drag.edge, drag.startHour, drag.startY, event.clientY, HIDDEN_HOUR_HEIGHT, drag.otherHour);
    if (drag.edge === "top") setHiddenBefore(next);
    else setHiddenAfter(next);
  };

  const endHiddenResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!hiddenDragRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    hiddenDragRef.current = null;
    setDraggingHiddenEdge(null);
    setAdjustingHidden(false);
    scrollToTimeAfterHiddenAdjust();
  };

  const resizeHiddenWithKeyboard = (edge: HiddenTimeEdge, event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const current = edge === "top" ? hiddenBefore : hiddenAfter;
    const delta = (event.key === "ArrowDown" ? 1 : -1) * HIDDEN_HOUR_HEIGHT;
    const next = hiddenHourAfterDrag(edge, current, 0, delta, HIDDEN_HOUR_HEIGHT, edge === "top" ? hiddenAfter : hiddenBefore);
    if (edge === "top") setHiddenBefore(next);
    else setHiddenAfter(next);
  };

  const changeView = (next: CalendarViewName) => {
    setAdjustingHidden(false);
    const api = calendarRef.current?.getApi();
    api?.changeView(next);
    onViewChange(next);
    if (next !== "dayGridMonth") {
      requestAnimationFrame(() => api?.scrollToTime(collapsedScrollTime()));
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      if (event.key === "Escape" && adjustingHidden) {
        event.preventDefault();
        setAdjustingHidden(false);
        scrollToTimeAfterHiddenAdjust();
        return;
      }
      const next = calendarViewFromShortcut(event);
      if (!next || next === view) return;
      event.preventDefault();
      changeView(next);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view, onViewChange, adjustingHidden]);

  const dayCellClassNames = (arg: DayCellContentArg) => {
    const onDraftDate = isDraftOnDate(draftSchedule ?? null, toLocalDateTime(arg.date).slice(0, 10));
    if (onDraftDate && (view === "dayGridMonth" || draftSchedule?.schedule_type === "all_day")) return ["calendar-selection-day"];
    return [];
  };

  const formatHiddenHour = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

  const hiddenHandle = (edge: HiddenTimeEdge) => {
    const hour = edge === "top" ? hiddenBefore : hiddenAfter;
    return (
      <button
        type="button"
        className={`calendar-hidden-handle calendar-hidden-handle-${edge}${draggingHiddenEdge === edge ? " is-dragging" : ""}`}
        aria-label={`${edge === "top" ? "调整早间" : "调整晚间"}隐藏时段`}
        aria-valuemin={edge === "top" ? 0 : hiddenBefore + 1}
        aria-valuemax={edge === "top" ? hiddenAfter - 1 : 24}
        aria-valuenow={hour}
        role="slider"
        onPointerDown={(event) => startHiddenResize(edge, event)}
        onPointerMove={moveHiddenResize}
        onPointerUp={endHiddenResize}
        onPointerCancel={endHiddenResize}
        onKeyDown={(event) => resizeHiddenWithKeyboard(edge, event)}
      >
        <span className="calendar-hidden-knob" />
        <span className="calendar-hidden-tooltip">拖拽调整隐藏时间段</span>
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

  const eventDragStart = () => {
    draggingRef.current = true;
    canvasRef.current?.classList.add("is-dragging-event");
  };
  const eventDragStop = () => {
    draggingRef.current = false;
    canvasRef.current?.classList.remove("is-dragging-event");
  };
  const eventResizeStart = eventDragStart;
  const eventResizeStop = eventDragStop;

  const dateClick = (arg: DateClickArg) => {
    const anchor = () => {
      const container = document.querySelector(".calendar-main") ?? document.querySelector(".project-calendar");
      if (!container) return undefined;
      const rect = container.getBoundingClientRect();
      return { top: arg.jsEvent.clientY - rect.top, left: arg.jsEvent.clientX - rect.left };
    };
    if (view === "dayGridMonth" || arg.allDay) {
      onSelectDate?.(toLocalDateTime(arg.date).slice(0, 10), anchor());
      return;
    }
    if (!onSelectRange) return;
    const startDate = toLocalDateTime(arg.date);
    const endDate = toLocalDateTime(new Date(arg.date.getTime() + 15 * 60_000));
    onSelectRange({ start: startDate, end: endDate, anchor: anchor() });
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
      />
      <div
        ref={canvasRef}
        className={`calendar-canvas${view !== "dayGridMonth" && !adjustingHidden && hiddenBefore > 0 ? " has-hidden-before" : ""}${view !== "dayGridMonth" && !adjustingHidden && hiddenAfter < 24 ? " has-hidden-after" : ""}${adjustingHidden ? " is-adjusting-hidden" : ""}`}
        style={view === "dayGridMonth" ? undefined : ({ "--calendar-all-day-height": `${allDayHeight}px` } as CSSProperties)}
      >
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
          eventAllow={(drop, event) => event?.id !== DRAFT_EVENT_ID || !drop.allDay}
          eventDragStart={eventDragStart}
          eventDragStop={eventDragStop}
          eventDrop={eventDrop}
          eventResizeStart={eventResizeStart}
          eventResizeStop={eventResizeStop}
          eventResize={eventResize}
          datesSet={datesSet}
          dateClick={dateClick}
          select={select}
          dayCellClassNames={dayCellClassNames}
          dayMaxEvents={Math.max(1, Math.floor((allDayHeight - 22) / 25))}
          nowIndicator
          dayHeaderContent={(arg) => arg.view.type === "dayGridMonth" ? arg.text : <span className="calendar-column-heading"><span>{["周日", "周一", "周二", "周三", "周四", "周五", "周六"][arg.date.getDay()]}</span><strong>{arg.date.getDate()}</strong></span>}
          slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          allDayText="全天"
          scrollTime={collapsedScrollTime()}
          {...options}
        />
        {eventMenu && <div ref={eventMenuRef} className="task-context-menu" role="menu" style={{ left: eventMenu.x, top: eventMenu.y }}>
          <button type="button" role="menuitem" onClick={() => {
            void http.delete(`/api/tasks/${eventMenu.id}`).then(() => onTaskDeleted?.());
            setEventMenu(null);
          }}>删除任务</button>
        </div>}
        {view !== "dayGridMonth" && adjustingHidden && (
          <>
            <div className="calendar-hidden-shade calendar-hidden-shade-top" aria-hidden="true" />
            <div className="calendar-hidden-shade calendar-hidden-shade-bottom" aria-hidden="true" />
            {hiddenHandle("top")}
            {hiddenHandle("bottom")}
          </>
        )}
        {view !== "dayGridMonth" && !adjustingHidden && (hiddenBefore > 0 || hiddenAfter < 24) && (
          <div className="calendar-hidden-layer">
            {hiddenBefore > 0 && (
              <div className="calendar-hidden-continuation calendar-hidden-continuation-top" aria-hidden="true" />
            )}
            {hiddenAfter < 24 && (
              <div className="calendar-hidden-continuation calendar-hidden-continuation-bottom" aria-hidden="true" />
            )}
            {hiddenBefore > 0 && (
              <button
                type="button"
                className="calendar-hidden-summary calendar-hidden-summary-top"
                aria-label={`调整隐藏时段 ${formatHiddenHour(0)}–${formatHiddenHour(hiddenBefore)}`}
                title="调整隐藏时段"
                onClick={() => startHiddenAdjust("top")}
              ><span>{formatHiddenHour(0)}</span><small>– {formatHiddenHour(hiddenBefore)}</small></button>
            )}
            {hiddenAfter < 24 && (
              <button
                type="button"
                className="calendar-hidden-summary calendar-hidden-summary-bottom"
                aria-label={`调整隐藏时段 ${formatHiddenHour(hiddenAfter)}–${formatHiddenHour(24)}`}
                title="调整隐藏时段"
                onClick={() => startHiddenAdjust("bottom")}
              ><span>{formatHiddenHour(hiddenAfter)}</span><small>– {formatHiddenHour(24)}</small></button>
            )}
          </div>
        )}
        {view !== "dayGridMonth" && (
          <div
            className={`calendar-all-day-resizer${resizingAllDay ? " is-dragging" : ""}`}
            role="separator"
            aria-label="调整全天区域高度"
            aria-orientation="horizontal"
            aria-valuemin={32}
            aria-valuemax={260}
            aria-valuenow={allDayHeight}
            tabIndex={0}
            title="拖动调整全天区域高度"
            onPointerDown={startAllDayResize}
            onPointerMove={moveAllDayResize}
            onPointerUp={endAllDayResize}
            onPointerCancel={endAllDayResize}
            onKeyDown={resizeAllDayWithKeyboard}
          ><span /></div>
        )}
      </div>
    </div>
  );
}
