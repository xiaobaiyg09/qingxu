export type ScheduleType = "none" | "all_day" | "timed";

export interface NormalizedSchedule {
  schedule_type: ScheduleType;
  start_date: string | null;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  due_date: string | null;
}

function requiredString(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || value === "") throw new Error(`${key} is required`);
  return value;
}

export function normalizeScheduleInput(body: Record<string, unknown>): NormalizedSchedule {
  const scheduleType = body.schedule_type;
  if (scheduleType === undefined) {
    const dueDate = typeof body.due_date === "string" ? body.due_date : null;
    return dueDate
      ? { schedule_type: "all_day", start_date: dueDate, end_date: dueDate, start_time: null, end_time: null, due_date: dueDate }
      : { schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, due_date: null };
  }
  if (scheduleType === "none") {
    return { schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, due_date: null };
  }
  if (scheduleType === "all_day") {
    const startDate = requiredString(body, "start_date");
    const endDate = requiredString(body, "end_date");
    return { schedule_type: "all_day", start_date: startDate, end_date: endDate, start_time: null, end_time: null, due_date: startDate };
  }
  if (scheduleType === "timed") {
    const startDate = requiredString(body, "start_date");
    const endDate = requiredString(body, "end_date");
    return {
      schedule_type: "timed",
      start_date: startDate,
      end_date: endDate,
      start_time: requiredString(body, "start_time"),
      end_time: requiredString(body, "end_time"),
      due_date: startDate,
    };
  }
  throw new Error("schedule_type is invalid");
}
