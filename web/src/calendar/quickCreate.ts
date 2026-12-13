import type { ScheduleDraft } from "./scheduleRules";

export interface TimeSelection {
  start: string;
  end: string;
}

function minutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

// 选区长度不足一小时时补足一小时，落点仍是开始时间。
export function selectionToSchedule(selection: TimeSelection): ScheduleDraft {
  const startDate = selection.start.slice(0, 10);
  const startTime = selection.start.slice(11, 16);
  const startMinutes = minutes(startTime);
  const endMinutes = selection.end.slice(0, 10) === startDate ? minutes(selection.end.slice(11, 16)) : startMinutes + 60;
  const span = Math.max(60, endMinutes - startMinutes);
  if (startMinutes + span <= 24 * 60) {
    const end = startMinutes + span;
    return {
      schedule_type: "timed", start_date: startDate, start_time: startTime,
      end_date: startDate, end_time: [String(Math.floor(end / 60)).padStart(2, "0"), String(end % 60).padStart(2, "0")].join(":"),
      due_date: startDate,
    };
  }
  return {
    schedule_type: "timed", start_date: startDate, start_time: startTime,
    end_date: addDays(startDate, 1), end_time: "00:00", due_date: startDate,
  };
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const base = new Date(Date.UTC(year, month - 1, day));
  base.setUTCDate(base.getUTCDate() + days);
  return [base.getUTCFullYear(), String(base.getUTCMonth() + 1).padStart(2, "0"), String(base.getUTCDate()).padStart(2, "0")].join("-");
}
