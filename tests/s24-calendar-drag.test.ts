import { describe, expect, it } from "vitest";
import type { Task } from "../web/src/types";
import {
  dropToSchedulePatch, resizeToSchedulePatch, shouldAllowDrag,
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

  it("AC-4：全天任务、非时间段任务、月视图都不触发本 Story 的写入", () => {
    const allDay = task({ schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" });
    const dropped = { start: "2026-12-17T14:00", end: "2026-12-17T15:30", allDay: false };
    expect(dropToSchedulePatch(allDay, dropped)).toBeNull();
    expect(resizeToSchedulePatch(allDay, dropped)).toBeNull();
    expect(dropToSchedulePatch(task({}), dropped)).toBeNull();
    expect(shouldAllowDrag("dayGridMonth")).toBe(false);
    expect(shouldAllowDrag("timeGridWeek")).toBe(true);
    expect(shouldAllowDrag("timeGridDay")).toBe(true);
  });

  it("AC-4：落点落在全天区时不写入", () => {
    expect(dropToSchedulePatch(timed, { start: "2026-12-17", end: "2026-12-18", allDay: true })).toBeNull();
  });
});
