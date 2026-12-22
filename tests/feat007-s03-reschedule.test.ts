import { describe, expect, it } from "vitest";
import { buildWeekDatePatch } from "../web/src/views/weekTimelineGroups";
import type { Task } from "../web/src/types";

function task(overrides: Partial<Task>): Task {
  return {
    id: 1, title: "任务", project_id: 1, status: "todo", priority: "none", due_date: "2026-12-21",
    schedule_type: "all_day", start_date: "2026-12-21", end_date: "2026-12-21",
    start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null,
    completed_at: null, created_at: "", updated_at: "", ...overrides,
  };
}

describe("feat-007 S-03 单日全天任务改期", () => {
  it("AC-1：仅单日全天任务可改期，并同步开始/结束/到期日期", () => {
    expect(buildWeekDatePatch(task({}), "2026-12-23")).toEqual({
      schedule_type: "all_day", start_date: "2026-12-23", end_date: "2026-12-23", due_date: "2026-12-23", start_time: null, end_time: null,
    });
  });

  it("AC-2：多日全天和定时任务返回不可改期", () => {
    expect(buildWeekDatePatch(task({ end_date: "2026-12-24" }), "2026-12-23")).toBeNull();
    expect(buildWeekDatePatch(task({ schedule_type: "timed", start_time: "09:00", end_time: "10:00" }), "2026-12-23")).toBeNull();
  });
});
