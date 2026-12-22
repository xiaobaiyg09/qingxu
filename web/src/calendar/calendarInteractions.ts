import type { CalendarViewName } from "./calendarConfig";

export const CALENDAR_VIEW_CHOICES = [
  { view: "timeGridDay", label: "日视图", short: "日", keys: ["D", "1"] },
  { view: "timeGridWeek", label: "周视图", short: "周", keys: ["W", "2"] },
  { view: "dayGridMonth", label: "月视图", short: "月", keys: ["M", "3"] },
] as const satisfies ReadonlyArray<{
  view: CalendarViewName;
  label: string;
  short: string;
  keys: readonly [string, string];
}>;

export function calendarViewFromShortcut(input: {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
}): CalendarViewName | null {
  if (input.metaKey || input.ctrlKey || input.altKey) return null;
  const key = input.key.toLowerCase();
  if (key === "d" || key === "1") return "timeGridDay";
  if (key === "w" || key === "2") return "timeGridWeek";
  if (key === "m" || key === "3") return "dayGridMonth";
  return null;
}

// 日/周视图把当前时刻放在画布上方约两小时处；时间轴较短时由 FullCalendar 自动夹到有效范围。
export function calendarScrollAnchor(now: Date): string {
  const raw = now.getHours() * 60 + now.getMinutes() - 120;
  const minutes = Math.max(0, Math.min(23 * 60 + 45, Math.floor(raw / 15) * 15));
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;
}
