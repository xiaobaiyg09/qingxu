import type { ScheduleDraft } from "./scheduleRules";
import type { CalendarAnchor } from "./popoverPosition";

export interface TimeSelection {
  start: string;
  end: string;
  anchor?: Pick<CalendarAnchor, "top" | "left">;
}

function minutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

// 拖选按 15 分钟粒度保存；单击空白格至少生成 15 分钟；
// 选区跨日时按真实结束时刻保存，超出当天 24:00 的结束时间落到次日对应钟点。
export function selectionToSchedule(selection: TimeSelection): ScheduleDraft {
  const startDate = selection.start.slice(0, 10);
  const startTime = selection.start.slice(11, 16);
  const endDate = selection.end.slice(0, 10);
  const endTime = selection.end.slice(11, 16);
  const dayOffset = daysBetween(startDate, endDate);
  const startMinutes = minutes(startTime);
  const endMinutes = dayOffset * 24 * 60 + minutes(endTime);
  const span = Math.max(15, endMinutes - startMinutes);
  const end = startMinutes + span;
  const endDay = Math.floor(end / (24 * 60));
  return {
    schedule_type: "timed",
    start_date: startDate,
    start_time: startTime,
    end_date: endDay === 0 ? startDate : addDays(startDate, endDay),
    // 24:00 是合法的“次日零点”语义，但服务端只接受 00:00–23:59，
    // 因此整点跨日写成次日 00:00，其余写成当天钟点。
    end_time: end % (24 * 60) === 0 && endDay > 0 ? "00:00" : formatTime(end % (24 * 60)),
    due_date: startDate,
  };
}

function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(end + "T00:00:00Z") - Date.parse(start + "T00:00:00Z")) / 86_400_000);
}

function formatTime(value: number): string {
  return [String(Math.floor(value / 60)).padStart(2, "0"), String(value % 60).padStart(2, "0")].join(":");
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const base = new Date(Date.UTC(year, month - 1, day));
  base.setUTCDate(base.getUTCDate() + days);
  return [base.getUTCFullYear(), String(base.getUTCMonth() + 1).padStart(2, "0"), String(base.getUTCDate()).padStart(2, "0")].join("-");
}
