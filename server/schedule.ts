export type ScheduleType = "none" | "all_day" | "timed";

export interface NormalizedSchedule {
  schedule_type: ScheduleType;
  start_date: string | null;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  due_date: string | null;
}

export class ScheduleValidationError extends Error {
  constructor(public readonly field: string, message: string) {
    super(message);
    this.name = "ScheduleValidationError";
  }
}

export const SCHEDULE_FIELDS = [
  "schedule_type", "due_date", "start_date", "end_date", "start_time", "end_time",
] as const;

export function hasScheduleInput(body: Record<string, unknown>): boolean {
  return SCHEDULE_FIELDS.some((field) => field in body);
}

function fail(field: string, message: string): never {
  throw new ScheduleValidationError(field, message);
}

function requiredString(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || value === "") fail(key, `${key} is required`);
  return value;
}

function validDate(value: string, field: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) fail(field, `${field} is invalid`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth) fail(field, `${field} is invalid`);
  return value;
}

export function validateLocalDate(value: unknown, field: string): string {
  if (typeof value !== "string") fail(field, `${field} is invalid`);
  return validDate(value, field);
}

export function nextLocalDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const next = new Date(year, month - 1, day + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

export function isScheduleOverdue(
  task: { schedule_type: unknown; end_date: unknown; end_time: unknown; status: unknown },
  now = new Date()
): boolean {
  if (task.status === "done" || typeof task.end_date !== "string") return false;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (task.schedule_type === "all_day") return today > task.end_date;
  if (task.schedule_type === "timed" && typeof task.end_time === "string") {
    const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    return `${today}T${currentTime}` > `${task.end_date}T${task.end_time}`;
  }
  return false;
}

function validTime(value: string, field: string): string {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) fail(field, `${field} is invalid`);
  return value;
}

function assertDueDateMirror(body: Record<string, unknown>, startDate: string): void {
  if ("due_date" in body && body.due_date !== startDate) {
    fail("due_date", "due_date must equal start_date");
  }
}

export function normalizeScheduleInput(body: Record<string, unknown>): NormalizedSchedule {
  const scheduleType = body.schedule_type;
  if (scheduleType === undefined) {
    const hasPartialNewFields = ["start_date", "end_date", "start_time", "end_time"].some((field) => field in body);
    if (hasPartialNewFields) fail("schedule_type", "schedule_type is required");
    if (!("due_date" in body) || body.due_date === null) {
      return { schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, due_date: null };
    }
    if (typeof body.due_date !== "string") fail("due_date", "due_date is invalid");
    const dueDate = validDate(body.due_date, "due_date");
    return dueDate
      ? { schedule_type: "all_day", start_date: dueDate, end_date: dueDate, start_time: null, end_time: null, due_date: dueDate }
      : { schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, due_date: null };
  }
  if (scheduleType === "none") {
    return { schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, due_date: null };
  }
  if (scheduleType === "all_day") {
    const startDate = validDate(requiredString(body, "start_date"), "start_date");
    const endDate = validDate(requiredString(body, "end_date"), "end_date");
    if (endDate < startDate) fail("end_date", "end_date must not be before start_date");
    assertDueDateMirror(body, startDate);
    return { schedule_type: "all_day", start_date: startDate, end_date: endDate, start_time: null, end_time: null, due_date: startDate };
  }
  if (scheduleType === "timed") {
    const startDate = validDate(requiredString(body, "start_date"), "start_date");
    const endDate = validDate(requiredString(body, "end_date"), "end_date");
    const startTime = validTime(requiredString(body, "start_time"), "start_time");
    const endTime = validTime(requiredString(body, "end_time"), "end_time");
    if (`${endDate}T${endTime}` <= `${startDate}T${startTime}`) {
      fail("end_time", "结束时间必须晚于开始时间");
    }
    assertDueDateMirror(body, startDate);
    return {
      schedule_type: "timed",
      start_date: startDate,
      end_date: endDate,
      start_time: startTime,
      end_time: endTime,
      due_date: startDate,
    };
  }
  fail("schedule_type", "schedule_type is invalid");
}
