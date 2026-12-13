import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { selectionToSchedule } from "../web/src/calendar/quickCreate";
import { CalendarQuickCreate } from "../web/src/components/calendar/CalendarQuickCreate";
import type { Project } from "../web/src/types";

const projects: Project[] = [
  { id: 3, name: "项目三", color: "#4772fa", group_name: null, status: "active", goal: null, notes: null, due_date: null, next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" },
];

describe("feat-002 S-12 空白时间轴快速创建", () => {
  it("AC-1：拖选 14:00-15:30 保留完整范围", () => {
    expect(selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T15:30" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:00",
      end_date: "2026-12-20", end_time: "15:30", due_date: "2026-12-20",
    });
  });

  it("AC-2：只点单个 30 分钟格时默认一小时", () => {
    expect(selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T14:30" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:00",
      end_date: "2026-12-20", end_time: "15:00", due_date: "2026-12-20",
    });
  });

  it("AC-5：锁定项目时只读显示项目名，不提供切换入口", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarQuickCreate, {
      selection: { start: "2026-12-20T14:00", end: "2026-12-20T15:30" }, projects, lockedProjectId: 3,
      onCreate: async () => true, onCancel: () => {},
    }));
    expect(html).toContain("项目三");
    expect(html).not.toContain("<select");
    expect(html).toContain('aria-label="快速创建任务标题"');
  });

  it("AC-1：未锁定项目时提供项目选择，默认收件箱", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarQuickCreate, {
      selection: { start: "2026-12-20T14:00", end: "2026-12-20T15:30" }, projects,
      onCreate: async () => true, onCancel: () => {},
    }));
    expect(html).toContain("<select");
    expect(html).toContain("收集箱");
  });

  it("AC-1：摘要显示所选范围", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarQuickCreate, {
      selection: { start: "2026-12-20T14:00", end: "2026-12-20T15:30" }, projects, lockedProjectId: 3,
      onCreate: async () => true, onCancel: () => {},
    }));
    expect(html).toContain("2026年12月20日 14:00–15:30");
  });
});
