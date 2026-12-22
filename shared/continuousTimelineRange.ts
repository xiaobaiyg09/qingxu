export interface TimelineRange {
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

export function getTimelineRange(anchor: string): TimelineRange {
  const start = parseDate(anchor);
  start.setDate(start.getDate() - 14);
  const end = new Date(start);
  end.setDate(end.getDate() + 41);
  return { start: formatDate(start), end: formatDate(end) };
}

export function getTimelineDates(range: TimelineRange): string[] {
  const start = parseDate(range.start);
  const end = parseDate(range.end);
  const dates: string[] = [];
  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    dates.push(formatDate(date));
  }
  return dates;
}
