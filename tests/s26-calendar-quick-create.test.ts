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

  it("AC-2：23:30 起始单击也补足一小时并跨到次日", () => {
    expect(selectionToSchedule({ start: "2026-12-20T23:30", end: "2026-12-20T23:30" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "23:30",
      end_date: "2026-12-21", end_time: "00:30", due_date: "2026-12-20",
    });
  });

  it("AC-1：跨午夜选区保留真实时长", () => {
    expect(selectionToSchedule({ start: "2026-12-20T23:00", end: "2026-12-21T01:00" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "23:00",
      end_date: "2026-12-21", end_time: "01:00", due_date: "2026-12-20",
    });
    expect(selectionToSchedule({ start: "2026-12-20T22:00", end: "2026-12-21T02:00" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "22:00",
      end_date: "2026-12-21", end_time: "02:00", due_date: "2026-12-20",
    });
  });

  it("AC-2：23:00 单击补足一小时且不产生非法的 24:00", () => {
    const draft = selectionToSchedule({ start: "2026-12-20T23:00", end: "2026-12-20T23:00" });
    expect(draft).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "23:00",
      end_date: "2026-12-21", end_time: "00:00", due_date: "2026-12-20",
    });
    expect(draft.end_time).not.toBe("24:00");
  });

  it("AC-1：超过 24 小时的选区不被压成一小时", () => {
    expect(selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-22T16:00" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:00",
      end_date: "2026-12-22", end_time: "16:00", due_date: "2026-12-20",
    });
  });
});
