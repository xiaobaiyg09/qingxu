import type { Task } from "../types";
import { addDays, changeStartKeepingDuration, setEndClock, type ScheduleDraft } from "./scheduleRules";
import type { CalendarViewName } from "./calendarConfig";

export interface DropRange {
  start: string;
  end: string;
  allDay: boolean;
}

// 三个核心视图都允许移动；时间段拉伸仍只在日/周时间轴提供。
export function shouldAllowDrag(view: CalendarViewName): boolean {
  return view === "dayGridMonth" || view === "timeGridWeek" || view === "timeGridDay";
}

function toTimedRange(task: Task): { start_date: string; start_time: string; end_date: string; end_time: string } | null {
  if (task.schedule_type !== "timed") return null;
  if (!task.start_date || !task.start_time || !task.end_date || !task.end_time) return null;
  return {
    start_date: task.start_date, start_time: task.start_time,
    end_date: task.end_date, end_time: task.end_time,
  };
}

export function dropToSchedulePatch(task: Task, range: DropRange): ScheduleDraft | null {
  if (range.allDay) return task.schedule_type === "all_day" ? moveToCalendarDate(task, range.start.slice(0, 10)) : null;
  const current = toTimedRange(task);
  if (!current) return null;
  const startDate = range.start.slice(0, 10);
  const startTime = range.start.slice(11, 16);
  if (!startTime) return null;
  return changeStartKeepingDuration(current, startDate, startTime);
}

// 月视图按日期移动：时间段任务保留原钟点与时长，全天任务保留覆盖天数。
export function moveToCalendarDate(task: Task, startDate: string): ScheduleDraft | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  if (task.schedule_type === "all_day") {
    if (!task.start_date || !task.end_date) return null;
    const span = daysBetween(task.start_date, task.end_date);
    return {
      schedule_type: "all_day", start_date: startDate, end_date: addDays(startDate, span),
      start_time: null, end_time: null, due_date: startDate,
    };
  }
  const current = toTimedRange(task);
  return current ? changeStartKeepingDuration(current, startDate, current.start_time) : null;
}

function daysBetween(start: string, end: string): number {
  const day = (value: string) => {
    const [year, month, date] = value.split("-").map(Number);
    return Math.floor(Date.UTC(year, month - 1, date) / 86_400_000);
  };
  return Math.max(0, day(end) - day(start));
}

export function resizeToSchedulePatch(task: Task, range: DropRange): ScheduleDraft | null {
  const current = toTimedRange(task);
  if (!current || range.allDay) return null;
  const endTime = range.end.slice(11, 16);
  if (!endTime) return null;
  const end = setEndClock(current, endTime);
  return {
    schedule_type: "timed",
    start_date: current.start_date, start_time: current.start_time,
    end_date: end.end_date, end_time: end.end_time,
    due_date: current.start_date,
  };
}
