export interface WeekRange {
  start: string;
  end: string;
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function getWeekRange(date: string): WeekRange {
  const start = parseDate(date);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { start: formatDate(start), end: formatDate(end) };
}

export function shiftWeekRange(range: WeekRange, weeks: number): WeekRange {
  const start = parseDate(range.start);
  start.setDate(start.getDate() + weeks * 7);
  return getWeekRange(formatDate(start));
}
