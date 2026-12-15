import type { Task } from "../types";
import { addDays, type ScheduleDraft } from "./scheduleRules";

export interface CalendarTaskEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
}

export function taskToCalendarEvent(task: Task): CalendarTaskEvent | null {
  if (task.schedule_type === "none" || !task.start_date || !task.end_date) return null;
  if (task.schedule_type === "all_day") {
    return { id: String(task.id), title: task.title, start: task.start_date, end: addDays(task.end_date, 1), allDay: true };
  }
  if (!task.start_time || !task.end_time) return null;
  // 跨天且持续 24 小时及以上的定时任务，按滴答语义视为未确定具体时间的全天任务，不渲染成整天长条。
  const spanMinutes = totalSpanMinutes(task);
  if (task.end_date > task.start_date && spanMinutes >= 24 * 60) {
    return { id: String(task.id), title: task.title, start: task.start_date, end: addDays(task.end_date, 1), allDay: true };
  }
  return {
    id: String(task.id), title: task.title,
    start: `${task.start_date}T${task.start_time}`,
    end: `${task.end_date}T${task.end_time}`,
    allDay: false,
  };
}

function totalSpanMinutes(task: Task): number {
  const start = Date.parse(`${task.start_date}T${task.start_time}:00`);
  const end = Date.parse(`${task.end_date}T${task.end_time}:00`);
  return (end - start) / 60_000;
}

export function calendarEventToSchedule(event: CalendarTaskEvent): ScheduleDraft {
  if (event.allDay) {
    const startDate = event.start.slice(0, 10);
    return {
      schedule_type: "all_day", start_date: startDate, end_date: addDays(event.end.slice(0, 10), -1),
      start_time: null, end_time: null, due_date: startDate,
    };
  }
  const startDate = event.start.slice(0, 10);
  return {
    schedule_type: "timed", start_date: startDate, start_time: event.start.slice(11, 16),
    end_date: event.end.slice(0, 10), end_time: event.end.slice(11, 16), due_date: startDate,
  };
}
