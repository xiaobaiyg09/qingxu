import type { ScheduleType } from "../types";

export interface ScheduleDraft {
  schedule_type: ScheduleType;
  start_date: string | null;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  due_date: string | null;
}

type DateRange = { start_date: string; end_date: string };
type TimeRange = DateRange & { start_time: string; end_time: string };

function parseDate(value: string): [number, number, number] {
  const [year, month, day] = value.split("-").map(Number);
  return [year, month, day];
}

function dateDayNumber(value: string): number {
  const [year, month, day] = parseDate(value);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return Math.floor(date.getTime() / 86_400_000);
}

function formatDateFromDayNumber(dayNumber: number): string {
  const value = new Date(dayNumber * 86_400_000);
  return `${String(value.getUTCFullYear()).padStart(4, "0")}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

export function addDays(value: string, days: number): string {
  return formatDateFromDayNumber(dateDayNumber(value) + days);
}

function timeMinutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

function dateTimeMinutes(date: string, time: string): number {
  return dateDayNumber(date) * 1440 + timeMinutes(time);
}

function fromDateTimeMinutes(totalMinutes: number): { date: string; time: string } {
  const day = Math.floor(totalMinutes / 1440);
  const minuteOfDay = ((totalMinutes % 1440) + 1440) % 1440;
  return {
    date: formatDateFromDayNumber(day),
    time: `${String(Math.floor(minuteOfDay / 60)).padStart(2, "0")}:${String(minuteOfDay % 60).padStart(2, "0")}`,
  };
}

export function allDayToTimed(range: DateRange): ScheduleDraft {
  return {
    schedule_type: "timed", start_date: range.start_date, start_time: "09:00",
    end_date: range.end_date, end_time: "10:00", due_date: range.start_date,
  };
}

export function timedToAllDay(range: DateRange): ScheduleDraft {
  return {
    schedule_type: "all_day", start_date: range.start_date, end_date: range.end_date,
    start_time: null, end_time: null, due_date: range.start_date,
  };
}

export function setEndClock(
  range: Pick<TimeRange, "start_date" | "start_time" | "end_date">,
  endTime: string
): Pick<ScheduleDraft, "end_date" | "end_time"> {
  let endDate = range.end_date;
  if (endDate === range.start_date && endTime === range.start_time) {
    throw new Error("结束时间必须晚于开始时间");
  }
  if (endDate === range.start_date && endTime < range.start_time) endDate = addDays(endDate, 1);
  return { end_date: endDate, end_time: endTime };
}

export function changeStartKeepingDuration(range: TimeRange, startDate: string, startTime: string): ScheduleDraft {
  const duration = dateTimeMinutes(range.end_date, range.end_time) - dateTimeMinutes(range.start_date, range.start_time);
  if (duration <= 0) throw new Error("原排期时长必须大于零");
  const newEnd = fromDateTimeMinutes(dateTimeMinutes(startDate, startTime) + duration);
  return {
    schedule_type: "timed", start_date: startDate, start_time: startTime,
    end_date: newEnd.date, end_time: newEnd.time, due_date: startDate,
  };
}

export function durationMinutes(range: TimeRange): number {
  return dateTimeMinutes(range.end_date, range.end_time) - dateTimeMinutes(range.start_date, range.start_time);
}

// 用开始日期、开始钟点和持续分钟数重建时间段，跨日时结束日期自动顺延。
export function timedWithDuration(startDate: string, startTime: string, duration: number): ScheduleDraft {
  if (duration <= 0) throw new Error("排期时长必须大于零");
  const newEnd = fromDateTimeMinutes(dateTimeMinutes(startDate, startTime) + duration);
  return {
    schedule_type: "timed", start_date: startDate, start_time: startTime,
    end_date: newEnd.date, end_time: newEnd.time, due_date: startDate,
  };
}
