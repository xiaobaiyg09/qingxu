import { describe, expect, it } from "vitest";
import type { Task } from "../web/src/types";
import { sortTasksBySchedule } from "../web/src/taskSort";

function task(id: number, overrides: Partial<Task> = {}): Task {
  return {
    id, title: String(id), project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null,
    start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null,
    completed_at: null, created_at: "2026-12-" + String(id).padStart(2, "0") + "T00:00:00.000Z", updated_at: "",
    ...overrides,
  };
}

describe("/all 时间排序", () => {
  it("默认按日期和开始时间升序，同日全天排在定时任务之后，无排期最后", () => {
    const items = [
      task(1),
      task(2, { schedule_type: "all_day", start_date: "2026-12-14", end_date: "2026-12-14", due_date: "2026-12-14" }),
      task(3, { schedule_type: "timed", start_date: "2026-12-15", end_date: "2026-12-15", start_time: "09:00", end_time: "10:00" }),
      task(4, { schedule_type: "timed", start_date: "2026-12-14", end_date: "2026-12-14", start_time: "11:00", end_time: "12:00" }),
      task(5, { schedule_type: "timed", start_date: "2026-12-14", end_date: "2026-12-14", start_time: "08:30", end_time: "09:00" }),
    ];
    expect(sortTasksBySchedule(items).map((item) => item.id)).toEqual([5, 4, 2, 3, 1]);
  });

  it("降序只反转有日期任务，无日期任务仍保持在末尾", () => {
    const items = [
      task(1),
      task(2, { schedule_type: "all_day", start_date: "2026-12-14", end_date: "2026-12-14", due_date: "2026-12-14" }),
      task(3, { schedule_type: "timed", start_date: "2026-12-15", end_date: "2026-12-15", start_time: "09:00", end_time: "10:00" }),
      task(4, { schedule_type: "timed", start_date: "2026-12-14", end_date: "2026-12-14", start_time: "08:30", end_time: "09:00" }),
    ];
    expect(sortTasksBySchedule(items, "desc").map((item) => item.id)).toEqual([3, 4, 2, 1]);
  });
});
