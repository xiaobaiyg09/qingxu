import type { Task } from "../types";
import { changeStartKeepingDuration, setEndClock, type ScheduleDraft } from "./scheduleRules";
import type { CalendarViewName } from "./calendarConfig";

export interface DropRange {
  start: string;
  end: string;
  allDay: boolean;
}

// 月视图只做浏览，拖拽与拉伸写入只发生在日/周时间轴。
export function shouldAllowDrag(view: CalendarViewName): boolean {
  return view !== "dayGridMonth";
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
  const current = toTimedRange(task);
  if (!current || range.allDay) return null;
  const startDate = range.start.slice(0, 10);
  const startTime = range.start.slice(11, 16);
  if (!startTime) return null;
  return changeStartKeepingDuration(current, startDate, startTime);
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
