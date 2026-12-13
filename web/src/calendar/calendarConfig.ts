import type { Project, Task } from "../types";
import { taskToCalendarEvent } from "./taskEventAdapter";

export type CalendarViewName = "timeGridDay" | "timeGridWeek" | "dayGridMonth";

export interface CalendarDisplayEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  backgroundColor: string;
  borderColor: string;
  extendedProps: {
    projectName: string;
    status: Task["status"];
    priority: Task["priority"];
  };
}

export function buildCalendarEvents(tasks: Task[], projects: Project[]): CalendarDisplayEvent[] {
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  return tasks.flatMap((task) => {
    const event = taskToCalendarEvent(task);
    if (!event) return [];
    const project = task.project_id == null ? undefined : projectMap.get(task.project_id);
    const color = project?.color || "#666666";
    return [{
      ...event,
      backgroundColor: color,
      borderColor: color,
      extendedProps: {
        projectName: project?.name || "收件箱",
        status: task.status,
        priority: task.priority,
      },
    }];
  });
}

export function needsExpandedTimeRange(tasks: Task[]): boolean {
  return tasks.some((task) => task.schedule_type === "timed" && (
    !!task.start_time && task.start_time < "08:00"
    || !!task.start_time && task.start_time >= "23:00"
    || !!task.start_date && !!task.end_date && task.end_date > task.start_date
    || !!task.end_time && task.end_time > "23:00"
  ));
}

export function calendarViewOptions(view: CalendarViewName, expanded: boolean, selectable = false) {
  return {
    initialView: view,
    slotMinTime: expanded ? "00:00:00" : "08:00:00",
    slotMaxTime: expanded ? "24:00:00" : "23:00:00",
    slotDuration: "00:30:00",
    snapDuration: "00:30:00",
    editable: false,
    selectable,
    slotEventOverlap: false,
  } as const;
}

export function eventAriaLabel(event: CalendarDisplayEvent): string {
  const status = event.extendedProps.status === "done" ? "已完成" : "未完成";
  const time = event.allDay ? "全天" : `${event.start.slice(11, 16)}–${event.end.slice(11, 16)}`;
  return `${event.title}，${time}，${event.extendedProps.projectName}，${status}`;
}
