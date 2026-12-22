import { describe, expect, it } from "vitest";
import { buildWeekStatusPatch, getWeekActionErrorMessage } from "../web/src/views/weekTimelineGroups";
import type { Task } from "../web/src/types";

const task = (status: Task["status"]): Task => ({
  id: 1, title: "任务", project_id: 1, status, priority: "none", due_date: null,
  schedule_type: "all_day", start_date: "2026-12-21", end_date: "2026-12-21",
  start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null,
  completed_at: null, created_at: "", updated_at: "",
});

describe("feat-007 S-04 时间线任务操作", () => {
  it("AC-1/2：完成与撤销完成沿用任务状态契约", () => {
    expect(buildWeekStatusPatch(task("todo"))).toEqual({ status: "done" });
    expect(buildWeekStatusPatch(task("done"))).toEqual({ status: "todo" });
  });

  it("失败路径：状态更新错误有明确提示", () => {
    expect(getWeekActionErrorMessage("status")).toBe("完成状态更新失败，请重试。");
  });
});
