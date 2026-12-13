import type { Task } from "../types";

function formatAbsoluteDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return `${year}年${month}月${day}日`;
}

function nextDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(value: string, today: string): string {
  if (value === today) return "今天";
  if (value === nextDate(today)) return "明天";
  return formatAbsoluteDate(value);
}

export function formatScheduleSummary(
  task: Pick<Task, "schedule_type" | "start_date" | "end_date" | "start_time" | "end_time">,
  today: string
): string {
  if (task.schedule_type === "none" || !task.start_date || !task.end_date) return "设置日期";
  const start = formatDate(task.start_date, today);
  const end = formatDate(task.end_date, today);
  if (task.schedule_type === "all_day") return task.start_date === task.end_date ? start : `${start}–${end}`;
  if (!task.start_time || !task.end_time) return "设置日期";
  return task.start_date === task.end_date
    ? `${start} ${task.start_time}–${task.end_time}`
    : `${start} ${task.start_time}–${end} ${task.end_time}`;
}
