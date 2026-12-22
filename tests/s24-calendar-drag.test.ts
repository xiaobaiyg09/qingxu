import { describe, expect, it } from "vitest";
import type { Task } from "../web/src/types";
import {
  dropToSchedulePatch, moveToCalendarDate, resizeToSchedulePatch, shouldAllowDrag,
} from "../web/src/calendar/dragSchedule";

function task(overrides: Partial<Task>): Task {
  return {
    id: 7, title: "任务", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null,
    start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null,
    completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01",
    ...overrides,
  };
}

const timed = task({
  schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "09:00",
  end_date: "2026-12-17", end_time: "10:30",
});

describe("feat-002 S-10 日周移动与拉伸", () => {
  it("AC-1：拖到 14:00 保存 14:00-15:30，保持原时长", () => {
    expect(dropToSchedulePatch(timed, { start: "2026-12-17T14:00", end: "2026-12-17T15:30", allDay: false })).toEqual({
      schedule_type: "timed", start_date: "2026-12-17", start_time: "14:00",
      end_date: "2026-12-17", end_time: "15:30", due_date: "2026-12-17",
    });
  });

  it("AC-1：跨日移动同样保持时长", () => {
    expect(dropToSchedulePatch(timed, { start: "2026-12-18T23:00", end: "2026-12-19T00:30", allDay: false })).toEqual({
      schedule_type: "timed", start_date: "2026-12-18", start_time: "23:00",
      end_date: "2026-12-19", end_time: "00:30", due_date: "2026-12-18",
    });
  });

  it("AC-2：底部拉伸到 11:30 保存 09:00-11:30", () => {
    const hourLong = task({
      schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-17", end_time: "10:00",
    });
    expect(resizeToSchedulePatch(hourLong, { start: "2026-12-17T09:00", end: "2026-12-17T11:30", allDay: false })).toEqual({
      schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-17", end_time: "11:30", due_date: "2026-12-17",
    });
  });

  it("非时间段任务和错误落点仍不写入", () => {
    const allDay = task({ schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" });
    const dropped = { start: "2026-12-17T14:00", end: "2026-12-17T15:30", allDay: false };
    expect(dropToSchedulePatch(allDay, dropped)).toBeNull();
    expect(resizeToSchedulePatch(allDay, dropped)).toBeNull();
    expect(dropToSchedulePatch(task({}), dropped)).toBeNull();
  });

  it("全天任务在周视图全天区可整段平移，不改变覆盖天数", () => {
    const allDay = task({ schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-19" });
    expect(dropToSchedulePatch(allDay, { start: "2026-12-24", end: "2026-12-27", allDay: true })).toEqual({
      schedule_type: "all_day", start_date: "2026-12-24", end_date: "2026-12-26",
      start_time: null, end_time: null, due_date: "2026-12-24",
    });
  });

  it("月视图允许拖动，并按任务类型保留钟点或全天跨度", () => {
    expect(shouldAllowDrag("dayGridMonth")).toBe(true);
    expect(shouldAllowDrag("timeGridWeek")).toBe(true);
    expect(shouldAllowDrag("timeGridDay")).toBe(true);
    expect(moveToCalendarDate(timed, "2026-12-24")).toEqual({
      schedule_type: "timed", start_date: "2026-12-24", start_time: "09:00",
      end_date: "2026-12-24", end_time: "10:30", due_date: "2026-12-24",
    });
    expect(moveToCalendarDate(task({
      schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-19",
    }), "2026-12-24")).toEqual({
      schedule_type: "all_day", start_date: "2026-12-24", end_date: "2026-12-26",
      start_time: null, end_time: null, due_date: "2026-12-24",
    });
  });
});
