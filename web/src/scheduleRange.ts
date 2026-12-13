type ScheduleRange = {
  schedule_type: string;
  start_date: string | null;
  end_date: string | null;
  end_time: string | null;
};

function previousLocalDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const previous = new Date(year, month - 1, day - 1);
  return `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}-${String(previous.getDate()).padStart(2, "0")}`;
}

function occupiedDateRange(task: ScheduleRange): { start: string; end: string } | null {
  if (task.schedule_type === "none" || !task.start_date || !task.end_date) return null;
  const end = task.schedule_type === "timed" && task.end_time === "00:00"
    ? previousLocalDate(task.end_date)
    : task.end_date;
  return end < task.start_date ? null : { start: task.start_date, end };
}

export function scheduleRangeIncludesDate(task: ScheduleRange, date: string): boolean {
  const range = occupiedDateRange(task);
  return !!range && range.start <= date && date <= range.end;
}

export function scheduleRangeOverlaps(task: ScheduleRange, start: string, end: string): boolean {
  const range = occupiedDateRange(task);
  return !!range && range.start <= end && range.end >= start;
}
