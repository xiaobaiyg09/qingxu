import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskDetailPanel } from "../web/src/components/TaskDetailPanel";
import { formatScheduleSummary } from "../web/src/calendar/formatSchedule";
import type { Task } from "../web/src/types";

function task(overrides: Partial<Task>): Task {
  return {
    id: 1, title: "任务", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null,
    notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01",
    ...overrides,
  };
}

describe("feat-002 S-07 任务详情排期接入", () => {
  it("AC-1：摘要覆盖无排期、全天与跨日时间段", () => {
    expect(formatScheduleSummary(task({}), "2026-12-13")).toBe("设置日期");
    expect(formatScheduleSummary(task({ schedule_type: "all_day", start_date: "2026-12-13", end_date: "2026-12-13" }), "2026-12-13")).toBe("今天");
    expect(formatScheduleSummary(task({ schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-18" }), "2026-12-13")).toBe("2026年12月17日–2026年12月18日");
    expect(formatScheduleSummary(task({
      schedule_type: "timed", start_date: "2026-12-17", start_time: "20:00", end_date: "2026-12-18", end_time: "01:00",
    }), "2026-12-13")).toBe("2026年12月17日 20:00–2026年12月18日 01:00");
  });

  it("AC-1：详情使用排期按钮且不再渲染原生临时日期输入", () => {
    const html = renderToStaticMarkup(React.createElement(TaskDetailPanel, {
      task: task({ schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-17" }),
      projects: [], tags: [], onTagsChanged: () => {}, onChanged: () => {},
    }));
    expect(html).toContain('aria-label="编辑任务日期和时间"');
    expect(html).not.toContain('type="date"');
    expect(html).not.toContain('class="td-date-input"');
  });
});
