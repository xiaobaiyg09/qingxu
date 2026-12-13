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
  return {
    id: String(task.id), title: task.title,
    start: `${task.start_date}T${task.start_time}`,
    end: `${task.end_date}T${task.end_time}`,
    allDay: false,
  };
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
