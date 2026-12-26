import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskRow } from "../../web/src/components/TaskRow";
import type { Task } from "../../web/src/types";

const task: Task = { id: 1, title: "准备方案", project_id: 1, status: "todo", priority: "none", due_date: null, schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: "", updated_at: "" };
function render(extra: Partial<Task> = {}, isNextAction = false) {
  return renderToStaticMarkup(React.createElement(TaskRow, { task: { ...task, ...extra }, onToggle: () => {}, onOpen: () => {}, onSetNextAction: () => {}, isNextAction }));
}
describe("项目待办下一步入口", () => {
  it("未完成且未逾期的任务可设为下一步", () => {
    expect(render()).toContain("设为项目下一步");
    expect(render()).not.toMatch(/class="task-next-action"[^>]*disabled/);
  });
  it("已完成和逾期任务禁止标记，当前下一步有明确状态", () => {
    expect(render({ status: "done" })).toMatch(/class="task-next-action"[^>]*disabled/);
    expect(render({ overdue: true })).toMatch(/class="task-next-action"[^>]*disabled/);
    expect(render({}, true)).toContain('aria-pressed="true"');
    expect(render({}, true)).toContain("项目下一步");
  });
});
