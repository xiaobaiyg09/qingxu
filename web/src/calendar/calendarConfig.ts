import type { Project, Task } from "../types";
import { projectTheme } from "../projectTheme";
import { taskToCalendarEvent } from "./taskEventAdapter";
import type { ScheduleDraft } from "./scheduleRules";
import { addDays } from "./scheduleRules";

export type CalendarViewName = "timeGridDay" | "timeGridWeek" | "dayGridMonth";
export type CalendarTimeRangeKind = "early" | "late";

export interface CalendarTimeRangeControl {
  kind: CalendarTimeRangeKind;
  expanded: boolean;
  rangeLabel: string;
}

export interface CalendarDisplayEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  backgroundColor: string;
  borderColor: string;
  textColor: string;
  extendedProps: {
    projectName: string;
    status: Task["status"];
    priority: Task["priority"];
  };
}

// 新建草稿的临时事件：只用于占住用户选中的时间块，不写库。
export const DRAFT_EVENT_ID = "__calendar-draft__";

export function draftToCalendarEvent(draft: ScheduleDraft): CalendarDisplayEvent | null {
  if (draft.schedule_type === "none" || !draft.start_date || !draft.end_date) return null;
  const allDay = draft.schedule_type === "all_day";
  return {
    id: DRAFT_EVENT_ID,
    title: "新任务",
    start: allDay ? draft.start_date : `${draft.start_date}T${draft.start_time}`,
    end: allDay ? addDays(draft.end_date, 1) : `${draft.end_date}T${draft.end_time}`,
    allDay,
    backgroundColor: "rgba(255, 255, 255, 0.10)",
    borderColor: "rgba(255, 255, 255, 0.28)",
    textColor: "inherit",
    extendedProps: { projectName: "", status: "todo", priority: "none" },
  };
}

export function isDraftOnDate(draft: ScheduleDraft | null, date: string): boolean {
  if (!draft || draft.schedule_type === "none" || !draft.start_date || !draft.end_date) return false;
  return date >= draft.start_date && date <= draft.end_date;
}

export function buildCalendarEvents(tasks: Task[], projects: Project[]): CalendarDisplayEvent[] {
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  return tasks.flatMap((task) => {
    const event = taskToCalendarEvent(task);
    if (!event) return [];
    const project = task.project_id == null ? undefined : projectMap.get(task.project_id);
    const theme = projectTheme(project ? project.color : "#666666");
    return [{
      ...event,
      backgroundColor: theme["--space-color"],
      borderColor: theme["--space-color"],
      textColor: theme["--space-text"],
      extendedProps: {
        projectName: project?.name || "收件箱",
        status: task.status,
        priority: task.priority,
      },
    }];
  });
}

export function needsExpandedTimeRange(tasks: Task[]): boolean {
  const parts = needsExpandedTimeRangeParts(tasks);
  return parts.early || parts.late;
}

export function needsExpandedTimeRangeParts(tasks: Task[]): { early: boolean; late: boolean } {
  return tasks.reduce<{ early: boolean; late: boolean }>((result, task) => {
    if (task.schedule_type !== "timed") return result;
    if (task.start_date && task.end_date && task.end_date > task.start_date) {
      return { early: true, late: true };
    }
    if (task.start_time && task.start_time < "08:00") result.early = true;
    if (task.start_time && task.start_time >= "21:00") result.late = true;
    if (task.end_time && task.end_time > "21:00") result.late = true;
    return result;
  }, { early: false, late: false });
}

export function calendarViewOptions(
  view: CalendarViewName,
  expansion: { early: boolean; late: boolean },
  selectable = false
) {
  return {
    initialView: view,
    slotMinTime: expansion.early ? "00:00:00" : "08:00:00",
    slotMaxTime: expansion.late ? "24:00:00" : "21:00:00",
    slotDuration: "00:15:00",
    defaultTimedEventDuration: "00:15:00",
    snapDuration: "00:15:00",
    slotLabelInterval: { hours: 1 },
    editable: false,
    selectable,
    slotEventOverlap: false,
  } as const;
}

// 早间/晚间折叠入口附着在对应时间轴边界，不占用工具栏。
export function calendarTimeRangeControlAt(
  view: CalendarViewName,
  hour: number,
  earlyExpanded: boolean,
  lateExpanded: boolean,
): CalendarTimeRangeControl | null {
  if (view === "dayGridMonth") return null;
  if ((earlyExpanded && hour === 0) || (!earlyExpanded && hour === 8)) {
    return { kind: "early", expanded: earlyExpanded, rangeLabel: "00–08" };
  }
  if ((lateExpanded && hour === 23) || (!lateExpanded && hour === 20)) {
    return { kind: "late", expanded: lateExpanded, rangeLabel: "21–24" };
  }
  return null;
}

export function eventAriaLabel(event: CalendarDisplayEvent): string {
  const status = event.extendedProps.status === "done" ? "已完成" : "未完成";
  const time = event.allDay ? "全天" : `${event.start.slice(11, 16)}–${event.end.slice(11, 16)}`;
  return `${event.title}，${time}，${event.extendedProps.projectName}，${status}`;
}
