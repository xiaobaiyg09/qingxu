import React, { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { Task } from "../web/src/types";
import { TaskDatePicker } from "../web/src/components/calendar/TaskDatePicker";

const task: Task = {
  id: 1, title: "任务", project_id: null, status: "todo", priority: "none",
  due_date: "2026-12-17", schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00",
  end_date: "2026-12-17", end_time: "10:00", notes: null, parent_id: null, sort_order: null,
  completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01",
};

it("S-06：日期选择器提供完整可访问结构", () => {
  const html = renderToStaticMarkup(React.createElement(TaskDatePicker, {
    task, today: "2026-12-13", anchorRef: createRef<HTMLButtonElement>(), onSave: async () => {}, onClose: () => {},
  }));

  expect(html).toContain('role="dialog"');
  expect(html).toContain('aria-label="设置任务日期和时间"');
  expect(html).toContain('role="tablist"');
  expect(html).toContain('>日期<');
  expect(html).toContain('>时间段<');
  expect(html).toContain('>开始日期<');
  expect(html).toContain('>结束日期<');
  expect(html).toContain('>开始时间<');
  expect(html).toContain('>结束时间<');
  expect(html).toContain('>全天<');
  expect(html).toContain('一</span>');
  expect(html).toContain('日</span>');
  expect(html).toContain('>清除<');
  expect(html).toContain('>确定<');
  expect(html).toContain('role="alert"');
  expect(html).toContain('class="task-date-picker"');
  expect(html).toContain('data-autofocus="true"');
  expect(html).toContain('list="task-time-options"');
  expect(html).toContain('id="task-time-options"');
  expect((html.match(/<option value=/g) ?? [])).toHaveLength(48);
  expect(html).toContain('<option value="09:00"');
  expect(html).toContain('<option value="09:30"');
});
