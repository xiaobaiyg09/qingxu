import { describe, expect, it } from "vitest";
import type { Task } from "../web/src/types";
import {
  changeDraftStart,
  clearDraft,
  createDatePickerDraft,
  selectDateRange,
  setDraftMode,
  setDraftAllDay,
} from "../web/src/components/calendar/datePickerDraft";

function task(overrides: Partial<Task>): Task {
  return {
    id: 1, title: "任务", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null,
    start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null,
    completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01", ...overrides,
  };
}

describe("feat-002 S-06 日期选择器草稿状态", () => {
  it("AC-1：无排期任务以当前日期初始化日期草稿但不自动保存", () => {
    expect(createDatePickerDraft(task({}), "2026-12-13")).toEqual({
      mode: "date", schedule_type: "all_day", start_date: "2026-12-13", end_date: "2026-12-13",
      start_time: null, end_time: null, due_date: "2026-12-13", dirty: false, timeMemory: null,
    });
  });

  it("AC-2：日期模式和全天开关复用已确认转换规则", () => {
    const allDay = createDatePickerDraft(task({
      schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-18",
    }), "2026-12-13");
    const timed = setDraftMode(allDay, "range");
    expect(timed).toMatchObject({
      mode: "range", schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-18", end_time: "10:00", dirty: true,
    });
    expect(setDraftAllDay(timed, true)).toMatchObject({
      mode: "date", schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-18",
      start_time: null, end_time: null,
    });
  });

  it("AC-2：修改开始时保持原时长", () => {
    const draft = createDatePickerDraft(task({
      schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-17", end_time: "10:30",
    }), "2026-12-13");
    expect(changeDraftStart(draft, "2026-12-31", "23:30")).toMatchObject({
      start_date: "2026-12-31", start_time: "23:30", end_date: "2027-01-01", end_time: "01:00", dirty: true,
    });
  });

  it("AC-1/3：日期范围选择与清除生成完整 payload", () => {
    const draft = createDatePickerDraft(task({}), "2026-12-13");
    expect(selectDateRange(draft, "2026-12-20", "2026-12-22")).toMatchObject({
      schedule_type: "all_day", start_date: "2026-12-20", end_date: "2026-12-22", due_date: "2026-12-20", dirty: true,
    });
    expect(clearDraft()).toEqual({
      mode: "date", schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, due_date: null, dirty: true, timeMemory: null,
    });
  });

  it("AC-2：清除后切时间段从当前日期重新初始化", () => {
    expect(setDraftMode(clearDraft(), "range", "2026-12-13")).toMatchObject({
      mode: "range", schedule_type: "timed", start_date: "2026-12-13", start_time: "09:00",
      end_date: "2026-12-13", end_time: "10:00", dirty: true,
    });
  });

  it("AC-2：修改时间段开始日期也保持原时长", () => {
    const draft = createDatePickerDraft(task({
      schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-17", end_time: "10:30",
    }), "2026-12-13");
    expect(changeDraftStart(draft, "2026-12-20", "09:00")).toMatchObject({
      start_date: "2026-12-20", start_time: "09:00", end_date: "2026-12-20", end_time: "10:30",
    });
  });

  it("AC-2：时间段切到日期再切回，保留开始钟点和 60 分钟时长", () => {
    const timed = createDatePickerDraft(task({
      schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "10:00",
      end_date: "2026-12-17", end_time: "11:00",
    }), "2026-12-13");
    const allDay = setDraftMode(timed, "date");
    expect(allDay).toMatchObject({ schedule_type: "all_day", start_time: null, end_time: null });
    const selected = selectDateRange(allDay, "2026-12-20", "2026-12-20");
    expect(setDraftMode(selected, "range")).toMatchObject({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "10:00",
      end_date: "2026-12-20", end_time: "11:00",
    });
  });

  it("AC-2：切换到日期后修改结束钟点，再切回时间段使用最新时长", () => {
    const timed = createDatePickerDraft(task({
      schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-17", end_time: "10:00",
    }), "2026-12-13");
    const edited = { ...timed, end_time: "11:30", dirty: true };
    const allDay = setDraftMode(edited, "date");
    expect(setDraftMode(allDay, "range")).toMatchObject({
      start_time: "09:00", end_time: "11:30",
    });
  });
});
