import type { Task } from "../../types";
import { allDayToTimed, changeStartKeepingDuration, timedToAllDay, type ScheduleDraft } from "../../calendar/scheduleRules";

export type DatePickerMode = "date" | "range";
export type DatePickerDraft = ScheduleDraft & { mode: DatePickerMode; dirty: boolean };

export function createDatePickerDraft(task: Task, today: string): DatePickerDraft {
  if (task.schedule_type === "none" || !task.start_date || !task.end_date) {
    return {
      mode: "date", schedule_type: "all_day", start_date: today, end_date: today,
      start_time: null, end_time: null, due_date: today, dirty: false,
    };
  }
  return {
    mode: task.schedule_type === "timed" ? "range" : "date",
    schedule_type: task.schedule_type, start_date: task.start_date, end_date: task.end_date,
    start_time: task.start_time, end_time: task.end_time, due_date: task.start_date, dirty: false,
  };
}

export function setDraftMode(draft: DatePickerDraft, mode: DatePickerMode, today?: string): DatePickerDraft {
  const startDate = draft.start_date ?? today;
  const endDate = draft.end_date ?? today;
  if (!startDate || !endDate) throw new Error("请选择日期");
  const schedule = mode === "range"
    ? allDayToTimed({ start_date: startDate, end_date: endDate })
    : timedToAllDay({ start_date: startDate, end_date: endDate });
  return { ...schedule, mode, dirty: true };
}

export function setDraftAllDay(draft: DatePickerDraft, allDay: boolean): DatePickerDraft {
  return setDraftMode(draft, allDay ? "date" : "range");
}

export function changeDraftStart(draft: DatePickerDraft, startDate: string, startTime: string): DatePickerDraft {
  if (draft.schedule_type !== "timed" || !draft.start_date || !draft.end_date || !draft.start_time || !draft.end_time) {
    throw new Error("只有时间段草稿可以修改开始时间");
  }
  return {
    ...changeStartKeepingDuration({
      start_date: draft.start_date, start_time: draft.start_time, end_date: draft.end_date, end_time: draft.end_time,
    }, startDate, startTime),
    mode: "range", dirty: true,
  };
}

export function selectDateRange(draft: DatePickerDraft, startDate: string, endDate: string): DatePickerDraft {
  if (draft.schedule_type === "timed") {
    return { ...draft, start_date: startDate, end_date: endDate, due_date: startDate, dirty: true };
  }
  return {
    mode: "date", schedule_type: "all_day", start_date: startDate, end_date: endDate,
    start_time: null, end_time: null, due_date: startDate, dirty: true,
  };
}

export function clearDraft(): DatePickerDraft {
  return {
    mode: "date", schedule_type: "none", start_date: null, end_date: null,
    start_time: null, end_time: null, due_date: null, dirty: true,
  };
}

export function validateDraft(draft: DatePickerDraft): void {
  if (draft.schedule_type === "none") return;
  if (!draft.start_date || !draft.end_date) throw new Error("请选择开始和结束日期");
  if (draft.end_date < draft.start_date) throw new Error("结束日期不能早于开始日期");
  if (draft.schedule_type === "timed") {
    if (!draft.start_time || !draft.end_time) throw new Error("请选择开始和结束时间");
    if (`${draft.end_date}T${draft.end_time}` <= `${draft.start_date}T${draft.start_time}`) {
      throw new Error("结束时间必须晚于开始时间");
    }
  }
}
