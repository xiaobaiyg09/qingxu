import type { Task } from "../types";
import { addDays, type ScheduleDraft } from "./scheduleRules";

// 全天任务拖入小时轴：以落点为新开始，压缩为一小时，不保留原全天跨度。
export function allDayDropToTimed(task: Task, range: { start: string; end: string }): ScheduleDraft | null {
  if (task.schedule_type !== "all_day") return null;
  const startDate = range.start.slice(0, 10);
  const startTime = range.start.slice(11, 16);
  if (!startTime) return null;
  const end = addOneHour(startDate, startTime);
  return {
    schedule_type: "timed", start_date: startDate, start_time: startTime,
    end_date: end.endDate, end_time: end.endTime, due_date: startDate,
  };
}

// 时间段拖入全天区：以落点为新开始日期，按原覆盖日期数量整体平移为多日全天。
export function timedDropToAllDay(task: Task, dropDate: string): ScheduleDraft | null {
  if (task.schedule_type !== "timed") return null;
  if (!task.start_date || !task.end_date) return null;
  const coveredDays = daysBetween(task.start_date, task.end_date);
  return {
    schedule_type: "all_day", start_date: dropDate, end_date: addDays(dropDate, coveredDays),
    start_time: null, end_time: null, due_date: dropDate,
  };
}

// 落点加一小时；跨过午夜时结束日期顺延次日，保持时长仍为一小时。
function addOneHour(date: string, time: string): { endDate: string; endTime: string } {
  const [hour, minute] = time.split(":").map(Number);
  const total = hour * 60 + minute + 60;
  if (total >= 24 * 60) {
    return {
      endDate: addDays(date, 1),
      endTime: [String(Math.floor((total - 24 * 60) / 60)).padStart(2, "0"), String(total % 60).padStart(2, "0")].join(":"),
    };
  }
  return { endDate: date, endTime: [String(Math.floor(total / 60)).padStart(2, "0"), String(total % 60).padStart(2, "0")].join(":") };
}

function daysBetween(start: string, end: string): number {
  const toDay = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  };
  return Math.max(0, toDay(end) - toDay(start));
}
